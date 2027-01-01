import { CREW } from "../../../core/crew.js";
import { base64ToBytes, isMarkdownExt, toPlain } from "../../../core/files.js";
import { closeDialogs, openDrawer, requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { markCapsuleSeen, removeCapsule, saveCapsule } from "../repository.js";

export const capsuleList = () =>
  [...store.scrolls.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
export const reviewOf = (s) => s.review || "pending";
export const approvedAt = (s) => String(s.reviewedAt || s.createdAt);
export const monthOf = (at) => ymd(new Date(at)).slice(0, 7);

// 우기 지시(2026-12-20): StarCapsule에서 승인된 파일은 모든 Crew가 열어 볼 수 있다(공용 자료).
const approvedCaps = () =>
  [...store.scrolls.values()]
    .filter((s) => reviewOf(s) === "approved" && !s.wrongNote)
    .sort((a, b) => String(b.reviewedAt || b.createdAt).localeCompare(String(a.reviewedAt || a.createdAt)));
const capLine = (s) =>
  `- ${s.id} · 「${s.title}」 (.${s.ext || "md"} · ${CREW[s.agent]?.name || s.agent} · ${String(s.reviewedAt || s.createdAt).slice(0, 10)})`;

export function approvedHint() {
  const list = approvedCaps().slice(0, 40);
  return list.length
    ? `\n\nStarCapsule 승인 파일(우기가 승인한 공용 자료, 모든 Crew가 열어 볼 수 있다. 필요하면 read_capsule에 id를 넣어 읽는다):\n${list.map(capLine).join("\n")}`
    : "";
}

// 도구 없이 일할 때: 메시지가 승인 파일 제목이나 "캡슐/승인 파일"을 말하면 그 파일 내용을 붙여 준다.
function approvedFor(text) {
  const t = String(text || ""),
    list = approvedCaps();
  if (!list.length) return [];
  const norm = (x) =>
      String(x)
        .replace(/[\s「」『』\[\]()·.,:-]/g, "")
        .toLowerCase(),
    nt = norm(t);
  let hit = list.filter((s) => {
    const n = norm(s.title);
    return n.length >= 4 && (nt.includes(n) || (n.includes(nt.slice(0, 12)) && nt.length >= 6));
  });
  if (!hit.length && /승인(된)?\s*(파일|캡슐|자료)|캡슐에\s*있는|StarCapsule/i.test(t)) hit = list.slice(0, 2);
  return hit.slice(0, 3);
}

export function approvedBody(run, task) {
  if (runtime.toolsOK) return "";
  const hits = approvedFor(`${run.m.goal} ${task.task || ""}`);
  if (!hits.length) return "";
  task.steps.push({ t: nowIso(), text: `📦 승인 파일 ${hits.map((x) => `「${x.title}」`).join(", ")} 여는 중` });
  return `\n\n<승인 파일 내용 설명="우기가 StarCapsule에서 승인한 파일">\n${hits.map((x) => `### 「${x.title}」 (.${x.ext || "md"} · ${CREW[x.agent]?.name || x.agent})\n${String(x.content).slice(0, 8000)}`).join("\n\n")}\n</승인 파일 내용>`;
}

// 열어 본 캡슐: 열어 본 기록이 있거나 이미 승인한 것(승인은 열어야 할 수 있다). 확인·수정 중인 것은 뺀다.
export const isSeen = (x) => reviewOf(x) !== "draft" && (!!x.seenAt || reviewOf(x) === "approved");
export const clearableCapsules = () =>
  capsuleList().filter((x) => reviewOf(x) === ui.capFilter && (ui.capAgent === "all" || x.agent === ui.capAgent) && isSeen(x));

export function setCapsulePanel(open) {
  ui.capsulesOpen = open;
  requestFocus(open ? "capClose" : "office");
  notify();
}

export function showCapsules() {
  ui.capFlash = performance.now() + 1500;
  closeDialogs();
  setCapsulePanel(true);
}

// Code capsules (.sql / .py) are saved without markdown fences.
export function codeBody(s) {
  const m = String(s.content).match(/```[^\n]*\n([\s\S]*?)```/);
  return (m ? m[1] : String(s.content)).trimEnd();
}

export function openCapsule(id) {
  const s = store.scrolls.get(id);
  if (!s) return;
  openDrawer("scrollDrawer");
  ui.openCapsule = id;
  if (!s.seenAt) {
    s.seenAt = nowIso();
    markCapsuleSeen(id, s.seenAt);
  }
  notify();
}

export function setReview(s, review, feedback) {
  s.review = review;
  s.reviewedAt = nowIso();
  if (feedback != null) s.feedback = feedback;
  saveCapsule(s.id, toPlain(s));
  notify();
}

// Rejected capsules are not kept: rejecting removes the capsule.
export function dropCapsule(s) {
  store.scrolls.delete(s.id);
  removeCapsule(s.id);
}

// Markdown with ```python blocks → a Colab/Jupyter notebook (markdown cells + code cells).
function mdToNotebook(text, title) {
  const cells = [],
    lines = String(text).replace(/\r/g, "").split("\n");
  let buf = [],
    code = null,
    other = false;
  const push = (type, ls) => {
    while (ls.length && !ls[0].trim()) ls.shift();
    while (ls.length && !ls[ls.length - 1].trim()) ls.pop();
    if (!ls.length) return;
    const source = ls.map((l, i) => (i < ls.length - 1 ? l + "\n" : l));
    cells.push(
      type === "code"
        ? { cell_type: "code", execution_count: null, metadata: {}, outputs: [], source }
        : { cell_type: "markdown", metadata: {}, source },
    );
  };
  for (const l of lines) {
    const f = l.match(/^\s*```\s*([\w+-]*)\s*$/);
    if (code) {
      if (f && !f[1]) {
        push("code", code);
        code = null;
      } else code.push(l);
      continue;
    }
    if (other) {
      buf.push(l);
      if (f && !f[1]) other = false;
      continue;
    }
    if (f) {
      const lang = f[1].toLowerCase();
      if (!lang || /^(python|py|python3|ipython)$/.test(lang)) {
        push("markdown", buf);
        buf = [];
        code = [];
      } else {
        buf.push(l);
        other = true;
      }
      continue;
    }
    buf.push(l);
  }
  if (code) push("code", code);
  push("markdown", buf);
  if (!cells.length || cells[0].cell_type !== "markdown" || !/^#\s/.test(cells[0].source[0] || ""))
    cells.unshift({ cell_type: "markdown", metadata: {}, source: ["# " + title] });
  return JSON.stringify(
    {
      cells,
      metadata: {
        colab: { provenance: [] },
        kernelspec: { display_name: "Python 3", language: "python", name: "python3" },
        language_info: { name: "python" },
      },
      nbformat: 4,
      nbformat_minor: 0,
    },
    null,
    1,
  );
}
export const fileNameOf = (s) => s.filename || `${safeName(s.title)}.${s.ext || "md"}`;
export const fileDataOf = (s) =>
  s.b64
    ? base64ToBytes(s.b64)
    : s.raw
      ? String(s.content || "")
      : s.ext === "ipynb"
        ? mdToNotebook(s.content, s.title) + "\n"
        : isMarkdownExt(s.ext || "md")
          ? (s.isFile ? String(s.content) : `# ${s.title}\n\n${s.content}`) + "\n"
          : codeBody(s) + "\n";
export const saveCapsuleRecord = (c) => {
  store.scrolls.set(c.id, c);
  saveCapsule(c.id, toPlain(c));
};
