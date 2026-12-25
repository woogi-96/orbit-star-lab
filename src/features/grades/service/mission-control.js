import { toPlain } from "../../../core/files.js";
import { notify, store } from "../../../core/store.js";
import { openDialog } from "../../navigation/service/navigation.js";
import { QZ_AGENTS, gradedList, quizList } from "../../quizzes/service/quizzes.js";
import { saveGrade } from "../repository.js";

export const missionControl = { seen: Number(localStorage.getItem("orbit.mcSeen") || 0), day: null, why: new Set() };
export const mcNew = () =>
  QZ_AGENTS.reduce(
    (n, a) =>
      n +
      gradedList(a).filter((q) => Date.parse(q.gradedAt || 0) > missionControl.seen).length +
      quizList(a).filter((q) => q.report && Date.parse(q.report.at || 0) > missionControl.seen).length,
    0,
  );

export function openMC() {
  openDialog("mcPanel");
  notify();
  missionControl.seen = Date.now();
  try {
    localStorage.setItem("orbit.mcSeen", String(missionControl.seen));
  } catch {}
}
export const masteryClass = (t) =>
  /먼저|우선|시급/.test(t || "") ? "red" : /권장|복습/.test(t || "") ? "yel" : /잘함|좋|완벽/.test(t || "") ? "grn" : "non";

export function checkGradeItem(docId, i, on) {
  const d0 = store.grades.get(docId);
  if (!d0) return;
  d0.checks = { ...(d0.checks || {}), [i]: on };
  const { id, ...d } = d0;
  saveGrade(id, toPlain(d));
  notify();
}
