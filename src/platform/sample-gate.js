import { scene } from "../core/scene.js";
import { notify, ui } from "../core/store.js";

// Claude 사용량이 한꺼번에 몰리면 sample이 rate_limited("Crew들이 잠시 쉬는 중")로 거절한다.
// 우기 지시(2026-12-24): 바로 실패하지 말고 45초 → 90초 → 180초 쉬었다가 다시 한다(최대 3번, 무한 반복 없음).
// 교안 전체처럼 큰 요청(4만 자 넘는 프롬프트)은 한 번에 하나씩만 보내서 사용량이 몰리지 않게 한다.
const rate = { heavy: 0, pauseUntil: 0, said: 0, line: [] };

// 큰 요청은 온 순서대로 줄을 선다(한 Crew가 묶음을 연달아 보내며 새치기하지 못하게).
// 답이 4분 넘게 없으면 줄만 다음 사람에게 넘기고, 10분이 넘으면 그 요청은 실패로 보고 다시 시도하게 한다.
const HEAVY_HOLD = 4 * 60e3,
  CALL_MAX = 10 * 60e3;
export const rateSleep = (ms, signal) =>
  new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener?.(
      "abort",
      () => {
        clearTimeout(t);
        rej(Object.assign(new Error("cancelled"), { code: "cancelled" }));
      },
      { once: true },
    );
  });

export function gateSample(raw) {
  const size = (inp) => (typeof inp === "string" ? inp.length : JSON.stringify(inp || "").length);
  async function call(fn, input, opts = {}) {
    const heavy = size(input) > 40000;
    for (let i = 0; ; i++) {
      const ticket = {};
      if (heavy) rate.line.push(ticket);
      try {
        while (Date.now() < rate.pauseUntil || (heavy && (rate.heavy >= 1 || rate.line[0] !== ticket)))
          await rateSleep(1500, opts.signal);
      } finally {
        const k = rate.line.indexOf(ticket);
        if (k >= 0) rate.line.splice(k, 1);
      }
      let held = heavy,
        hold = 0,
        limit = 0;
      const free = () => {
        if (held) {
          held = false;
          rate.heavy--;
        }
      };
      if (heavy) {
        rate.heavy++;
        hold = setTimeout(free, HEAVY_HOLD);
      }
      try {
        return await Promise.race([
          fn(input, opts),
          new Promise((_, rej) => {
            limit = setTimeout(() => rej(Object.assign(new Error("10분 동안 답이 없어요"), { code: "timeout" })), CALL_MAX);
          }),
        ]);
      } catch (e) {
        if (e?.code !== "rate_limited" || i >= 3 || opts.signal?.aborted) throw e;
        const wait = [45, 90, 180][i] * 1000;
        rate.pauseUntil = Math.max(rate.pauseUntil, Date.now() + wait);
        if (Date.now() - rate.said > 20000) {
          rate.said = Date.now();
          scene.say("manager", `사용량이 몰려서 ${wait / 1000}초 쉬었다가 다시 할게요 (${i + 1}/3)`, null);
          ui.notice = `Claude 사용량이 잠깐 몰렸어요. Crew들이 ${wait / 1000}초 쉬었다가 자동으로 다시 시작해요 (${i + 1}/3).`;
          notify();
          setTimeout(() => {
            if (!/사용량이 잠깐 몰렸어요/.test(ui.notice)) return;
            ui.notice = "";
            notify();
          }, wait + 2000);
        }
      } finally {
        clearTimeout(hold);
        clearTimeout(limit);
        free();
      }
    }
  }
  const w = (input, opts) => call((i, o) => raw(i, o), input, opts);
  w.json = (input, opts) => call((i, o) => raw.json(i, o), input, opts);
  if (raw.limits) w.limits = (...a) => raw.limits(...a);
  return w;
}
