import { expect, test, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { job, waving } from "../../src/features/office/ui/scene/movement.js";
import { mgr, people, sprites } from "../../src/features/office/ui/scene/state.js";
import { step } from "../../src/features/office/ui/scene/step.js";

const walk = (seconds) => {
  for (let i = 0; i < seconds * 20; i++) {
    vi.advanceTimersByTime(50);
    step(0.05);
  }
};
const says = (sp) => sp.flash?.text.replace(/\s/g, " ");

test("새해 첫날 퇴근: Nova의 인사, Crew의 대답, 모두 손을 흔들며 우기에게 인사한 다음 퇴근한다", () => {
  vi.useFakeTimers({ now: new Date("2027-01-01T18:59:50") });
  store.loaded = true;
  sprites.forEach((sp) => (sp.idleT = 999)); // 산책하지 않는다
  walk(12);
  expect(says(mgr)).toBe("2027년 새해가 밝았습니다. 여러분들 새해 복 많이 받으세요.");
  walk(6.5);
  expect(sprites.map(says)).toEqual(sprites.map(() => "노바도 새해 복 많이 받으세요!"));
  expect(people.some((sp) => waving(sp))).toBe(false);
  walk(5);
  expect(people.map(says)).toEqual(people.map(() => "우기도 새해 복 많이 받아. 그럼 퇴근해볼게!"));
  expect(people.every((sp) => waving(sp))).toBe(true);
  expect(people.some((sp) => sp.leaving || sp.gone)).toBe(false);
  walk(120);
  expect(people.every((sp) => sp.gone)).toBe(true);
  vi.useRealTimers();
});

test("산책하던 Crew가 돌아오면 다 같이 손을 흔든다", () => {
  vi.useFakeTimers({ now: new Date("2027-01-01T18:30:30") });
  const walker = sprites[3];
  walk(90); // 근무로 돌아온다
  expect(walker.gone).toBe(false);
  sprites.forEach((sp) => (sp.idleT = 9999));
  vi.setSystemTime(new Date("2027-01-01T18:59:59"));
  walk(9);
  job(walker, "window", { pause: 0.5 });
  walk(6);
  expect(people.some((sp) => waving(sp))).toBe(false);
  for (let i = 0; i < 20 && !waving(walker); i++) walk(0.5);
  expect(people.every((sp) => waving(sp))).toBe(true);
  vi.useRealTimers();
});

test("다른 날에는 평소처럼 퇴근한다", async () => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date("2027-01-04T18:59:50") });
  const [{ step: go }, state, core] = await Promise.all([
    import("../../src/features/office/ui/scene/step.js"),
    import("../../src/features/office/ui/scene/state.js"),
    import("../../src/core/store.js"),
  ]);
  core.store.loaded = true;
  for (let i = 0; i < 240; i++) {
    vi.advanceTimersByTime(50);
    go(0.05);
  }
  expect(state.mgr.flash.text).toContain("오늘 업무 끝!");
  vi.useRealTimers();
});
