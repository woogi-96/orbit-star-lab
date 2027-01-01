// Colab 노트북(.ipynb)을 읽고, 고친 셀만 바꿔 다시 노트북으로 만든다. 고치지 않은 셀은 원본 그대로 둔다.
const join = (x) => [].concat(x ?? []).join("");
const sourceLines = (text) => text.split("\n").map((line, i, all) => (i < all.length - 1 ? line + "\n" : line));
const PYRO = "pyro"; // Pyro가 넣은 설명 셀 표시. 다시 확인할 때는 빼고 읽는다.
const TYPE_NAME = { code: "코드", markdown: "글" };
const NO_ANSI = /\u001b\[[0-9;]*m/g;

export const NOTEBOOK_RE = /\.ipynb$/i;

export function parseNotebook(text) {
  const book = JSON.parse(text);
  if (!Array.isArray(book?.cells)) throw { msg: "노트북 파일이 아니에요" };
  return { ...book, cells: book.cells.filter((c) => c && !c.metadata?.[PYRO]) };
}

/** 셀의 실행 결과 가운데 글로 된 것. 그림은 있다는 것만 적는다. */
function outputText(cell) {
  return (cell.outputs || [])
    .map((o) => {
      if (o.output_type === "error") return `오류 ${o.ename}: ${o.evalue}\n${join(o.traceback?.slice(-2))}`;
      const text = join(o.text ?? o.data?.["text/plain"]);
      return Object.keys(o.data || {}).some((k) => k.startsWith("image/")) ? `(그림) ${text}` : text;
    })
    .join("\n")
    .replace(NO_ANSI, "")
    .trim();
}

/** Crew가 읽을 글. 셀마다 번호를 붙인다. */
export function notebookText(book, outputLimit = 700) {
  return book.cells
    .map((c, i) => {
      const out = outputText(c);
      const shown = out.length > outputLimit ? `${out.slice(0, outputLimit)}…` : out;
      return `[셀 ${i + 1} · ${TYPE_NAME[c.cell_type] || c.cell_type}]\n${join(c.source)}${shown && outputLimit ? `\n[실행 결과]\n${shown}` : ""}`;
    })
    .join("\n\n");
}

const COLAB = {
  metadata: {
    colab: { provenance: [] },
    kernelspec: { display_name: "Python 3", name: "python3" },
    language_info: { name: "python" },
  },
  nbformat: 4,
  nbformat_minor: 0,
};

/** 원본 파일이 없을 때(페이지를 새로 열었을 때) notebookText로 적어 둔 글에서 노트북을 되살린다. */
export function bookFromText(text) {
  const cells = String(text)
    .split(/^(?=\[셀 \d+ · (?:코드|글)\]$)/m)
    .map((block) => /^\[셀 \d+ · (코드|글)\]\n([\s\S]*)$/.exec(block))
    .filter(Boolean)
    .map(([, type, body]) =>
      type === "코드" ? newCell("code", body.split(/\n\[실행 결과\]\n/)[0].trimEnd()) : newCell("markdown", body.trimEnd()),
    );
  return cells.length ? { ...COLAB, cells } : null;
}

const newCell = (type, text, metadata = {}) => ({
  cell_type: type,
  metadata,
  ...(type === "code" ? { execution_count: null, outputs: [] } : {}),
  source: sourceLines(text),
});
const noteCell = (text) => newCell("markdown", text, { [PYRO]: true });

const quoted = (code) => {
  const fence = code.includes("```") ? "~~~~" : "```";
  return `${fence}python\n${code}\n${fence}`;
};

const plainCode = (text) =>
  String(text ?? "")
    .replace(/^\s*```[a-z]*[ \t]*\n/i, "")
    .replace(/\n```\s*$/, "")
    .trimEnd();

/** Pyro의 답에서 쓸 수 있는 수정만 고른다. 없는 셀, 빈 글, 원본과 같은 글은 버린다. */
export function notebookEdits(book, list) {
  const replaced = new Set();
  return (Array.isArray(list) ? list : []).flatMap((e) => {
    const cell = Number(e?.cell);
    const old = book.cells[cell - 1];
    const action = e?.action;
    if (!old || !["replace", "before", "after"].includes(action)) return [];
    const type = action === "replace" ? old.cell_type : e.type === "markdown" ? "markdown" : "code";
    const source = type === "code" ? plainCode(e.source) : String(e.source ?? "").trim();
    if (!source.trim()) return [];
    if (action === "replace") {
      if (replaced.has(cell) || source === join(old.source).trimEnd()) return [];
      replaced.add(cell);
    }
    const why = String(e.why || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400);
    return [{ cell, action, type, source, why, old: action === "replace" ? join(old.source) : "" }];
  });
}

/** 고친 곳을 넣은 새 노트북. 첫 수정 아래의 실행 결과는 예전 값이라 비운다. */
export function applyEdits(book, edits, intro) {
  const cells = [noteCell(intro)];
  const withId = book.nbformat > 4 || (book.nbformat === 4 && book.nbformat_minor >= 5);
  let stale = false;
  const added = (e) => {
    stale ||= e.type === "code";
    cells.push(noteCell(`➕ **Pyro가 더한 셀**${e.why ? ` · ${e.why}` : ""}`), newCell(e.type, e.source));
  };
  book.cells.forEach((cell, i) => {
    const mine = edits.filter((e) => e.cell === i + 1);
    mine.filter((e) => e.action === "before").forEach(added);
    const fix = mine.find((e) => e.action === "replace");
    if (fix) {
      const before =
        fix.type === "code"
          ? quoted(fix.old)
          : fix.old
              .split("\n")
              .map((line) => `> ${line}`)
              .join("\n");
      cells.push(
        noteCell(
          `✏️ **Pyro 수정** · 원래 ${fix.cell}번 셀${fix.why ? ` · ${fix.why}` : ""}\n\n<details><summary>원래 내용 보기</summary>\n\n${before}\n\n</details>`,
        ),
      );
      stale ||= fix.type === "code";
    }
    const next = fix ? { ...cell, source: sourceLines(fix.source) } : { ...cell };
    if (stale && next.cell_type === "code") Object.assign(next, { outputs: [], execution_count: null });
    cells.push(next);
    mine.filter((e) => e.action === "after").forEach(added);
  });
  return {
    ...book,
    cells: withId ? cells.map((c, i) => (c.id ? c : { ...c, id: `pyro-${i + 1}` })) : cells,
  };
}

export const withoutOutputs = (book) => ({
  ...book,
  cells: book.cells.map((c) => (c.cell_type === "code" ? { ...c, outputs: [], execution_count: null } : c)),
});

export function notebookBase64(book) {
  const bytes = new TextEncoder().encode(JSON.stringify(book, null, 1) + "\n");
  let bin = "";
  for (let i = 0; i < bytes.length; i += 30000) bin += String.fromCharCode(...bytes.subarray(i, i + 30000));
  return btoa(bin);
}
