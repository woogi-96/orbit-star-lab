import { CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { bootAt, notify, store } from "../../../core/store.js";
import { goalHead } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { rateSleep } from "../../../platform/sample-gate.js";
import { capsuleList } from "../../capsules/service/capsules.js";
import { sosAsk, sosFail, sosJob } from "../../kyorong/service/sos.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { readBeat, readMission, saveMission, sendBeat } from "../repository.js";
import { MAT_TOTAL } from "./context.js";

// 우기 지시(2026-12-24): 페이지가 닫히거나 새 버전으로 바뀌어 끊긴 일은 최근 것부터 자동으로 다시 시킨다.
// 다른 기기에서 하고 있는 일은 건드리지 않게, 일하는 페이지는 1분마다 신호(beats)를 남긴다. 한 일은 두 번까지만 다시 시킨다.
export const resumeState = { list: new Map(), first: true, busy: false, me: newId() };
const CUT_QUIET = 3 * 60e3,
  CUT_AGE = 12 * 3600e3;

export function cutCollect() {
  if (!resumeState.first) return;
  resumeState.first = false;
  store.missions.forEach((m) => {
    if (
      !store.live.has(m.id) &&
      (m.status === "running" || m.status === "planning") &&
      Date.now() - Date.parse(m.createdAt) < CUT_AGE &&
      !m.contest &&
      !/^\[크요롱 확인 반영\]/.test(m.goal)
    )
      resumeState.list.set(m.id, toPlain(m));
  });
}
const cutLeft = (m) =>
  (m.tasks || []).filter(
    (t) =>
      (t.agent !== "manager" || (t.no && !t.after)) &&
      !(t.status === "done" && (!t.parts || capsuleList().some((x) => x.missionId === m.id && x.agent === t.agent))),
  );

export async function cutTick() {
  if (resumeState.busy || !resumeState.list.size || !runtime.sample || !store.db || offDuty() || Date.now() - bootAt < 15000)
    return;
  resumeState.busy = true;
  try {
    for (const m of [...resumeState.list.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))) {
      const beat = (await readBeat(m.id))?.at || 0;
      if (Date.now() - Math.max(beat, Date.parse(m.updatedAt || m.createdAt) || 0) < CUT_QUIET) continue;
      const d = await readMission(m.id);
      if (!d || (d.status !== "running" && d.status !== "planning")) {
        resumeState.list.delete(m.id);
        continue;
      }
      if (d.updatedAt !== m.updatedAt) {
        resumeState.list.set(m.id, d);
        continue;
      }
      await sendBeat(m.id, resumeState.me);
      await rateSleep(4000);
      const last = await readBeat(m.id);
      resumeState.list.delete(m.id);
      if (last?.by !== resumeState.me) continue;
      cutAgain(m);
    }
  } catch {
  } finally {
    resumeState.busy = false;
  }
}

function cutAgain(m) {
  const left = cutLeft(m),
    n = (m.again || 0) + 1,
    mgr = m.chat === "manager",
    what = goalHead(m.goal).slice(0, 60);
  const same = [...store.talk.values()].some((x) => x.held && !x.released && x.agent === m.chat && x.text === m.goal);
  const go = n <= 2 && !same && (left.length || !(m.tasks || []).length);
  const doc = {
    ...m,
    status: "stopped",
    tasks: (m.tasks || []).map((t) => (t.status === "running" || t.status === "queued" ? { ...t, status: "stopped" } : t)),
    log: [...(m.log || []), { t: nowIso(), text: go ? "페이지가 닫혀 끊긴 일: 다시 시작" : "페이지가 닫혀 끊긴 일" }],
  };
  store.missions.set(m.id, doc);
  saveMission(m.id, toPlain(doc));
  const who = CREW[(left[0] || {}).agent || m.chat]?.name || "Nova";
  if (go || (left.length && !same)) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[⏸ 중단 확인] Nova: "${who}, 「${what}」을 하다가 멈췄네요. 무슨 일이에요?"\n${who}: "페이지가 닫혀서 ${n}번째로 끊겼어요."\nNova: "${go ? "알겠어요. 끝난 것은 두고 남은 일부터 이어서 해 봐요." : "두 번 다시 해도 또 끊겼네요. 다른 방법을 찾을게요."}"`,
    });
    if (who !== "Nova")
      scene.novaTo((left[0] || {}).agent || m.chat, "일이 멈췄네요. 무슨 일이에요?", "페이지가 닫혀서 끊겼어요");
  }
  if (!go) {
    if (left.length && !same) {
      if (m.sos) sosFail(sosJob(m, left), "페이지가 닫혀 계속 끊겨요", "크요롱이 알려 준 방법으로도 끝내지 못했어요.");
      else sosAsk(sosJob(m, left), "cut:" + m.id, `페이지가 닫혀서 ${n}번 끊겼고, 두 번 다시 시작해도 끝내지 못했어`, "cut");
    }
    notify();
    return;
  }
  postMessage({ agent: m.chat, role: "system", text: `🔄 페이지가 닫혀 끊겼던 「${what}」을(를) 다시 시작할게요.` });
  postMessage({
    agent: m.chat,
    role: "user",
    text: m.goal,
    held: true,
    released: false,
    queued: true,
    again: n,
    ...againArgs(m, left),
    ...(m.sos ? { sos: m.sos } : {}),
    ...(m.urgent ? { urgent: true } : {}),
  });
}

// 하다 만 일을 다시 시킬 때 넘길 것: 남은 일, 자료, 이미 끝난 결과물
export function againArgs(m, left) {
  const tasks =
    m.chat === "manager" && !m.exam && left.length
      ? [
          ...left.map((t) => ({ agent: t.agent, task: t.task })),
          ...(m.novaOrder && !left.some((t) => t.task === m.novaOrder)
            ? [{ agent: "manager", task: m.novaOrder, after: true }]
            : []),
        ]
      : null;
  const doneCaps = tasks
    ? capsuleList()
        .filter((x) => x.missionId === m.id && x.content && !left.some((t) => t.agent === x.agent))
        .slice(0, 6)
    : [];
  const material = [
    m.libIds?.length ? m.libBase || "" : m.material || "",
    ...doneCaps.map(
      (x) =>
        `[끊기기 전에 끝난 결과물 · ${CREW[x.agent]?.name || ""} · ${x.title}]\n${String(x.content)
          .slice(0, 10000)
          .replace(/\[(굿노트 교안|교안 |실습노트북)/g, "($1")
          .replace(/📚 /g, "")}`,
    ),
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAT_TOTAL);
  return {
    material,
    ...(tasks ? { tasks } : {}),
    ...(m.exam && m.lib ? { lib: m.lib } : {}),
    ...(m.revSrc ? { revSrc: m.revSrc } : {}),
  };
}

/** 지금 하는 일마다 "이 페이지가 하고 있다"는 신호를 남긴다. */
export function beatTick() {
  if (!store.db) return;
  store.live.forEach((run, id) => sendBeat(id, resumeState.me).catch(() => {})); // 다음 1분 뒤에 다시 보낸다
}
