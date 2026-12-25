import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import {
  comingWorklogs,
  nextWorkday,
  submitWorklog,
  worklogDateHint,
  worklogWho,
} from "../../src/features/worklog/service/worklog.js";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-28T10:30:00+09:00") }));
afterEach(() => {
  vi.useRealTimers();
  store.wlog.clear();
  store.profile = {};
});

describe("업무일지", () => {
  it("쉬는 날은 건너뛴다", () => {
    expect(nextWorkday()).toBe("2026-12-29");
    store.profile = { leaves: ["2026-12-29"] };
    expect(nextWorkday()).toBe("2026-12-30");
  });
  it("빈 일지는 저장하지 않는다", () => {
    submitWorklog({ date: "2026-12-29", rows: {}, common: "" });
    expect(store.wlog.size).toBe(0);
  });
  it("저장하면 다가오는 일지에 보인다", () => {
    submitWorklog({ date: "2026-12-29", rows: { predict: "교안 정리" }, common: "" });
    expect(comingWorklogs()).toHaveLength(1);
    expect(worklogWho(comingWorklogs()[0])).toEqual(["Orbit"]);
  });
  it("날짜에 맞는 안내를 준다", () => {
    expect(worklogDateHint("2026-12-01")).toContain("지난 날짜");
    expect(worklogDateHint("2026-12-30")).toContain("12/30(수)");
  });
});
