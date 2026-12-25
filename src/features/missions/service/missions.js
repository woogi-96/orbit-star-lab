import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { capsuleList } from "../../capsules/service/capsules.js";
import { saveMission } from "../repository.js";

export const missionList = () => {
  const m = new Map(store.missions);
  store.live.forEach((v, k) => m.set(k, v.m));
  return [...m.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
};

// 우기 지시(2026-12-21): 성적 분석을 게시할 때 Nova가 자리에서 컴퓨터 업무를 하는 것처럼 보이게 한다.
const deskNotes = new Map();

export function deskWork(id, text, ms = 6000) {
  const until = Date.now() + ms;
  deskNotes.set(id, { text, until });
  try {
    scene.sync();
  } catch {}
  setTimeout(() => {
    if (deskNotes.get(id)?.until === until) {
      deskNotes.delete(id);
      try {
        scene.sync();
      } catch {}
    }
  }, ms + 50);
}

export function agentState(id) {
  const dw = deskNotes.get(id);
  if (dw && dw.until > Date.now()) return { state: "running", task: { task: dw.text, steps: [{ text: dw.text }] }, desk: true };
  for (const m of missionList()) {
    const t =
      store.live.has(m.id) && (m.tasks || []).find((x) => x.agent === id && (x.status === "running" || x.status === "queued"));
    if (t) return { state: t.status, task: t, mission: m };
  }
  if (id === "manager") {
    const pm = missionList().find((m) => store.live.has(m.id) && m.status === "planning");
    if (pm) return { state: "running", task: { task: pm.goal, steps: pm.log }, mission: pm, planning: true };
  }
  for (const m of missionList()) {
    const t = (m.tasks || [])
      .slice()
      .reverse()
      .find((x) => x.agent === id);
    if (t) return { state: t.status === "running" || t.status === "queued" ? "stopped" : t.status, task: t, mission: m };
  }
  return { state: "idle" };
}
export const novaOn = () => [...store.live.values()].some((r) => r.m.chat === "manager");
export const busy = (id) => {
  const s = agentState(id).state;
  return s === "running" || s === "queued";
};
export const hasOrder = (m) => (m.tasks || []).filter((t) => t.no).length > 1; // 순서가 있는 업무인지

export function history(agent, beforeIso) {
  const msgs = [...store.talk.values()]
    .filter((m) => m.agent === agent && m.role !== "system" && String(m.createdAt) < beforeIso)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .slice(-6);
  return msgs.length
    ? msgs.map((m) => `${m.role === "user" ? "우기" : "나"}: ${String(m.text).slice(0, 600)}`).join("\n")
    : "(이전 대화 없음)";
}

export function sync(run) {
  const m = run.m;
  m.updatedAt = nowIso();
  saveMission(m.id, toPlain(m));
  notify();
}
export const missionCapsules = (run) => capsuleList().filter((s) => s.missionId === run.m.id);
export const revisionInfo = (c) => ({
  id: c.id,
  missionId: c.missionId || "",
  title: c.title || "",
  kind: c.kind || "",
  ext: c.ext || "md",
  agent: c.agent,
  ...(c.filename ? { filename: c.filename } : {}),
  ...(c.kyoCheck ? { kyoCheck: c.kyoCheck } : {}),
  content: String(c.content || "").slice(0, 40000),
});
