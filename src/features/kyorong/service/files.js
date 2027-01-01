import { CREW } from "../../../core/crew.js";
import { base64ToBytes, isMarkdownExt, toPlain } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { bootAt, notify, store } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { gmail } from "../../../platform/gmail.js";
import { runtime } from "../../../platform/runtime.js";
import { forgetBigFile, loadBigFile, readCapsule, saveCapsule } from "../../capsules/repository.js";
import { capsuleList, dropCapsule, reviewOf, saveCapsuleRecord } from "../../capsules/service/capsules.js";
import { buildFile } from "../../files/service/build.js";
import { readAny } from "../../files/service/read.js";
import { launch } from "../../missions/service/launch.js";
import { busy } from "../../missions/service/missions.js";
import { WORK_HOURS, currentPause, minuteOf, offDuty } from "../../shift/service/hours.js";
import { shiftState } from "../../shift/service/shift-mail.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { removeLesson, saveNews } from "../repository.js";
import { inbox, mailAttDownload, museFresh, museList, museLit } from "./inbox.js";
import { kyoLearn } from "./lessons.js";
import { RAW_TEXT } from "./news.js";
import { KYO_DOC_RE, kyoFinal, museAsk, museReqOf } from "./requests.js";

// 확인을 받는 부탁인지(그냥 보내기만 하는 부탁은 우기 승인을 막지 않는다)
// 클로드에게 보내는 일은 캡슐을 붙잡아 두지 않는다(답은 요청함으로 온다).
export const kyoCheckOf = (x) =>
  x.to !== "claude" &&
  /확인|검토|점검|검수|피드백|스타일|렌더링|맞는지|수정|고쳐/.test(`${x.name} ${x.task}`) &&
  !/따로 할 작업은 없/.test(x.task);

/** 캡슐에 담지 못한 파일을 우기가 받는 방법 */
export const bigFileHelp = (m, name) =>
  m.box ? `크요롱에게 「${name}」을 다시 올려 달라고 해 주세요.` : `아래 링크로 메일을 열어 「${name}」을 받아 주세요.`;

export async function kyoFileUp(m) {
  const q = museReqOf(m);
  if (m.capped || !kyoFinal(m, q) || q.filename) return;
  m.capped = true;
  {
    const { id, ...d } = m;
    saveNews(id, toPlain(d));
  }
  for (const f of (m.files || []).filter((x) => KYO_DOC_RE.test(x.name)).slice(0, 3)) await kyoOneFile(m, q, f);
  notify();
}

async function kyoOneFile(m, q, f) {
  {
    const same = await Promise.all(
      capsuleList()
        .filter((x) => x.fromMuse && Date.parse(x.createdAt) > Date.now() - 864e5)
        .map((x) => loadBigFile(x).catch(() => x)),
    );
    const s = {
      id: newId(),
      missionId: q.missionId || "",
      agent: CREW[q.crew] ? q.crew : "manager",
      title: f.name.replace(/\.[^.]+$/, ""),
      kind: "크요롱 결과물",
      ext: f.name.split(".").pop().toLowerCase(),
      isFile: true,
      filename: f.name,
      fromMuse: q.id,
      srcUrl: m.url || "",
      createdAt: nowIso(),
      review: "pending",
      note: `크요롱(Muse)이 만들어 보낸 파일이에요 · ${m.box ? "요청함의 답" : "원본 메일"}: ${m.subject}`,
    };
    let b64 = "";
    try {
      b64 = String((await mailAttDownload(m.id, f.name))?.content || "").replace(/\s+/g, "");
    } catch {}
    if (same.some((x) => (b64 ? x.b64 === b64 : x.filename === f.name))) return; // 같은 파일을 다시 보낸 메일
    if (b64 && b64.length <= 2400000)
      Object.assign(s, { b64, content: `크요롱이 보낸 ${f.name} 파일이에요. 승인하면 원본 그대로 다운로드할 수 있어요.` });
    else
      Object.assign(s, {
        content: `파일이 커서(또는 받지 못해서) 캡슐에 직접 담지 못했어요. ${bigFileHelp(m, f.name)}`,
        mailUrl: m.url || "",
      });
    {
      const full = await kyoText(b64, f.name);
      if (full) s.src = full.slice(0, 25000);
      kyoLearn({
        id: "kl-" + q.id,
        agent: s.agent,
        scrollId: s.id,
        title: s.title,
        ext: s.ext,
        req: store.missions.get(q.missionId)?.goal || q.task,
        after: full,
      }).catch(() => {});
    }
    store.scrolls.set(s.id, s);
    saveCapsule(s.id, s);
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[StarCapsule] 크요롱이 보낸 「${f.name}」을 그대로 StarCapsule에 올렸어요.${s.mailUrl ? " (파일이 커서 메일 링크로 받아야 해요)" : " 승인하면 다운로드할 수 있어요."}`,
    });
    scene.say("manager", `「${f.name}」 캡슐에 올렸어요`, "ok");
  }
  notify();
}

// 크요롱 확인을 기다리는 캡슐들(우기가 아직 결재하지 않은 것만)
export const kyoCaps = (q) =>
  (q?.caps || [])
    .map((id) => store.scrolls.get(id))
    .filter((c) => c && c.kyo && ["wait", "late"].includes(c.kyo.state) && ["draft", "pending"].includes(reviewOf(c)));

// 규칙 5: 담당 Crew가 우기에게 승인 검토를 요청한다
export function kyoRelease(c, why, state = "done") {
  const who = CREW[c.agent] ? c.agent : "manager";
  Object.assign(c, {
    review: "pending",
    kyo: { ...c.kyo, state, doneAt: nowIso() },
    note: [why, c.note].filter(Boolean).join("\n").slice(0, 2000),
  });
  saveCapsuleRecord(c);
  postMessage({
    agent: who,
    role: "agent",
    text: `[승인 검토 요청] 「${c.title}」을 StarCapsule에 올렸어요. ${why}\n확인하고 승인하거나, 고칠 점을 적어 반려해 주세요. 반려하면 처음부터 다시 진행할게요.`,
    capsuleIds: [c.id],
  });
  setHandUp(who, true);
  notify();
}
export const forgottenCapsules = new Set(); // 이 화면에서 반려된 캡슐: 배우는 중이었어도 저장하지 않는다

export function kyoForget(s) {
  forgottenCapsules.add(s.id);
  store.klearn.forEach((x, id) => {
    if (x.scrollId === s.id) {
      store.klearn.delete(id);
      removeLesson(id);
    }
  });
}
/** 받은 파일을 글로 읽는다. 못 읽으면 빈 글 */
export const kyoText = async (b64, name) => {
  try {
    return b64 ? String(await readAny(new File([base64ToBytes(b64)], name))) : "";
  } catch {
    return "";
  }
};

// 글로만 온 고칠 점: Crew가 고치지 않고, 완성본 파일을 한 번만 더 부탁한다. 그래도 없으면 크요롱의 말을 적어 우기에게 올린다.
async function kyoAskFile(c, q, need) {
  if (!c.kyo.asked) {
    c.review = "draft";
    c.kyo = { ...c.kyo, state: "wait", ask: "fix", asked: true, at: nowIso() };
    saveCapsuleRecord(c);
    notify();
    const f = (await buildFile(c, c.ext || "md").catch(() => null)) || {
      filename: `${safeName(c.title)}.md`,
      data: String(c.content || ""),
    };
    const m = store.missions.get(c.missionId),
      [st] = await museAsk(
        [
          {
            name: `${c.title.slice(0, 24)} 완성본`,
            crew: c.agent,
            format: `고친 완성본 파일 (.${c.ext || "md"})`,
            task: `알려 준 고칠 점 고마워. 센터 Crew는 네 결과물을 고치지 않고 그대로 올리기로 했어. 아래 고칠 점을 네가 직접 반영해서 완성본을 .${c.ext || "md"} 파일로 답장에 첨부해 줘.\n\n[네가 알려 준 고칠 점]\n${need}`,
          },
        ],
        { goal: m?.goal || q.name, id: c.missionId || "" },
        {
          files: [
            {
              filename: f.filename,
              blob: f.data instanceof Blob ? f.data : new Blob([f.data]),
              text: String(c.content || ""),
              title: c.title,
            },
          ],
          caps: [c.id],
        },
      ).catch(() => []);
    if (st === "sent" || st === "draft") return;
  }
  kyoRelease(c, `크요롱이 고칠 점을 글로만 보내서 반영하지 못한 채 올렸어요. 크요롱이 남긴 점: ${need.slice(0, 900)}`);
}

// 규칙 4: Nova가 크요롱의 답을 담당 Crew에게 전달한다. 완성 파일 → 그 파일로, 이상 없음 → 그대로, 고칠 점 → Crew가 한 번 고친다.
export async function kyoAnswers(items, marks) {
  for (const m of items) {
    const q = museReqOf(m),
      caps = kyoCaps(q);
    if (!caps.length) continue;
    const v = (Array.isArray(marks) ? marks : []).find((x) => String(x?.id) === q.id),
      who = CREW[q.crew]?.name || "Crew";
    const cx = "." + (caps[0].ext || "md"),
      files = (m.files || []).filter(
        (f) => KYO_DOC_RE.test(f.name) || (f.name.toLowerCase().endsWith(cx) && RAW_TEXT.includes(cx.slice(1))),
      ),
      sentName = String(q.files || "").split(", "),
      askFix = caps[0].kyo.ask === "fix";
    // 고쳐 달라고 했는데 파일 없이 글로만 답하면, 그 글을 고칠 점으로 보고 Crew가 반영한다
    const need =
      v?.verdict === "fix" || (askFix && !files.length && v?.verdict !== "ok")
        ? String(v?.fix || (askFix ? m.body : "") || v?.note || "")
            .trim()
            .slice(0, askFix ? 3000 : 900)
        : "";
    if (v?.state === "doing" && !files.length) continue; // 아직 작업 중이라는 답
    const fresh = files.filter((f) => !(need && !askFix && sentName.includes(f.name))); // 보낸 파일을 그대로 돌려준 것은 고친 파일이 아니다
    const c = caps[0];
    m.capped = true;
    {
      const { id, ...d } = m;
      saveNews(id, toPlain(d));
    }
    if (fresh.length && !c.exam) {
      const f = fresh.find((x) => x.name.toLowerCase().endsWith("." + (c.ext || "md"))) || fresh[0];
      let b64 = "";
      try {
        b64 = String((await mailAttDownload(m.id, f.name))?.content || "").replace(/\s+/g, "");
      } catch {}
      const ext = f.name.split(".").pop().toLowerCase(),
        src = c.src || c.content,
        full = await kyoText(b64, f.name);
      Object.assign(c, {
        src: String(full || src).slice(0, 25000),
        isFile: true,
        filename: f.name,
        ext,
        fromMuse: q.id,
        srcUrl: m.url || "",
      });
      delete c.parts;
      delete c.nparts;
      delete c.b64;
      forgetBigFile(c.id);
      let txt = "";
      if (b64 && !KYO_DOC_RE.test(f.name)) {
        try {
          txt = new TextDecoder().decode(base64ToBytes(b64));
        } catch {}
      }
      if (txt) {
        Object.assign(c, { content: txt.slice(0, 60000) });
        delete c.mailUrl;
        if (!isMarkdownExt(ext)) c.raw = true;
      } else if (b64 && b64.length <= 2400000)
        Object.assign(c, {
          b64,
          content: `크요롱이 확인하고 고쳐 보낸 ${f.name} 파일이에요. 승인하면 원본 그대로 다운로드할 수 있어요.`,
        });
      else
        Object.assign(c, {
          content: `파일이 커서(또는 받지 못해서) 캡슐에 직접 담지 못했어요. ${bigFileHelp(m, f.name)}`,
          mailUrl: m.url || "",
        });
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[크요롱 → Nova → ${who}] 크요롱이 고친 「${f.name}」을 보내 줘서 ${who}에게 전달했어요.`,
      });
      kyoRelease(
        c,
        `${c.kyo.asked ? "크요롱이 고칠 점을 반영해 다시 보내 준 완성본이에요." : askFix ? "Nova가 두 번 반려한 것을 크요롱이 고쳐 준 파일이에요." : "크요롱이 확인하고 고친 파일이에요."}${need && !askFix ? ` 크요롱이 남긴 점: ${need}` : ""}`,
      );
      kyoLearn({
        id: "kl-" + q.id,
        agent: c.agent,
        scrollId: c.id,
        title: c.title,
        ext,
        req: store.missions.get(c.missionId)?.goal || q.task,
        before: src,
        after: full,
        why: [c.novaReview?.ok === false ? c.novaReview.reason : "", need].filter(Boolean).join(" "),
      }).catch(() => {});
      caps.slice(1).forEach((x) => kyoRelease(x, "크요롱의 확인이 끝났어요."));
      for (const x of fresh.filter((x) => x !== f)) await kyoOneFile(m, q, x).catch(() => {});
    } else if (need && !c.exam) {
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[크요롱 → Nova] 크요롱이 고칠 점을 글로 보내 줬어요. ${c.kyo.asked ? "" : "Crew가 고치지 않고, 크요롱에게 고친 완성본 파일을 부탁할게요."}\n${need.slice(0, 900)}`,
      });
      for (const x of caps) await kyoAskFile(x, q, need);
    } else {
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[크요롱 → Nova → ${who}] 크요롱의 확인이 끝나서 ${who}에게 전달했어요.${need ? `\n${need}` : " 고칠 점은 없어요."}`,
      });
      caps.forEach((x) => kyoRelease(x, need ? `크요롱이 남긴 고칠 점: ${need}` : "크요롱의 확인이 끝났어요. 고칠 점은 없어요."));
      if (c.exam && files.length) ((m.capped = false), await kyoFileUp(m).catch(() => {}));
    }
  }
}

// 고칠 점을 담당 Crew에게 맡기고, 답이 너무 늦거나 중단된 캡슐은 우기에게 올린다. 탭이 여러 개여도 한 곳에서만 한다.
const KYO_WAIT_MAX = 2 * 36e5;
let kyoTicking = false;

async function kyoTickOnce() {
  for (const c0 of [...store.scrolls.values()].filter((x) => x.review === "draft" && x.kyo)) {
    const c = store.scrolls.get(c0.id),
      k = c?.kyo;
    if (!k || store.live.has(k.runId) || (k.state === "wait" && store.live.has(c.missionId))) continue;
    const db0 = await readCapsule(c.id).catch(() => undefined);
    if (db0 && (db0.review !== c.review || db0.kyo?.state !== k.state)) {
      store.scrolls.set(c.id, { ...db0, id: c.id });
      continue;
    }
    if (db0 === null) {
      store.scrolls.delete(c.id);
      continue;
    } // 우기가 지운 캡슐
    if (k.state === "wait") {
      const q = [...store.museReq.entries()].map(([id, x]) => ({ ...x, id })).find((x) => (x.caps || []).includes(c.id)),
        old = Date.now() - Date.parse(k.at);
      if (!q && old > 5 * 60e3) {
        kyoRelease(c, "크요롱에게 보내는 일이 중단돼서 크요롱 확인 없이 올렸어요.");
        continue;
      }
      const d = new Date();
      if (q && old > KYO_WAIT_MAX && Date.now() - bootAt > 10 * 60e3 && minuteOf(d) >= WORK_HOURS.s + 20 && !museLit())
        kyoRelease(
          c,
          k.ask === "fix"
            ? "크요롱의 답이 2시간 넘게 없어서, Nova가 반려한 결과물을 고치지 못한 채 먼저 올렸어요."
            : "크요롱의 답이 2시간 넘게 없어서 크요롱 확인 없이 먼저 올렸어요.",
          "late",
        );
    } else if (k.state === "fix") {
      if (currentPause() || busy(c.agent) || store.live.size >= 3) continue;
      const orig = String(store.missions.get(c.missionId)?.goal || "")
        .replace(/\n+/g, " ")
        .slice(0, 600);
      c.kyo = { ...k, state: "fixing", runAt: nowIso(), tab: shiftState.tab };
      saveCapsuleRecord(c);
      const done = launch({
        goal: `[크요롱 확인 반영] 「${c.title}」을 고쳐 주세요.\n고칠 점: ${k.fix}\n나머지 내용과 구성은 그대로 두고 완성본 전체를 다시 만든다.${orig ? `\n원래 요청: ${orig}` : ""}`,
        agent: c.agent,
        revisionOf: { ...c, content: c.src || c.content },
      });
      Promise.resolve(done)
        .catch(() => {})
        .then(() => kyoFixed(c.id));
    } else if (k.state === "fixing" && k.tab !== shiftState.tab && Date.now() - Date.parse(k.runAt) > 15 * 60e3) kyoFixed(c.id);
  }
}

function kyoFixed(id) {
  const c = store.scrolls.get(id);
  if (!c || c.kyo?.state !== "fixing") return;
  const nx = [...store.scrolls.values()].find((x) => x.parentId === id && x.id !== id);
  if (nx) {
    nx.kyo = { state: "done", doneAt: nowIso() };
    dropCapsule(c);
    kyoRelease(nx, "크요롱의 확인 결과를 반영해 고쳤어요.");
  } else kyoRelease(c, `크요롱이 알려 준 점을 고치지 못해서 고치기 전 결과물을 올렸어요. 고칠 점: ${c.kyo.fix}`);
}

export async function kyoTick() {
  if (kyoTicking || !store.loaded || !store.db || !runtime.sample || offDuty()) return;
  kyoTicking = true;
  try {
    await navigator.locks.request("orbit-kyo-tick", { ifAvailable: true }, (l) => (l ? kyoTickOnce() : null));
  } catch {
  } finally {
    kyoTicking = false;
  }
}

// 이미 읽은 답장 가운데 완성 파일을 캡슐에 올리지 않은 것이 있으면 올린다(최근 3시간, 한 통에 한 번).
let lateUp = false;

export async function kyoLate() {
  if (lateUp || inbox.busy || inbox.walking || !store.loaded || !store.db || offDuty() || !gmail.gm) return;
  const l = museList()
    .filter(
      (m) =>
        m.status === "read" &&
        !m.capped &&
        Date.parse(m.receivedAt || m.date) > Date.now() - (museReqOf(m)?.loose ? 24 : 3) * 36e5 &&
        kyoFinal(m, museReqOf(m)),
    )
    .slice(0, 3);
  if (!l.length) return;
  lateUp = true;
  try {
    for (const m of l) {
      const f = await museFresh(m.id);
      if (f?.capped) {
        store.muse.set(m.id, f);
        continue;
      }
      await kyoFileUp(m);
    }
  } catch {
  } finally {
    lateUp = false;
  }
}
