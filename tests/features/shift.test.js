import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../src/core/store.js";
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
