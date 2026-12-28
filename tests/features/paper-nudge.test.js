import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store, ui } from "../../src/core/store.js";
import { nudgeTick } from "../../src/features/papers/service/nudge.js";
import { startReading, stepBack } from "../../src/features/papers/service/papers.js";

const paper = () => store.papers.get("w1");
const nudges = () => [...store.talk.values()].filter((m) => m.text.startsWith("[읽기 재촉]"));
const go = (day, time = "11:00") => {
  vi.setSystemTime(new Date(`2027-03-${day}T${time}:00`));
  nudgeTick();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-01T11:00:00"));
  store.loaded = true;
  store.papers.set("w1", { id: "w1", kind: "paper", title: "표본에 관한 연구", status: 0 });
  startReading(paper());
});
afterEach(() => {
  vi.useRealTimers();
  store.papers.clear();
  store.talk.clear();
  store.loaded = false;
  ui.alert = null;
});

it("일주일 동안 읽는 중이면 Scout가 한 번 재촉하고, 일주일 뒤에 다시 재촉한다", () => {
  go("07");
  expect(nudges()).toHaveLength(0);
  go("08");
  go("09");
  expect(nudges()).toHaveLength(1);
  expect(nudges()[0]).toMatchObject({ agent: "paper" });
  expect(nudges()[0].text).toContain("「표본에 관한 연구」 (7일째)");
  expect(ui.alert).toMatchObject({ who: "SCOUT", paper: true });
  go("15");
  expect(nudges()).toHaveLength(2);
  expect(nudges()[1].text).toContain("(14일째)");
});

it("퇴근 뒤에는 기다렸다가 근무 시간에 알린다", () => {
  go("08", "20:00");
  expect(nudges()).toHaveLength(0);
  go("09", "10:00");
  expect(nudges()).toHaveLength(1);
});

it("읽기를 취소하거나 다 읽은 논문은 재촉하지 않고, 다시 읽으면 그날부터 센다", () => {
  stepBack(paper());
  go("09");
  startReading(paper());
  go("15");
  expect(nudges()).toHaveLength(0);
  paper().status = 1;
  go("20");
  expect(nudges()).toHaveLength(0);
});

it("늦은 논문이 여러 편이면 한 번에 알린다", () => {
  store.papers.set("w2", { id: "w2", kind: "paper", title: "두 번째 논문", status: 0 });
  startReading(store.papers.get("w2"));
  go("08");
  expect(nudges()).toHaveLength(1);
  expect(nudges()[0].text).toContain("두 번째 논문");
  expect(ui.alert.text).toContain("외 1편");
});
