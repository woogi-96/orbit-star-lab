import { CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { bootAt, notify, store } from "../../../core/store.js";
import { goalHead } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { readMission } from "../../missions/repository.js";
import { MAT_TOTAL } from "../../missions/service/context.js";
import { againArgs } from "../../missions/service/resume.js";
import { WORK_HOURS, minuteOf, offDuty } from "../../shift/service/hours.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { sosAnswerPrompt } from "../prompts.js";
import { saveKyoRequest } from "../repository.js";
import { museLit } from "./inbox.js";
import { kyoFinal, museAsk, museReqOf } from "./requests.js";

// 오류 대응(우기 지시 2026-12-20): Crew가 일하다 오류가 나면 Nova에게 즉시 보고한다.
// Nova는 원인을 보고 한 번 다시 시켜 본다. 그래도 안 되거나 다시 해도 소용없는 오류(권한·사용량)면
// 제목에 📞를 넣은 긴급 메일로 크요롱(Muse)을 부른다. 같은 오류로 30분 안에 여러 번 부르지 않는다.
const sosByRequest = new Map();

// 부탁 기록(museReq)의 sos에 어떤 일이 막혔는지 적어 두고, 답이 오면 그 일을 크요롱이 하라는 대로 다시 한다.
const sosJobs = new Map(),
  SOS_MAX = 2 * 36e5; // 같은 오류로 보내는 중인 요청
export const sosJob = (m, left) => ({
  missionId: m.id,
  chat: m.chat,
  agent: (left?.[0] || {}).agent || m.chat,
  what: goalHead(left?.[0]?.task || m.goal)
    .replace(/\s+/g, " ")
    .slice(0, 100),
  goal: String(m.goal).slice(0, 4000),
  left: (left || []).map((t) => ({ agent: t.agent, task: String(t.task).slice(0, 600) })),
});
const sosSave = (q) => {
  const { id, ...d } = q;
  store.museReq.set(id, q);
  saveKyoRequest(id, toPlain(d));
};

export function sosFail(job, why, tried) {
  const who = CREW[job.agent]?.name || "Nova";
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[🚨 우기님, 오류가 났어요]\n${who}가 하던 「${job.what}」을 끝내지 못했어요.\n- 원인: ${why}\n- 해 본 것: ${tried}\n확인하신 뒤 다시 맡겨 주시면 바로 시작할게요.`,
  });
  scene.say("manager", "우기님, 해결 못 한 오류가 있어요!", "err");
  setHandUp("manager", true);
  notify();
}

export async function sosAsk(job, key, why, kind = "error") {
  const who = CREW[job.agent]?.name || "Nova",
    fresh = (at) => Date.now() - (at || 0) < SOS_MAX;
  const open = [...store.museReq.values()].find(
      (q) =>
        q.sos && !q.sos.state && q.sos.key === key && ["sending", "sent", "draft"].includes(q.status) && fresh(Date.parse(q.at)),
    ),
    going = sosJobs.get(key);
  if (open || going) {
    if (going) going.jobs.push(job);
    if (open && open.sos !== going) {
      open.sos.jobs.push(job);
    }
    if (open) sosSave(open);
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[🚨 오류] ${who}의 「${job.what}」도 같은 문제로 멈췄어요(${why}). 이미 크요롱에게 물어봐서, 답이 오면 이 일도 같이 해결할게요.`,
    });
    return;
  }
  if (Date.now() - (sosByRequest.get(key) || 0) < 30 * 60e3) {
    sosFail(job, why, "Nova가 다시 시키고, 방금 같은 오류로 크요롱에게도 물어봤지만 또 났어요.");
    return;
  }
  sosByRequest.set(key, Date.now());
  const sos = { key, kind, why: String(why).slice(0, 300), jobs: [job] };
  sosJobs.set(key, sos);
  let st = "failed";
  try {
    [st] = await museAsk(
      [
        {
          name: `${who} ${kind === "cut" ? "중단" : "오류"} 해결`,
          crew: job.agent,
          format: "해결 방법(단계별 글) 또는 완성 파일",
          task: `${who}(${CREW[job.agent]?.subj || ""})가 「${job.what}」 작업을 하다가 ${kind === "cut" ? "중단됐고" : "오류가 났고"}, Nova가 다시 시켜도 해결하지 못했어.\n${kind === "cut" ? "상황" : "오류"}: ${why}\n\n[우기의 부탁]\n${job.goal.slice(0, 900)}\n\n어떻게 하면 되는지 순서대로 적어 줘. 네가 하라는 대로 ${who}가 바로 실행할게. 네가 직접 만드는 편이 나으면 완성 파일을 첨부해 주고, 우기가 직접 해야 하는 일이면 그렇게 적어 줘.`,
        },
      ],
      store.missions.get(job.missionId) || { id: job.missionId, goal: job.goal },
      { urgent: true, error: why, sos },
    );
  } catch {}
  sosJobs.delete(key);
  if (st === "sent" || st === "draft") return;
  const q = [...store.museReq.values()].find((x) => x.sos && x.sos.key === key && !x.sos.state && x.status === "failed");
  if (q) {
    q.sos.state = "fail";
    sosSave(q);
  }
  sos.jobs.forEach((j) => sosFail(j, why, "Nova가 다시 시켜도 안 됐고, 크요롱에게 보내는 메일도 실패했어요."));
}

// 크요롱 방법으로 다시 한 일이 끝났을 때
export function sosDone(run, errText) {
  const m = run.m,
    bad = m.tasks.find((t) => t.held || t.status === "error");
  if (m.status === "done" && !bad) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[✅ 해결] 크요롱이 알려 준 방법대로 해서 「${goalHead(m.goal).replace(/\s+/g, " ").slice(0, 60)}」을 마쳤어요.`,
    });
    scene.say("manager", "크요롱 방법으로 해결!", "ok");
    return;
  }
  if (!run.sosed)
    sosFail(
      sosJob(m, bad ? [bad] : null),
      bad?.held?.reason || errText || "결과물을 만들지 못했어요",
      "크요롱이 알려 준 방법으로 다시 해 봤지만 끝내지 못했어요.",
    );
}

// 크요롱의 답 → 하라는 대로 실행. 완성 파일이 오면 그 파일이 StarCapsule에 올라가므로 다시 만들지 않는다.
export async function sosAnswers(items, marks) {
  for (const m of items) {
    const hit = museReqOf(m),
      q = hit && store.museReq.get(hit.id);
    if (!q?.sos || !["", "late", "read"].includes(q.sos.state || "")) continue;
    const v = (Array.isArray(marks) ? marks : []).find((x) => String(x?.id) === q.id);
    if (kyoFinal(m, q)) {
      q.status = "done";
      q.doneAt = q.doneAt || nowIso();
      q.sos.state = "file";
      sosSave(q);
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[크요롱 → Nova] 크요롱이 「${q.sos.jobs[0].what}」을 직접 만들어 보내 줬어요. 그대로 StarCapsule에 올릴게요.`,
      });
      for (const j of q.sos.jobs.slice(1)) sosFail(j, q.sos.why, "크요롱이 다른 일의 파일만 보내 줘서 이 일은 아직 남아 있어요.");
      continue;
    }
    if (v?.state === "doing" && q.sos.state !== "read") continue; // 아직 보는 중이라는 답
    q.status = "done";
    q.doneAt = q.doneAt || nowIso();
    Object.assign(q.sos, { state: "read", mail: m.id, readAt: Date.now() });
    sosSave(q);
    let x = null;
    try {
      x = await runtime.sample.json(sosAnswerPrompt({ q, m }), { cache: false });
    } catch {}
    const act = ["redo", "wait", "user"].includes(x?.act) ? x.act : "redo",
      how = String(x?.how || m.body || "")
        .trim()
        .slice(0, 3000);
    if (act === "user") {
      q.sos.state = "user";
      sosSave(q);
      q.sos.jobs.forEach((j) =>
        sosFail(
          j,
          q.sos.why,
          `Nova가 다시 시켜 보고 크요롱에게도 물어봤어요. 크요롱의 답: ${String(x.say || how).slice(0, 500)}`,
        ),
      );
      continue;
    }
    Object.assign(q.sos, { how, att: String(m.attText || "").slice(0, 30000) });
    const min = Math.max(1, Math.min(720, Math.round(Number(x?.after_min) || 30)));
    if (act === "wait") {
      Object.assign(q.sos, { state: "wait", at: Date.now() + min * 60e3 });
      sosSave(q);
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[크요롱 → Nova] 크요롱이 ${min}분 뒤에 다시 하라고 해서, 그때 제가 다시 시작시킬게요.\n방법: ${how.slice(0, 500)}`,
      });
      continue;
    }
    await sosRun(q);
  }
}

async function sosRun(q) {
  q.sos.state = "run";
  sosSave(q);
  for (const j of q.sos.jobs) {
    const who = CREW[j.agent]?.name || "Nova";
    let m = store.missions.get(j.missionId);
    if (!m) m = await readMission(j.missionId).catch(() => null);
    const args = againArgs(m || { id: j.missionId, chat: j.chat, goal: j.goal }, j.left || []);
    if (q.sos.att)
      args.material = [args.material, `[크요롱이 함께 보낸 자료]\n${q.sos.att}`].filter(Boolean).join("\n\n").slice(0, MAT_TOTAL);
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[크요롱 → Nova → ${who}] 크요롱이 알려 준 방법대로 「${j.what}」을 다시 할게요.\n방법: ${q.sos.how.slice(0, 700)}`,
    });
    if (j.agent !== "manager") scene.novaTo(j.agent, "크요롱이 방법을 알려 줬어!", "네, 그대로 해 볼게요!");
    postMessage({
      agent: j.chat,
      role: "user",
      text: m?.goal || j.goal,
      held: true,
      released: false,
      queued: true,
      ...args,
      sos: { how: q.sos.how, req: q.id },
    });
  }
}

// 답이 2시간 넘게 없으면 우기에게 알리고, 기다리라고 한 일은 시간이 되면 다시 한다.
async function sosTickOnce() {
  for (const q of [...store.museReq.values()].filter((x) => x.sos)) {
    const k = q.sos,
      old = Date.now() - Date.parse(q.at);
    if (k.state === "wait" && Date.now() >= k.at) await sosRun(q);
    else if (k.state === "read" && Date.now() - k.readAt > 5 * 60e3) {
      const m = store.muse.get(k.mail);
      if (m) await sosAnswers([m], []);
    } else if (!k.state && q.status === "sending" && old > 10 * 60e3) {
      k.state = "late";
      sosSave(q);
      k.jobs.forEach((j) => sosFail(j, k.why, "크요롱에게 메일을 보내다가 페이지가 닫혀서 끊겼어요."));
    } else if (
      !k.state &&
      ["sent", "draft"].includes(q.status) &&
      old > SOS_MAX &&
      old < 3 * 864e5 &&
      Date.now() - bootAt > 10 * 60e3 &&
      minuteOf(new Date()) >= WORK_HOURS.s + 20 &&
      !museLit()
    ) {
      k.state = "late";
      sosSave(q);
      k.jobs.forEach((j) =>
        sosFail(
          j,
          k.why,
          "Nova가 다시 시켜도 안 돼서 크요롱에게 물어봤는데 2시간 넘게 답이 없어요. 답이 오면 그때 그대로 해 볼게요.",
        ),
      );
    }
  }
}
let sosTicking = false;

export async function sosTick() {
  if (sosTicking || !store.loaded || !store.db || !runtime.sample || offDuty()) return;
  sosTicking = true;
  try {
    await navigator.locks.request("orbit-sos-tick", { ifAvailable: true }, (l) => (l ? sosTickOnce() : null));
  } catch {
  } finally {
    sosTicking = false;
  }
}
