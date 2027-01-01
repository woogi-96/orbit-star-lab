import { CREW } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { partsOf } from "../../missions/service/parts.js";
import { kyoVerifyPrompt } from "../prompts.js";
import { KYO_HELD, KYO_SELF, crewMuse, museReqList } from "./requests.js";

// 우기 지시(2026-12-23): "크요롱에게 부탁했다"고 말만 하고 실제 요청이 없는 일을 막는다.
// 답에 그런 말이 있는데 요청이 없으면 한 번 확인해서, 정말 필요한 일이면 요청을 보내고 아니면 답을 바로잡는다.
const KYO_SAID = [
  /(?:크요롱|클로드(?:\s*(?:코드|듀엣))?)[^.!?\n]{0,90}(부탁|요청)[^.!?\n]{0,24}(했|드렸|넣었|보냈|남겼|두었|뒀|놨|전달|할게|하겠|드릴게|넣을게|보낼게|드리겠)/,
  /(부탁|요청)[^.!?\n]{0,30}(?:크요롱|클로드(?:\s*(?:코드|듀엣))?)(에게|한테|께)[^.!?\n]{0,20}(했|넣었|보냈|드렸|전달)/,
];
export const kyoSaid = (x) =>
  String(x || "")
    .split(/(?<=[.!?])\s|\n/)
    .some(
      (l) => KYO_SAID.some((re) => re.test(l)) && !/않았|못했|못 했|없었|안 했|해\s*달라고\s*(하시|말씀)|할까요|드릴까요/.test(l),
    );
const KYO_NONE =
  '※ Nova 확인: 크요롱이나 클로드에게 실제로 보낸 요청은 아직 없어요. 필요하면 "크요롱에게 부탁해 줘"라고 다시 말해 주세요.';

export async function kyoVerify({ who, crew, goal, said, reply, extra = "", signal }) {
  const recent = [...store.museReq.values(), ...store.ccreq.values()]
    .filter((q) => (!crew || q.crew === crew) && Date.parse(q.at) > Date.now() - 2 * 864e5)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 6);
  let v = null;
  try {
    v = await runtime.sample.json(kyoVerifyPrompt({ who, goal, extra, recent, said }), {
      signal,
      cache: false,
      modelTier: "quick",
    });
  } catch (e) {
    if (e?.code === "cancelled" || signal?.aborted) throw e;
  }
  if (v?.case === "already" && recent.length) return { muse: [], reply };
  if (v?.case === "send" && museReqList(v.muse).length) return { muse: v.muse, reply };
  const fixed = v?.case === "none" ? String(v.reply || "").trim() : "";
  return { muse: [], reply: fixed && !kyoSaid(fixed) ? fixed : `${reply}\n\n${KYO_NONE}` };
}

// 보내지 않은 부탁을 "부탁했다"고 쓴 답을 바로잡는다.
function noteSelf(task) {
  if (!kyoSaid(task.reply)) return;
  task.reply = `${task.reply}\n\n${KYO_SELF}`;
  task.report = task.reply.slice(0, 300);
}

export async function kyoCheck(run, task) {
  if (task.kyoSelf && !task.museAsked) return noteSelf(task);
  if (task.kyoHeld && !task.museAsked) {
    if (kyoSaid(task.reply)) {
      task.reply = `${task.reply}\n\n${KYO_HELD}`;
      task.report = KYO_HELD;
    }
    return;
  }
  if (task.museAsked || (task.agent !== "manager" && (run.m.novaOrder || run.m.after?.length))) return;
  const from = task.steps.map((x) => x.text).lastIndexOf("임무 접수"),
    prog = task.steps.slice(from + 1).filter((x) => kyoSaid(x.text));
  if (!kyoSaid(task.reply) && !prog.length) return;
  const v = await kyoVerify({
    who: CREW[task.agent]?.name || "Crew",
    crew: task.agent === "manager" ? "" : task.agent,
    goal: run.m.goal,
    signal: run.ctl.signal,
    reply: task.reply || "",
    said: [task.reply, ...prog.map((x) => x.text)].filter(Boolean).join("\n"),
    extra: `${task.fix ? `Nova의 수정 요청: ${task.fix}\n` : ""}이번에 만든 결과물: ${
      partsOf(task)
        .map((p) => p.title)
        .join(", ") || "(없음)"
    }`,
  });
  if (v.muse.length) {
    if (crewMuse(run, task, v.muse)) task.steps.push({ t: nowIso(), text: "말로만 한 부탁을 확인해 크요롱 요청을 실제로 보냄" });
    else if (task.kyoSelf) noteSelf(task);
  } else if (v.reply !== task.reply) {
    prog.forEach((x) => {
      x.text += " (확인: 실제 요청은 없었음)";
    });
    task.reply = v.reply;
    task.report = v.reply.slice(0, 300);
  }
}
