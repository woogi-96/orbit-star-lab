import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { activeContests, contestKey, monthsOf } from "../../src/features/contests/service/contests.js";
import { checkDeadlines } from "../../src/features/contests/service/deadlines.js";
import { checkResults, daysLeft, myEvents } from "../../src/features/contests/service/joins.js";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-28T10:30:00+09:00") }));
afterEach(() => {
  vi.useRealTimers();
  store.contests.clear();
  store.joins.clear();
  store.talk.clear();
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

describe("대회 알림", () => {
  const texts = () => [...store.talk.values()].map((m) => m.text);
  /** 알린 뒤, 알림 표시가 아직 없는 문서로 되돌아간 것처럼 다시 확인한다. */
  const checkTwice = (check, docs) => {
    for (let i = 0; i < 2; i++) {
      store.joins = new Map(docs.map((d) => [d.id, structuredClone(d)]));
      check();
    }
  };

  it("두 대회의 결과 소식이 함께 와도 한 번씩만 알린다", () => {
    const join = (id, name) => ({ id, name, end: "2026-12-01", submittedAt: "2026-12-01", resultDate: "2027-01-05" });
    checkTwice(checkResults, [join("r1", "첫 대회"), join("r2", "둘째 대회")]);
    expect(texts()).toHaveLength(2);
    expect(texts()[0]).toContain("첫 대회");
    expect(texts()[1]).toContain("둘째 대회");
  });

  it("마감과 오늘 할 일도 한 번씩만 알린다", () => {
    const plan = { timeline: [{ when: "2026-12-28", todo: "초안", owner: "predict" }] };
    checkTwice(checkDeadlines, [
      { id: "d1", name: "첫 대회", end: "2026-12-29", plan },
      { id: "d2", name: "둘째 대회", end: "2026-12-29" },
    ]);
    expect(texts()).toHaveLength(3);
  });
});
