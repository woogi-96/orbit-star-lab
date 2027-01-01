import { CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { codeExplainPrompt } from "../../practice/prompts.js";
import { makeCodeRound } from "../../practice/service/code-quiz.js";
import { gradeDailyCheck } from "../../grades/service/daily-mail.js";
import { roundReport } from "../../grades/service/round-report.js";
import { withNotices } from "../../notices/service/board.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { gradeQuizPrompt, noteFeedbackPrompt } from "../prompts.js";
import { saveQuiz } from "../repository.js";
import { makeQuiz } from "./make.js";
import {
  QZ_DAY_MAX,
  codeRoundGo,
  codeRoundWord,
  hasCodeRounds,
  isCodeQuiz,
  isExam,
  isNote,
  isReview,
  isSide,
  lecOf,
  nextLecture,
  qLabel,
  quizState,
  restDay,
  roundGo,
  roundWord,
  todayQuiz,
} from "./quizzes.js";

// 우기 지시(2026-12-23): 정리글을 Nova가 담당 Crew에게 전달 → Crew가 제대로 이해했는지 확인해 3회차 화면에 코멘트 → 우기가 승인해야 그날 퀴즈가 끝난다.
export async function finishNote(id) {
  const qz = store.quizzes.get(id),
    key = "grade:" + id;
  if (!qz || quizState.busy.has(key) || qz.status === "graded" || qz.check) return;
  const A = CREW[qz.agent],
    mine = String(quizState.draft[id]?.[0] ?? qz.answers?.[0] ?? "")
      .trim()
      .slice(0, 3000);
  if (!mine) {
    quizState.err = hasCodeRounds(qz) ? "코드가 하는 일을 한 줄이라도 적어 주세요." : "오늘 배운 내용을 한 줄이라도 적어 주세요.";
    notify();
    return;
  }
  quizState.busy.add(key);
  quizState.err = "";
  qz.answers = [mine];
  notify();
  try {
    if (!runtime.sample) throw new Error("Claude에 연결되지 않았어요");
    scene.novaTo(
      qz.agent,
      `${A.name}, 우기 ${hasCodeRounds(qz) ? "코드 설명이야" : "정리글이야"}. 확인해 줘!`,
      "네, 꼼꼼히 읽어 볼게요",
    );
    const n = qz.note || {},
      lec = lecOf(qz);
    const res = await runtime.sample.json(
      withNotices(
        hasCodeRounds(qz)
          ? codeExplainPrompt({ A, qz, mine, lab: store.lib.get(qz.lib) })
          : noteFeedbackPrompt({ A, qz, mine, n, lec }),
      ),
      { cache: false },
    );
    const T = (x, k = 500) =>
        String(x || "")
          .trim()
          .slice(0, k),
      L = (x) => (Array.isArray(x) ? x : []);
    const check = {
      right: L(res?.right)
        .map((x) => T(x))
        .filter(Boolean)
        .slice(0, 5),
      fix: L(res?.fix)
        .map((x) => ({ mine: T(x?.mine, 200), correct: T(x?.correct) }))
        .filter((x) => x.correct)
        .slice(0, 6),
      missing: L(res?.missing)
        .map((x) => T(x))
        .filter(Boolean)
        .slice(0, 4),
      comment: T(res?.comment),
      at: nowIso(),
    };
    if (!check.comment && !check.right.length && !check.fix.length && !check.missing.length)
      throw new Error("코멘트를 받지 못했어요");
    Object.assign(qz, { answers: [mine], check });
    const { id: _id, ...doc } = qz;
    saveQuiz(id, toPlain(doc));
    delete quizState.draft[id];
    scene.say(qz.agent, "3회차 화면에 코멘트 남겼어요!", "ok");
    notify();
  } catch (e) {
    quizState.err =
      e?.code === "rate_limited"
        ? "Claude 사용량 한도에 걸렸어요. 잠시 뒤 다시 눌러 주세요."
        : `정리를 확인하지 못했어요 (${e?.message || e}). 쓴 글은 그대로 있으니 다시 눌러 주세요.`;
  } finally {
    quizState.busy.delete(key);
    notify();
  }
}

// 승인: 여기서 그날 퀴즈가 끝난다.
export function approveNote(id) {
  const qz = store.quizzes.get(id);
  if (!qz?.check || qz.status === "graded") return;
  const A = CREW[qz.agent];
  Object.assign(qz, { results: [], score: 0, analysis: "", status: "graded", gradedAt: nowIso(), mastered: true });
  const { id: _id, ...doc } = qz;
  saveQuiz(id, toPlain(doc));
  if (hasCodeRounds(qz)) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[Review DB] ${A.name}: 우기가 3회차 코멘트를 확인하고 승인해서 「${qz.title}」이 끝났어요.`,
    });
    scene.say(qz.agent, `승인 확인! ${qz.title} 완료!`, "ok");
    quizState.err = "";
    notify();
    return;
  }
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[Review DB] ${A.name}: 우기가 3회차 코멘트를 확인하고 승인해서 ${A.subj} ${qz.week}주차가 끝났어요. 다음에는 다음 주차로 넘어가요.`,
  });
  scene.say(qz.agent, `승인 확인! ${qz.week}주차 완료!`, "ok");
  quizState.err = "";
  notify();
  try {
    gradeDailyCheck(qz);
  } catch {}
  roundReport(qz);
}

export async function gradeQuiz(id) {
  if (isNote(store.quizzes.get(id))) return finishNote(id);
  const qz = store.quizzes.get(id),
    key = "grade:" + id;
  if (!qz || !runtime.sample || quizState.busy.has(key) || qz.status === "graded") return;
  const answers = qz.questions.map((_, i) => String(quizState.draft[id]?.[i] ?? qz.answers?.[i] ?? "").trim());
  if (!answers.some(Boolean)) {
    quizState.err = "답을 하나 이상 적어 주세요.";
    notify();
    return;
  }
  quizState.busy.add(key);
  quizState.err = "";
  qz.answers = answers;
  notify();
  const A = CREW[qz.agent];
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[Review DB] 우기가 ${A.subj} ${qLabel(qz)} 답안을 제출했어요. ${A.name}에게 전달해서 채점과 오답 분석을 맡길게요.`,
  });
  scene.say("manager", `${A.name}에게 답안 전달`, "ok");
  scene.say(qz.agent, `Nova에게 답안 받음 · 채점 중`, null);
  try {
    const blank = qz.type === "blank" || qz.type === "mixed";
    const pick = (q, i) => q.options?.[+answers[i]] ?? "(안 고름)";
    const prompt =
      gradeQuizPrompt({ A, blank, qz }) +
      qz.questions
        .map(
          (q, i) =>
            (q.code ? `${i + 1}번 코드:\n${q.code}\n` : "") +
            (q.kind === "write"
              ? `${i + 1}. [코드 작성] 과제: ${q.q}\n모범 코드:\n${q.answer}\n채점 핵심: ${q.point}\n우기 코드:\n${answers[i] || "(빈칸)"}`
              : q.kind === "choice"
                ? `${i + 1}. [객관식·${q.level}] 문제: ${q.q}\n보기: ${q.options.map((o, k) => `${k + 1}) ${o}`).join(" ")}\n정답: ${q.ans + 1}) ${q.answer}\n우기 선택: ${answers[i] === "" ? "(안 고름)" : `${+answers[i] + 1}) ${pick(q, i)}`} → ${String(q.ans) === answers[i] ? "정답" : "오답"}`
                : `${i + 1}. 문제: ${q.q}\n${blank ? "정답" : "모범 답안"}: ${q.answer}\n${blank ? "인정 표현" : "채점 핵심"}: ${q.point}\n우기 답: ${answers[i] || "(빈칸)"}`),
        )
        .join("\n\n");
    const res = await runtime.sample.json(withNotices(prompt), { cache: false });
    if (!Array.isArray(res?.results)) throw new Error("채점 결과를 받지 못했어요");
    const norm = (t) =>
      String(t || "")
        .toLowerCase()
        // 코드에서는 괄호와 점도 답의 일부다(df.shape와 df.shape()는 다르다)
        .replace(isCodeQuiz(qz) ? /[\s'"]/g : /[\s·.,()\-_'"]/g, "");
    const exact = (q, i) =>
      blank &&
      q.kind !== "write" &&
      !!answers[i] &&
      [q.answer, ...String(q.point || "").split(",")].some((t) => norm(t) && norm(t) === norm(answers[i]));
    const rs = qz.questions.map((q, i) => ({
      ok:
        q.kind === "choice"
          ? answers[i] !== "" && String(q.ans) === answers[i]
          : exact(q, i) || (!!res.results[i]?.ok && !!answers[i]),
      feedback: String(res.results[i]?.feedback || (answers[i] ? "" : "답을 적지 않았어요.")),
    }));
    // 글자가 똑같아 정답 처리했는데 채점 설명은 오답이라고 적힌 경우, 엇갈리는 설명은 보여 주지 않는다
    rs.forEach((r, i) => {
      if (r.ok && qz.questions[i].kind !== "choice" && res.results[i]?.ok === false) r.feedback = "";
    });
    rs.forEach((r, i) => {
      const c = String(res.results[i]?.concept || "")
        .replace(/\s+/g, " ")
        .trim();
      if (c) r.concept = c.slice(0, 60);
    });
    const score = rs.filter((r) => r.ok).length;
    const analysis = score === rs.length ? "" : String(res.analysis || "").slice(0, 1200);
    Object.assign(qz, {
      answers,
      results: rs,
      score,
      analysis,
      status: "graded",
      expl: true,
      gradedAt: nowIso(),
      mastered: score === rs.length,
    });
    const { id: _id, ...doc } = qz;
    saveQuiz(id, toPlain(doc));
    delete quizState.draft[id];
    if (!isCodeQuiz(qz))
      postMessage({
        agent: qz.agent,
        role: "agent",
        text: `[Mission Control] ${A.subj} ${qLabel(qz)} 결과 ${score}/${rs.length}을(를) 결과판에 올렸어요.`,
      });
    scene.say(
      qz.agent,
      isCodeQuiz(qz) ? `코드 퀴즈 ${score}/${rs.length}` : `Mission Control에 결과 게시 ${score}/${rs.length}`,
      "ok",
    );
    notify();
    try {
      gradeDailyCheck(qz);
    } catch {}
    if (!isSide(qz) && qz.round >= QZ_DAY_MAX) roundReport(qz);
    if (hasCodeRounds(qz)) {
      const next = qz.round + 1;
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Review DB] ${A.name} 채점 결과: ${qLabel(qz)} ${score}/${rs.length}. 이어서 ${next}회차(${codeRoundWord(next)})를 준비해요. 결과 화면의 "${codeRoundGo(next)}"를 눌러 주세요.`,
      });
      quizState.busy.delete(key);
      notify();
      await makeCodeRound(qz);
    } else if (isExam(qz)) {
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Review DB] ${A.name} 채점 결과: ${A.subj} ${qz.title} ${score}/${rs.length}.${qz.mastered ? " 모두 맞혔어요!" : ` 틀린 ${rs.length - score}문제의 해설을 Review DB에서 확인해 보세요.`}`,
      });
      scene.say(qz.agent, `${qz.title} ${score}/${rs.length}`, qz.mastered ? "ok" : null);
    } else if (isReview(qz)) {
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Review DB] ${A.name} 채점 결과: ${A.subj} 전날 오답 복습 ${score}/${rs.length}.${qz.mastered ? " 모두 해결했어요!" : ` 아직 틀린 ${rs.length - score}문제는 내일 다시 복습해요.`} 이제 ${A.name}가 오늘 주차 퀴즈를 낼게요.`,
      });
      scene.say(qz.agent, qz.mastered ? "전날 오답 모두 해결!" : `복습 ${score}/${rs.length}`, qz.mastered ? "ok" : null);
      quizState.busy.delete(key);
      notify();
      // 오늘 복습을 끝냈을 때만 다음 주차로 (지난 날 복습을 늦게 풀어도, 일요일에도 새 주차는 안 냄)
      if (!offDuty() && !restDay() && qz.date === ymd(new Date()) && !todayQuiz(qz.agent)) {
        const lec = nextLecture(qz.agent);
        if (lec) makeQuiz(qz.agent, lec, 1, null);
      }
    } else if (qz.round >= QZ_DAY_MAX) {
      postMessage({
        agent: qz.agent,
        role: "agent",
        text: `[Review DB] ${qz.week}주차 ${qz.round}회차 ${score}/${rs.length}. ${QZ_DAY_MAX}회차까지 다 풀었어요! ${qz.week}주차 끝, 다음 출근 때 다음 주차 퀴즈를 낼게요.${qz.mastered ? "" : ` 틀린 ${rs.length - score}문제는 내일 첫 퀴즈에서 복습해요.`}`,
      });
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Review DB] ${A.name} 채점 결과: ${A.subj} ${qz.week}주차 ${qz.round}회차 ${score}/${rs.length}. ${QZ_DAY_MAX}회차까지 모두 풀어서 ${qz.week}주차 완료! 내일은 다음 주차로 넘어가요.`,
      });
      scene.say(qz.agent, `${qz.week}주차 ${QZ_DAY_MAX}회차 완료!`, "ok");
    } else {
      postMessage({
        agent: qz.agent,
        role: "agent",
        text: qz.mastered
          ? `[Review DB] ${qz.week}주차 ${qz.round}회차 ${score}/${rs.length}, 모두 맞혔어요! 이어서 ${qz.round + 1}회차(${roundWord(qz.round + 1)})를 준비할게요. 다 만들면 결과 화면의 "${roundGo(qz.round + 1)}"를 눌러 주세요.`
          : `[Review DB] ${qz.week}주차 ${qz.round}회차 ${score}/${rs.length}. 오답 분석: ${analysis || "틀린 문제의 핵심 개념을 다시 확인해야 해요."}\n이 분석을 바탕으로 ${qz.week}주차 ${qz.round + 1}회차(${roundWord(qz.round + 1)})를 준비할게요. ${QZ_DAY_MAX}회차까지 마쳐야 다음 주차로 넘어가요. 다 만들면 결과 화면의 "${roundGo(qz.round + 1)}"를 눌러 주세요.`,
      });
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Review DB] ${A.name} 채점 결과: ${A.subj} ${qz.week}주차 ${qz.round}회차 ${score}/${rs.length}. ${qz.mastered ? `모두 정답이지만 ${QZ_DAY_MAX}회차까지 마쳐야 해서` : `틀린 ${rs.length - score}문제를 분석해서`} ${A.name}가 ${qz.round + 1}회차(${roundWord(qz.round + 1)})를 준비해요.`,
      });
      scene.say("manager", `${A.name} 채점 ${score}/${rs.length} · ${qz.round + 1}회차 준비`, null);
      quizState.busy.delete(key);
      notify();
      // 채점 결과를 보는 중에 다음 회차로 화면을 넘기지 않음 — 결과 화면의 "N회차 풀기"를 눌러야 넘어감
      await makeQuiz(qz.agent, lecOf(qz), qz.round + 1, qz);
    }
  } catch (e) {
    quizState.err =
      e?.code === "rate_limited"
        ? "Claude 사용량 한도에 걸렸어요. 잠시 뒤 다시 제출해 주세요."
        : `채점하지 못했어요 (${e?.message || e}). 답은 그대로 있으니 다시 제출해 주세요.`;
    scene.say(qz.agent, "채점 실패", "err");
  } finally {
    quizState.busy.delete(key);
    notify();
  }
}
