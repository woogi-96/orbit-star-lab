import { afterEach, describe, expect, it, vi } from "vitest";
import { base64ToBytes } from "../../src/core/files.js";
import { store } from "../../src/core/store.js";
import { buildFile } from "../../src/features/files/service/build.js";
import {
  applyEdits,
  bookFromText,
  notebookBase64,
  notebookEdits,
  notebookText,
  parseNotebook,
} from "../../src/features/files/service/notebook.js";
import { readAny } from "../../src/features/files/service/read.js";
import { fileCapsule } from "../../src/features/missions/service/launch.js";
import { checkNotebook, notebookAsk } from "../../src/features/missions/service/notebook-check.js";
import { partsOf } from "../../src/features/missions/service/parts.js";
import { keepOriginal } from "../../src/features/talk/service/talk.js";
import { QZ_AGENTS } from "../../src/features/quizzes/service/quizzes.js";
import { runtime } from "../../src/platform/runtime.js";

afterEach(() => {
  store.scrolls = new Map();
  runtime.sample = null;
});

const code = (source, outputs = []) => ({ cell_type: "code", execution_count: 3, metadata: { id: "c" }, outputs, source });
const printed = (text) => [{ output_type: "stream", name: "stdout", text: [text] }];
const raw = {
  cells: [
    { cell_type: "markdown", metadata: {}, source: ["# 점수 연습"] },
    code(["import numpy as np\n", "x = np.array([1, 2])"], printed("준비")),
    code("x.meen()", [
      { output_type: "error", ename: "AttributeError", evalue: "no meen", traceback: ["\u001b[31mx.meen()\u001b[0m"] },
    ]),
    code("print(x)", printed("[1 2]")),
  ],
  metadata: { colab: { name: "점수.ipynb" } },
  nbformat: 4,
  nbformat_minor: 5,
};
const file = (name = "점수.ipynb") => new File([JSON.stringify(raw)], name);
const src = (c) => [].concat(c.source).join("");
const fix = { cell: 3, action: "replace", source: "```python\nx.mean()\n```", why: "함수 이름이 틀렸어요" };

describe("노트북 읽고 고치기", () => {
  it("셀 번호, 오류, 실행 결과를 함께 읽는다", async () => {
    const text = await readAny(file());
    expect(text).toContain("[셀 3 · 코드]\nx.meen()\n[실행 결과]\n오류 AttributeError: no meen\nx.meen()");
    expect(text).toContain("[셀 1 · 글]\n# 점수 연습");
  });

  it("고친 셀만 바꾸고 나머지는 원본 그대로 둔다", () => {
    const book = parseNotebook(JSON.stringify(raw));
    const edits = notebookEdits(book, [fix, { cell: 4, action: "after", type: "markdown", source: "평균은 1.5예요" }]);
    const made = applyEdits(book, edits, "# 확인");
    const mine = made.cells.filter((c) => !c.metadata.pyro);
    expect(mine.map(src)).toEqual([...raw.cells.slice(0, 2).map(src), "x.mean()", "print(x)", "평균은 1.5예요"]);
    expect(mine[1].outputs).toEqual(raw.cells[1].outputs); // 고친 곳 위는 실행 결과를 남긴다
    expect([mine[2].outputs, mine[3].outputs]).toEqual([[], []]); // 고친 곳부터는 예전 결과라 비운다
    expect(made.metadata).toEqual(raw.metadata);
    expect(made.cells.every((c) => c.id)).toBe(true);
    expect(made.cells.map(src).join("\n")).toContain("x.meen()"); // 원래 내용도 볼 수 있다
    expect(parseNotebook(JSON.stringify(made)).cells).toHaveLength(5); // 다시 확인할 때 Pyro의 설명 셀은 뺀다
  });

  it("없는 셀, 빈 글, 원본과 같은 수정은 버린다", () => {
    const book = parseNotebook(JSON.stringify(raw));
    const bad = [
      { ...fix, cell: 9 },
      { ...fix, source: " " },
      { ...fix, source: "x.meen()" },
      { ...fix, action: "delete" },
      null,
    ];
    expect(notebookEdits(book, bad)).toEqual([]);
    expect(notebookEdits(book, [fix, fix])).toHaveLength(1);
    expect(notebookEdits(book, undefined)).toEqual([]);
  });

  it("한글이 든 노트북도 파일로 바꿨다가 그대로 읽는다", () => {
    const back = JSON.parse(new TextDecoder().decode(base64ToBytes(notebookBase64(raw))));
    expect(back).toEqual(raw);
  });

  it("원본이 없으면 읽어 둔 글에서 셀을 되살린다", () => {
    const book = parseNotebook(JSON.stringify(raw));
    expect(bookFromText(notebookText(book)).cells.map(src)).toEqual(raw.cells.map(src));
    expect(bookFromText("그냥 글")).toBeNull();
  });
});

describe("Pyro에게 맡기기", () => {
  const material = (more = "") => `[점수.ipynb]${more}\n${notebookText(raw)}`;
  const work = (goal, over = {}) => {
    const task = { agent: "python", task: goal, steps: [] };
    return [{ m: { id: "m1", goal, material: material(), createdAt: "", tasks: [task], ...over }, ctl: {} }, task, true];
  };
  const claude = (answer) => (runtime.sample = { json: vi.fn().mockResolvedValue(answer) });

  it.each(["연습한 코랩 노트북 확인해줘", "첨부한 파일을 확인해 주세요.", "이거 부탁해", "왜 오류나는지 보고 고쳐 줘"])(
    "노트북 확인: %s",
    (goal) => expect(notebookAsk(...work(goal))).toBe(true),
  );
  it.each(["3번 셀이 무슨 뜻인지 설명해줘", "이 노트북을 pdf로 정리해줘", "복습할 문제 만들어줘"])("다른 부탁: %s", (goal) =>
    expect(notebookAsk(...work(goal))).toBe(false),
  );
  it("노트북이 없거나 다른 Crew의 일이면 아니다", () => {
    expect(notebookAsk(...work("확인해줘", { material: "" }))).toBe(false);
    const [run, task] = work("확인해줘");
    expect(notebookAsk(run, { ...task, agent: "stats" }, true)).toBe(false);
  });

  it("고친 노트북을 .ipynb 캡슐로 올리고 그대로 내려받는다", async () => {
    keepOriginal(file());
    claude({ summary: "거의 다 됐어요", good: ["주석"], edits: [fix], next: [] });
    const [run, task] = work("확인해줘");
    await checkNotebook(run, task, true);
    const capsule = fileCapsule(run, "python", partsOf(task));
    expect(capsule).toMatchObject({ ext: "ipynb", isFile: true, filename: "점수 (Pyro 확인).ipynb", review: "pending" });
    expect(capsule.content).toContain("3번 셀 고침");
    const saved = await buildFile(capsule, "ipynb");
    const book = JSON.parse(new TextDecoder().decode(saved.data));
    expect(src(book.cells[0])).toContain("Pyro 확인 결과");
    expect(book.cells.some((c) => src(c) === "x.mean()")).toBe(true);
    expect(task.reply).toContain("실행해 보지는 못했");

    // 반려하고 다시 시키면 그 캡슐의 노트북을 고친다
    const again = { agent: "python", task: "다시", steps: [] };
    const redo = { m: { ...run.m, goal: "반려합니다. 수정해서 다시", material: "" }, ctl: {}, revisionOf: capsule };
    expect(notebookAsk(redo, again, true)).toBe(true);
    await checkNotebook(redo, again, true).catch(() => {});
    expect(runtime.sample.json.mock.calls.at(-1)[0]).toContain("x.mean()");
  });

  it("고칠 곳이 없으면 파일을 만들지 않고 말로 알린다", async () => {
    keepOriginal(file());
    claude({ summary: "잘했어요", good: [], edits: [], next: [] });
    const [run, task] = work("확인해줘");
    await checkNotebook(run, task, true);
    expect(partsOf(task)).toEqual([]);
    expect(task).toMatchObject({ told: true, reply: expect.stringContaining("고칠 곳이 없어서") });
  });

  it("앞부분만 남은 노트북은 짐작해서 고치지 않고 다시 달라고 한다", async () => {
    claude({});
    const [run, task] = work("확인해줘");
    run.m.material = `[없는 원본.ipynb] (앞부분만)\n${notebookText(raw)}`;
    await checkNotebook(run, task, true);
    expect(task.reply).toContain("다시 첨부해");
    expect(runtime.sample.json).not.toHaveBeenCalled();
  });
});

it("Pyro는 퀴즈를 내지 않는다", () => expect(QZ_AGENTS).toEqual(["predict", "stats"]));
