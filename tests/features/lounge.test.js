import { beforeAll, expect, test, vi } from "vitest";

let lounge, map, state;
beforeAll(async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  lounge = await import("../../src/features/office/ui/scene/draw/lounge.js");
  map = await import("../../src/features/office/ui/scene/map.js");
  state = await import("../../src/features/office/ui/scene/state.js");
});
const seated = (seat, more) => ({ seat, atSeat: true, moving: false, act: null, actAt: 0, ...more });

test("휴게실 자리는 크루 수만큼 있고 서로 겹치지 않는다", () => {
  expect(map.SEATS).toHaveLength(state.people.length);
  expect(map.SPOTS).toHaveLength(map.SEATS.length);
  expect(new Set(map.SEATS.map(String)).size).toBe(map.SEATS.length);
  expect(new Set(state.people.map((p) => p.seat)).size).toBe(state.people.length);
});

test("간식은 한 입씩 줄고, 네 입을 다 먹으면 새 간식이 나온다", () => {
  const at = (ms) => lounge.snackNow(seated(0), ms);
  expect([100, 2600, 5100, 7600].map((ms) => at(ms).bites)).toEqual([0, 1, 2, 3]);
  expect(at(600).open).toBe(1); // 베어 물기 직전
  expect(at(900).bites).toBe(1);
  expect(at(1500).chew).toBe(1);
  expect(at(10500).full).toBe(true);
  expect(at(12600).bites).toBe(0);
  expect(at(12600).food).not.toBe(at(100).food);
});

test("소파 끝자리는 간식을 먹고 눕고, 걷는 동안에는 쉬지 않는다", () => {
  expect(lounge.restNow(seated(1), 1000)).toBe("eat");
  expect(lounge.restNow(seated(1), 20000)).toBe("sleep");
  expect(lounge.restNow(seated(5), 1000)).toBe("sip");
  expect(lounge.isLying(seated(0), 20000)).toBe(false);
  expect(lounge.restNow(seated(1, { moving: true }), 20000)).toBe(null);
  expect(lounge.restNow(seated(1, { atSeat: false }), 20000)).toBe(null);
  expect(lounge.restNow(seated(0, { atSeat: false, act: 2 }), 1000)).toBe("sleep"); // 산책 중에 들른 크루
});
