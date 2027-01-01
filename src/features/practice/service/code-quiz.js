import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { reviewOf } from "../../capsules/service/capsules.js";
import { withNotices } from "../../notices/service/board.js";
import { parseQuizQs } from "../../quizzes/service/parse.js";
import {
  CODE_QUIZ,
  codeRoundGo,
  codeRoundId,
  codeRoundWord,
  examId,
  nextCodeRound,
  noteWrong,
  quizState,
} from "../../quizzes/service/quizzes.js";
import { saveQuiz } from "../../quizzes/repository.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { codeQuizPrompt } from "../prompts.js";
import { logOf, practiceOfCapsule, practicePlan, practiceWeeks, readyForQuiz } from "./practice.js";

// 우기 지시(2027-01-01): 일요일마다 그 주에 연습한 실습파일의 코드로 퀴즈를 내어 코드를 다시 써 보게 한다.
const BUSY = "code:python";
const RETRY = 30 * 60e3;
const shift = (d, days) => {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
};

/** 지난 일요일부터 토요일까지 끝낸 연습. 끝낸 것이 없으면 그때 하고 있던 연습 */
function practicedWeeks(sun) {
  const from = ymd(shift(sun, -7)),
    to = ymd(sun);
  const logged = practiceWeeks().filter(logOf);
  const done = logged.filter((w) => logOf(w).doneOn >= from && logOf(w).doneOn < to);
  return done.length ? done : logged.filter((w) => logOf(w).status === "open" && logOf(w).givenOn < to);
}

const resting = () =>
  !runtime.sample ||
  !store.loaded ||
  !quizState.loaded ||
  !store.lib.size ||
  !practicePlan() ||
  (store.profile.noQuizDays || []).includes(ymd(new Date())) ||
  quizState.busy.has(BUSY) ||
  Date.now() - (quizState.failAt[BUSY] || 0) < RETRY;

// 우기 지시(2027-01-01): 노트북 확인 결과를 캡슐에서 승인하면, 그 주차 실습파일의 코드로 복습 퀴즈 1회차를 Review DB에 올린다.
const weekQuizId = (week) => codeRoundId(week.lib, 1);
/** 승인한 주차마다 한 번만 낸다. 승인하자마자 부르고, 못 만들었으면 나중에 다시 한다. */
export function weekQuizTick() {
  if (!store.loaded || !quizState.loaded || !practicePlan()) return;
  const approved = [...store.scrolls.values()]
    .filter((c) => c.agent === "python" && c.notebook && reviewOf(c) === "approved")
    .map(practiceOfCapsule)
    .filter((w) => w && !store.quizzes.has(weekQuizId(w)));
  approved.forEach(readyForQuiz);
  if (resting()) return;
  const week = practiceWeeks().find((w) => (logOf(w)?.quizReadyAt || approved.includes(w)) && !store.quizzes.has(weekQuizId(w)));
  if (!week) return;
  makeWeekRound(week, 1, [], `승인한 ${week.label} 노트북의 실습파일 코드를 복습하는 문제예요. 1회차는 빈칸 채우기예요.`);
}

const makeWeekRound = (week, round, wrong, why) =>
  makeCodeQuiz([week], {
    id: codeRoundId(week.lib, round),
    title: `${week.label} 코드 복습`,
    period: week.title,
    lib: week.lib,
    round,
    wrong,
    what: `${week.label} 복습 퀴즈 ${round}회차`,
    why,
  });

/** 채점을 마친 회차의 다음 회차를 준비한다. 3회차는 2회차의 코드를 우기가 설명하는 회차라 Claude를 부르지 않는다. */
export async function makeCodeRound(prev) {
  const week = practiceWeeks().find((w) => w.lib === prev.lib),
    round = prev.round + 1,
    wrong = noteWrong(prev);
  if (round > 3 || nextCodeRound(prev) || quizState.busy.has(BUSY)) return;
  if (round === 3) return putExplainRound(prev, wrong);
  if (!week) {
    quizState.err = "연습 계획에서 이 주차를 찾지 못해 다음 회차를 만들지 못했어요.";
    return notify();
  }
  if (runtime.sample) await makeWeekRound(week, round, wrong, `다 풀면 "${codeRoundGo(3)}"만 남아요.`);
}

function putExplainRound(prev, wrong) {
  const doc = {
    agent: "python",
    kind: "exam",
    examType: CODE_QUIZ,
    week: "코드",
    title: prev.title,
    period: prev.period,
    lib: prev.lib,
    rounds: true,
    round: 3,
    date: ymd(new Date()),
    createdAt: nowIso(),
    type: "note",
    note: {
      codes: prev.questions.map((q) => ({ q: q.q, code: q.answer })),
      wrong,
      asks: ["코드마다 무슨 일을 하나요?", "결과로 무엇이 나오나요?", "언제 쓰면 좋은가요?"],
    },
    questions: [],
    answers: [],
    results: [],
    status: "open",
  };
  const id = codeRoundId(prev.lib, 3);
  store.quizzes.set(id, { ...doc, id });
  saveQuiz(id, doc);
  postMessage({
    agent: "python",
    role: "agent",
    text: `[Review DB] ${prev.title} 3회차(${codeRoundWord(3)})를 올렸어요. 코드가 하는 일을 설명해 주면 제가 읽고 코멘트를 남길게요. 승인하면 끝나요.`,
  });
  scene.say("python", "3회차는 코드 설명이에요!", "ok");
  notify();
}

/** 일요일에 낸다. 일요일에 페이지를 열지 않았으면 그 주에 처음 연 날 낸다. */
export function codeQuizTick() {
  if (resting() || offDuty()) return;
  const now = new Date();
  const sun = shift(now, -now.getDay());
  const id = examId("python", "c", ymd(sun));
  if (store.quizzes.has(id)) return;
  const weeks = practicedWeeks(sun);
  if (!weeks.length) return;
  const names = weeks.map((w) => w.label).join(", ");
  makeCodeQuiz(weeks, {
    id,
    title: `${sun.getMonth() + 1}/${sun.getDate()} 일요일 코드 퀴즈`,
    period: names,
    what: "일요일 코드 퀴즈",
    why: `이번 주에 연습한 실습파일(${names})의 코드를 빈칸으로 채우고, 직접 써 보는 문제예요.`,
  });
}

/**
 * 빈칸 문제는 문제 글에 ____ 이 한 번만 있어야 한다. "빈칸 ____ 을 채우세요: x.____()"처럼 말로 한 번 더 적었거나
 * 빈칸이 든 줄을 준비 코드에 두었으면 바로잡는다. 그대로 두면 빈칸 문제가 모두 빠진다.
 */
function oneBlank(q) {
  if (q?.kind !== "blank") return q;
  const count = (x) => (String(x || "").match(/_{2,}/g) || []).length;
  let text = String(q.q || ""),
    code = String(q.code || "");
  if (count(text) > 1) text = text.replace(/빈칸\s*[\[(（「'"`]*_{2,}[\])）」'"`]*/g, "빈칸");
  const lines = code.split("\n"),
    at = lines.findIndex((l) => count(l));
  if (at >= 0) {
    if (!count(text) || /빈칸\s*_{2,}(?![\w(.])/.test(text)) text = `${text.replace(/_{2,}/g, "")}\n${lines[at].trim()}`;
    code = lines.filter((_, i) => i !== at).join("\n");
  }
  return { ...q, q: text, code };
}

// 우기 지시(2027-01-01): 빈칸 문제와 직접 쓰는 문제를 번갈아 섞는다. 한쪽이 먼저 끝나면 남은 문제를 이어서 낸다.
function mixed(questions) {
  const blanks = questions.filter((q) => q.kind === "blank"),
    writes = questions.filter((q) => q.kind === "write");
  return Array.from({ length: Math.max(blanks.length, writes.length) }, (_, i) => [blanks[i], writes[i]])
    .flat()
    .filter(Boolean);
}

/** 그 회차의 문제만, 쉬움부터 */
const ofRound = (questions, round) =>
  questions
    .filter((q) => q.kind === (round === 1 ? "blank" : "write"))
    .sort((a, b) => (a.level === "중간") - (b.level === "중간"));

/** round가 있으면 주차 복습의 그 회차(1 빈칸, 2 직접 쓰기), 없으면 둘을 섞은 일요일 퀴즈다. */
async function makeCodeQuiz(weeks, { id, title, period, lib, round, wrong = [], what, why }) {
  const A = CREW.python;
  quizState.busy.add(BUSY);
  notify();
  scene.say("python", `${what} 만드는 중`, null);
  try {
    const prompt = codeQuizPrompt({
      A,
      round,
      plan: practicePlan(),
      weeks: weeks.map((week) => ({ week, lab: store.lib.get(week.lib) })),
      weak: [...wrong.map((x) => x.answer), ...weeks.flatMap((w) => logOf(w)?.weak || [])],
    });
    const res = await runtime.sample.json(withNotices(prompt), { cache: false });
    // 우기 지시(2027-01-01): 겹치는 문제는 빼고, 꼭 10문제가 아니어도 된다.
    const all = parseQuizQs({ questions: (res?.questions || []).map(oneBlank) });
    const questions = (round ? ofRound(all, round) : mixed(all)).slice(0, 10);
    if (questions.length < 5) throw new Error("문제를 만들지 못했어요");
    const doc = {
      agent: "python",
      kind: "exam",
      examType: CODE_QUIZ,
      week: "코드",
      title,
      period,
      ...(lib ? { lib, rounds: true } : {}),
      round: round || 1,
      date: ymd(new Date()),
      createdAt: nowIso(),
      type: "mixed",
      questions,
      answers: [],
      results: [],
      status: "open",
    };
    store.quizzes.set(id, { ...doc, id });
    saveQuiz(id, doc);
    postMessage({
      agent: "python",
      role: "agent",
      text: `[Review DB] ${what} ${questions.length}문제를 올렸어요. ${why} Review DB의 Pyro 칸에서 풀어 주세요.`,
    });
    scene.say("python", `코드 퀴즈 ${questions.length}문제 출제!`, "ok");
  } catch (e) {
    quizState.failAt[BUSY] = Date.now();
    quizState.err = `${A.name}: ${what}를 만들지 못했어요 (${e?.message || e}). 30분 뒤 다시 시도해요.`;
  } finally {
    quizState.busy.delete(BUSY);
    notify();
  }
}
