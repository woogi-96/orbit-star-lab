import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { capsuleFormats, clearLastMonthCapsules, reviewLabel } from "../../src/features/capsules/service/approval.js";
import {
  capsuleList,
  clearableCapsules,
  codeBody,
  fileDataOf,
  fileNameOf,
  reviewOf,
} from "../../src/features/capsules/service/capsules.js";
import { createFakeDb } from "../support/fake-db.js";

const capsule = (more) => ({
  id: "c1",
  agent: "predict",
  title: "표본 정리",
  content: "글",
  createdAt: "2026-12-28T00:00:00Z",
  ...more,
});
afterEach(() => store.scrolls.clear());

describe("캡슐", () => {
  it("파일 이름을 정한다", () => {
    expect(fileNameOf(capsule())).toBe("표본 정리.md");
    expect(fileNameOf(capsule({ filename: "코드.py", ext: "py" }))).toBe("코드.py");
  });
  it("코드 파일은 코드만 내려받는다", () => {
    const code = capsule({ ext: "py", isFile: true, content: "```python\nprint(1)\n```" });
    expect(codeBody(code)).toBe("print(1)");
    expect(fileDataOf(code)).toContain("print(1)");
    expect(fileDataOf(code)).not.toContain("```");
  });
  it("노트북은 셀로 나눈다", () => {
    const book = JSON.parse(fileDataOf(capsule({ ext: "ipynb", isFile: true, content: "# 제목\n\n```python\n1 + 1\n```" })));
    expect(book.cells.map((c) => c.cell_type)).toEqual(["markdown", "code"]);
  });
  it("결재 상태가 없으면 기다리는 중이다", () => expect(reviewOf({})).toBe("pending"));
  it("글로 쓴 캡슐은 문서 형식으로도 받는다", () =>
    expect(capsuleFormats(capsule())).toEqual(expect.arrayContaining(["md", "pdf", "docx"])));
  it("상태를 말로 적는다", () => expect(reviewLabel(capsule({ review: "approved" }))).toBeTruthy());
  it("새것부터 늘어놓고, 열어 본 것만 비울 수 있다", () => {
    store.scrolls.set("c1", capsule({ seenAt: "x" }));
    store.scrolls.set("c2", capsule({ id: "c2", createdAt: "2026-12-29T00:00:00Z" }));
    expect(capsuleList().map((c) => c.id)).toEqual(["c2", "c1"]);
    expect(clearableCapsules().map((c) => c.id ?? c)).toEqual(["c1"]);
  });
  it("달이 바뀌면 지난달까지 승인한 캡슐만 지우고 알린다", () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1, 10) });
    Object.assign(store, {
      db: createFakeDb({ later: (fn) => setTimeout(fn, 0) }).api,
      base: "data/users/tester/arcana",
      loaded: true,
    });
    const at = (month, day) => new Date(2026, month, day, 12).toISOString();
    const put = (id, more) => store.scrolls.set(id, capsule({ id, title: id, ...more }));
    put("지난달 승인", { review: "approved", createdAt: at(11, 1), reviewedAt: at(11, 31) });
    put("더 오래된 승인", { review: "approved", createdAt: at(9, 1) });
    put("지난달에 만들어 이달에 승인", { review: "approved", createdAt: at(11, 31), reviewedAt: at(12, 1) });
    put("지난달 결재 대기", { createdAt: at(11, 20) });
    put("지난달 수정 중", { review: "draft", createdAt: at(11, 20) });
    clearLastMonthCapsules();
    clearLastMonthCapsules(); // 지울 것이 없으면 다시 알리지 않는다
    expect([...store.scrolls.keys()]).toEqual(["지난달에 만들어 이달에 승인", "지난달 결재 대기", "지난달 수정 중"]);
    const said = [...store.talk.values()].map((x) => x.text);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("승인한 캡슐 2개를 지웠어요");
    store.talk.clear();
    Object.assign(store, { db: null, loaded: false });
    vi.useRealTimers();
  });
});
