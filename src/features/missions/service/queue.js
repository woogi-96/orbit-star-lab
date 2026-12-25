import { toPlain } from "../../../core/files.js";
import { store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { LIB_TRIGGER } from "../../library/service/library.js";
import { currentPause } from "../../shift/service/hours.js";
import { saveMessage } from "../../talk/repository.js";
import { postMessage } from "../../talk/service/talk.js";
import { launch } from "./launch.js";
import { busy, novaOn } from "./missions.js";

/** 휴게·예약·대기열로 기다리는 업무. 먼저 지시한 것부터 */
export const heldMessages = () =>
  [...store.talk.values()]
    .filter((m) => m.held && !m.released)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

export function releaseHeld(m, force = false) {
  if (
    m.released ||
    !runtime.sample ||
    (!force && (busy(m.agent) || store.live.size >= 3 || (m.agent === "manager" && !m.urgent && novaOn())))
  )
    return false;
  if (!force && store.libState === "load" && LIB_TRIGGER.test(m.text)) return false; // 교안 서재가 열리기 전에 시작하면 교안 없이 일하게 된다
  m.released = true;
  m.releasedAt = nowIso();
  saveMessage(m.id, toPlain(m));
  launch({
    goal: m.text,
    material: m.material || "",
    agent: m.agent,
    tasks: m.tasks || null,
    lib: m.lib || null,
    urgent: !!m.urgent,
    again: m.again || 0,
    sos: m.sos || null,
    revisionOf: m.revSrc || null,
  });
  return true;
}
export const queuePick = { busy: false, key: "", pick: null, at: 0 };

export async function pickHeld(agent, cand, key) {
  queuePick.busy = true;
  try {
    const res = await runtime.sample.json(
      `너는 Orbit Star Lab의 학습 총괄 매니저 Nova다. 우기가 맡긴 일 여러 개가 대기열에 있다. 지금 바로 시작할 일 하나를 고른다. 오늘은 ${ymd(new Date())}이다.
기준: ① 급하거나 마감이 가까운 일 ② 다른 일의 결과물이 먼저 필요한 일은 뒤로(그 결과물을 만드는 일을 먼저) ③ 우기가 먼저 끝내 달라고 한 일 ④ 비슷하면 먼저 들어온 일.
대기열:
${cand.map((x, i) => `${i}. [${String(x.createdAt).slice(5, 16).replace("T", " ")} 접수] ${String(x.text).replace(/\s+/g, " ").slice(0, 300)}`).join("\n")}
JSON만 답한다: {"first": 번호, "reason": "이 일을 먼저 하는 이유 한 문장"}`,
      { cache: false, modelTier: "quick" },
    );
    const i = Math.max(0, Math.min(cand.length - 1, parseInt(res?.first, 10) || 0)),
      pick = cand[i];
    queuePick.key = key;
    queuePick.pick = pick.id;
    if (i !== 0)
      postMessage({
        agent,
        role: "system",
        text: `📋 Nova가 대기열 순서를 정했어요: 「${String(pick.text).replace(/\s+/g, " ").slice(0, 40)}」부터 시작해요.${res?.reason ? ` (${String(res.reason).slice(0, 140)})` : ""}`,
      });
  } catch {
    queuePick.key = key;
    queuePick.pick = cand[0].id;
  } finally {
    queuePick.busy = false;
  }
}

/** 휴게가 끝났거나 앞 업무가 끝났으면 기다리던 일을 순서대로 시작한다. 급한 일은 휴게 시간에도 바로 시작한다. */
export function startWaitingTasks() {
  if (!runtime.sample) return;
  const pause = currentPause(),
    oldest = Date.now() - 7 * 24 * 3600e3,
    tried = new Set();
  const ready = [...store.talk.values()]
    .filter((m) => m.held && !m.released && (m.urgent || !pause) && Date.parse(m.createdAt) > oldest)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  ready.forEach((m) => {
    if (tried.has(m.agent)) return;
    tried.add(m.agent);
    startNext(
      m.agent,
      ready.filter((x) => x.agent === m.agent),
    );
  });
}

// 우기 지시(2026-12-24): 기다리는 일이 여러 개면 Nova가 스스로 다음에 할 일을 고른다(급한 일 먼저).
function startNext(agent, waiting) {
  const urgent = waiting.filter((x) => x.urgent),
    choices = urgent.length ? urgent : waiting;
  if (choices.length < 2) {
    releaseHeld(choices[0]);
    return;
  }
  if (busy(agent) || store.live.size >= 3 || (agent === "manager" && !choices[0].urgent && novaOn())) return;
  const key = choices.map((x) => x.id).join(",");
  if (queuePick.key === key && queuePick.pick) {
    const picked = choices.find((x) => x.id === queuePick.pick) || choices[0];
    queuePick.key = "";
    queuePick.pick = null;
    releaseHeld(picked);
    return;
  }
  if (!queuePick.busy) pickHeld(agent, choices, key);
}

/** 예약하거나 대기 중인 일을 취소한다. */
export function cancelHeld(m) {
  m.released = true;
  m.cancelled = true;
  saveMessage(m.id, toPlain(m));
  postMessage({ agent: m.agent, role: "system", text: "예약한 업무를 취소했어요" });
}
