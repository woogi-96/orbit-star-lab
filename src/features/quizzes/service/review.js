import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { gmail } from "../../../platform/gmail.js";
import { runtime } from "../../../platform/runtime.js";
import { gasOf } from "../../grades/service/analysis.js";
import { scoreCard } from "../../grades/service/cards.js";
import { periodQuizzes, periodShort, periodSun } from "../../grades/service/periods.js";
import { withNotices } from "../../notices/service/board.js";
import { postMessage } from "../../talk/service/talk.js";
import { CODE_NO_REF, codeReviewQuizPrompt, reviewQuizPrompt, sundayReviewPrompt } from "../prompts.js";
import { saveQuiz } from "../repository.js";
import { dedupeQs, parseQuizQs, qKeys } from "./parse.js";
import {
  CODE_QUIZ,
  QZ_AGENTS,
  examId,
  isExam,
  isReview,
  isSide,
  lecOf,
  qLabel,
  quizList,
  quizState,
  restDay,
  reviewId,
  scoreText,
  wrongOn,
} from "./quizzes.js";

function wrongBetween(a, from, to) {
  const seen = new Set(),
    out = [];
  quizList(a)
    .filter(
      (q) =>
        !isExam(q) && q.status === "graded" && q.gradedAt && ymd(new Date(q.gradedAt)) >= from && ymd(new Date(q.gradedAt)) <= to,
    )
    .sort((x, z) => String(x.gradedAt).localeCompare(String(z.gradedAt)))
    .forEach((qz) =>
      qz.questions.forEach((q, i) => {
        if (qz.results?.[i]?.ok) return;
        const kind = q.kind || (Array.isArray(q.options) ? "choice" : "blank");
        const k = qKeys({ ...q, kind });
        if (k.some((y) => seen.has(y))) return;
        k.forEach((y) => seen.add(y));
        if (kind === "blank" && String(q.q).split("____").length !== 2) return;
        out.push({ ...q, kind, src: qLabel(qz), srcDate: ymd(new Date(qz.gradedAt)) });
      }),
    );
  return out;
}

function makeExam(a, t, key, from, to, title) {
  const id = examId(a, t, key);
  if (store.quizzes.has(id)) return;
  const qs = wrongBetween(a, from, to).slice(0, t === "m" ? 100 : 50);
  if (!qs.length) return;
  const A = CREW[a],
    f = (d) => d.slice(5).replace("-", "/");
  const doc = {
    agent: a,
    kind: "exam",
    examType: t === "m" ? "month" : "week",
    week: "기출",
    title,
    period: `${from}~${to}`,
    round: 1,
    date: ymd(new Date()),
    createdAt: nowIso(),
    type: "mixed",
    questions: qs,
    answers: [],
    results: [],
    status: "open",
  };
  store.quizzes.set(id, { ...doc, id });
  saveQuiz(id, doc);
  postMessage({
    agent: a,
    role: "agent",
    text: `[Review DB] ${A.subj} ${title}을 올렸어요. ${f(from)}~${f(to)}에 틀린 ${qs.length}문제를 그대로 모은 기출문제예요. Review DB에서 풀어 Nova에게 제출해 주세요.`,
  });
  scene.say(a, `${title} ${qs.length}문제 출제`, "ok");
}

export function examTick() {
  if (!quizState.loaded || !store.loaded || !store.db) return;
  const d = new Date(),
    sun = new Date(d);
  sun.setDate(d.getDate() - d.getDay());
  const mon = new Date(sun);
  mon.setDate(sun.getDate() - 6);
  const sat = new Date(sun);
  sat.setDate(sun.getDate() - 1);
  const f = (x) => `${x.getMonth() + 1}/${x.getDate()}`;
  // Sunday (or later that week if the page was closed): Monday to Saturday before it.
  // 우기 지시(2026-12-21): 일요일 복습은 그 주 성적표(1~3회차 합산)와 크요롱 분석의 출제 지시로 Crew가 변형 문제를 만든다.
  QZ_AGENTS.forEach((a) => sunReviewTry(a, sun, mon, sat));
  // Last day of the month from 18:00 (or in the first 7 days of the next month): the whole month.
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  let m = null;
  if (d.getDate() === last && d.getHours() >= 18) m = new Date(d.getFullYear(), d.getMonth(), 1);
  else if (d.getDate() <= 7) m = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  if (m) {
    const end = new Date(m.getFullYear(), m.getMonth() + 1, 0),
      key = ymd(m).slice(0, 7);
    QZ_AGENTS.forEach((a) => makeExam(a, "m", key, ymd(m), ymd(end), `${m.getMonth() + 1}월 월별 오답기출`));
  }
}

export function reviewSource(a) {
  const today = ymd(new Date());
  for (let k = 1; k <= 7; k++) {
    const d = new Date();
    d.setDate(d.getDate() - k);
    const day = ymd(d);
    // Only mistakes from weekly quizzes; a review quiz's own mistakes do not make another review.
    const wr = dedupeQs(
      wrongOn(a, day).filter((x) => !isSide(x.qz)),
      (x) => x.q,
    );
    if (wr.length) return quizList(a).some((q) => isReview(q) && q.srcDate === day && q.date !== today) ? null : { day, wr };
  }
  return null;
}

export async function makeReviewQuiz(a, src) {
  if (!runtime.sample || quizState.busy.has(a)) return null;
  quizState.busy.add(a);
  quizState.err = "";
  notify();
  const A = CREW[a],
    wr = src.wr.slice(0, 10);
  scene.say(a, "전날 오답 복습 퀴즈 만드는 중", null);
  try {
    const prompt = CODE_QUIZ(a) ? codeReviewQuizPrompt({ A, src, wr }) : reviewQuizPrompt({ A, src, a, wr });
    const res = await runtime.sample.json(withNotices(prompt), { cache: false });
    let qs = parseQuizQs(res).slice(0, wr.length);
    if (CODE_QUIZ(a))
      qs = qs
        .filter((q) => q.kind === "choice")
        .map((q) => {
          // 정답이 늘 같은 번호에 오지 않게 섞는다
          const o = q.options.map((x, k) => [Math.random(), x, k]).sort((x, y) => x[0] - y[0]);
          return { ...q, options: o.map((x) => x[1]), ans: o.findIndex((x) => x[2] === q.ans) };
        });
    if (!qs.length) throw new Error("복습 문제를 만들지 못했어요");
    const today = ymd(new Date()),
      id = reviewId(a, today),
      weeks = [...new Set(wr.map((x) => x.qz.week))].filter((w) => typeof w === "number" || /^\d+$/.test(w));
    const doc = {
      agent: a,
      kind: "review",
      week: "복습",
      title: `${src.day.slice(5).replace("-", "/")} 오답 복습`,
      srcDate: src.day,
      srcWeeks: weeks,
      round: 1,
      date: today,
      createdAt: nowIso(),
      type: "mixed",
      questions: qs,
      answers: [],
      results: [],
      status: "open",
    };
    store.quizzes.set(id, { ...doc, id });
    saveQuiz(id, doc);
    postMessage({
      agent: a,
      role: "agent",
      text: `[Review DB] 오늘 첫 퀴즈는 ${src.day.slice(5).replace("-", "/")}에 틀린 ${qs.length}문제 복습이에요.${CODE_QUIZ(a) ? " 틀린 함수의 개념을 확인하는 객관식으로 냈어요." : ""} ${restDay() ? "일요일이라 오늘은 새 주차 없이 복습만 해요(주차별 오답기출도 함께 풀어 보세요)." : "이걸 풀고 제출하면 다음 주차 퀴즈를 낼게요."}`,
    });
    scene.say(a, `오답 복습 ${qs.length}문제 출제!`, "ok");
    return id;
  } catch (e) {
    quizState.failAt[a] = Date.now();
    quizState.err = `${A.name}: 복습 퀴즈를 만들지 못했어요 (${e?.message || e}). 30분 뒤 다시 시도해요.`;
    return null;
  } finally {
    quizState.busy.delete(a);
    notify();
  }
}

// 일요일 복습: 그 주 성적표(주차별 1~3회차 합산) 기반. 크요롱 분석이 왔으면 "일요일 복습 퀴즈 출제 지시"대로, 안 왔으면 성적표의 틀린 개념만으로.
const sundayState = { warned: new Set() };

function weekCardsSummary(key, a) {
  const wk = periodQuizzes(key, a).filter((q) => !isSide(q)),
    weeks = [...new Set(wk.map((q) => String(q.week)))].sort((x, y) => Number(x) - Number(y));
  const lines = weeks.map((w) => {
    const l = wk.filter((q) => String(q.week) === w),
      sc = l.reduce((t, q) => t + (q.score || 0), 0),
      tot = l.reduce((t, q) => t + (q.questions?.length ?? 10), 0);
    return `${w}주차 「${l[0]?.title || lecOf(l[0])?.title || ""}」: ${l.map((q) => `${q.round}회차 ${scoreText(q)}`).join(" · ")} → 합계 ${sc}/${tot} (${tot ? Math.round((100 * sc) / tot) : 0}%)`;
  });
  const cnt = new Map(),
    wrongQs = [];
  wk.forEach((q) => {
    const c = q.card || scoreCard(q);
    c.wrong.forEach((x) => {
      if (x.concept) cnt.set(x.concept, (cnt.get(x.concept) || 0) + 1);
      wrongQs.push(`(${q.week}주차 ${q.round}회차) ${x.q}${x.concept ? ` → 개념: ${x.concept}` : ""}`);
    });
  });
  const concepts = [...cnt.entries()].sort((x, y) => y[1] - x[1]);
  const right = [...new Set(wk.flatMap((q) => (q.card || scoreCard(q)).right))].filter((c) => !cnt.has(c));
  return { wk, lines, concepts, wrongQs, right };
}

export async function makeSunReview(a, key, sunYmd, fromCards) {
  const id = examId(a, "w", sunYmd),
    bk = "sun:" + a;
  if (store.quizzes.has(id) || !runtime.sample || quizState.busy.has(bk)) return null;
  const A = CREW[a],
    gs = gasOf(key, a),
    order = gs
      .map((x) =>
        x.sundayOrder
          ? gs.length > 1
            ? `[${x.kind === "daily" ? x.week + "주차" : "주간"}] ${x.sundayOrder}`
            : x.sundayOrder
          : "",
      )
      .filter(Boolean)
      .join("\n"),
    sm = weekCardsSummary(key, a);
  const g = gs.length
    ? {
        weak: gs.flatMap((x) => x.weak || []),
        good: [...new Set(gs.flatMap((x) => x.good || []))],
        next: [...new Set(gs.flatMap((x) => x.next || []))],
      }
    : null;
  if (!sm.wk.length) return null;
  if (!sm.concepts.length && !g?.weak?.length) {
    if (!sundayState.warned.has(id)) {
      sundayState.warned.add(id);
      postMessage({
        agent: a,
        role: "agent",
        text: `[Review DB] 이번 주(${periodShort(key)}) ${A.subj} 퀴즈는 틀린 문제가 없어서 일요일 복습 퀴즈를 내지 않았어요. 잘했어요!`,
      });
    }
    return null;
  }
  quizState.busy.add(bk);
  notify();
  scene.say(a, g ? "크요롱 분석대로 일요일 복습 출제 중" : "성적표로 일요일 복습 출제 중", null);
  try {
    const weak = [...(g?.weak || []).map((w) => w.concept), ...sm.concepts.map(([c]) => c)]
      .filter((c, i, arr) => arr.indexOf(c) === i)
      .slice(0, 12);
    const fmt = CODE_QUIZ(a)
      ? `${CODE_NO_REF}\n[빈칸] code에 준비 코드, q에 "하려는 일: 빈칸 ____ 이 든 코드 한 줄". 답은 함수·메서드·인자 이름. [객관식] code에 실행할 코드, q에서 출력 예측·오류 원인·알맞은 코드를 묻는다.\nJSON만 답한다: {"questions":[{"kind":"blank","code":"준비 코드","q":"하려는 일: 빈칸 ____ 이 든 코드 한 줄","answer":"정답","point":"인정 표현"},{"kind":"choice","level":"쉬움|보통|어려움","code":"실행할 코드","q":"문제","options":["보기1","보기2","보기3","보기4"],"ans":0,"point":"핵심 개념"}]}`
      : `JSON만 답한다: {"questions":[{"kind":"blank","q":"____ 이 든 문장","answer":"정답","point":"인정 표현"},{"kind":"choice","level":"쉬움|보통|어려움","q":"문제","options":["보기1","보기2","보기3","보기4"],"ans":0,"point":"핵심 개념"}]}`;
    const prompt = sundayReviewPrompt({ A, key, order, fmt, weak, g, sm });
    const res = await runtime.sample.json(withNotices(prompt), { cache: false });
    const qs = parseQuizQs(res).slice(0, 10);
    if (!qs.length) throw new Error("복습 문제를 만들지 못했어요");
    if (store.quizzes.has(id)) return null;
    const mon = new Date(key + "T12:00:00"),
      sat = new Date(mon);
    sat.setDate(mon.getDate() + 5);
    const f = (x) => `${x.getMonth() + 1}/${x.getDate()}`;
    const doc = {
      agent: a,
      kind: "exam",
      examType: "week",
      week: "기출",
      title: `${f(mon)}~${f(periodSun(key))} 일요일 복습`,
      period: `${ymd(mon)}~${ymd(sat)}`,
      round: 1,
      date: ymd(new Date()),
      createdAt: nowIso(),
      type: "mixed",
      questions: qs,
      answers: [],
      results: [],
      status: "open",
      basedOn: order ? "analysis" : "cards",
      ...(order ? { sundayOrder: order.slice(0, 600) } : {}),
    };
    store.quizzes.set(id, { ...doc, id });
    saveQuiz(id, doc);
    postMessage({
      agent: a,
      role: "agent",
      text: `[Review DB] ${A.subj} 일요일 복습 퀴즈 ${qs.length}문제를 올렸어요. 이번 주 성적표(1~3회차 합산)${order ? "와 Nova가 전달한 크요롱의 출제 지시대로" : "의 틀린 개념으로(크요롱 분석이 아직 안 와서)"} 약한 개념 위주 변형 문제로 만들었어요.`,
    });
    scene.say(a, `일요일 복습 ${qs.length}문제 출제!`, "ok");
    return id;
  } catch (e) {
    quizState.failAt[a] = Date.now();
    quizState.err = `${A.name}: 일요일 복습 퀴즈를 만들지 못했어요 (${e?.message || e}). 30분 뒤 다시 시도해요.`;
    return null;
  } finally {
    quizState.busy.delete(bk);
    notify();
  }
}

// examTick이 1분마다 부른다(일요일부터 그 주 토요일까지 따라잡기).
function sunReviewTry(a, sun, mon) {
  const sunYmd = ymd(sun),
    key = ymd(mon);
  if (
    store.quizzes.has(examId(a, "w", sunYmd)) ||
    quizState.busy.has("sun:" + a) ||
    Date.now() - (quizState.failAt[a] || 0) < 30 * 60e3
  )
    return;
  const g = gasOf(key, a).length,
    d = new Date(),
    isSun = d.getDay() === 0;
  const req = store.grades.get(`req-${key}`),
    noMail = !gmail.gm || req?.status === "failed";
  // 분석이 왔으면 바로, 안 왔으면 일요일 12:00(메일을 못 보내면 바로)부터 성적표만으로
  if (g || !isSun || d.getHours() >= 12 || noMail) makeSunReview(a, key, sunYmd, !g);
}
