import { toPlain } from "../../../core/files.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { gmail, mailPayload } from "../../../platform/gmail.js";
import { readAny } from "../../files/service/read.js";
import { GA_RES_RE } from "../../grades/service/periods.js";
import { CENTER } from "../../library/service/center.js";
import { saveProfile } from "../../profile/repository.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { readNews, saveNews } from "../repository.js";
import { boxFile } from "./box.js";
import { boxCheck } from "./box-results.js";
import { claudeMailKnown } from "./claude-code.js";
import { claudeNovaGo, lineUpClaude } from "./claude-mail.js";
import { museNovaGo } from "./news.js";
import { TO_CLAUDE, TO_MUSE, fromNova, isClaudeMail, isMeetingMail, isMuseMail } from "./subjects.js";

// 회의 답장으로 드러난 메일. 저장하지 않고, 이 페이지에서 다시 열지만 않는다.
const meetingIds = new Set();
export const inbox = { busy: false, walking: false, slot: "", me: "", labelId: "" };
// 클로드 코드는 1시간마다 확인하므로 답장을 넉넉하게 7일 동안 기다린다.
const MUSE_Q =
  '{(subject:"[Muse]" newer_than:2d) (subject:"[Nova_Claude] 작업 결과" newer_than:7d) (subject:"[Claude]" newer_than:7d)}';
export const museList = () =>
  [...store.muse.values()]
    .filter((m) => m.by !== "claude" && !isMeetingMail(m.subject, m.body))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
export const museLit = () => museList().some((m) => m.status === "new");
const museAllowed = (from) => {
  const f = String(from || "").toLowerCase();
  return !!f && (f === inbox.me || (store.profile?.museFrom || []).map((x) => String(x).toLowerCase()).includes(f));
};

// 첨부 파일: get_message 결과에서 파일 이름을 찾아 download_gmail_attachment로 받아 readAny로 읽는다.
// (예전에는 본문만 읽어서, 크요롱이 csv·엑셀을 첨부해 보내도 Crew에게 내용이 전달되지 않았다 — 2026-12-19 Scout 반려 원인)
export function mailAttNames(r) {
  const out = [],
    seen = new Set();
  (function walk(o, d) {
    if (!o || typeof o !== "object" || d > 8) return;
    if (Array.isArray(o)) {
      o.forEach((x) => walk(x, d + 1));
      return;
    }
    const fn = String(o.filename || o.fileName || (o.name && (o.mimeType || o.size) && o.name) || "").trim();
    if (fn && /\.[a-z0-9]{2,5}$/i.test(fn) && !seen.has(fn)) {
      seen.add(fn);
      out.push({ filename: fn, size: Number(o.size || o.sizeBytes || 0) || 0 });
    }
    for (const k in o) if (o[k] && typeof o[k] === "object") walk(o[k], d + 1);
  })(r, 0);
  return out.slice(0, 5);
}

export async function mailAttDownload(messageId, filename) {
  const box = store.muse.get(messageId)?.box;
  if (box) return boxFile(box, filename); // 요청함으로 온 답
  try {
    return mailPayload(await gmail.gm.callTool("Gmail", "download_gmail_attachment", { messageId, filename }));
  } catch (e) {
    const esc = filename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const mm = String(e?.message || "").match(new RegExp('(\\d+):\\s*"' + esc + '"'));
    if (!mm) throw e;
    return mailPayload(
      await gmail.gm.callTool("Gmail", "download_gmail_attachment", { messageId, filename, attachmentIndex: Number(mm[1]) }),
    );
  }
}

const museAttach = (messageId, r) => readFiles(mailAttNames(r), (name) => mailAttDownload(messageId, name));

// 그림과 영상은 잘 받았어도 글로 읽을 것이 없다. 못 읽은 파일로 보고 다시 보내 달라고 하지 않는다.
const MEDIA = /\.(png|jpe?g|gif|webp|heic|svg|mp4|mov|webm|mp3|wav|m4a)$/i;

/** 답과 함께 온 파일들을 받아 글로 읽는다. */
export async function readFiles(list, download) {
  const files = [],
    texts = [];
  for (const a of list) {
    if (a.size > 12e6) {
      files.push({ name: a.filename, ok: false, why: "12MB가 넘어 못 받음" });
      continue;
    }
    try {
      const p = await download(a.filename);
      if (!p?.content) throw { msg: "파일 내용이 비어 있음" };
      const bin = atob(String(p.content).replace(/\s+/g, "")),
        u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const text = String(await readAny(new File([u8], p.filename || a.filename, { type: p.mimeType || "" }))).trim();
      files.push({ name: a.filename, ok: true, chars: text.length });
      texts.push(`[첨부 파일: ${a.filename}]\n${text}`);
    } catch (e) {
      files.push(
        MEDIA.test(a.filename)
          ? { name: a.filename, ok: false, media: true, why: "글자가 없는 그림·영상" }
          : { name: a.filename, ok: false, why: String(e?.msg || e?.message || e?.code || "읽기 실패").slice(0, 120) },
      );
    }
  }
  return { files, attText: texts.join("\n\n").slice(0, 40000) };
}

const CLAUDE_SHIFT = /^\[Nova_Claude\] (출근|퇴근)$/;

// 처리가 끝난 Nova의 메일이 받은편지함에 남아 있으면 치운다. 답을 기다리는 부탁과, 크요롱이 아직 안 읽은 메일은 건드리지 않는다.
// 클로드 코드는 요청함에서 일을 가져가 메일을 읽지 않으므로, 끝난 부탁의 메일은 안 읽었어도 치운다.
async function novaTidy() {
  try {
    const l = mailPayload(
      await gmail.gm.callTool("Gmail", "search_threads", {
        query: `{subject:"[Nova]" subject:"${TO_MUSE}" subject:"${TO_CLAUDE}" subject:"[Claude]"} in:inbox newer_than:14d`,
        pageSize: 20,
        view: "THREAD_VIEW_MINIMAL",
      }),
    );
    const open = new Set(
      [...store.museReq.values()]
        .filter((x) => x.status !== "done")
        .concat([...store.ccreq.values()].filter((x) => !["done", "failed", "cancelled"].includes(x.status)))
        .concat([...store.grades.values()].filter((g) => g.type === "req" && !g.doneAt))
        .map((x) => String(x.subject || "").trim()),
    );
    const ms = (l.threads || [])
      .flatMap((t) => t.messages || [])
      .filter((m) => {
        const lb = m.labelIds || [],
          sj = String(m.subject || "").trim();
        return (
          !isMeetingMail(sj) &&
          (fromNova(sj) || claudeMailKnown(m.id)) &&
          String(m.sender || "").toLowerCase() === CENTER.museTo &&
          lb.includes("INBOX") &&
          (!lb.includes("UNREAD") ||
            claudeMailKnown(m.id) ||
            CLAUDE_SHIFT.test(sj) ||
            (sj.startsWith(TO_CLAUDE) && store.ccreq.size > 0)) &&
          !open.has(sj)
        );
      })
      .slice(0, 10);
    if (!ms.length) return;
    let lid = "";
    try {
      lid = await museLabelId();
    } catch {}
    for (const m of ms) {
      try {
        await gmail.gm.callTool("Gmail", "update_message_labels", {
          messageId: m.id,
          ...(lid ? { addLabelIds: [lid] } : {}),
          removeLabelIds: ["INBOX", ...(m.labelIds.includes("UNREAD") ? ["UNREAD"] : [])],
        });
      } catch {}
    }
  } catch {}
}

// DB에 저장된 최신 기록(다른 탭·기기에서 이미 처리했는지 확인용). 못 읽으면 undefined
export async function museFresh(id) {
  try {
    return await readNews(id);
  } catch {
    return undefined;
  }
}

export async function museCheck(manual) {
  if (inbox.busy) return;
  if (!gmail.gm) {
    if (manual)
      postMessage({
        agent: "manager",
        role: "agent",
        text: "[Meeting Station] Gmail에 연결되지 않아서 Muse 소식을 받을 수 없어요.",
      });
    return;
  }
  if (!store.loaded || !store.db) {
    if (manual)
      postMessage({
        agent: "manager",
        role: "agent",
        text: "[크요롱 소식] 페이지가 아직 준비 중이에요. 잠시 뒤 다시 눌러 주세요.",
      });
    return;
  }
  inbox.busy = true;
  inbox.last = Date.now();
  notify();
  let got = 0;
  try {
    got = await boxCheck().catch(() => 0);
    const list = mailPayload(
      await gmail.gm.callTool("Gmail", "search_threads", { query: MUSE_Q, pageSize: 20, view: "THREAD_VIEW_MINIMAL" }),
    );
    const msgs = [],
      fromClaude = [];
    (Array.isArray(list.threads) ? list.threads : []).forEach((t) => {
      const au = String(t.viewUrl || "").match(/authuser=([^&#]+)/);
      if (au && !inbox.me) inbox.me = decodeURIComponent(au[1]).toLowerCase();
      (t.messages || []).forEach((m) => {
        if (
          m?.id &&
          isMuseMail(m.subject) &&
          !store.muse.has(m.id) &&
          !meetingIds.has(m.id) &&
          !isMeetingMail(m.subject, m.snippet)
        )
          msgs.push(m);
        if (m?.id && isClaudeMail(m.subject) && !claudeMailKnown(m.id)) fromClaude.push(m);
      });
    });
    const claudeGot = lineUpClaude(fromClaude.slice(0, 10));
    let held = 0;
    for (const m of msgs.slice(0, 10)) {
      const known = await museFresh(m.id);
      if (known) {
        store.muse.set(m.id, known);
        continue;
      }
      let r = {};
      try {
        r = mailPayload(await gmail.gm.callTool("Gmail", "get_message", { messageId: m.id, messageFormat: "PLAIN_TEXT" }));
      } catch {}
      if (isMeetingMail(r.subject, r.plaintextBody)) {
        meetingIds.add(m.id);
        continue;
      }
      const from = String(r.sender || m.sender || "").toLowerCase(),
        url = String(r.viewUrl || m.viewUrl || "");
      const ok = museAllowed(from);
      const doc = {
        subject: String(r.subject || m.subject || "").replace(/^\s*\[Muse\]\s*/i, ""),
        from,
        date: String(r.date || m.date || ""),
        url: /^https:\/\//.test(url) ? url : "",
        body: String(r.plaintextBody || r.snippet || m.snippet || "").slice(
          0,
          GA_RES_RE.test(String(r.subject || m.subject || "")) ? 40000 : 6000,
        ),
        status: ok ? "new" : "held",
        receivedAt: nowIso(),
        attChecked: true,
      };
      if (ok) {
        try {
          Object.assign(doc, await museAttach(m.id, r));
        } catch {}
      }
      store.muse.set(m.id, { ...doc, id: m.id });
      saveNews(m.id, doc);
      if (ok) got++;
      else held++;
    }
    let regot = 0;
    for (const old of museList()
      .filter(
        (x) =>
          !x.attChecked &&
          x.status === "read" &&
          Date.now() - Date.parse(x.receivedAt || x.date || 0) < 3 * 864e5 &&
          /첨부|csv|엑셀|xlsx|attach/i.test(String(x.body || "")),
      )
      .slice(0, 4)) {
      old.attChecked = true;
      try {
        const r = mailPayload(
          await gmail.gm.callTool("Gmail", "get_message", { messageId: old.id, messageFormat: "PLAIN_TEXT" }),
        );
        Object.assign(old, await museAttach(old.id, r));
        if ((old.files || []).some((f) => f.ok)) {
          old.status = "new";
          old.reread = true;
          regot++;
        }
      } catch {}
      const { id, ...d } = old;
      saveNews(id, toPlain(d));
    }
    if (regot)
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Meeting Station] 예전에 못 읽었던 크요롱의 첨부 파일을 ${regot}건 받았어요. 실제 데이터로 담당 Crew에게 다시 전달할게요.`,
      });
    got += regot;
    if (held)
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Meeting Station] 처음 보는 주소에서 [Muse] 메일 ${held}통이 와서 열지 않고 보류했어요. Meeting Station을 눌러 Muse가 보낸 게 맞으면 그 주소를 허용해 주세요.`,
      });
    if (claudeGot && manual)
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[클로드 메일] 클로드가 보낸 새 메일 ${claudeGot}통을 받았어요.${offDuty() ? " 출근하면 읽을게요." : ""}`,
      });
    if (got) {
      if (manual)
        postMessage({
          agent: "manager",
          role: "agent",
          text: `[크요롱 소식] 크요롱이 보낸 새 소식 ${got}건을 받았어요.${offDuty() ? " 지금은 근무 시간이 아니라서, 출근하면 읽고 정리할게요." : " 바로 읽고 정리할게요."}`,
        }); /* 크요롱이 Nova 옆에 나타나 알린다(museNovaGo) */
    } else if (manual && !claudeGot)
      postMessage({
        agent: "manager",
        role: "agent",
        text: ((n) =>
          n
            ? `[크요롱 소식] 새로 온 것은 없고, 받아 둔 크요롱 소식 ${n}건이 있어요.${offDuty() ? " 출근하면 읽고 정리할게요." : " 읽고 정리하는 중이에요."}`
            : "[크요롱 소식] 크요롱이 보낸 새 소식은 없어요.")(museList().filter((m) => m.status === "new").length),
      });
  } catch (e) {
    if (manual)
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Meeting Station] Muse 메일을 확인하지 못했어요 (${e?.message || e}).`,
      });
  } finally {
    inbox.busy = false;
    notify();
    museNovaGo(); // 순서: 뮤즈 먼저, 그다음 클로드
    claudeNovaGo();
  }
}

// 우기 지시(2026-12-21): Nova가 읽은 크요롱 [Muse] 메일은 우기 Gmail에서 삭제(휴지통으로 이동)한다. 내용은 Orbit Star Lab에 남아 있다.
// 휴지통으로 못 보내면 예전처럼 'Orbit/Muse' 라벨을 붙이고 받은편지함에서 뺀다.
const MUSE_LABEL = "Orbit/Muse";

async function museLabelId() {
  if (inbox.labelId) return inbox.labelId;
  const find = async () =>
    (mailPayload(await gmail.gm.callTool("Gmail", "list_labels", {})).labels || []).find((l) => l?.name === MUSE_LABEL)
      ?.labelId || "";
  let id = await find();
  if (!id) {
    await gmail.gm.callTool("Gmail", "create_label", { displayName: MUSE_LABEL, colorPreset: "LABEL_COLOR_PRESET_ORANGE" });
    id = await find();
  }
  inbox.labelId = id;
  return id;
}

// 우기 지시(2026-12-22): 읽는 즉시 먼저 읽음 처리하고 받은편지함에서 숨긴 다음, 휴지통으로 옮긴다(휴지통이 안 되면 라벨 보관함에 남는다).
export async function museFile(items) {
  if (!gmail.gm || !items.length) return;
  let lid = "";
  try {
    lid = await museLabelId();
  } catch {}
  for (const m of items) {
    const save = () => {
      const { id, ...d } = m;
      saveNews(id, toPlain(d));
    };
    if (!m.filed) {
      try {
        await gmail.gm.callTool("Gmail", "update_message_labels", {
          messageId: m.id,
          ...(lid ? { addLabelIds: [lid] } : {}),
          removeLabelIds: ["INBOX", "UNREAD"],
        });
        m.filed = true;
        m.filedAt = nowIso();
        save();
      } catch {}
    }
    if (m.trashed || m.trashFail) continue;
    try {
      await gmail.gm.callTool("Gmail", "trash_message", { messageId: m.id });
      m.trashed = true;
      m.trashedAt = nowIso();
      m.filed = true;
      save();
    } catch {}
  }
}

// 성적 분석 메일과 예전에 읽은 메일도 따라잡아 휴지통으로 보낸다(5분마다 최대 10통).
export function museTrashTick() {
  if (!gmail.gm || !store.loaded || inbox.busy || inbox.trashing) return;
  const l = museList()
    .filter((m) => (m.status === "read" || m.status === "ignored") && !m.failed && (!m.filed || (!m.trashed && !m.trashFail)))
    .slice(0, 10);
  if (!l.length) return;
  inbox.trashing = true;
  museFile(l).finally(() => {
    l.forEach((m) => {
      if (!m.trashed) m.trashFail = true;
    });
    inbox.trashing = false;
  });
}

export function novaTidyTick() {
  if (gmail.gm && store.loaded && store.db && !offDuty() && !inbox.busy) novaTidy();
}

// 우기 지시(2026-12-20): 근무 시간에 10분마다 메일함을 확인해 [Muse]로 시작하는 메일이 오면 바로 읽고 담당 Crew에게 전달한다.
export function inboxTick() {
  const d = new Date(),
    slot = `${ymd(d)} ${d.getHours()}:${Math.floor(d.getMinutes() / 10)}`;
  if (!offDuty() && inbox.slot !== slot && gmail.gm && store.loaded) {
    inbox.slot = slot;
    museCheck(false);
  } else museNovaGo();
}

/** 보류한 메일의 보낸 주소를 믿고, 그 주소에서 온 메일을 모두 읽는다. */
export function allowSender(from) {
  store.profile = { ...store.profile, museFrom: [...new Set([...(store.profile.museFrom || []), from])] };
  saveProfile();
  store.muse.forEach((mail, id) => {
    if (mail.status !== "held" || mail.from !== from) return;
    mail.status = "new";
    const { id: _id, ...doc } = mail;
    saveNews(id, toPlain(doc));
  });
  notify();
  museNovaGo();
}

export function ignoreNews(mail) {
  mail.status = "ignored";
  const { id, ...doc } = mail;
  saveNews(id, toPlain(doc));
  notify();
  museFile([mail]);
}
