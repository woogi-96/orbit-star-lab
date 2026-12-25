import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { saveProfile } from "../../../platform/database.js";
import { runtime } from "../../../platform/runtime.js";
import { orderCrew } from "../../crew/service/nova-notices.js";
import { postMessage } from "../../talk/service/talk.js";
import { judgePrompt, stylePrompt } from "../prompts.js";

export function rememberFeedback(text, agent) {
  const fb = [
    ...(store.profile.feedback || []),
    { text: String(text).replace(/\s+/g, " ").slice(0, 200), agent, at: nowIso() },
  ].slice(-20);
  store.profile = { ...store.profile, feedback: fb };
  saveProfile();
}

// Nova learns from every approve/reject 우기 makes: what was asked, what came back, and why it passed or failed.
const judgeState = { busy: false };
export const JUDGE_RE = /(승인|반려|결재)\S*.{0,20}(학습|배워|기준)/;

function decisionOf(s, verdict, reason) {
  const goal = store.missions.get(s.missionId)?.goal || "";
  return {
    verdict,
    agent: s.agent,
    title: String(s.title || "").slice(0, 120),
    kind: s.kind || "",
    ext: s.ext || "",
    request: String(goal)
      .replace(/원래 요청:[\s\S]*/, "")
      .replace(/\s+/g, " ")
      .slice(0, 240),
    reason: String(reason || "")
      .replace(/\s+/g, " ")
      .slice(0, 200),
    head: String(s.content || "")
      .replace(/\s+/g, " ")
      .slice(0, 160),
    at: nowIso(),
  };
}

export function rememberDecision(s, verdict, reason) {
  if (!s || s.wrongNote) return; // 18:00 성적표 is a routine report, not crew work
  const ds = [...(store.profile.decisions || []), decisionOf(s, verdict, reason)].slice(-60);
  store.profile = { ...store.profile, decisions: ds, judgeNew: (store.profile.judgeNew || 0) + 1 };
  saveProfile();
  if (store.profile.judgeNew >= 5 && runtime.sample && !judgeState.busy) learnJudge(false);
}

// First time: build the log from what is already on record (approved capsules + past rejection reasons).
function seedDecisions() {
  const ok = [...store.scrolls.values()]
    .filter((s) => s.review === "approved" && !s.wrongNote)
    .sort((a, b) => String(a.reviewedAt || a.createdAt).localeCompare(String(b.reviewedAt || b.createdAt)))
    .map((s) => ({ ...decisionOf(s, "approved", ""), at: s.reviewedAt || s.createdAt }));
  const ng = (store.profile.feedback || []).map((f) => ({
    verdict: "rejected",
    agent: f.agent,
    title: "",
    kind: "",
    ext: "",
    request: "",
    reason: String(f.text || "").slice(0, 200),
    head: "",
    at: f.at,
  }));
  return [...ok, ...ng].sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-60);
}
export const decLine = (d) =>
  `- [${d.verdict === "approved" ? "승인" : "반려"}] ${CREW[d.agent]?.name || d.agent}${d.request ? ` · 요청: ${d.request}` : ""}${d.title ? ` · 결과물: 「${d.title}」(${d.kind}${d.ext ? ", ." + d.ext : ""})` : ""}${d.reason ? ` · 우기의 말: ${d.reason}` : ""}`;

export async function learnJudge(first) {
  if (judgeState.busy || !runtime.sample) return;
  judgeState.busy = true;
  scene.say("manager", "우기 결재 기록 학습 중", null);
  const ds = store.profile.decisions || [];
  const prompt = judgePrompt({ ds });
  try {
    const r = await runtime.sample.json(prompt, { cache: false });
    const judge = String(r?.judge || "")
      .trim()
      .slice(0, 3000);
    if (!judge) throw new Error("empty");
    store.profile = { ...store.profile, judge, judgeAt: nowIso(), judgeNew: 0 };
    saveProfile();
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[결재 기준 학습] ${String(r.report || "우기의 승인·반려 기록으로 결재 기준을 정리했어요.").trim()}\n\n지금 쓰는 결재 기준 (승인 ${ds.filter((d) => d.verdict === "approved").length}건 · 반려 ${ds.filter((d) => d.verdict === "rejected").length}건 학습):\n${judge}`,
    });
    if (first || !store.profile.gateAt) orderCrew();
  } catch {
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[결재 기준 학습] 이번에는 정리하지 못했어요. 잠시 뒤 다시 해 볼게요.",
    });
  }
  judgeState.busy = false;
  scene.say("manager", "결재 기준 학습 완료", "ok");
}

export function judgeTick() {
  if (!store.loaded || !store.profileLoaded || !store.db || !runtime.sample || judgeState.busy || store.profile.judgeAt) return;
  if (!store.profile.decisions) {
    store.profile = { ...store.profile, decisions: seedDecisions(), judgeNew: 0 };
    saveProfile();
  }
  learnJudge(true);
}
export const STYLE_RE =
  /(내|나의|우기)?\s*(스타일|성향|취향|습관|선호)\S*\s*(을|를)?\s*.{0,12}(학습|파악|분석|업데이트|정리|기억|다시\s*배워)/;

export async function learnStyle() {
  const reqs = [...store.talk.values()]
    .filter((m) => m.role === "user" && m.text)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .slice(-80)
    .map(
      (m) =>
        `- [${String(m.createdAt).slice(0, 10)} → ${CREW[m.agent]?.name || m.agent}] ${String(m.text)
          .replace(/\n+/g, " ")
          .replace(/원래 요청:.*/, "")
          .slice(0, 260)}`,
    );
  const done = [...store.scrolls.values()].slice(-30).map((c) => `- ${c.title}${c.type ? ` (${c.type})` : ""}`);
  scene.say("manager", "우기 스타일 학습 중", null);
  const prompt = stylePrompt({ reqs, done });
  try {
    const r = await runtime.sample.json(prompt, { cache: false });
    const learned = String(r?.learned || "")
      .trim()
      .slice(0, 2500);
    if (!learned) throw new Error("empty");
    store.profile = { ...store.profile, learned, learnedAt: nowIso() };
    saveProfile();
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[스타일 학습] ${String(r.report || "우기 스타일 메모를 새로 정리했어요.").trim()}\n\n지금 기억하는 우기 스타일:\n${learned}`,
    });
  } catch {
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[스타일 학습] 이번에는 정리하지 못했어요. 잠시 뒤 다시 말씀해 주세요.",
    });
  }
  scene.say("manager", "스타일 학습 완료", "ok");
}
