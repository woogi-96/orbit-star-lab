import { describe, expect, it } from "vitest";
import { fairJoin } from "../../src/features/missions/service/context.js";
import { crewGoal, wantFile } from "../../src/features/missions/service/formats.js";
import { addPart, crewNames, numberTasks, partsOf } from "../../src/features/missions/service/parts.js";

describe("원하는 파일 알아듣기", () => {
  it.each([
    ["요약을 pdf로 만들어 줘", "pdf"],
    ["표를 엑셀 파일로 줘", "xlsx"],
    ["코랩 노트북으로 만들어 줘", "ipynb"],
    ["결과를 정리.md 파일로 저장해 줘", "md"],
  ])("%s → %s", (goal, ext) => expect(wantFile(goal)).toMatchObject({ file: true, ext }));
  it("붙인 자료의 형식과 헷갈리지 않는다", () => expect(wantFile("첨부한 pdf로 요약해 줘").ext).not.toBe("pdf"));
  it("적어 준 파일 이름을 쓴다", () =>
    expect(wantFile("파일명은 '주간정리.docx'로 해 줘")).toMatchObject({ name: "주간정리.docx", ext: "docx" }));
  it("Nova에게 한 부탁은 Crew의 할 일에서 뺀다", () => {
    const novaOrder = "모아서 보고해 줘";
    expect(crewGoal({ goal: `둘이 정리해 줘\n- Nova(결재 후): ${novaOrder}`, novaOrder })).toBe("둘이 정리해 줘");
  });
});

describe("맡은 일과 결과물", () => {
  it("차례 번호를 붙인다", () => {
    const tasks = numberTasks([
      { raw: 2, uses: [], t: { agent: "predict" } },
      { raw: 1, uses: [2, 1], t: { agent: "stats" } },
    ]);
    expect(tasks.map((t) => [t.no, t.uses])).toEqual([
      [1, []],
      [2, [1]],
    ]); // 앞선 일의 결과만 재료로 쓴다
    expect(crewNames(tasks)).toBe("Orbit · Quanty");
  });
  it("결과물을 일에 붙여 둔다", () => {
    const task = { agent: "predict", steps: [] };
    addPart(task, { title: "노트", kind: "요약 노트", content: "내용", file_type: "md" });
    expect(partsOf(task)).toMatchObject([{ title: "노트", content: "내용", ext: "md" }]);
  });
  it("자료가 길면 고르게 나눠 담는다", () => {
    const text = fairJoin(
      [
        { head: "[가]", text: "가".repeat(5000) },
        { head: "[나]", text: "나".repeat(100) },
      ],
      2000,
    );
    expect(text.length).toBeLessThanOrEqual(2200);
    expect(text).toContain("나".repeat(100));
  });
});
