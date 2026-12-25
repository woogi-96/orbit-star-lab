import { CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveQuiz } from "../../quizzes/repository.js";
import {
  QZ_AGENTS,
  QZ_DAY_MAX,
  isSide,
  lecOf,
  mineText,
  quizList,
  quizState,
  rightText,
  scoreText,
} from "../../quizzes/service/quizzes.js";
import { postMessage } from "../../talk/service/talk.js";
import { roundReportPrompt } from "../prompts.js";

export const roundReports = { busy: new Set(), failAt: {} };

export async function roundReport(last) {
  const a = last.agent,
    A = CREW[a];
  if (!runtime.sample || roundReports.busy.has(a) || last.report) return;
  const chain = quizList(a)
    .filter((q) => !isSide(q) && q.status === "graded" && q.date === last.date && String(q.week) === String(last.week))
    .sort((x, y) => x.round - y.round);
  if (chain.length < QZ_DAY_MAX) return;
  roundReports.busy.add(a);
  notify();
  scene.say(a, `${last.week}주차 ${QZ_DAY_MAX}회차 분석 보고서 작성 중`, null);
  try {
    const lines = chain.flatMap((q) =>
      q.questions.map(
        (qq, i) =>
          `[${q.round}회차 ${i + 1}번 · ${qq.kind === "choice" ? `객관식 ${qq.level || ""}` : "빈칸"}] ${q.results?.[i]?.ok ? "맞음" : "틀림"}\n문제: ${qq.q}\n정답: ${rightText(qq)} / 우기 답: ${mineText({ q: qq, mine: q.answers?.[i] ?? "" })}`,
      ),
    );
    const lec = lecOf(last);
    const res = await runtime.sample.json(roundReportPrompt({ A, last, chain, lines, lec }), { cache: false });
    if (!res || (!res.summary && !res.often)) throw new Error("분석 결과가 비어 있어요");
    last.report = {
      summary: String(res.summary || ""),
      trend: String(res.trend || ""),
      often: Array.isArray(res.often) ? res.often.slice(0, 8) : [],
      always: Array.isArray(res.always) ? res.always.slice(0, 8) : [],
      next: String(res.next || ""),
      rounds: chain.map((q) => `${q.round}회차 ${scoreText(q)}`),
      at: nowIso(),
    };
    const { id: _id, ...doc } = last;
    saveQuiz(last.id, toPlain(doc));
    postMessage({
      agent: a,
      role: "agent",
      text: `[Mission Control] ${last.week}주차 1~${chain.length}회차를 모두 풀어서 분석 보고서를 올렸어요. 자주 틀린 개념 ${last.report.often.length}개, 항상 맞힌 개념 ${last.report.always.length}개를 정리했어요.`,
    });
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[Mission Control] ${A.name}가 ${A.subj} ${last.week}주차 ${chain.length}회차 분석 보고서를 올렸어요(${last.report.rounds.join(" → ")}). Mission Control 결과판 맨 위에서 확인해 주세요.`,
    });
    scene.say(a, "분석 보고서 게시!", "ok");
    try {
      if (window.Notification && Notification.permission === "granted")
        new Notification(`${A.name} · Mission Control`, {
          body: `${last.week}주차 ${chain.length}회차 분석 보고서가 올라왔어요`,
        });
    } catch {}
  } catch (e) {
    roundReports.failAt[a] = Date.now();
    postMessage({
      agent: a,
      role: "system",
      text: `분석 보고서를 만들지 못했어요 (${e?.message || e}). Mission Control에서 "보고서 다시 만들기"를 눌러 주세요.`,
    });
    scene.say(a, "보고서 작성 실패", "err");
  } finally {
    roundReports.busy.delete(a);
    notify();
  }
}

/** 페이지를 닫은 사이에 끝났거나 한 번 실패한 회차 분석을 다시 만든다. */
export function roundReportTick() {
  if (!runtime.sample || !quizState.loaded) return;
  QZ_AGENTS.forEach((a) => {
    if (roundReports.busy.has(a) || Date.now() - (roundReports.failAt[a] || 0) < 30 * 60e3) return;
    const waiting = quizList(a)
      .filter(
        (x) =>
          !isSide(x) &&
          x.status === "graded" &&
          x.round >= QZ_DAY_MAX &&
          !x.report &&
          Date.now() - Date.parse(x.gradedAt || 0) < 7 * 864e5,
      )
      .sort((x, y) => String(y.gradedAt).localeCompare(String(x.gradedAt)));
    if (waiting[0]) roundReport(waiting[0]);
  });
}
