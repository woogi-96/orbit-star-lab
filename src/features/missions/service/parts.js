import { CREW, KINDS, STATE_LABEL } from "../../../core/crew.js";
import { FILE_EXTS } from "../../../core/files.js";

export const partsByTask = new WeakMap();
export const partsOf = (t) => partsByTask.get(t) || [];

export function addPart(task, { title, kind, content, file_type }) {
  const p = {
    agent: task.agent,
    title: String(title || "제목 없는 결과물").slice(0, 120),
    kind: KINDS.includes(kind) ? kind : String(kind || "결과물").slice(0, 20),
    ext: FILE_EXTS.includes(file_type) ? file_type : "md",
    content: String(content || "").slice(0, 60000),
  };
  partsByTask.set(task, [...partsOf(task), p]);
  task.parts = partsOf(task).length;
  return p;
}

// 우기 지시(2026-12-24): 여러 일을 받으면 Nova가 순서를 정해 하나씩 진행하고, 다른 Crew는 차례를 기다린다.
// list = [{ raw: 원래 번호, uses: [원래 번호], t: 할 일 }] (실행 순서). 앞에 있는 일만 재료로 쓸 수 있다.
export function numberTasks(list) {
  const at = new Map(list.map((x, i) => [x.raw, i + 1]));
  return list.map((x, i) => ({
    ...x.t,
    no: i + 1,
    uses: [...new Set((Array.isArray(x.uses) ? x.uses : []).map((n) => at.get(Number(n))).filter((n) => n && n <= i))],
  }));
}
export const crewNames = (l) => [...new Set(l.map((t) => CREW[t.agent].name))].join(" · ");
export const titleShort = (t) =>
  String(partsOf(t)[0]?.title || "결과물")
    .replace(/\s+/g, " ")
    .slice(0, 24);

// Nova gathers every reviewed crew result into one capsule for 우기 (built here, no extra AI call).
export const filedParts = new WeakMap(); // 결재가 나서 이미 올린 캡슐
export const crewNote = (m, list) =>
  [
    m.summary,
    ...list.map(
      (x) =>
        `${CREW[x.agent].name}: ${STATE_LABEL[x.status]}${x.reviewNote ? ` · ${x.reviewNote}` : ""}${x.rejections ? ` · 반려 후 재작업 ${x.rejections}회` : ""}`,
    ),
  ]
    .filter(Boolean)
    .join("\n");
