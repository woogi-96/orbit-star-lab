import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import {
  clearDoneWorklogs,
  comingWorklogs,
  nextWorkday,
  submitWorklog,
  worklogDateHint,
  worklogState,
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

describe("퇴근하면 다 끝낸 업무일지를 지운다", () => {
  const removed = [];
  const doc = (path) => ({ delete: async () => removed.push(path), set: async () => {} });
  const mission = (state) => ({
    goal: "[게시판 업무일지 12/28] Orbit\n\n",
    createdAt: "2026-12-28T01:40:00.000Z",
    status: "done",
    tasks: [{ agent: "predict", status: state }],
  });
  const log = (id, more) => [
    id,
    { id, date: "2026-12-28", rows: { predict: "정리" }, status: "sent", sentAt: "2026-12-28T01:35:00.000Z", ...more },
  ];
  beforeEach(() => {
    removed.length = 0;
    Object.assign(store, { db: { doc }, loaded: true, profileLoaded: true });
    worklogState.loaded = true;
    store.wlog = new Map([
      log("today"),
      log("old", { date: "2026-12-22" }),
      log("next", { date: "2026-12-29", status: "ready" }),
      log("missed", { date: "2026-12-23", status: "ready" }),
    ]);
  });
  afterEach(() => {
    Object.assign(store, { db: null, loaded: false, profileLoaded: false });
    store.missions.clear();
    store.talk.clear();
    worklogState.loaded = false;
  });
  const after = () => vi.setSystemTime(new Date("2026-12-28T19:05:00+09:00"));

  it("근무 중에는 지우지 않는다", () => {
    store.missions.set("m", mission("done"));
    clearDoneWorklogs();
    expect(store.wlog.size).toBe(4);
  });
  it("끝낸 것만 지우고, 예정과 실행 안 된 것은 남긴다", () => {
    store.missions.set("m", mission("done"));
    after();
    clearDoneWorklogs();
    expect([...store.wlog.keys()]).toEqual(["next", "missed"]);
    expect(removed.filter((p) => p.includes("/worklog/"))).toHaveLength(2);
  });
  it("못 끝낸 일이 있으면 남긴다", () => {
    store.missions.set("m", mission("error"));
    after();
    clearDoneWorklogs();
    expect([...store.wlog.keys()]).toContain("today");
  });
  it("오늘 일이 아직 대기 중이면 남긴다", () => {
    after();
    clearDoneWorklogs();
    expect([...store.wlog.keys()]).toContain("today");
  });
});
