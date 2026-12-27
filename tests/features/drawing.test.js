import { afterEach, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { PICTURE_MARK, capsuleOfFile, readAttached } from "../../src/features/files/service/attach.js";
import { packSource, unpackSource } from "../../src/features/files/service/pdf-source.js";
import { claudeTask } from "../../src/features/kyorong/service/brief.js";
import { forClaude } from "../../src/features/kyorong/service/claude-code.js";
import { kyoOnly } from "../../src/features/kyorong/service/requests.js";
import { drawingOf } from "../../src/features/missions/service/drawing.js";
import { drawingAsk, wantFile } from "../../src/features/missions/service/formats.js";
import { runtime } from "../../src/platform/runtime.js";

afterEach(() => {
  store.scrolls = new Map();
  store.talk = new Map();
  runtime.sample = null;
});

it.each([
  "교안 서재 확인해서 이해하기 쉽게 마인드맵으로 개념 pdf한장으로 가로버전으로 만들어줘",
  "마인드맵 그려줘",
  "표 대신 마인드맵으로 정리해 줘",
  "3주차를 인포그래픽 한 장으로 만들어 줘",
  "왜 표로 했어? 마인드맵으로 다시 만들어 줘",
])("그림 부탁: %s", (text) => expect(drawingAsk(text)).toBe(true));

it.each([
  "마인드맵이 뭐야?",
  "마인드맵 그리는 법 알려줘",
  "마인드맵 말고 표로 정리해 줘",
  "크요롱이 만든 마인드맵 확인해 줘",
  "왜 마인드맵으로 안 만들었어?",
  "포스터 공모전 찾아서 정리해 줘",
  "3주차 요약 노트를 만들어 줘",
])("그림 부탁이 아님: %s", (text) => expect(drawingAsk(text)).toBe(false));

it("'pdf 한 장으로'도 파일로 달라는 말이다", () =>
  expect(wantFile("개념을 pdf한장으로 만들어줘")).toMatchObject({ file: true, ext: "pdf" }));

it("'pdf로 만들어'는 바로 앞에 부탁한 마인드맵을 가리킨다", () => {
  const at = (n) => `2026-12-28T01:0${n}:00.000Z`;
  const said = (text, n, role = "user") => store.talk.set(`t${n}`, { agent: "stats", role, text, createdAt: at(n) });
  const drawing = (goal) => {
    const m = { goal, chat: "stats", createdAt: at(3), tasks: [] };
    return drawingOf({ m }, { agent: "stats", task: goal }, true);
  };
  said("클로드에게 부탁해서 마인드맵으로 만들어 줘", 1);
  said("알겠어요", 2, "agent");
  said("pdf로 만들어", 3);
  expect(drawing("pdf로 만들어")).toContain("마인드맵");
  expect(drawing("3주차 요약을 pdf로 만들어")).toBe("");
  const q = { name: "그림", task: "그려 줘" };
  expect(forClaude(q, { goal: "pdf로 만들어", before: "클로드에게 부탁해서 마인드맵으로 만들어 줘" })).toBe(true);
});

it("클로드에게 보내는 부탁에는 요구사항을 붙인다", async () => {
  const q = { task: "3주차 표를 만들어 줘", format: "PDF" },
    files = [{ filename: "3주차.docx" }];
  runtime.sample = { json: vi.fn().mockResolvedValue({ needs: ["범위는 3주차 전체", "A4 가로 한 장"] }) };
  const task = await claudeTask(q, { goal: "클로드에게 표 부탁해 줘" }, files);
  expect(task).toBe(
    '3주차 표를 만들어 줘\n\n[요구사항]\n1. 우기의 부탁: "클로드에게 표 부탁해 줘"\n2. 범위는 3주차 전체\n3. A4 가로 한 장\n4. 함께 보낸 파일: 3주차.docx',
  );
  await claudeTask({ ...q, task }, null, []);
  expect(runtime.sample.json).toHaveBeenCalledTimes(1); // 이미 요구사항이 있으면 다시 묻지 않는다
  runtime.sample = null;
  expect(await claudeTask(q, null, [])).toBe("3주차 표를 만들어 줘\n\n[요구사항]\n1. 결과 형식: PDF");
});

it("글자가 없는 파일은 버리지 않고 그림 파일이라고 알린다", async () => {
  const photo = new File(["x"], "필기.png", { type: "image/png" });
  const read = await readAttached(photo);
  expect(read).toMatchObject({ picture: true });
  expect(kyoOnly({ name: "내용 정리", task: "정리해 줘" }, { goal: "정리", material: `[필기.png]\n${read.text}` })).toBe(true);
  expect(read.text).toContain(PICTURE_MARK);
  await expect(readAttached(new File(["x"], "기록.hwp"))).rejects.toMatchObject({ msg: expect.stringContaining("못 읽어요") });
});

it("센터가 만든 PDF를 다시 붙이면 원본 글을 찾는다", () => {
  store.scrolls.set("a", {
    id: "a",
    title: "통계 정리 (가로 1장)",
    filename: "통계 정리 (가로 1장).pdf",
    ext: "pdf",
    content: "원본",
  });
  expect(capsuleOfFile("통계 정리 (가로 1장) (1).pdf".normalize("NFD"))?.content).toBe("원본");
  expect(capsuleOfFile("통계 정리.pdf")).toBeUndefined();
  expect(unpackSource(packSource("# 팍 갍\n(가)\\ 😀"))).toBe("# 팍 갍\n(가)\\ 😀");
  expect(unpackSource("다른 PDF의 낱말")).toBe("");
});
