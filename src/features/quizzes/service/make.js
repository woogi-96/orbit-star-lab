import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { periodLabel } from "../../grades/service/periods.js";
import { withNotices } from "../../notices/service/board.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { planPrompt } from "../prompts.js";
import { removeQuiz, saveQuiz } from "../repository.js";
import { parsePlan } from "./parse.js";
import {
  QZ_AGENTS,
  QZ_DAY_MAX,
  dayCapReached,
  isExam,
  isSide,
  lecOf,
  nextLecture,
  nextRoundOf,
  quizId,
  quizList,
  quizState,
  quizzesToday,
  restDay,
  reviewId,
  roundWord,
  todayQuiz,
} from "./quizzes.js";
import { makeReviewQuiz, reviewSource } from "./review.js";

export async function makeQuiz(agent, lec, round, prev) {
  if (round === 1 && restDay()) return null;
  if (!runtime.sample || !lec || quizState.busy.has(agent)) return null;
  const noteRound = round === 3;
  if (dayCapReached(agent)) return null;
  quizState.busy.add(agent);
  quizState.err = "";
  notify();
  const A = CREW[agent];
  scene.say(agent, noteRound ? `${lec.week}주차 정리 노트 만드는 중` : `${lec.week}주차 퀴즈 만드는 중`, null);
  try {
    const prompt = planPrompt(A, lec, round, prev);
    const res = await runtime.sample.json(
      withNotices(
        prompt +
          gradeHint(agent) +
          (noteRound
            ? ""
            : "\n\n[중복 금지] 10문제 안에서 같은 문제나 같은 개념(정답이 같은 문제)을 두 번 내지 않는다. 문제마다 정답이 서로 달라야 한다."),
      ),
      { cache: false },
    );
    const made = parsePlan(round, res, prev),
      qs = noteRound ? [] : made;
    if (!noteRound && qs.length < 5) throw new Error("문제를 만들지 못했어요");
    const id = quizId(agent, lec.week, round);
    const doc = {
      agent,
      week: lec.week,
      libId: lec.id,
      title: lec.title,
      round,
      date: ymd(new Date()),
      createdAt: nowIso(),
      type: noteRound ? "note" : "mixed",
      questions: qs,
      plan: 2,
      ...(noteRound ? { note: made } : {}),
      answers: [],
      results: [],
      status: "open",
      ...(prev ? { parent: prev.id } : {}),
    };
    store.quizzes.set(id, { ...doc, id });
    saveQuiz(id, doc);
    postMessage({
      agent,
      role: "agent",
      text: noteRound
        ? `[Review DB] ${lec.week}주차 「${lec.title}」 3회차 오늘 배운 내용 정리를 올렸어요. 문제는 없어요. 핵심 개념과 오늘 틀린 것을 읽고, 내 말로 한 번 정리해 보세요.`
        : `[Review DB] ${lec.week}주차 「${lec.title}」 ${round}회차 ${roundWord(round)} ${qs.length}문제를 올렸어요. ${round === 1 ? "빈칸을 채우면 오늘 주차 개념 정리가 완성돼요." : "1회차에서 정리한 개념을 쉬움 → 중간 → 어려움 순서로 풀어 보세요."}`,
    });
    scene.say(agent, noteRound ? `${lec.week}주차 정리 노트 완성!` : `${lec.week}주차 퀴즈 ${qs.length}문제 출제!`, "ok");
    try {
      if (window.Notification && Notification.permission === "granted")
        new Notification(`${A.name} · Review DB`, {
          body: `${lec.week}주차 「${lec.title}」 ${noteRound ? "정리 노트가" : "퀴즈가"} 올라왔어요`,
        });
    } catch {}
    return id;
  } catch (e) {
    quizState.failAt[agent] = Date.now();
    quizState.err =
      e?.code === "rate_limited"
        ? "Claude 사용량 한도에 걸렸어요. 잠시 뒤 다시 시도해요."
        : e?.code === "not_granted"
          ? "Claude 사용 허락이 필요해요."
          : `${A.name}: 퀴즈를 만들지 못했어요 (${e?.message || e}). 30분 뒤 다시 시도해요.`;
    scene.say(agent, "퀴즈 만들기 실패", "err");
    return null;
  } finally {
    quizState.busy.delete(agent);
    notify();
  }
}

export function dailyQuizTick() {
  if (!runtime.sample || !quizState.loaded || !store.lib.size || offDuty()) return;
  if ((store.profile.noQuizDays || []).includes(ymd(new Date()))) return; // 게시판 공지: 퀴즈 쉬는 날
  QZ_AGENTS.forEach((a) => {
    if (quizState.busy.has(a) || Date.now() - (quizState.failAt[a] || 0) < 30 * 60e3 || quizzesToday(a) >= QZ_DAY_MAX) return;
    const stuck = quizList(a)
      .filter((q) => !isSide(q) && q.status === "graded" && q.round < QZ_DAY_MAX && q.date === ymd(new Date()) && !nextRoundOf(q))
      .sort((x, y) => y.round - x.round)[0];
    if (stuck && lecOf(stuck)) {
      postMessage({
        agent: a,
        role: "agent",
        text: `[Review DB] ${stuck.week}주차 ${stuck.round + 1}회차 퀴즈를 아직 못 냈어요. 지금 다시 만들게요.`,
      });
      makeQuiz(a, lecOf(stuck), stuck.round + 1, stuck);
      return;
    }
    if (todayQuiz(a)) return;
    const rv = store.quizzes.get(reviewId(a, ymd(new Date())));
    const skipRv = (store.profile.skipReview || {})[a] === ymd(new Date()); // 우기가 그날 오답 복습을 건너뛰게 한 날
    if (!rv && !skipRv) {
      const src = reviewSource(a);
      if (src) {
        makeReviewQuiz(a, src);
        return;
      }
    } else if (rv && rv.status !== "graded") return; // review first, then the next week
    if (restDay()) return; // Sunday: review only
    const lec = nextLecture(a);
    if (!lec) return;
    const again = quizList(a).some((q) => !isSide(q) && String(q.week) === String(lec.week));
    makeQuiz(a, lec, 1, null).then((id) => {
      if (id && again)
        postMessage({
          agent: a,
          role: "agent",
          text: `[Review DB] ${lec.week}주차를 ${QZ_DAY_MAX}회차까지 끝내지 못해서 오늘도 ${lec.week}주차 「${lec.title}」 퀴즈를 1회차부터 다시 냈어요. ${QZ_DAY_MAX}회차까지 풀어야 다음 날 다음 주차로 넘어가요.`,
        });
    });
  });
}

// Unsolved quizzes don't pile up: a weekly round or morning review quiz left untouched on an earlier day
// (no answers, not graded) is deleted, so only today's quiz shows. 일요일 복습 stays.
export function dropStaleQuizzes() {
  if (!quizState.loaded) return 0;
  const today = ymd(new Date());
  let c = 0;
  [...store.quizzes.values()].forEach((q) => {
    if (
      isExam(q) ||
      q.status === "graded" ||
      (q.answers || []).some((x) => x !== "" && x != null) ||
      !q.date ||
      q.date >= today ||
      quizState.busy.has("grade:" + q.id)
    )
      return;
    store.quizzes.delete(q.id);
    removeQuiz(q.id);
    delete quizState.draft[q.id];
    if (quizState.open === q.id) quizState.open = null;
    c++;
  });
  if (c) {
    notify();
  }
  return c;
}

// 다음 퀴즈를 만들 때 크요롱 분석의 "다음 퀴즈에 반영할 것"을 함께 준다.
function gradeHint(a) {
  const g = [...store.grades.values()]
    .filter((x) => x.type === "ga" && x.agent === a && (x.next?.length || x.weak?.length))
    .sort((x, y) => String(y.at).localeCompare(String(x.at)))[0];
  if (!g) return "";
  const lines = [
    ...(g.next || []).map((t) => `- ${t}`),
    ...(g.weak || []).slice(0, 3).map((w) => `- 약한 개념 다시 확인: ${w.concept}`),
  ];
  return `\n\n[크요롱 성적 분석(${periodLabel(g.period)})에서 다음 퀴즈에 반영할 것] 이번 교안 범위에 해당하는 것만 반영한다.\n${lines.join("\n")}`;
}
