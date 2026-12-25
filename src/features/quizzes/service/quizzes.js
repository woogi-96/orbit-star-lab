import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";
import { libList } from "../../library/service/library.js";
import { openDialog } from "../../navigation/service/navigation.js";
import { postMessage } from "../../talk/service/talk.js";

export const QZ_AGENTS = ["predict", "stats", "python"];

// Pyro joins from Monday 2026-12-14 and quizzes the 통계와 데이터분석 실습 notebook of the week Quanty quizzed that day.
export const QZ_START = { python: "2026-12-14" };
export const quizStarted = (a) => ymd(new Date()) >= (QZ_START[a] || "");
export const quizLecs = (a) => libList(a).filter((e) => a !== "python" || /^lab-stats-/.test(e.id));
export const CODE_QUIZ = (a) => a === "python";
export const quizState = { subj: "predict", open: null, busy: new Set(), failAt: {}, loaded: false, draft: {}, err: "" };
export const quizList = (agent) => [...store.quizzes.values()].filter((q) => !agent || q.agent === agent);

// 같은 주차를 다음 날 다시 풀 수 있도록 퀴즈 id에 출제 날짜를 넣는다.
export const quizId = (agent, week, round, day = ymd(new Date())) =>
  `qz-${agent}-w${String(week).padStart(2, "0")}-r${round}-${String(day).replace(/-/g, "")}`;
export const nextRoundOf = (qz) =>
  quizList(qz.agent).find(
    (x) => !isSide(x) && String(x.week) === String(qz.week) && x.date === qz.date && x.round === qz.round + 1,
  );

// 한 주차는 같은 날 ${QZ_DAY_MAX}회차까지 제출해야 끝난다. 못 끝내면 다음 날도 같은 주차를 1회차부터 다시 낸다.
// (2026-12-11 이전에 시작한 주차는 예전 규칙대로 이미 넘어간 것으로 본다.)
const QZ_RULE_FROM = "2026-12-11";

export function weekDone(agent, week) {
  const qs = quizList(agent).filter((q) => !isSide(q) && String(q.week) === String(week));
  if (!qs.length) return false;
  if (qs.some((q) => (q.status === "graded" || (q.check && q.date < ymd(new Date()))) && q.round >= QZ_DAY_MAX)) return true;
  return qs.every((q) => String(q.date) < QZ_RULE_FROM);
}
export const lecOf = (qz) => store.lib.get(qz.libId) || quizLecs(qz.agent).find((e) => String(e.week) === String(qz.week));

export function nextLecture(agent) {
  return quizLecs(agent).find((e) => !weekDone(agent, e.week)) || null;
}

// A week's quiz goes up to round 3 a day (the morning review quiz is not counted).
export const QZ_DAY_MAX = 3;
export const capSaid = new Set();
export const quizzesToday = (agent) => quizList(agent).filter((q) => q.date === ymd(new Date()) && !isSide(q)).length;

export function dayCapReached(agent) {
  if (quizzesToday(agent) < QZ_DAY_MAX) return false;
  const k = agent + ymd(new Date());
  if (!capSaid.has(k)) {
    capSaid.add(k);
    postMessage({
      agent,
      role: "agent",
      text: `[Review DB] 오늘 퀴즈 ${QZ_DAY_MAX}회차까지 모두 풀었어요(하루 최대 ${QZ_DAY_MAX}회차). 남은 오답은 내일 첫 퀴즈에서 복습해요.`,
    });
    scene.say(agent, `오늘 퀴즈 ${QZ_DAY_MAX}회차 완료`, "ok");
  }
  return true;
}
export const todayQuiz = (agent) => quizList(agent).find((q) => q.round === 1 && !isSide(q) && q.date === ymd(new Date()));
export const quizCode = (c) =>
  String(c || "")
    .replace(/^\s*```[a-z]*\s*\n?/i, "")
    .replace(/\n?\s*```\s*$/, "")
    .replace(/\s+$/, "")
    .slice(0, 1600);

// 일요일은 쉬는 날: 새 주차 퀴즈 없이 전날 오답 복습과 일요일 복습(그 주 성적표 기반)만 푼다.
export const restDay = () => new Date().getDay() === 0;

// 우기 지시(2026-12-22): 아직 파이썬 함수 개념이 없으니 Pyro 퀴즈는 1→2→3회차로 차근차근 난이도를 올린다.
// 1회차 개념 빈칸 → 2회차 함수 주고 "어떤 함수·무엇을 구하나" 간단 확인 → 3회차 2회차 함수를 직접 써 보기(연습).
const PYRO_ROUND = { 1: "개념 빈칸", 2: "함수 확인", 3: "함수 직접 써 보기" };

// 우기 지시(2026-12-23): Orbit·Quanty는 1회차 개념 정리 빈칸 → 2회차 객관식(쉬움→중간→어려움) → 3회차 오늘 배운 내용 정리(문제 없음). Pyro는 그대로.
const PLAN_ROUND = { 1: "개념 정리 빈칸", 2: "객관식 쉬움→어려움", 3: "오늘 배운 내용 정리" };
export const isNote = (q) => q?.type === "note";
export const roundWord = (a, n) => (CODE_QUIZ(a) ? PYRO_ROUND[n] || "" : PLAN_ROUND[n] || "");
export const roundGo = (a, n) => (!CODE_QUIZ(a) && n === 3 ? "3회차 정리하기" : `${n}회차 풀기`);
export const scoreText = (q) => (isNote(q) ? "정리 완료" : `${q.score}/${q.questions.length}`);
export const levelName = (q, qz) => (qz?.plan && q.level === "보통" ? "중간" : q.level || "보통");

// 오늘 예전 방식으로 나와 있고 아직 손대지 않은 1회차는 새 방식으로 한 번 바꿔 낸다.
export const untouched = (q) =>
  q.status === "open" &&
  !(q.answers || []).some((x) => x !== "" && x != null) &&
  !Object.values(quizState.draft[q.id] || {}).some((x) => String(x).trim()) &&
  quizState.open !== q.id;
export const oldPlan = (a) =>
  CODE_QUIZ(a)
    ? null
    : quizList(a).find(
        (q) => !isSide(q) && q.round === 1 && !q.plan && q.date === ymd(new Date()) && q.date === "2026-12-23" && untouched(q),
      ) || null;
const chainOf = (qz) =>
  quizList(qz.agent)
    .filter((q) => !isSide(q) && !isNote(q) && q.status === "graded" && q.date === qz.date && String(q.week) === String(qz.week))
    .sort((x, y) => x.round - y.round);
export const noteWrong = (prev) =>
  prev
    ? chainOf(prev).flatMap((z) =>
        z.questions
          .map((q, i) =>
            z.results?.[i]?.ok
              ? null
              : { round: z.round, q: q.q, answer: rightText(q), mine: mineText({ q, mine: String(z.answers?.[i] ?? "") }) },
          )
          .filter(Boolean),
      )
    : [];
export const NUM4 = "①②③④";
export const isReview = (q) => q.kind === "review";

// 주차별·월별 오답기출 are "exam" quizzes: like the review quiz they sit outside the weekly rounds.
export const isExam = (q) => q.kind === "exam";
export const isSide = (q) => q.kind === "review" || q.kind === "exam";
export const gradedOn = (a, day) =>
  quizList(a)
    .filter((q) => q.status === "graded" && q.gradedAt && ymd(new Date(q.gradedAt)) === day)
    .sort((x, z) => String(x.gradedAt).localeCompare(String(z.gradedAt)));

export function wrongOn(a, day) {
  const out = [];
  gradedOn(a, day).forEach((qz) =>
    qz.questions.forEach((q, i) => {
      if (!qz.results?.[i]?.ok) out.push({ qz, q, i, mine: String(qz.answers?.[i] ?? ""), fb: qz.results?.[i]?.feedback || "" });
    }),
  );
  return out;
}
export const mineText = (x) =>
  x.q.kind === "choice" ? (x.mine === "" ? "(안 고름)" : `${NUM4[+x.mine]} ${x.q.options?.[+x.mine] ?? ""}`) : x.mine || "(빈칸)";
export const rightText = (q) => (q.kind === "choice" ? `${NUM4[q.ans]} ${q.answer}` : q.answer);
export const qLabel = (qz) => (isExam(qz) ? qz.title : isReview(qz) ? `전날 오답 복습` : `${qz.week}주차 ${qz.round}회차`);

// The questions are the ones 우기 got wrong, as they were asked (no new questions, so no Claude call to make them).
export const examId = (a, t, key) => `qz-${a}-ex${t}-${key}`;
export const reviewId = (a, day) => `qz-${a}-rv-${day}`;
export const gradedList = (a) =>
  quizList(a)
    .filter((q) => q.status === "graded")
    .sort((x, z) => String(z.gradedAt || "").localeCompare(String(x.gradedAt || "")));

export function openReview(agent) {
  if (agent) quizState.subj = agent;
  quizState.open = null;
  openDialog("reviewPanel");
  notify();
}

/** 퀴즈 하나를 펼친다. id가 없으면 목록으로 돌아간다. */
export function showQuiz(id, agent) {
  if (agent) quizState.subj = agent;
  if (id) quizState.err = "";
  quizState.open = id;
  notify();
}

/** 쓰던 답. 채점하기 전까지 여기에 모아 둔다. */
export const draftAnswer = (quiz, i) => quizState.draft[quiz.id]?.[i] ?? quiz.answers?.[i] ?? "";
export const writeAnswer = (quiz, i, value) => {
  (quizState.draft[quiz.id] ||= {})[i] = value;
};
export const isGrading = (quiz) => quizState.busy.has("grade:" + quiz.id);
