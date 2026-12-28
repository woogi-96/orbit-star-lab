import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { callIn, clockText, isLeaveOrder, leaveNow, shiftButtonLabel } from "../../src/features/shift/service/clock.js";
import { currentPause, leaveDays, offDuty, strollTime } from "../../src/features/shift/service/hours.js";

const at = (time, day = "2026-12-28") => new Date(`${day}T${time}:00+09:00`);
afterEach(() => (store.profile = {}));

describe("근무 시간 10:00–19:00", () => {
  it.each([
    ["09:59", true],
    ["10:00", false],
    ["18:59", false],
    ["19:00", true],
  ])("%s에 쉬는가: %s", (time, off) => expect(offDuty(at(time))).toBe(off));
  it("점심과 저녁에는 잠시 멈춘다", () => {
    expect(currentPause(at("12:10")).name).toBe("점심시간");
    expect(currentPause(at("18:10")).name).toBe("저녁시간");
    expect(currentPause(at("15:00"))).toBe(null);
  });
  it("휴가인 날은 하루 종일 쉰다", () => {
    store.profile = { leaves: ["2026-12-28"] };
    expect(offDuty(at("11:00"))).toBe(true);
    expect(currentPause(at("11:00")).leave).toBe(true);
    expect(leaveDays()).toContain("2026-12-28");
  });
  it("야근하는 날은 10시부터 자정까지 일한다", () => {
    store.profile = { otDays: ["2026-12-28"] };
    expect(offDuty(at("22:00"))).toBe(false);
    expect(offDuty(at("08:00"))).toBe(true);
  });
  it("산책은 쉬는 시간 앞뒤 30분에만 한다", () =>
    expect([strollTime(at("11:40")), strollTime(at("15:00"))]).toEqual([true, false]));
});

describe("오늘만 일찍 퇴근", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at("13:23"));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    "오늘은 특별 퇴근으로 지금 전부 퇴근 지시하고 뮤즈랑 클로드에게도 오늘 우기 특별 지시로 퇴근한다고 전해",
    "오늘만 일찍 퇴근",
    "모두 퇴근시켜",
    "오늘은 일찍 퇴근하자!",
    "지금 다들 퇴근해",
  ])("퇴근 지시로 읽는다: %s", (text) => expect(isLeaveOrder(text)).toBe(true));
  it.each([
    "언제 퇴근해?",
    "내일은 일찍 퇴근시켜",
    "17시에 퇴근시켜",
    "퇴근하지 마",
    "Pyro만 퇴근시켜",
    "퀴즈 만들고 퇴근해",
    "크루들 퇴근했어",
    "오늘 할 일 알려 줘",
  ])("퇴근 지시가 아니다: %s", (text) => expect(isLeaveOrder(text)).toBe(false));

  it("바로 퇴근하고, 다음 날에는 평소대로 출근한다", () => {
    leaveNow();
    expect(offDuty()).toBe(true);
    expect(clockText()[1]).toContain("일찍 퇴근");
    expect(shiftButtonLabel()).toBe("지금 출근");
    expect(offDuty(at("11:00", "2026-12-29"))).toBe(false);
  });
  it("야근하기로 한 날에도 바로 퇴근한다", () => {
    store.profile = { otDays: ["2026-12-28"], extraUntil: at("23:59").getTime() };
    leaveNow();
    expect(offDuty()).toBe(true);
    expect(offDuty(at("20:00"))).toBe(true);
  });
  it("다시 부르면 근무 시간에는 평소 근무로, 저녁에는 특근으로 돌아간다", () => {
    leaveNow();
    expect(callIn()).toContain("19:00까지");
    expect([offDuty(), offDuty(at("19:30"))]).toEqual([false, true]);
    leaveNow();
    vi.setSystemTime(at("20:00"));
    expect(callIn()).toBe("");
    expect(offDuty(at("21:00"))).toBe(false);
  });
});
