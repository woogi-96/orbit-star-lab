import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { withNotices } from "../../notices/service/board.js";
import { parseQuizQs } from "../../quizzes/service/parse.js";
import { CODE_QUIZ, examId, quizState } from "../../quizzes/service/quizzes.js";
import { saveQuiz } from "../../quizzes/repository.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { codeQuizPrompt } from "../prompts.js";
import { logOf, practicePlan, practiceWeeks } from "./practice.js";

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

/** 일요일에 낸다. 일요일에 페이지를 열지 않았으면 그 주에 처음 연 날 낸다. */
export function codeQuizTick() {
  if (!runtime.sample || !store.loaded || !quizState.loaded || !store.lib.size || !practicePlan() || offDuty()) return;
  const now = new Date();
  if ((store.profile.noQuizDays || []).includes(ymd(now))) return;
  const sun = shift(now, -now.getDay());
  if (store.quizzes.has(examId("python", "c", ymd(sun))) || quizState.busy.has(BUSY)) return;
  if (Date.now() - (quizState.failAt[BUSY] || 0) < RETRY) return;
  const weeks = practicedWeeks(sun);
  if (weeks.length) makeCodeQuiz(weeks, sun);
}

async function makeCodeQuiz(weeks, sun) {
  const A = CREW.python,
    id = examId("python", "c", ymd(sun)),
    names = weeks.map((w) => w.label).join(", ");
  quizState.busy.add(BUSY);
  notify();
  scene.say("python", "일요일 코드 퀴즈 만드는 중", null);
  try {
    const prompt = codeQuizPrompt({
      A,
      plan: practicePlan(),
      weeks: weeks.map((week) => ({ week, lab: store.lib.get(week.lib) })),
      weak: weeks.flatMap((w) => logOf(w).weak || []),
    });
    const res = await runtime.sample.json(withNotices(prompt), { cache: false });
    const questions = parseQuizQs(res)
      .filter((q) => q.kind !== "choice")
      .slice(0, 10);
    if (questions.length < 5) throw new Error("문제를 만들지 못했어요");
    const doc = {
      agent: "python",
      kind: "exam",
      examType: CODE_QUIZ,
      week: "코드",
      title: `${sun.getMonth() + 1}/${sun.getDate()} 일요일 코드 퀴즈`,
      period: names,
      round: 1,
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
      text: `[Review DB] 일요일 코드 퀴즈 ${questions.length}문제를 올렸어요. 이번 주에 연습한 실습파일(${names})의 코드를 빈칸으로 채우고, 직접 써 보는 문제예요. Review DB의 Pyro 칸에서 풀어 주세요.`,
    });
    scene.say("python", `코드 퀴즈 ${questions.length}문제 출제!`, "ok");
  } catch (e) {
    quizState.failAt[BUSY] = Date.now();
    quizState.err = `${A.name}: 일요일 코드 퀴즈를 만들지 못했어요 (${e?.message || e}). 30분 뒤 다시 시도해요.`;
  } finally {
    quizState.busy.delete(BUSY);
    notify();
  }
}
