import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { activeContests, contestKey, monthsOf } from "../../src/features/contests/service/contests.js";
import { daysLeft, myEvents } from "../../src/features/contests/service/joins.js";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-28T10:30:00+09:00") }));
afterEach(() => {
  vi.useRealTimers();
  store.contests.clear();
  store.joins.clear();
});

describe("대회 일정", () => {
  it("남은 날을 센다", () =>
    expect([daysLeft("2026-12-28"), daysLeft("2027-01-02"), daysLeft("2026-12-27")]).toEqual([0, 5, -1]));
  it("마감이 지난 대회는 보이지 않는다", () => {
    store.contests.set("a", { id: "a", name: "지난 대회", end: "2026-12-01" });
    store.contests.set("b", { id: "b", name: "남은 대회", end: "2027-01-10" });
    expect(activeContests().map((c) => c.name)).toEqual(["남은 대회"]);
  });
  it("해를 넘기는 대회는 달마다 보인다", () =>
    expect(monthsOf({ start: "2026-12-10", end: "2027-02-01" })).toEqual(["2026-12", "2027-01", "2027-02"]));
  it("이름의 띄어쓰기가 달라도 같은 대회로 본다", () =>
    expect(contestKey({ name: "새해 공모전", end: "2027-01-01" })).toBe(contestKey({ name: "새해  공모전", end: "2027-01-01" })));
  it("참여하는 대회의 마감과 할 일이 내 달력에 들어간다", () => {
    store.joins.set("b", {
      id: "b",
      name: "남은 대회",
      end: "2027-01-10",
      plan: { timeline: [{ when: "2027-01-05", todo: "초안", owner: "predict" }] },
    });
    expect(myEvents().map((e) => [e.date, e.type])).toEqual(
      expect.arrayContaining([
        ["2027-01-05", "todo"],
        ["2027-01-10", "end"],
      ]),
    );
  });
});
