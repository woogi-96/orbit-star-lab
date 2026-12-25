import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { boardList, noticeText, readsOf, unreadBy } from "../../src/features/notices/service/board.js";
import { noticeDates } from "../../src/features/notices/service/rules.js";

const NOW = new Date("2026-12-28T10:30:00+09:00");
beforeEach(() => vi.useFakeTimers({ now: NOW }));
afterEach(() => {
  vi.useRealTimers();
  store.profile = {};
});

describe("공지에서 날짜 읽기", () => {
  it.each([
    ["내일 휴무", ["2026-12-29"]],
    ["오늘 야근", ["2026-12-28"]],
    ["12월 30일 쉽니다", ["2026-12-30"]],
  ])("%s", (text, days) => expect(noticeDates(text, NOW)).toEqual(expect.arrayContaining(days)));
  it("날짜가 없으면 없다고 한다", () => expect(noticeDates("복습 위주로 해요", NOW)).toEqual([]));
});

describe("게시판", () => {
  const notice = (more) => ({ id: "n1", t: "2026-12-27T00:00:00Z", title: "공지", text: "내용", pinned: false, ...more });
  it("고정한 공지를 먼저 보여 준다", () => {
    store.profile = { board: [notice(), notice({ id: "n2", pinned: true, t: "2026-12-01T00:00:00Z" })] };
    expect(boardList()[0].id).toBe("n2");
    expect(noticeText()).toContain("공지");
  });
  it("아직 안 읽은 Crew를 안다", () => {
    store.profile = { board: [notice({ reads: { predict: "2026-12-27T01:00:00Z" } })] };
    expect(unreadBy("predict")).toHaveLength(0);
    expect(unreadBy("stats")).toHaveLength(1);
    expect(readsOf({})).toEqual({});
  });
});
