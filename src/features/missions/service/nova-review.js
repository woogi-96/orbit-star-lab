import { CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsuleRecord } from "../../capsules/service/capsules.js";
import { buildFile } from "../../files/service/build.js";
import { kyoCheckOf, kyoRelease } from "../../kyorong/service/files.js";
import { KYO_HOUR, crewMuse, kyoRecent, museAsk, museBorn, sentMails } from "../../kyorong/service/requests.js";
import { originalFilesFor, postMessage } from "../../talk/service/talk.js";
import { novaReviewPrompt, rejectedWorkMail } from "../prompts.js";
import { crewGoal, wantFile } from "./formats.js";
import { fileCapsule } from "./launch.js";
import { sync } from "./missions.js";
import { partsByTask, partsOf, titleShort } from "./parts.js";
import { runTask } from "./run-task.js";

// Crew나 Nova가 결과물 확인을 원하면 바로 메일을 보내지 않고, Nova 결재가 난 파일을 붙여 한 번만 보낸다.
export function kyoLater(run, t, q) {
  const m = run.m;
  if (t.agent === "manager" || museBorn(m)) return false;
  m.after = m.after || [];
  if (m.after.some((x) => x.from.includes(t.agent) && kyoCheckOf(x))) return true;
  if (kyoRecent(t.agent) >= KYO_HOUR) return false;
  sentMails.push({ a: t.agent, t: Date.now() });
  m.after.push({
    from: [t.agent],
    files: [],
    name: String(q.name || "결과물 확인").slice(0, 40),
    task: /확인|검토|점검/.test(q.task) ? String(q.task).slice(0, 1500) : `${String(q.task).slice(0, 1400)} 확인해 줘.`,
    format: String(q.format || "확인 결과").slice(0, 200),
    as: "",
    state: "wait",
  });
  t.steps.push({ t: nowIso(), text: "Nova 확인이 끝나면 크요롱에게 확인받기" });
  sync(run);
  return true;
}

// Nova checks a crew result against what 우기 asked for. Quick tier and a short excerpt keep it cheap.
async function novaReview(run, t) {
  const m = run.m,
    caps = partsOf(t),
    want = wantFile(crewGoal(m), run.revisionOf);
  t.steps.push({ t: nowIso(), text: "Nova 검토 중" });
  sync(run);
  scene.say("manager", `${CREW[t.agent].short} 결과 검토 중`);
  const p = store.profile,
    ex = (p.decisions || []).slice(-14);
  const excerpt = (c) => {
    const x = String(c.content);
    return x.length <= 4200
      ? x
      : `${x.slice(0, 3200)}\n…(중간 ${x.length - 4000}자 생략: 생략은 검토용으로 줄인 것이고 결과물은 끝까지 있다)…\n${x.slice(-800)}`;
  };
  const prompt = novaReviewPrompt({ p, ex, m, t, want, caps, excerpt });
  try {
    const r = await runtime.sample.json(prompt, { signal: run.ctl.signal, cache: false });
    return {
      ok: r?.ok !== false,
      reason: String(r?.reason || "요청과 맞습니다").slice(0, 200),
      fix: String(r?.fix || r?.reason || "").slice(0, 400),
      kyo:
        r?.ok !== false
          ? String(r?.kyo_check || "")
              .trim()
              .slice(0, 600)
          : "",
      canFix: r?.can_fix !== false && r?.can_fix !== "false",
    };
  } catch (e) {
    if (e?.code === "cancelled" || run.ctl.signal.aborted) throw e;
    return { ok: true, reason: "검토를 마치지 못해 그대로 결재를 요청합니다" };
  }
}

// Nova's 결재 comes first. Pass: the result goes to StarCapsule for 우기. Fail: the crew redoes it (twice at most);
// if it still misses what 우기 wants, Nova holds it back and reports why instead of filing a capsule.
const NOVA_REDO = 1; // 한 번 고칠 기회를 주고, 그래도 안 되면 크요롱에게

// 우기 지시(2026-12-21): Nova가 반려하면 이유를 Crew에게 알려 주고, Crew가 고칠 수 있으면 고치고,
// 못 고치는 수정(실제 데이터·웹 확인·이미지·영상·센터가 못 만드는 형식)이면 Crew가 Nova를 통해 크요롱에게 부탁한다.
function rejectTell(run, t, r, titles, toKyo) {
  const who = CREW[t.agent]?.name || t.agent;
  postMessage({
    agent: "manager",
    role: "agent",
    missionId: run.m.id,
    text: `[결재 반려 → ${who}] 「${titles}」\n반려 이유: ${r.reason}${r.fix ? `\n수정 요청: ${r.fix}` : ""}\n${toKyo ? `${t.rejections > 1 ? "두 번째 확인에서도 맞지 않아서" : `${who}가 센터 안에서 고칠 수 없는 부분이라`} 우기님 요청과 첨부파일, 지금 결과물을 크요롱에게 보내 수정을 부탁할게요. 답이 오면 ${who}에게 전달할게요.` : `${who}, 고쳐서 다시 결재를 요청해 주세요. 다시 봐도 맞지 않으면 우기님 요청과 첨부파일을 크요롱에게 보내 고쳐 받을게요.`}`,
  });
}

// 우기 지시(2026-12-23): 두 번 반려된 결과물은 우기 요청·첨부파일과 함께 크요롱에게 보내 고쳐 받는다.
// 캡슐은 '크요롱 수정 중'으로 두고, 답이 오면 kyoAnswers가 담당 Crew에게 전달해 우기에게 승인 검토를 요청한다.
async function rejectToKyo(run, t, r, ps, why) {
  if (museBorn(run.m) || !ps.length) return rejectHold(run, t, r, ps, why);
  const who = CREW[t.agent]?.name || t.agent,
    m = run.m,
    title =
      ps
        .map((x) => x.title)
        .join(" · ")
        .slice(0, 160) || "결과물";
  const c = fileCapsule(run, t.agent, ps, {
    novaReview: { ok: false, reason: r.reason },
    note: `Nova가 ${t.rejections || 1}번 반려했어요: ${r.reason}`,
  });
  Object.assign(c, { review: "draft", kyo: { state: "wait", ask: "fix", at: nowIso(), name: title.slice(0, 24) + " 수정" } });
  saveCapsuleRecord(c);
  t.held = { title, reason: r.reason, at: nowIso(), kyo: true };
  partsByTask.delete(t);
  t.parts = 0;
  t.reviewNote = "Nova 반려 → 크요롱에게 수정 요청";
  const late = (w) => {
    t.held.kyo = false;
    t.reviewNote = "Nova 반려 → 우기 확인 필요";
    sync(run);
    kyoRelease(c, `${w} Nova가 고쳐야 한다고 본 점: ${r.fix || r.reason}`);
  };
  if (t.agent !== "manager" && kyoRecent(t.agent) >= KYO_HOUR)
    return late("크요롱에게 한 시간에 보낼 수 있는 요청(3번)을 다 써서 고치지 못한 채 올렸어요.");
  sentMails.push({ a: t.agent, t: Date.now() });
  t.steps.push({ t: nowIso(), text: `📨 Nova가 우기 요청·첨부파일·결과물을 크요롱에게 보내 수정 요청: ${r.fix || r.reason}` });
  sync(run);
  const up = originalFilesFor(run),
    f = (await Promise.race([
      buildFile(c, c.ext || "md"),
      new Promise((_, no) => setTimeout(() => no(new Error("시간 초과")), 90000)),
    ]).catch(() => null)) || { filename: `${safeName(c.title)}.md`, data: String(c.content || "") };
  const mine = {
    filename: f.filename,
    blob: f.data instanceof Blob ? f.data : new Blob([f.data]),
    text: String(c.content || ""),
    title: c.title,
  };
  const orig = run.revisionOf ? store.missions.get(run.revisionOf.missionId)?.goal || "" : "";
  const task = rejectedWorkMail({ who, t, m, orig, r, why, mine, up, c });
  const [st] = await museAsk([{ name: c.kyo.name, crew: t.agent, task, format: `고친 완성본 파일 (.${c.ext || "md"})` }], m, {
    files: [mine, ...up.files],
    caps: [c.id],
  }).catch(() => []);
  if (st !== "sent" && st !== "draft") late("크요롱에게 메일을 보내지 못해 고치지 못한 채 올렸어요.");
  sync(run);
}

function rejectHold(run, t, r, ps, why) {
  const who = CREW[t.agent]?.name || t.agent,
    want = wantFile(crewGoal(run.m), run.revisionOf);
  const title =
    ps
      .map((x) => x.title)
      .join(" · ")
      .slice(0, 160) || "결과물";
  const draft = ps
    .map((x) => `「${x.title}」(.${x.ext})\n${String(x.content).slice(0, 2500)}`)
    .join("\n---\n")
    .slice(0, 5000);
  const n = crewMuse(run, t, [
    {
      name: `${title.slice(0, 24)} 수정`,
      format: want.ext || ps[0]?.ext || "",
      ...(want.name ? { file_name: want.name } : {}),
      task: `우기의 부탁: ${String(run.m.goal).slice(0, 600)}\n${who}가 만든 「${title}」을 Nova가 반려했어.\n반려 이유: ${r.reason}\n수정 요청: ${r.fix || r.reason}\n${why}\n수정한 결과물을 [Muse] 메일로 보내 주면 Nova가 ${who}에게 전달하고 StarCapsule에 올릴게.${draft ? `\n\n[반려된 결과물 앞부분]\n${draft}` : ""}`,
    },
  ]);
  t.held = { title, reason: r.reason, at: nowIso(), kyo: n > 0 };
  t.heldDraft = ps.map((x) => ({ title: x.title, kind: x.kind, ext: x.ext, content: String(x.content).slice(0, 20000) }));
  partsByTask.delete(t);
  t.parts = 0;
  t.reviewNote = n > 0 ? "Nova 반려 → 크요롱에게 수정 요청" : "Nova 결재 보류 (캡슐 안 올림)";
  t.steps.push({
    t: nowIso(),
    text:
      n > 0 ? `📨 ${who}가 고칠 수 없는 수정이라 Nova가 크요롱에게 요청: ${r.fix || r.reason}` : `Nova 결재 보류: ${r.reason}`,
  });
  sync(run);
}
export const rejectNotes = new WeakMap(); // 처음 반려된 결과물: Crew가 스스로 못 고친다고 하면 이것을 크요롱에게 보낸다

export async function reviewLoop(run, t, direct) {
  for (let attempt = 0; ; attempt++) {
    if (!partsOf(t).length) {
      // Crew가 반려 수정을 스스로 못 해서 크요롱에게 부탁한 경우
      if (attempt && t.askKyo && rejectNotes.has(t) && !t.held) {
        const [r0, ps0] = rejectNotes.get(t);
        t.askKyo = false;
        await rejectToKyo(run, t, r0, ps0, `${CREW[t.agent].name}가 센터 안에서 할 수 없는 수정이라고 했어.`);
        return false;
      }
      if (attempt && t.museAsked && !t.held) {
        t.held = { title: t.lastRejected || "결과물", reason: t.lastReason || "", at: nowIso(), kyo: true };
        t.reviewNote = "Nova 반려 → 크요롱에게 수정 요청";
        sync(run);
      }
      return false;
    }
    if (t.agent !== "manager")
      await new Promise((res) =>
        scene.visitNova(
          t.agent,
          attempt ? "Nova, 고친 거 다시 봐 주세요!" : "Nova, 결재 부탁드려요!",
          attempt ? "다시 확인할게!" : "가져왔구나, 확인해 볼게!",
          res,
          true,
          {
            signal: run.ctl.signal,
            left: () => {
              t.steps.push({ t: nowIso(), text: "📄 Nova가 자리에 없어서 책상에 결재 서류를 올려 두고 옴" });
              sync(run);
              postMessage({
                agent: "manager",
                role: "system",
                text: `📄 ${CREW[t.agent].name}가 책상에 결재 서류를 올려 두었어요: 「${partsOf(t)
                  .map((p) => p.title)
                  .join(" · ")
                  .slice(0, 120)}」`,
              });
            },
            seen: () => {
              t.steps.push({ t: nowIso(), text: "Nova가 책상의 결재 서류를 확인하는 중" });
              sync(run);
            },
          },
        ),
      );
    if (run.ctl.signal.aborted) throw { code: "cancelled" };
    let r;
    try {
      r = await novaReview(run, t);
    } finally {
      scene.reviewEnd(t.agent, r ? !!r.ok : undefined);
    }
    if (r.ok) {
      t.novaReview = { ok: true, reason: r.reason };
      if (run.orderRead) await run.orderRead;
      if (r.kyo && r.kyo.length > 8 && !/^(없음|필요\s*없)/.test(r.kyo))
        kyoLater(run, t, { name: `${titleShort(t)} 확인`, task: r.kyo, format: "확인 결과(이상 없음 또는 고칠 점)" });
      t.reviewNote = attempt ? `Nova 결재 통과 (수정 ${attempt}회 후)` : "Nova 결재 통과";
      t.steps.push({ t: nowIso(), text: `${t.reviewNote}: ${r.reason}` });
      scene.say("manager", "결재 통과! 캡슐로", "ok");
      sync(run);
      return true;
    }
    const ps = partsOf(t),
      titles = ps
        .map((x) => x.title)
        .join(" · ")
        .slice(0, 160);
    t.rejections = (t.rejections || 0) + 1;
    t.lastRejected = titles;
    t.lastReason = r.reason;
    t.steps.push({ t: nowIso(), text: `Nova 결재 반려 (${attempt + 1}/${NOVA_REDO}): ${r.reason}` });
    scene.say("manager", `${CREW[t.agent].short} 반려: ${r.reason.slice(0, 40)}`, "err");
    if (!r.canFix || attempt >= NOVA_REDO) {
      const why = !r.canFix
        ? `${CREW[t.agent].name}가 센터 안에서 할 수 없는 수정이야(실제 데이터·웹 확인·이미지·영상·특수 파일 형식 등).`
        : `${CREW[t.agent].name}가 ${attempt}번 고쳐 봤지만 반려 이유를 해결하지 못했어.`;
      if (!museBorn(run.m)) rejectTell(run, t, r, titles, true);
      await rejectToKyo(run, t, r, ps, why);
      scene.say(
        "manager",
        t.held?.kyo ? `${CREW[t.agent].short} 수정은 크요롱에게` : `${CREW[t.agent].short} 결과물 결재 보류`,
        "err",
      );
      return false;
    }
    rejectTell(run, t, r, titles, false);
    rejectNotes.set(t, [r, ps.slice()]);
    partsByTask.delete(t);
    t.parts = 0;
    t.fix = r.fix;
    t.fixWhy = r.reason;
    scene.say(t.agent, "반려 이유 확인, 고쳐 볼게요", null);
    sync(run);
    await runTask(run, t, direct);
  }
}
