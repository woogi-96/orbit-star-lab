import { notify } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { NAMES, conclusionPrompt, summaryPrompt, turnPrompt } from "../prompts.js";
import { addLine, createMeeting, hasJoined, isOpen, keep, openMeeting, room, tell } from "./meetings.js";
import { linksIn, readLinks, takeAttached } from "./material.js";
import { postMinutes } from "./minutes.js";
import { callMuse, closeRoom, linkTick, museHere, wakeLink } from "./muse.js";

// 뮤즈의 말에 노바나 클로드가 이어서 답하는 횟수. 우기가 말할 때마다 다시 채운다.
// AI끼리 끝없이 이야기해 Claude 사용량이 새지 않게 한다.
const REPLIES = 2;
const replies = { left: 0, next: "nova" };

let queue = Promise.resolve();
/** 한 번에 한 명씩 말하게 줄을 세운다. */
function inTurn(job) {
  room.queued++;
  notify();
  queue = queue
    .then(job)
    .catch((e) => console.warn("회의", e))
    .finally(() => {
      room.queued--;
      notify();
    });
  return queue;
}

/** AI가 자기 이름표를 붙이거나 남의 말까지 쓰면 뺀다. */
const tidy = (text) =>
  String(text || "")
    .replace(/^\s*\**(노바|클로드|Nova|Claude)\**\s*[:：]\**\s*/i, "")
    .split(/\n\s*\**(?:뮤즈|우기|노바|클로드)\**\s*[:：]/)[0]
    .trim();

const WHY = {
  not_granted: "Claude 사용을 허락해야 노바와 클로드가 말할 수 있어요.",
  rate_limited: "Claude 사용량이 잠시 찼어요. 조금 뒤에 다시 눌러 주세요.",
};

export async function ask(prompt, onText) {
  if (!runtime.sample) throw { say: "여기서는 노바와 클로드를 부를 수 없어요. Claude 안에서 다시 열어 주세요." };
  const got = await runtime.sample(prompt, { cache: false, onText: ({ text }) => !/^Thinking/.test(text) && onText(text) });
  const text = String(got.text || "").trim();
  if (!text) throw { code: "empty" };
  return text;
}

async function speak(m, who, isConclusion) {
  if (!isOpen(m)) return false;
  room.talking = who;
  room.partial = "";
  notify();
  try {
    const clean = isConclusion ? (t) => t : tidy;
    const text = await ask(isConclusion ? conclusionPrompt(m) : turnPrompt(m, who), (t) => {
      room.partial = clean(t);
      notify();
    });
    room.talking = null;
    if (!isOpen(m)) return false;
    addLine(m, { who, text: clean(text), ...(isConclusion ? { kind: "conclusion" } : {}) });
    wakeLink();
    return true;
  } catch (e) {
    room.talking = null;
    tell(e?.say || WHY[e?.code] || `${NAMES[who]}의 말을 받지 못했어요. ‘더 토론하기’를 눌러 주세요.`);
    return false;
  }
}

const discuss = (m, order) =>
  inTurn(async () => {
    for (const who of order) if (!(await speak(m, who))) break;
  });

export function startMeeting(topic, withMuse) {
  if (openMeeting()) return;
  const m = createMeeting(topic, withMuse);
  replies.left = REPLIES;
  wakeLink();
  discuss(m, ["nova", "cc"]);
}

// 우기 지시(2026-12-30): "뮤즈야"라고 부르면 맥북의 뮤즈 앱으로 초대가 가서 뮤즈가 들어온다.
const CALLS_MUSE = /뮤즈야|뮤즈\s*(?:불러|들어와|와\s*줘)|muse야/i;

export function say(m, typed) {
  const files = takeAttached(m);
  const text = typed || "첨부한 파일을 확인해 줘.";
  const line = addLine(m, { who: "me", text, ...(files.length ? { files } : {}) });
  tell("");
  replies.left = REPLIES;
  wakeLink();
  const nova = /노바|nova/i.test(text);
  const claude = /클로드|claude/i.test(text);
  const muse = /뮤즈|muse/i.test(text);
  if (CALLS_MUSE.test(text) && !museHere()) callMuse(m);
  else if (muse && !museHere()) tell("뮤즈가 지금 회의실에 없어요. ‘뮤즈야’라고 부르면 들어와요.");
  if (linksIn(text).length) inTurn(() => readLinks(m, line));
  if (muse && !nova && !claude) return;
  discuss(m, nova && !claude ? ["nova"] : claude && !nova ? ["cc"] : ["cc", "nova"]);
}

export function discussMore(m) {
  tell("");
  replies.left = REPLIES;
  wakeLink();
  discuss(m, m.lines.length ? ["cc", "nova"] : ["nova", "cc"]);
}

function answerMuse(m) {
  if (replies.left <= 0 || room.queued) return;
  replies.left--;
  const who = m.lines.filter((l) => l.who === "kyo").length === 1 ? "nova" : replies.next;
  replies.next = who === "nova" ? "cc" : "nova";
  discuss(m, [who]);
}
export const meetingTick = () => linkTick(answerMuse);

export function conclude(m) {
  tell("");
  inTurn(() => speak(m, "nova", true));
}

/** 요약은 대화에 끼어들지 않고 ‘AI 요약’ 칸에만 나온다. */
export function summarize(m) {
  tell("");
  inTurn(async () => {
    room.summing = { id: m.id, text: "" };
    notify();
    const heard = m.lines.length;
    try {
      const text = await ask(summaryPrompt(m), (t) => {
        room.summing.text = t;
        notify();
      });
      m.summary = { text, heard };
      keep(m);
    } catch (e) {
      tell(e?.say || WHY[e?.code] || "요약하지 못했어요. 다시 눌러 주세요.");
    }
    room.summing = null;
  });
}

// 우기 지시(2026-12-30): 회의가 끝나면 노바가 내용을 요약해 공지 게시판에 올리고, Crew가 가서 확인한다.
async function minutes(m) {
  tell("노바가 회의 내용을 요약하고 있어요.");
  try {
    if (m.summary?.heard !== m.lines.length) m.summary = { text: await ask(summaryPrompt(m), () => {}), heard: m.lines.length };
    keep(m);
    tell(postMinutes(m));
  } catch (e) {
    tell(`${e?.say || WHY[e?.code] || "회의 내용을 요약하지 못했어요."} ‘회의 요약 올리기’를 누르면 다시 해요.`);
  }
}

export function endMeeting(m) {
  m.status = "closed";
  room.talking = null;
  keep(m);
  tell("");
  closeRoom(m);
  if (m.lines.length) inTurn(() => minutes(m));
}

/** 요약을 만들지 못해 공지를 못 올렸을 때 다시 올린다. */
export const retryMinutes = (m) => inTurn(() => minutes(m));

export function resumeMeeting(m) {
  if (openMeeting()) return;
  m.status = "open";
  m.openedAt = Date.now();
  m.sharedTopic = null;
  keep(m);
  replies.left = REPLIES;
  wakeLink();
  tell("");
}

export function addAgenda(m, text) {
  m.topic += "\n" + text;
  keep(m);
  wakeLink();
}

/** 뮤즈 자리에 적을 말 */
export function museState(m) {
  if (!m) return ["out", "부르면 와요"];
  if (!isOpen(m)) return hasJoined(m) ? ["in", "회의 끝"] : ["out", "참석 안 함"];
  if (!m.muse) return ["out", "초대 안 함"];
  if (museHere()) return ["in", "참석 중"];
  return hasJoined(m) ? ["door", "자리 비움"] : ["door", "아직 안 왔어요"];
}
