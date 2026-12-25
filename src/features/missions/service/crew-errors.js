import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { sosAsk, sosFail, sosJob } from "../../kyorong/service/sos.js";
import { postMessage } from "../../talk/service/talk.js";
import { novaFixPrompt } from "../prompts.js";
import { errorReason } from "./launch.js";
import { sync } from "./missions.js";

export async function crewError(run, t, e, retry) {
  const who = CREW[t.agent]?.name || t.agent,
    why = errorReason(e),
    what = String(t.task || run.m.goal || "")
      .replace(/\s+/g, " ")
      .slice(0, 120);
  t.steps.push({ t: nowIso(), text: `🚨 오류 → Nova에게 즉시 보고: ${why}` });
  sync(run);
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[🚨 오류 보고] ${who} → Nova: 「${what}」 작업 중 오류가 났어요.\n원인: ${why}`,
  });
  if (t.agent !== "manager") scene.visitNova(t.agent, "Nova, 오류가 났어요!", `알겠어 ${who}, 바로 볼게!`, () => {});
  else scene.say("manager", "오류 발생 · 확인 중", "err");
  // rate_limited는 gateSample이 이미 45·90·180초 쉬며 세 번 다시 해 본 뒤라 여기서 또 시키지 않는다.
  const retryable = !["not_granted", "rate_limited"].includes(e?.code) && !t.novaRetried;
  if (retryable) {
    t.novaRetried = true;
    t.status = "running";
    const fx = await novaFix(run, t, what, why, e);
    if (run.ctl.signal.aborted) throw { code: "cancelled" };
    if (fx) {
      t.help = [run.m.sos?.how, fx.how].filter(Boolean).join("\n");
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[🔧 오류 해결 중] Nova → ${who}: ${fx.cause}\n이렇게 다시 해 봐요: ${fx.how}`,
      });
    }
    t.steps.push({
      t: nowIso(),
      text: fx ? `Nova가 해결 방법을 알려 주고 다시 시도: ${fx.how.slice(0, 160)}` : "Nova가 원인을 확인하고 다시 시도",
    });
    sync(run);
    try {
      await retry();
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[✅ 오류 해결] Nova가 ${who}에게 다시 시켜서 「${what.slice(0, 60)}」 작업을 마쳤어요.`,
      });
      scene.say("manager", `${who} 오류 해결!`, "ok");
      return true;
    } catch (e2) {
      if (e2?.code === "cancelled" || run.ctl.signal.aborted) throw e2;
      e = e2;
    }
  }
  // Nova가 해결하지 못함 → 📞 크요롱에게 방법을 묻고, 답이 오면 그대로 실행한다. 그 방법도 안 되면 우기에게 알린다.
  run.sosed = true;
  const why2 = errorReason(e);
  if (run.m.sos) {
    sosFail(sosJob(run.m, [t]), why2, "크요롱이 알려 준 방법으로 다시 해 봤지만 또 오류가 났어요.");
    throw e;
  }
  t.museAsked = true;
  t.steps.push({ t: nowIso(), text: "📞 Nova가 해결 못 함 → 크요롱(Muse)에게 해결 요청" });
  sync(run);
  scene.say("manager", "📞 크요롱 긴급 호출!", "err");
  await sosAsk(sosJob(run.m, [t]), `${e?.code || why2}`, why2);
  throw e;
}

// Nova가 오류를 보고 고칠 방법을 짧게 찾는다. Claude가 답하지 못하는 오류면 묻지 않고 그대로 다시 시킨다.
async function novaFix(run, t, what, why, e) {
  if (["timeout", "unavailable"].includes(e?.code)) return null;
  try {
    const x = await runtime.sample.json(novaFixPrompt({ t, run, why }), {
      signal: run.ctl.signal,
      cache: false,
      modelTier: "quick",
    });
    const how = String(x?.how || "")
      .trim()
      .slice(0, 600);
    return how ? { cause: String(x?.cause || "").slice(0, 200), how } : null;
  } catch {
    return null;
  }
}
