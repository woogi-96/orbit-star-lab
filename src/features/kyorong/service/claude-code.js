import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { mailboxReady } from "../../../platform/mailbox.js";
import { copyText } from "../../../platform/clipboard.js";
import { runtime } from "../../../platform/runtime.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { saveClaudeRequest } from "../repository.js";
import { boxFiles, cancelTask, dropFiles, dropTask, withText } from "./box.js";
import { duetBody } from "../prompts.js";
import { KYO_DOC_RE } from "./requests.js";
import { FOR_CLAUDE, claudeMailName } from "./subjects.js";

// 우기 지시(2026-12-27): Meeting Station 하나에 크요롱과 클로드 코드(맥에서 일하는 Claude)가 함께 온다. 둘은 서로 대신 답하지 않는다.
// Nova가 요청함(arcana/ccreq)에 부탁을 넣으면, 맥의 Claude Code가 가져가 status와 reply를 적는다. 페이지는 결과를 읽기만 한다.
// 우기 지시(2026-12-30): 메일은 보내지 않는다. 함께 보내는 파일은 우체통 서버에 올리고 받는 주소(links)와 결과 파일을 올릴 주소(uploadUrl)를 적어 둔다.
// 우기 지시(2027-01-01): 클로드는 클로드 듀엣(클라우드에서 일하는 Claude)과 잇고, Nova의 부탁은 뮤즈용과 듀엣용 두 가지로 따로 쓴다.
// 듀엣의 부탁은 우체통 서버에 넣고(by: "duet", status: "sent") 답은 duet.js가 꺼낸다. 맥의 파일처럼 클라우드에서 못 하는 일만 클로드 코드에게 남긴다.
// status: sent(듀엣에게 보냄) · waiting(대기) → doing(진행) → done(완료) · failed(못 함) · ask(우기 확인 필요) · cancelled(우기가 취소)
// 우기 지시(2026-12-27): 기본 부탁은 뮤즈(크요롱)에게 한다. 우기가 "클로드 요청", "클로드에게"처럼 클로드를 콕 집어 쓴 일만 클로드에게 간다.
// "클로드에 대한 논문"처럼 이야깃거리로만 나온 말은 부탁이 아니다.
export const CC_ASK =
  /(?:(?:클로드|claude)(?:\s*(?:코드|code|듀엣|duet))?|듀엣|duet)\s*(?:에게|한테|께|에다|보고|야(?=[\s,!])|[가는도랑](?=[\s,])|로(?=[\s,])|에(?!\s*(?:대|관))(?=[\s,])|[:：,\])]|요청|부탁|작업)/i;
const KYO_NAMED = /크요롱|뮤즈|muse/i;
export const MAC_WORK = /맥북|(내|우기)\s*맥(?!락)|바탕\s*화면|(다운로드|문서)\s*폴더|폴더\s*(정리|만들)|깃허브|github/i;

const CODE_NAMED = /(?:클로드|claude)\s*(?:코드|code)/i;

/** 클로드에게 가는 일 가운데 맥의 클로드 코드가 맡을 일인가. 우기가 클로드 코드라고 썼거나 맥의 파일을 다루는 일이다. */
export const forCode = (q, m) =>
  !mailboxReady() || CODE_NAMED.test(String(m?.goal || "")) || MAC_WORK.test(`${q.name} ${q.ask || q.task} ${m?.goal || ""}`);

/** 클로드가 맡을 일인가. 둘 다 말했으면 Nova가 "to"로 나눈 대로 간다. */
export function forClaude(q, m, opts = {}) {
  const goal = [m?.goal, m?.before].filter(Boolean).join("\n");
  if (q.own) return q.to === "claude"; // 우기가 Nova 채팅에서 고른 크요롱(초록 뮤즈, 주황 클로드)에게 그대로 간다
  if (opts.sos || opts.caps || !CC_ASK.test(goal)) return false;
  // 붙일 파일이 정해진 일은 결재 뒤에 클로드에게 보내기로 한 것만(afterList)
  return KYO_NAMED.test(goal) || opts.files?.length ? q.to === "claude" : true;
}

const list = () => [...store.ccreq.entries()].map(([id, q]) => ({ ...q, id }));
export const claudeWaiting = () => list().filter((q) => q.status === "waiting");
export const duetWaiting = () => list().filter((q) => q.status === "sent");
export const claudeDoing = () => list().filter((q) => q.status === "doing");

export function saveClaude(id, change) {
  const next = { ...store.ccreq.get(id), ...change };
  delete next.id;
  store.ccreq.set(id, { ...next, id });
  saveClaudeRequest(id, next);
  notify();
}

/** 같은 부탁이 아직 남아 있나. ask = 요구사항을 붙이기 전의 부탁 */
export const claudeHas = (ask) => [...claudeWaiting(), ...duetWaiting(), ...claudeDoing()].some((x) => (x.ask || x.task) === ask);

export async function askClaude(q, m, given = []) {
  if (claudeHas(q.ask || q.task)) return "sent";
  const id = "cc-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const crew = CREW[q.crew]?.name || "Nova",
    name = q.name.replace(/^작업\s*결과\s*[:：]\s*/, ""), // 답장 제목과 헷갈리지 않게
    subject = `${FOR_CLAUDE} ${name}`;
  // 파일을 다 올린 다음에 넣는다. 먼저 넣으면 클로드가 파일 없이 가져갈 수 있다.
  const { links, left } = await dropFiles(id, given);
  let duet = !forCode(q, m),
    late = "";
  if (duet)
    try {
      await dropTask({ id, title: subject, body: withText(duetBody(id, { ...q, name }, crew), left), crew });
    } catch {
      duet = false; // 우체통 서버에 못 넣은 부탁은 잃어버리지 않게 클로드 코드의 요청함에 둔다
      late = " 클로드 듀엣의 요청함에 넣지 못해서 클로드 코드에게 맡겼어요.";
    }
  const { uploadUrl } = duet ? {} : await boxFiles(id).catch(() => ({}));
  saveClaude(id, {
    name,
    crew: q.crew,
    task: withText(q.task, left),
    ...(q.ask || left.length ? { ask: q.ask || q.task } : {}),
    format: q.format || "",
    ...(duet ? { by: "duet", status: "sent" } : { status: "waiting" }),
    at: nowIso(),
    missionId: m?.id || "",
    subject,
    ...(links.length ? { files: links.map((x) => x.name), links } : {}),
    ...(uploadUrl ? { uploadUrl } : {}),
    ...(q.urgent ? { urgent: true } : {}),
  });
  const sentFiles = links.length ? ` 함께 보낸 파일: ${links.map((x) => x.name).join(", ")}.` : "",
    asText = left.length ? ` 파일 대신 글로 넣은 것: ${left.map((x) => x.filename).join(", ")}.` : "";
  const next = duet
    ? '클로드 듀엣의 답이 오면 알려 드릴게요. 지금 시작하게 하려면 Meeting Station에서 "듀엣에게 알리기"를 눌러 주세요.'
    : '클로드 코드가 요청함을 확인하면 가져가서 하고, 답이 오면 알려 드릴게요. 급하면 Meeting Station에서 "클로드 코드 바로 부르기"를 눌러 주세요.';
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[${claudeName({ by: duet && "duet" })}에게 요청] Meeting Station 요청함에 "${subject}" 부탁을 넣었어요. 담당: ${crew}.${sentFiles}${asText}${late} ${next}`,
  });
  return "sent";
}

export async function cancelClaude(id) {
  const { status, name } = store.ccreq.get(id) || {};
  if (status === "sent") {
    const gone = await cancelTask(id).catch(() => null);
    if (!gone) {
      const why = gone === false ? "클로드 듀엣이 이미 가져갔어요" : "요청함에 연결되지 않았어요";
      postMessage({ agent: "manager", role: "agent", text: `[부탁 취소] 「${name}」 부탁을 취소하지 못했어요. ${why}.` });
      return;
    }
  } else if (status !== "waiting") return;
  saveClaude(id, { status: "cancelled", doneAt: nowIso() });
}

export const claudeName = (q) => (q.by === "duet" ? "클로드 듀엣" : "클로드 코드");

const TOLD = {
  done: (q) =>
    `${q.fromMail ? `[클로드 메일] 클로드가 「${q.name}」 메일을 보냈어요.` : `[${claudeName(q)} 결과] 「${q.name}」 일을 끝냈어요.`}\n\n${q.reply || "(적은 결과가 없어요)"}${q.mailFiles ? `\n\n첨부 파일(Gmail 전체보관함의 메일에 있어요): ${q.mailFiles.join(", ")}` : ""}`,
  failed: (q) => `[${claudeName(q)} 결과] 「${q.name}」 일을 하지 못했어요. ${q.reply || ""}`,
  ask: (q) =>
    `[${claudeName(q)} 확인 요청] 「${q.name}」 일은 우기의 허락이 필요해요. ${q.reply || ""}\n${q.by === "duet" ? "Claude Duet" : "Claude Code"} 채팅에서 답해 주세요.`,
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
    saveClaude(q.id, {
      told: q.status,
      toldAt: nowIso(),
      ...(q.uploadUrl && !q.filesUp ? { filesUp: "wait" } : {}), // 답과 함께 올린 파일이 있으면 StarCapsule로
    });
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

export function callNote(note) {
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
    add(`${q.id}:ask`, q.at, "nova", `${claudeName(q)}! ${name} 부탁해. 요청함에 넣어 뒀어.`);
    add(`${q.id}:call:${q.calledAt}`, q.calledAt, "nova", "클로드야, 지금 요청함 확인해 줘!");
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

const BOARD_STATE = {
  sent: "ccwait",
  waiting: "ccwait",
  doing: "ccdoing",
  done: "done",
  failed: "ccfail",
  ask: "ccask",
  cancelled: "cancelled",
};

/** 요청 목록에 넣을 줄 */
export const claudeRequests = () =>
  list()
    .filter((q) => !q.fromMail)
    .map((q) => ({
      id: q.id,
      who: "claude",
      by: claudeName(q),
      name: q.name,
      crew: q.crew,
      at: q.at,
      startedAt: q.startedAt || "",
      doneAt: q.doneAt || "",
      st: BOARD_STATE[q.status] || "ccwait",
      task: q.task,
      format: q.format,
      files: (q.files || []).join(", "),
      urgent: q.urgent,
      reply: String(q.reply || "").trim(),
    }));
