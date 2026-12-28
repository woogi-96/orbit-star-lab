import { expect, test } from "vitest";
import { keepTimersSteady } from "../../src/platform/steady-timers.js";

// 원래 타이머가 멈춘 것처럼 구는 가짜 창. beat()가 일꾼의 신호다.
function fakeWindow() {
  let t = 0,
    n = 0,
    follow;
  const native = new Map(),
    sent = [];
  const win = {
    URL: { createObjectURL: () => "blob:x" },
    Blob: class {},
    Worker: class {
      constructor() {
        win.worker = this;
      }
      postMessage(v) {
        sent.push(v);
      }
    },
    performance: { now: () => t },
    document: { hidden: false, addEventListener: (_, f) => (follow = f) },
    setTimeout: (f) => (native.set(++n, f), n),
    setInterval: (f) => (native.set(++n, f), n),
    clearTimeout: (id) => native.delete(id),
  };
  return {
    win,
    sent,
    native,
    hide: (v) => ((win.document.hidden = v), follow()),
    beat: (at) => ((t = at), win.worker.onmessage()),
    at: (v) => (t = v),
  };
}

test("가려지면 일꾼이 신호를 보내고, 다시 보이면 쉰다", () => {
  const f = fakeWindow();
  expect(keepTimersSteady(f.win)).toBe(true);
  f.hide(true);
  f.hide(false);
  expect(f.sent).toEqual([false, true, false]);
});

test("원래 타이머가 멈춰도 제때 한 번씩만 돈다", () => {
  const f = fakeWindow(),
    log = [];
  keepTimersSteady(f.win);
  const once = f.win.setTimeout((v) => log.push(v), 500, "한 번");
  const every = f.win.setInterval(() => log.push("반복"), 1000);
  f.beat(250);
  expect(log).toEqual([]);
  f.beat(500);
  f.beat(750);
  expect(log).toEqual(["한 번"]);
  expect(f.native.has(once)).toBe(false);
  f.beat(1000);
  f.at(1010);
  f.native.get(every)(); // 늦게 온 원래 타이머는 겹쳐 돌지 않는다
  expect(log).toEqual(["한 번", "반복"]);
  f.beat(2000);
  f.win.clearInterval(every);
  f.beat(9000);
  expect(log).toEqual(["한 번", "반복", "반복"]);
});

test("하나가 틀려도 나머지는 돌고, 일꾼이 없으면 그대로 둔다", () => {
  const f = fakeWindow(),
    log = [];
  keepTimersSteady(f.win);
  const old = console.error;
  console.error = () => log.push("오류");
  f.win.setTimeout(() => {
    throw new Error("x");
  }, 1);
  f.win.setTimeout(() => log.push("다음"), 2);
  f.beat(10);
  console.error = old;
  expect(log).toEqual(["오류", "다음"]);
  expect(keepTimersSteady({})).toBe(false);
});
