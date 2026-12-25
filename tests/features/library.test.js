import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../src/core/store.js";
import { autoLib, cleanLecture, libBatches, libList, libName, libText } from "../../src/features/library/service/library.js";

const add = (id, agent, week, more) =>
  store.lib.set(id, {
    id,
    agent,
    week,
    subject: "데이터기반 예측",
    title: `${week}강`,
    text: "글 ".repeat(200),
    source: "note",
    ...more,
  });
afterEach(() => store.lib.clear());

describe("교안 서재", () => {
  it("과목마다 주차 순서로 늘어놓는다", () => {
    add("b", "predict", 2);
    add("a", "predict", 1);
    add("c", "stats", 1);
    expect(libList("predict").map((e) => e.week)).toEqual([1, 2]);
    expect(libName(libList("predict")[0])).toContain("1주차");
  });
  it("부탁에 적힌 주차의 교안을 찾는다", () => {
    add("a", "predict", 1);
    add("b", "predict", 2);
    expect(autoLib("2주차 교안으로 정리해 줘", "predict").map((e) => e.week)).toEqual([2]);
    expect(autoLib("안녕", "predict")).toEqual([]);
  });
  it("교안이 많으면 나눠서 읽는다", () => {
    for (let week = 1; week <= 15; week++) add(`p${week}`, "predict", week, { text: "글 ".repeat(6000) });
    expect(libBatches(libList("predict")).length).toBeGreaterThan(1);
  });
  it("깨진 글자를 걷어 낸다", () => expect(cleanLecture(libText({ text: "표본 평균" }))).toContain("표본 평균"));
});
