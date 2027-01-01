import { notify } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { NAMES, conclusionPrompt, minutesPrompt, splitShare, summaryPrompt, turnPrompt } from "../prompts.js";
import { addLine, createMeeting, hasJoined, isOpen, keep, openMeeting, room, tell } from "./meetings.js";
import { linksIn, readLinks, takeAttached } from "./material.js";
import { postMinutes } from "./minutes.js";
import { centerRecord } from "./center.js";
import { askMuseIn, callMuse, closeRoom, linkTick, museHere, wakeLink } from "./muse.js";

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
    const text = await ask(
      isConclusion ? conclusionPrompt(m) : turnPrompt(m, who, who === "nova" ? centerRecord(m) : null),
      (t) => {
        room.partial = clean(t);
        notify();
      },
    );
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
const CALLS_MUSE = /뮤즈야|뮤즈\s*(?:는\s*\??\s*$|어디|불러|들어와|와\s*줘)|muse야/i;

const CALLED = [
  ["nova", /노바야|노바는\s*(?:\?|어때|어떻게)/],
  ["cc", /클로드야|클로드는\s*(?:\?|어때|어떻게)/],
  ["kyo", /뮤즈야|뮤즈는\s*(?:\?|어때|어떻게|$)/],
];
/** 누구에게 하는 말인지. 버튼으로 골랐으면 그대로 따르고, 고르지 않았으면 "노바야"처럼 부른 한 명 또는 모두다. */
export function targetOf(text) {
  if (room.to) return room.to;
  const called = CALLED.filter(([, name]) => name.test(text));
  return called.length === 1 ? called[0][0] : "all";
}
export function chooseTarget(to) {
  room.to = to;
  notify();
}

// 센터의 사실은 노바가 먼저 알려 주고, 클로드는 그것을 듣고 말한다.
const ANSWERS = { all: ["nova", "cc"], nova: ["nova"], cc: ["cc"], kyo: [] };

export function say(m, typed) {
  const files = takeAttached(m);
  const text = typed || "첨부한 파일을 확인해 줘.";
  const to = targetOf(text);
  const line = addLine(m, { who: "me", to, text, ...(files.length ? { files } : {}) });
  tell("");
  replies.left = to === "all" ? REPLIES : 0; // 한 명에게 물었으면 다른 AI가 이어서 끼어들지 않는다
  wakeLink();
  if (!museHere()) {
    if (CALLS_MUSE.test(text)) callMuse(m);
    else if (to === "kyo") askMuseIn(m);
    else if (to === "all" && m.muse) tell("뮤즈가 지금 회의실에 없어서 노바와 클로드만 대답해요. ‘뮤즈야’라고 부르면 들어와요.");
  }
  if (linksIn(text).length) inTurn(() => readLinks(m, line));
  if (ANSWERS[to].length) discuss(m, ANSWERS[to]);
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

// 우기 지시(2026-12-30): 회의가 끝나면 노바가 결과를 정리해 공지 게시판의 회의기록에 올리고, Crew가 가서 확인한다.
async function minutes(m) {
  tell("노바가 회의 결과를 정리하고 있어요.");
  try {
    if (m.minutes?.heard !== m.lines.length) {
      const text = await ask(minutesPrompt(m), () => {});
      // 공유할 내용을 모르면 감출 말까지 올릴 수 있으니 올리지 않는다.
      if (!splitShare(text)) throw { say: "크루에게 무엇을 공유할지 정리하지 못했어요." };
      m.minutes = { text, heard: m.lines.length };
    }
    keep(m);
    tell(postMinutes(m));
  } catch (e) {
    tell(`${e?.say || WHY[e?.code] || "회의 결과를 정리하지 못했어요."} ‘회의기록 올리기’를 누르면 다시 해요.`);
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

/** 정리하지 못해 회의기록을 못 올렸을 때 다시 올린다. */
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
