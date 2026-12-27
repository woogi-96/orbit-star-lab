import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { copyText } from "../../../platform/clipboard.js";
import { runtime } from "../../../platform/runtime.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { saveClaudeRequest } from "../repository.js";
import { KYO_DOC_RE } from "./requests.js";
import { TO_CLAUDE, claudeMailName } from "./subjects.js";

// 우기 지시(2026-12-27): Meeting Station 하나에 크요롱과 클로드 코드(맥에서 일하는 Claude)가 함께 온다. 둘은 서로 대신 답하지 않는다.
// Nova가 요청함(arcana/ccreq)에 부탁을 넣으면, 맥의 Claude Code가 가져가 status와 reply를 적는다. 페이지는 결과를 읽기만 한다.
// 부탁할 때 [Nova_Claude] 메일도 우기의 Gmail로 보낸다. 메일이 안 가도 부탁은 요청함에 남는다.
// status: waiting(대기) → doing(진행) → done(완료) · failed(못 함) · ask(우기 확인 필요) · cancelled(우기가 취소)
// 우기 지시(2026-12-27): 기본 부탁은 뮤즈(크요롱)에게 한다. 우기가 "클로드 요청", "클로드에게"처럼 클로드를 콕 집어 쓴 일만 클로드에게 간다.
// "클로드에 대한 논문"처럼 이야깃거리로만 나온 말은 부탁이 아니다.
export const CC_ASK =
  /(?:클로드|claude)(?:\s*(?:코드|code))?\s*(?:에게|한테|께|에다|보고|야(?=[\s,!])|[가는도랑](?=[\s,])|로(?=[\s,])|에(?!\s*(?:대|관))(?=[\s,])|[:：,\])]|요청|부탁|작업)/i;
const KYO_NAMED = /크요롱|뮤즈|muse/i;
export const MAC_WORK = /맥북|(내|우기)\s*맥|바탕\s*화면|(다운로드|문서)\s*폴더|폴더\s*(정리|만들)|깃허브|github/i;

/** 클로드 코드가 맡을 일인가. 둘 다 말했으면 Nova가 "to"로 나눈 대로 간다. */
export function forClaude(q, m, opts = {}) {
  const goal = [m?.goal, m?.before].filter(Boolean).join("\n");
  if (q.own) return q.to === "claude"; // 우기가 Nova 채팅에서 고른 크요롱(초록 뮤즈, 주황 클로드)에게 그대로 간다
  if (opts.sos || opts.caps || !CC_ASK.test(goal)) return false;
  // 붙일 파일이 정해진 일은 결재 뒤에 클로드에게 보내기로 한 것만(afterList)
  return KYO_NAMED.test(goal) || opts.files?.length ? q.to === "claude" : true;
}

const list = () => [...store.ccreq.entries()].map(([id, q]) => ({ ...q, id }));
export const claudeWaiting = () => list().filter((q) => q.status === "waiting");
export const claudeDoing = () => list().filter((q) => q.status === "doing");

export function saveClaude(id, change) {
  const next = { ...store.ccreq.get(id), ...change };
  delete next.id;
  store.ccreq.set(id, { ...next, id });
  saveClaudeRequest(id, next);
  notify();
}

// 우기 지시(2026-12-27): 클로드 메일 본문에는 담당 Crew, 할 일, 결과 형식, 요청 번호를 쓴다(크요롱 메일은 한 줄 그대로).
const askBody = (id, q, crew) =>
  `담당 Crew: ${crew}\n할 일: ${q.task}\n결과 형식: ${q.format || "마크다운 정리"}\n요청 번호: ${id}`;

/** 같은 부탁이 아직 남아 있나. ask = 요구사항을 붙이기 전의 부탁 */
export const claudeHas = (ask) => [...claudeWaiting(), ...claudeDoing()].some((x) => (x.ask || x.task) === ask);

export function askClaude(q, m, sendMail) {
  if (claudeHas(q.ask || q.task)) return "sent";
  const id = "cc-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const crew = CREW[q.crew]?.name || "Nova",
    name = q.name.replace(/^작업\s*결과\s*[:：]\s*/, ""), // 답장 제목과 헷갈리지 않게
    subject = `${TO_CLAUDE} ${name}`;
  saveClaude(id, {
    name,
    crew: q.crew,
    task: q.task,
    ...(q.ask && q.ask !== q.task ? { ask: q.ask } : {}),
    format: q.format || "",
    status: "waiting",
    at: nowIso(),
    missionId: m?.id || "",
    subject,
    ...(q.urgent ? { urgent: true } : {}),
  });
  tellAsked(id, crew, () => sendMail({ subject, body: askBody(id, q, crew) }));
  return "sent";
}

const MAILED = {
  sent: (s) => `"${s}" 메일을 보내고 요청함에도 넣었어요.`,
  draft: (s) => `요청함에 넣었어요. "${s}" 메일은 Gmail 임시보관함에 초안으로 있어요.`,
  failed: (s) => `요청함에 넣었어요. "${s}" 메일은 보내지 못했지만, 클로드 코드는 요청함을 보고 일할 수 있어요.`,
};

// 메일을 보내 보고, 실제로 된 대로 우기에게 알린다.
async function tellAsked(id, crew, sendMail) {
  let mail = "failed",
    files = [];
  try {
    ({ status: mail, files } = await sendMail());
  } catch {}
  saveClaude(id, { mail, ...(files.length ? { files } : {}) });
  const { subject } = store.ccreq.get(id);
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[클로드 코드에게 요청] ${MAILED[mail](subject)} 담당: ${crew}.${files.length ? ` 함께 보낸 파일: ${files.join(", ")}.` : ""} 클로드 코드는 근무 시간에 1시간마다 확인해서, 답이 오기까지 1~2시간 걸릴 수 있어요. 급하면 Meeting Station에서 "클로드 코드 바로 부르기"를 눌러 주세요.`,
  });
}

export const cancelClaude = (id) => {
  if (store.ccreq.get(id)?.status === "waiting") saveClaude(id, { status: "cancelled", doneAt: nowIso() });
};

const TOLD = {
  done: (q) =>
    `${q.fromMail ? `[클로드 메일] 클로드가 「${q.name}」 메일을 보냈어요.` : `[클로드 코드 결과] 「${q.name}」 일을 끝냈어요.`}\n\n${q.reply || "(적은 결과가 없어요)"}${q.mailFiles ? `\n\n첨부 파일(Gmail 전체보관함의 메일에 있어요): ${q.mailFiles.join(", ")}` : ""}`,
  failed: (q) => `[클로드 코드 결과] 「${q.name}」 일을 하지 못했어요. ${q.reply || ""}`,
  ask: (q) =>
    `[클로드 코드 확인 요청] 「${q.name}」 일은 우기의 허락이 필요해요. ${q.reply || ""}\nClaude Code 채팅에서 답해 주세요.`,
};

// 우기 지시(2026-12-27): Nova는 [Muse] 메일은 뮤즈가, [Nova_Claude] 작업 결과 메일은 클로드가 보낸 것으로 구분해 읽고 각각 고맙다고 말한다.
export const claudeMailKnown = (mailId) => list().some((q) => q.mailId === mailId);

/** 클로드의 답장 메일 한 통을 그 부탁에 적는다. 요청함에 결과가 없으면 메일 글이 결과가 된다(Claude 사용량 없음). */
export function takeClaudeMail({ mailId, subject, date, body, files }) {
  if (claudeMailKnown(mailId)) return; // 센터를 두 탭에 열어 두면 같은 메일을 둘 다 읽는다. 답은 한 번만 적는다
  const name = claudeMailName(subject),
    read = {
      mailId,
      mailAt: date,
      mailReadAt: nowIso(),
      ...(files.length ? { mailFiles: files } : {}),
      ...(files.some((f) => KYO_DOC_RE.test(f)) ? { filesUp: "wait" } : {}),
    },
    reply = String(body || "").trim();
  const asked = list()
    .filter(
      (q) =>
        !q.mailId &&
        !q.fromMail &&
        (reply.includes(q.id) || q.name.trim() === name) &&
        Date.parse(q.at) <= Date.parse(date) + 60e3,
    )
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  if (asked) {
    const open = asked.status === "waiting" || asked.status === "doing";
    saveClaude(asked.id, { ...read, ...(open ? { status: "done", doneAt: date, reply } : {}) });
  } else {
    saveClaude(`cm-${mailId}`, {
      ...read,
      name: name || "클로드 메일",
      crew: "manager",
      task: "",
      status: "done",
      fromMail: true,
      at: date,
      doneAt: date,
      reply,
    });
  }
}

/** 클로드 코드가 결과를 적었으면 Nova가 우기에게 한 번만 알린다(Claude 사용량 없음). */
export function claudeTick() {
  if (!store.base || offDuty()) return;
  list().forEach((q) => {
    if (!TOLD[q.status] || q.told === q.status) return;
    saveClaude(q.id, { told: q.status, toldAt: nowIso() });
    scene.say("manager", "클로드야 고마워!", "ok");
    // 탭이 둘 열려 있어도 같은 글이 되게 id를 정해 둔다
    postMessage({ id: `told-${q.id}-${q.status}`, agent: "manager", role: "agent", text: TOLD[q.status](q).slice(0, 6000) });
    setHandUp("manager", true);
  });
}

// 바로 부르기: 댓글로 Claude를 깨운다. 센터가 공개 페이지라 댓글에는 부탁 내용을 적지 않는다.
// 페이지는 우기가 누를 때만 Claude를 부를 수 있다. 부를 수 없는 화면이면 글을 복사해 준다.
export const CLAUDE_CALL = "센터 요청함에 새 부탁이 있어. 지금 확인하고 처리해 줘.";
export const claudeCall = { note: "", busy: false, timer: 0 };

function callNote(note) {
  claudeCall.busy = false;
  claudeCall.note = note;
  notify();
  clearTimeout(claudeCall.timer);
  claudeCall.timer = setTimeout(() => {
    claudeCall.note = "";
    notify();
  }, 12000);
}

export async function callClaude(button) {
  if (claudeCall.busy) return;
  claudeCall.busy = true;
  notify();
  try {
    const comments = runtime.comments;
    if (comments && (await comments.canSendToClaude()) === "available") {
      await comments.sendToClaude({ anchor: await comments.anchorFor(button), text: CLAUDE_CALL });
      claudeWaiting().forEach((q) => saveClaude(q.id, { calledAt: nowIso() }));
      callNote("불렀어요 ✓ 클로드 코드가 곧 요청함을 확인해요.");
      return;
    }
  } catch {} // 부르지 못했으면 아래에서 글을 복사해 준다
  const ok = await copyText(CLAUDE_CALL);
  callNote(
    ok
      ? "지금은 여기서 부를 수 없어서 글을 복사했어요. Claude Code 채팅에 붙여넣어 주세요."
      : "지금은 여기서 부를 수 없어요. 아래 글을 Claude Code 채팅에 적어 주세요.",
  );
}

/** Meeting Station 대화방에 넣을 말. 요청함에 실제로 적힌 것만 말한다. */
export function claudeTalk(add) {
  list().forEach((q) => {
    const name = `「${q.name}」`;
    add(`${q.id}:mail`, q.mailAt, "cc", `Nova, ${name} 메일 보냈어. 확인해 줘.`);
    add(`${q.id}:mailread`, q.mailReadAt, "nova", "클로드가 보낸 메일 왔다! 다 읽었어. 클로드야 고마워!");
    if (q.fromMail) return;
    add(
      `${q.id}:ask`,
      q.at,
      "nova",
      `클로드 코드! ${name} 부탁해. ${q.mail === "sent" ? "메일 보내고 요청함에도" : "요청함에"} 넣어 뒀어.`,
    );
    add(`${q.id}:call:${q.calledAt}`, q.calledAt, "nova", "클로드 코드, 급한 일이야! 지금 요청함 확인해 줘!");
    add(`${q.id}:start`, q.startedAt, "cc", `Nova, 확인했어. ${name} 지금 시작할게.`);
    if (q.status === "cancelled") add(`${q.id}:cancel`, q.doneAt, "sys", `${name} 부탁을 취소했어요.`);
    if (!TOLD[q.status]) return;
    const reply = String(q.reply || "").trim();
    const short = reply.length > 300 ? reply.slice(0, 300) + "…" : reply;
    const said = { done: `${name} 다 했어!`, failed: `${name} 일은 하지 못했어.`, ask: `${name} 일은 우기 허락이 필요해.` }[
      q.status
    ];
    add(`${q.id}:${q.status}`, q.doneAt, "cc", `${said}${short ? ` ${short}` : ""}`);
    if (q.told === q.status) add(`${q.id}:told:${q.status}`, q.toldAt, "nova", "클로드야 고마워! 우기에게 알렸어.");
  });
}

const BOARD_STATE = { waiting: "ccwait", doing: "ccdoing", done: "done", failed: "ccfail", ask: "ccask", cancelled: "cancelled" };

/** 요청 목록에 넣을 줄 */
export const claudeRequests = () =>
  list()
    .filter((q) => !q.fromMail)
    .map((q) => ({
      id: q.id,
      who: "claude",
      name: q.name,
      crew: q.crew,
      at: q.at,
      startedAt: q.startedAt || "",
      doneAt: q.doneAt || "",
      st: BOARD_STATE[q.status] || "ccwait",
      task: q.task,
      format: q.format,
      urgent: q.urgent,
      reply: String(q.reply || "").trim(),
    }));
