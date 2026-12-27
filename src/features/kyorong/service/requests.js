import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { OUR_EXTS } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso, ymd } from "../../../core/time.js";
import { gmail, gmailArgs, mailPayload } from "../../../platform/gmail.js";
import { PICTURE_MARK } from "../../files/service/attach.js";
import { CENTER, centerReady } from "../../library/service/center.js";
import { capFiles, kyoMade } from "../../missions/service/after-approval.js";
import { sync } from "../../missions/service/missions.js";
import { kyoLater, rejectNotes } from "../../missions/service/nova-review.js";
import { partsOf } from "../../missions/service/parts.js";
import { offDuty } from "../../shift/service/hours.js";
import { originalFilesFor, postMessage } from "../../talk/service/talk.js";
import { saveKyoRequest } from "../repository.js";
import { claudeTask } from "./brief.js";
import { CC_ASK, MAC_WORK, askClaude, claudeDoing, claudeHas, claudeRequests, claudeWaiting, forClaude } from "./claude-code.js";
import { claudeMailWaiting } from "./claude-mail.js";
import { inbox, museList } from "./inbox.js";
import { TO_MUSE, plainSubject } from "./subjects.js";

export const museReqList = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .filter((x) => x && String(x.name || "").trim() && String(x.task || "").trim())
    .slice(0, 3)
    .map((x) => ({
      name: String(x.name)
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, 40),
      crew: CREW[x.crew] ? x.crew : "manager",
      task: String(x.task).slice(0, 4000),
      format: String(x.format || "마크다운 정리").slice(0, 200),
      filename: x.file_name || x.filename ? safeName(x.file_name || x.filename) : "",
      ...(x.to === "claude" ? { to: "claude" } : {}),
      urgent: x.urgent === true || /긴급|급한|급히|급해|asap|즉시|지금 바로/i.test(`${x.name} ${x.task}`),
    }));

// 보내기 도구가 있으면 바로 보내고, 없으면 임시보관함 초안(create_draft → send_draft)으로 보낸다.
export async function museMail(f) {
  if (!gmail.gm) throw new Error("Gmail에 연결되지 않았어요");
  await centerReady;
  if (!f.to) f = { ...f, to: CENTER.museTo };
  if (!f.to) throw new Error("크요롱 메일 주소가 등록되지 않았어요");
  let names = [];
  try {
    names = ((await gmail.gm.listTools("Gmail"))?.servers?.[0]?.tools || []).map((t) => t.name);
  } catch {}
  const has = (n) => !names.length || names.includes(n);
  if (f.attachments) {
    // 첨부가 안 되는 연결이면 파일 내용을 본문에 넣어 보낸다
    let ps = null;
    try {
      ps = Object.keys(
        (await gmail.gm.describeTool("Gmail", has("send_message") ? "send_message" : "create_draft"))?.inputSchema?.properties ||
          {},
      );
    } catch {}
    if (ps?.length && !ps.includes("attachments")) f = { ...f, attachments: null, body: f.plain };
  }
  const skip = (e) => ["tool_error", "bad_request", "not_in_manifest", "server_not_found"].includes(e?.code);
  for (const t of ["send_message", "send_email"]) {
    if (!has(t)) continue;
    try {
      await gmail.gm.callTool("Gmail", t, await gmailArgs(t, f));
      return "sent";
    } catch (e) {
      if (!skip(e)) throw e;
      if (f.attachments && e?.code !== "not_in_manifest") {
        f = { ...f, attachments: null, body: f.plain };
        try {
          await gmail.gm.callTool("Gmail", t, await gmailArgs(t, f));
          return "sent";
        } catch (e2) {
          if (!skip(e2)) throw e2;
        }
      }
    }
  }
  const r = mailPayload(await gmail.gm.callTool("Gmail", "create_draft", await gmailArgs("create_draft", f)));
  const draftId = r.id || r.draftId || r.draft?.id || "";
  if (draftId && has("send_draft")) {
    try {
      await gmail.gm.callTool("Gmail", "send_draft", await gmailArgs("send_draft", { draftId }));
      return "sent";
    } catch (e) {
      if (!skip(e)) throw e;
    }
  }
  return "draft";
}

const MIME = {
  pdf: "application/pdf",
  md: "text/markdown",
  csv: "text/csv",
  ipynb: "application/x-ipynb+json",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const b64 = (b) =>
  new Promise((ok, no) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(",")[1] || "");
    fr.onerror = () => no(fr.error);
    fr.readAsDataURL(b);
  });

/** 메일에 붙일 파일. 모두 합쳐 12MB가 넘으면 붙이지 않는다(null). */
async function attach(files) {
  if (!files.length || files.reduce((n, x) => n + x.blob.size, 0) >= 12e6) return null;
  return Promise.all(
    files.map(async (x) => ({
      filename: x.filename,
      mimeType: MIME[x.filename.split(".").pop().toLowerCase()] || "text/plain",
      content: await b64(x.blob),
    })),
  );
}

const withText = (body, files) =>
  files.length
    ? `${body}\n\n■ 파일 내용 (첨부할 수 없어서 본문에 넣었어)\n${files
        .map((x) => `「${x.filename}」\n${x.text.slice(0, 60000) || "(본문으로 옮길 수 없는 파일)"}`)
        .join("\n\n---\n\n")
        .slice(0, 120000)}`
    : body;

/** 클로드 코드에게 보내는 메일. 필요한 파일이 있으면 붙인다. */
async function mailClaude({ subject, body }, files) {
  const attachments = await attach(files),
    plain = withText(body, files);
  const status = await museMail({
    to: CENTER.museTo,
    subject,
    body: attachments ? body : plain,
    ...(attachments ? { attachments, plain } : {}),
  });
  return { status, files: files.map((x) => x.filename) };
}

// 부탁에 붙일 파일: Crew가 만든 것과 우기가 이 일에 붙인 원본
async function requestFiles(q, m, given) {
  if (given) return given;
  return [...(await capFiles(q.made || kyoMade(q, m)).catch(() => [])), ...(q.originals || [])];
}

export async function museAsk(reqs, m, opts = {}) {
  const base = opts,
    sent = [];
  // 기본은 크요롱(뮤즈), 우기가 클로드를 콕 집은 일만 클로드 코드에게 부탁한다(우기 지시 2026-12-27)
  const toClaude = reqs.filter((q) => forClaude(q, m, opts));
  reqs = reqs.filter((q) => !toClaude.includes(q));
  for (const q of toClaude) {
    if (claudeHas(q.task)) {
      sent.push("sent");
      continue;
    }
    scene.say("manager", "클로드에게 보낼 요구사항 쓰는 중", null);
    const files = await requestFiles(q, m, opts.files);
    const task = await claudeTask(q, m, files);
    sent.push(askClaude({ ...q, ask: q.task, task }, m, (mail) => mailClaude(mail, files)));
    if (!inbox.walking) {
      scene.claudeIn("부탁 받았어! 다녀올게");
      setTimeout(() => {
        if (inbox.walking !== "claude" && !claudeMailWaiting()) scene.claudeOut("금방 올게!");
      }, 3200);
    }
  }
  for (const q of reqs) {
    const files = await requestFiles(q, m, base.files);
    const attachments = await attach(files);
    opts = { ...base, urgent: !!(base.urgent || q.urgent || m?.urgent) };
    const id = "nr-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const crewName = CREW[q.crew]?.name || "Nova";
    const subject = `${TO_MUSE} ${q.name}`;
    // 우기 지시(2026-12-24): 제목은 작업 이름만, 본문은 담당 Crew 한 줄만 쓴다. 지시 문장은 넣지 않는다. 우기가 직접 쓴 부탁(own)만 쓴 글 그대로 보낸다.
    const body = q.own ? String(q.task) : `${crewName} 담당이야.`;
    const names = files.map((x) => x.filename).join(", ");
    const full = withText(body, files);
    const doc = {
      name: q.name,
      crew: q.crew,
      task: q.task,
      format: q.format,
      ...(names ? { files: names.slice(0, 400) } : {}),
      ...(q.filename ? { filename: q.filename } : {}),
      ...(q.paper ? { paper: q.paper } : {}),
      ...(base.caps ? { caps: base.caps } : {}),
      ...(base.sos ? { sos: base.sos } : {}),
      subject,
      to: CENTER.museTo,
      status: "sending",
      at: nowIso(),
      missionId: m?.id || "",
      ...(opts.urgent ? { urgent: true, error: String(opts.error || "").slice(0, 200) } : {}),
    };
    store.museReq.set(id, { ...doc, id });
    saveKyoRequest(id, doc);
    notify();
    if (!inbox.walking) {
      scene.kyoIn("부탁 받았어! 다녀올게");
      setTimeout(() => {
        if (inbox.walking !== "muse") scene.kyoOut("금방 올게!");
      }, 3200);
    }
    let status = "failed",
      err = "";
    const mail = {
      to: CENTER.museTo,
      subject,
      body: attachments ? body : full,
      ...(attachments ? { attachments, plain: full } : {}),
    };
    try {
      status = await museMail(mail);
    } catch (e) {
      err = String(e?.message || e?.code || e).slice(0, 200);
    }
    Object.assign(store.museReq.get(id), { status, err });
    saveKyoRequest(id, { ...doc, status, err });
    notify();
    postMessage({
      agent: "manager",
      role: "agent",
      text:
        status === "sent"
          ? `[${opts.urgent ? "📞 크요롱 긴급 호출" : "크요롱에게 요청"}] "${subject}" 메일을 ${CENTER.museTo}로 보냈어요. 담당: ${crewName} · 결과 형식: ${q.format}.${names ? ` 함께 보낸 파일: ${names}.${base.missed ? ` 빠진 결과물: ${base.missed}.` : ""}` : ""} 결과가 [Muse] 메일로 오면 ${crewName}에게 전달할게요.`
          : status === "draft"
            ? `[크요롱에게 요청] Gmail 연결이 바로 보내기를 지원하지 않아서 "${subject}" 메일을 Gmail 임시보관함에 초안으로 만들었어요. Gmail에서 보내기만 눌러 주세요.`
            : `[크요롱에게 요청] "${subject}" 메일을 보내지 못했어요 (${err}).`,
    });
    sent.push(status);
  }
  return sent;
}

// 우기가 Nova 채팅에서 크요롱을 고르고 쓴 부탁 → Nova가 그대로 작업 요청을 보낸다. to: "muse"(초록 크요롱) · "claude"(주황 크요롱)
export function kyoRequest(text, material, files, to, originals = []) {
  const who = to === "claude" ? "클로드" : "크요롱";
  const one = String(text).replace(/\s+/g, " ").trim();
  const name = (one.length > 30 ? one.slice(0, 30) + "…" : one) || "우기의 부탁";
  postMessage({ agent: "manager", role: "user", text: `🦖 ${who}에게 부탁: ${text}`, ...(files.length ? { files } : {}) });
  scene.say("manager", `${who}에게 메일 보내는 중`, "ok");
  const task = (material ? `${text}\n\n[함께 보낸 자료]\n${material}` : text).slice(0, 4000);
  museAsk(
    [
      {
        name,
        crew: "manager",
        own: true,
        ...(to === "claude" ? { to } : {}),
        task,
        format: "메일 본문으로 정리 (파일이 필요하면 첨부)",
      },
    ],
    {
      goal: text,
      id: "",
    },
    originals.length ? { files: originals } : {},
  ).catch((e) =>
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[${who}에게 요청] 메일을 보내지 못했어요 (${String(e?.message || e).slice(0, 120)}).`,
    }),
  );
}

// Crew → Nova → 크요롱: Crew가 못 하는 일을 Nova에게 말하면 Nova가 크요롱에게 메일을 보낸다.
// 우기 지시(2026-12-23): 크요롱의 답장 → Crew → 크요롱 메일 → 답장…으로 끝없이 도는 일을 막는다.
export const museBorn = (m) => !!m?.sos || /^\s*(\[대기\]\s*)?\[(Muse 전달|크요롱 확인 반영)\]/.test(String(m?.goal || ""));
export const KYO_HOUR = 3; // Crew 한 명이 스스로 한 시간에 부탁할 수 있는 횟수
export const KYO_SELF = "※ Nova 확인: 센터 안에서 할 수 있는 일이라 크요롱에게는 보내지 않았어요.";
export const KYO_HELD =
  "※ 같은 일이 되풀이되지 않게 크요롱에게 다시 메일을 보내지 않았어요. 더 부탁할 일이 있으면 우기가 말해 주세요.";
export const kyoRecent = (a) =>
  Math.max(
    sentMails.filter((x) => x.a === a && x.t > Date.now() - 36e5).length,
    [...store.museReq.values()].filter((q) => q.crew === a && q.by !== "claude" && Date.parse(q.at) > Date.now() - 36e5).length,
  );
export const sentMails = []; // 메일은 조금 뒤에 나가므로 부탁한 순간에 센다

// 우기 지시(2026-12-24): Nova와 Crew가 할 수 있는 일은 크요롱에게 보내지 않는다. 우기가 크요롱을 말했거나, 센터가 만들 수 없는 파일이거나,
// 이미지·영상·인터넷 자료처럼 센터에서 할 수 없는 일, 두 번 반려·만들기 실패로 넘어온 일(must)만 보낸다.
export const KYO_ASK = /크요롱|뮤즈|muse|meeting\s*station/i;
const KYO_CANT =
  /이미지|그림|사진|일러스트|로고|포스터|표지|영상|유튜브|음악|음성|녹음|인터넷|웹|사이트|홈페이지|링크|url|검색|크롤링|최신|실시간|실제\s*(데이터|자료|통계|수치)|공공\s*데이터|통계청|kosis|수집|다운로드|(논문|자료|데이터|통계|강좌|공고)\S*\s*(찾|조사|구해)|설문|로그인|예약|신청|접수/i;
export function kyoOnly(q, m) {
  const ext = (String(q.file_name || q.filename || "").match(/\.([a-z0-9]{2,5})$/i) || [])[1]?.toLowerCase();
  return !!(
    q.must ||
    KYO_ASK.test(String(m?.goal || "")) ||
    CC_ASK.test(String(m?.goal || "")) ||
    MAC_WORK.test(`${q.name} ${q.task}`) ||
    String(m?.material || "").includes(PICTURE_MARK) || // 읽지 못한 그림 파일은 크요롱이 봐야 한다
    (ext && !OUR_EXTS.includes(ext)) ||
    KYO_CANT.test(`${q.name} ${q.task} ${q.format || ""}`)
  );
}

export function crewMuse(run, task, arr) {
  const lately = kyoRecent(task.agent);
  if (Array.isArray(arr) && arr.length && (museBorn(run.m) || (task.agent !== "manager" && lately >= KYO_HOUR))) {
    if (!task.kyoHeld) {
      task.kyoHeld = true;
      task.steps.push({ t: nowIso(), text: "되풀이를 막으려고 크요롱에게 다시 부탁하지 않음" });
      sync(run);
    }
    return 0;
  }
  if (Array.isArray(arr) && arr.length && task.agent !== "manager" && !task.selfTry) {
    const need = arr.filter((q) => q && kyoOnly(q, run.m));
    if (need.length < arr.length) {
      task.kyoSelf = true;
      task.steps.push({ t: nowIso(), text: "센터 안에서 할 수 있는 일이라 크요롱에게 부탁하지 않고 직접 하기" });
      sync(run);
    }
    arr = need;
    if (!arr.length) return 0;
  }
  // 반려된 일을 Crew가 못 고친다고 하면, 짧은 부탁 대신 우기 요청·첨부파일·결과물을 한 번에 보낸다(reviewLoop)
  if (Array.isArray(arr) && arr.length && rejectNotes.has(task) && !partsOf(task).length) {
    task.askKyo = true;
    task.museAsked = true;
    return arr.length;
  }
  // 만든 결과물의 확인은 Nova 결재 뒤에 파일을 붙여 보낸다
  if (Array.isArray(arr) && task.agent !== "manager" && partsOf(task).length) {
    const chk = arr.filter(
      (q) =>
        q &&
        /확인|검토|점검|검수|스타일|피드백|렌더링/.test(String(q.name || "")) &&
        !/\[반려된 결과물/.test(String(q.task || "")),
    );
    if (chk.length && kyoLater(run, task, chk[0])) {
      arr = arr.filter((q) => !chk.includes(q));
      if (!arr.length) return chk.length;
    }
  }
  run.museSeen = run.museSeen || new Set();
  const all = museReqList((Array.isArray(arr) ? arr : []).map((x) => ({ ...x, crew: task.agent }))),
    reqs = all.filter((q) => !run.museSeen.has(q.name) && run.museSeen.add(q.name));
  if (run.m.novaOrder || run.m.after?.length) {
    // 결재 뒤 Nova가 보낼 일을 Crew가 또 부탁하면 메일이 두 번 가므로 뺀다
    const dup = (q) => /확인|검토|점검|피드백|전달|보내/.test(q.name) && !/\[반려된 결과물/.test(q.task);
    for (let i = reqs.length - 1; i >= 0; i--)
      if (dup(reqs[i])) {
        all.splice(all.indexOf(reqs[i]), 1);
        reqs.splice(i, 1);
      }
  }
  if (all.length) task.museAsked = true;
  if (!reqs.length) return all.length; // 이번 임무에서 이미 보낸 요청
  reqs.forEach(() => sentMails.push({ a: task.agent, t: Date.now() }));
  const hold = heldMails.get(task); // 아직 만드는 중이면, 다 만든 뒤 파일을 붙여 보낸다
  if (hold) hold.push(...reqs);
  else crewMail(run, task, reqs);
  return reqs.length;
}
export const heldMails = new WeakMap();

export function kyoFlush(run, task) {
  let reqs = heldMails.get(task) || [];
  heldMails.delete(task);
  if (task.agent !== "manager" && partsOf(task).length && !run.ctl.signal.aborted && task.status === "done") {
    const chk = reqs.filter((q) => /확인|검토|점검|검수|스타일|피드백|렌더링/.test(q.name));
    if (chk.length && kyoLater(run, task, chk[0])) reqs = reqs.filter((q) => !chk.includes(q));
  }
  if (reqs.length) crewMail(run, task, reqs);
}

function crewMail(run, task, reqs) {
  reqs.forEach((q) => {
    q.made = kyoMade(q, run.m, task);
    q.originals = originalFilesFor(run).files;
  });
  const made = partsOf(task)
    .map((p) => `「${p.title}」\n${String(p.content).slice(0, 6000)}`)
    .join("\n---\n")
    .slice(0, 8000);
  if (made)
    reqs.forEach((q) => {
      if (/확인|검토|점검|스타일|피드백/.test(`${q.name} ${q.task}`) && !/\[반려된 결과물/.test(q.task))
        q.task += `\n\n[확인할 결과물 앞부분]\n${made}`;
    });
  const who = CREW[task.agent]?.name || task.agent;
  if (task.agent !== "manager") {
    const cc = reqs.filter((q) => forClaude(q, run.m)).length;
    const to = !cc ? "크요롱" : cc === reqs.length ? "클로드 코드" : "크요롱과 클로드 코드";
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[${who} → Nova] 센터 안에서 못 하는 작업이라 ${to}에게 부탁해 달래요: ${reqs.map((q) => q.name).join(", ")}. ${cc ? `${to}에게 요청할게요` : "크요롱에게 메일로 요청할게요"}.`,
    });
    scene.visitNova(task.agent, `Nova, 이건 ${to}에게 부탁해 줘!`, `알겠어, ${who}! ${to}에게 요청할게`, () =>
      museAsk(reqs, run.m),
    );
  } else museAsk(reqs, run.m);
}
export const museOpenReqs = () =>
  [...store.museReq.values()]
    .filter((r) => r.status === "sent" || r.status === "draft")
    .sort((a, b) => String(a.at).localeCompare(String(b.at)))
    .slice(-10);

// 크요롱이 첨부해 보낸 파일 → StarCapsule (우기가 정한 파일 이름 그대로). 텍스트 파일은 내용 그대로, 그 밖의 파일은 원본 그대로 저장한다.
export const KYO_DOC_RE = /\.(pdf|docx|xlsx|pptx)$/i;

// 이 답장이 어느 요청의 답인지: 요청 번호 → 제목 → "제목 (수정본)"처럼 뒤에 말이 붙은 제목
export function museReqOf(m) {
  const at = Date.parse(m.receivedAt || m.date),
    l = [...store.museReq.entries()]
      .map(([id, q]) => ({ ...q, id }))
      .filter((q) => Date.parse(q.at) <= at + 60e3)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const n = resName(m) || "";
  return (
    l.find((q) => String(m.body || "").includes(q.id)) ||
    l.find((q) => n && n === q.name) ||
    l.find((q) => n && q.name && n.startsWith(q.name)) ||
    l.find((q) => q.files && q.nova?.mail === m.id && q.nova.state === "done") ||
    kyoLoose(m)
  );
}

// 맞는 요청이 없는 "작업 결과" 메일(크요롱이 스스로 다시 만들어 보낸 파일): 메일에 적힌 담당 Crew의 결과물로 본다
function kyoLoose(m) {
  const name = resName(m),
    at = Date.parse(m.receivedAt || m.date);
  if (!name || !(at >= Date.parse("2026-12-23T03:00:00Z")) || !(m.files || []).some((f) => KYO_DOC_RE.test(f.name))) return null;
  const t = `${name}\n${m.body || ""}`,
    near = (t.match(/담당[^\n]{0,40}/g) || []).join(" "),
    who = (x) => SUBJECT_CREW.find((a) => x.includes(a.name));
  return {
    id: "mail-" + m.id,
    name,
    crew: (who(near) || who(t))?.id || "manager",
    at: m.receivedAt || m.date,
    task: name,
    files: "크요롱이 보낸 완성 파일",
    loose: true,
  };
}

// 확인·수정을 부탁한 요청에 완성 파일이 첨부돼 왔으면 그 일은 끝난 것이다.
export const kyoFinal = (m, q) =>
  !!q &&
  (m.files || []).some((f) => KYO_DOC_RE.test(f.name)) &&
  (!!q.sos || !!q.files || /확인|검토|점검|스타일|수정|렌더링|피드백/.test(q.name));

// 우기 지시(2026-12-23): 크요롱에게 부탁한 작업의 목록과 상태. 실제 메일 기록에서만 만든다(Claude 사용량 없음).
// "진행 중"은 메일을 보냈고 답장을 기다리는 상태다. 크요롱이 읽었는지는 알 수 없어서 읽었다고 쓰지 않는다.
export const requestView = { open: new Set(), sig: "" };
const resName = (m) => {
  const t = String(m.subject || "").trim();
  return (
    (t.match(/작업\s*결과\s*[:：]\s*(.+)$/) || [])[1]?.trim() || ([...store.museReq.values()].some((q) => q.name === t) ? t : "")
  );
};
export const mailFits = (m, q) =>
  Date.parse(m.receivedAt || m.date) >= Date.parse(q.at) - 60e3 &&
  (String(m.body || "").includes(q.id) || (!!resName(m) && resName(m) === q.name));
const replyOf = (q) =>
  (q.nova?.mail && store.muse.get(q.nova.mail)) ||
  museList()
    .filter(
      (m) =>
        m.status !== "ignored" &&
        Date.parse(m.receivedAt || m.date) >= Date.parse(q.at) - 60e3 &&
        (String(m.body || "").includes(q.id) || (resName(m) && resName(m) === q.name)),
    )
    .at(-1) ||
  null;

/** Meeting Station의 요청 목록: 크요롱에게 메일로 부탁한 일과 클로드 코드 요청함 */
export function kyoReqs() {
  const out = claudeRequests();
  store.museReq.forEach((q, id) => {
    if (q.by === "claude") return;
    const mail = replyOf({ ...q, id }),
      st =
        q.status === "done"
          ? "done"
          : q.status === "sent"
            ? mail?.status === "new"
              ? "got"
              : mail?.status === "read" && !mail.failed && !mail.judged && !q.nova
                ? "got"
                : "wait"
            : q.status;
    out.push({
      id,
      src: "req",
      name: q.name,
      crew: q.crew,
      at: q.at,
      doneAt: q.doneAt || (st === "done" ? mail?.readAt || "" : ""),
      st,
      task: q.task,
      format: q.format,
      files: q.files || "",
      err: q.err || "",
      urgent: q.urgent,
      mail,
      mine: q.doneBy === "user",
      nova: q.nova || null,
    });
  });
  const seen = new Set();
  store.grades.forEach((g, id) => {
    if (g.type !== "req") return;
    const k = `${g.subject}|${String(g.at).slice(0, 16)}`;
    if (seen.has(k)) return;
    seen.add(k);
    const all = [...store.grades.values()].filter((x) => x.type === "req" && `${x.subject}|${String(x.at).slice(0, 16)}` === k),
      done = all.every((x) => x.doneAt || x.status === "done");
    out.push({
      id,
      src: "grade",
      name: plainSubject(g.subject || "성적 분석"),
      crew: "manager",
      at: g.at,
      doneAt: done
        ? all
            .map((x) => x.doneAt || "")
            .sort()
            .at(-1)
        : "",
      st: done ? "done" : g.status === "sent" ? "wait" : g.status,
      task: "성적 자료를 보내고 분석을 부탁했어요. 답이 오면 Mission Control에 올라가요.",
      format: "",
      files: "",
      err: g.err || "",
      urgent: g.urgent,
      mail: null,
    });
  });
  const rank = (x) => (["done", "again", "cancelled"].includes(x.st) ? 1 : 0);
  return out
    .filter((x) => Date.parse(x.at))
    .sort((x, y) => rank(x) - rank(y) || String(y.doneAt || y.at).localeCompare(String(x.doneAt || x.at)));
}
export const REQUEST_STATUS = {
  sending: ["running", "보내는 중"],
  wait: ["running", "진행 중"],
  got: ["running", "답장 확인 중"],
  done: ["done", "완료"],
  again: ["", "다시 부탁함"],
  draft: ["error", "보내기 전"],
  failed: ["error", "보내기 실패"],
  ccwait: ["", "대기 중"],
  ccdoing: ["running", "진행 중"],
  ccfail: ["error", "못 함"],
  ccask: ["error", "우기 확인 필요"],
  cancelled: ["", "취소함"],
};
const krTime = (t) => {
  const d = new Date(t);
  return isNaN(d)
    ? ""
    : `${ymd(d) === ymd(new Date()) ? "오늘" : `${d.getMonth() + 1}/${d.getDate()}`} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const krSpan = (ms) => {
  const n = Math.max(0, Math.floor(ms / 60000));
  return n < 1
    ? "1분 미만"
    : n < 60
      ? `${n}분`
      : n < 1440
        ? `${Math.floor(n / 60)}시간${n % 60 ? ` ${n % 60}분` : ""}`
        : `${Math.floor(n / 1440)}일`;
};

function claudeLine(x) {
  const head = `클로드 코드 · 담당 ${CREW[x.crew]?.name || "Nova"} · ${krTime(x.at)} 부탁`;
  if (x.st === "ccwait") return `${head} · 가져가기를 기다린 지 ${krSpan(Date.now() - Date.parse(x.at))}`;
  if (x.st === "ccdoing") return `${head} · ${x.startedAt ? `${krTime(x.startedAt)} 시작` : "일하는 중"}`;
  return x.doneAt ? `${head} → ${krTime(x.doneAt)}` : head;
}

export function krLine(x) {
  if (x.who === "claude") return claudeLine(x);
  const who = `크요롱 · 담당 ${CREW[x.crew]?.name || "Nova"}`,
    sent = krTime(x.at);
  if (x.st === "done")
    return `${who} · ${sent} 보냄 → ${x.doneAt ? `${krTime(x.doneAt)} ${x.mine ? "직접 완료로 표시" : `완료 (${krSpan(Date.parse(x.doneAt) - Date.parse(x.at))} 걸림)`}` : "완료"}`;
  if (x.st === "wait")
    return `${who} · ${sent} 보냄 · ${x.nova ? `${krTime(x.nova.at)} 답장 확인, 아직 진행 중` : `답장 기다린 지 ${krSpan(Date.now() - Date.parse(x.at))}`}`;
  if (x.st === "got")
    return `${who} · ${sent} 보냄 · 답장이 와서 ${offDuty() ? "Nova가 출근하면 읽어요" : "Nova가 읽는 중이에요"}`;
  if (x.st === "draft") return `${who} · ${sent} · Gmail 임시보관함에 있어요. Gmail에서 보내기를 눌러 주세요`;
  if (x.st === "failed") return `${who} · ${sent} · 메일을 보내지 못했어요${x.err ? ` (${x.err})` : ""}`;
  return `${who} · ${sent}`;
}
export const kyoWaitN = () => {
  let n = 0;
  store.museReq.forEach((q) => {
    if (q.status === "sent" && q.by !== "claude") n++;
  });
  const k = new Set();
  store.grades.forEach((g) => {
    if (g.type === "req" && g.status === "sent" && !g.doneAt) k.add(`${g.subject}|${String(g.at).slice(0, 16)}`);
  });
  return n + k.size + claudeWaiting().length + claudeDoing().length;
};
