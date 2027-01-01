import { CREW, STATE_LABEL, SUBJECT_CREW } from "../../../core/crew.js";
import { DOCS, isMarkdownExt, withExt } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { goalHead, safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsule } from "../../capsules/repository.js";
import { capsuleList, codeBody, fileNameOf } from "../../capsules/service/capsules.js";
import { announceToCrew } from "../../crew/service/nova-notices.js";
import { examAsk, launchExam } from "../../exams/service/exams.js";
import { pdfCheck } from "../../files/service/pdf.js";
import { kyoCheckOf } from "../../kyorong/service/files.js";
import { heldMails, kyoFlush, museBorn } from "../../kyorong/service/requests.js";
import { sosAsk, sosDone, sosJob } from "../../kyorong/service/sos.js";
import { JUDGE_RE, STYLE_RE, learnJudge, learnStyle } from "../../learning/service/learning.js";
import { KMOOC_RE, kmoocText } from "../../library/service/kmooc.js";
import { autoLib, libMaterial, libText, prevLibList, prevLibMaterial, refHead } from "../../library/service/library.js";
import { expertRefs } from "../../library/service/references.js";
import { paperFindAsk } from "../../papers/service/papers.js";
import { scoutDataAsk, scoutRoute } from "../../papers/service/scout-search.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { afterLine, afterTick, readNovaOrder } from "./after-approval.js";
import { FIX_RE, FOLLOW_RE, MAT_TOTAL, REF_RE, REF_WEAK, capsuleMaterial, capsuleRef, fairJoin } from "./context.js";
import { crewError } from "./crew-errors.js";
import { crewGoal, wantFile } from "./formats.js";
import { missionCapsules, revisionInfo, sync } from "./missions.js";
import { hasNotebook, notebookFile } from "./notebook-check.js";
import { reviewLoop } from "./nova-review.js";
import { crewNames, crewNote, filedParts, partsOf } from "./parts.js";
import { orderTasks, planTry, tellOrder } from "./planner.js";
import { runTask } from "./run-task.js";

export function fileCapsule(run, agent, parts, extra = {}) {
  const m = run.m,
    rev = run.revisionOf,
    want = wantFile(crewGoal(m), rev);
  const exts = [...new Set(parts.map((p) => p.ext))];
  const { forceExt, ...extraRest } = extra;
  extra = extraRest;
  const ext = forceExt || want.ext || (exts.length === 1 ? exts[0] : "md");
  const mdLike = isMarkdownExt(ext);
  const body = (p) =>
    mdLike
      ? p.ext === "md" || p.ext === "ipynb" || DOCS.includes(p.ext)
        ? p.content
        : "```" + (p.ext === "py" ? "python" : p.ext) + "\n" + codeBody(p) + "\n```"
      : codeBody(p);
  const cm = { sql: "-- ", py: "# " }[ext] || "";
  const content =
    parts.length === 1
      ? body(parts[0])
      : mdLike
        ? parts.map((p) => `## ${p.title}\n*${CREW[p.agent]?.name || ""} · ${p.kind}*\n\n${body(p)}`).join("\n\n---\n\n")
        : ext === "csv"
          ? parts.map(body).join("\n\n")
          : parts.map((p) => `${cm}===== ${p.title} (${CREW[p.agent]?.name || ""}) =====\n${body(p)}`).join("\n\n");
  const title =
    parts.length === 1
      ? parts[0].title
      : rev && rev.agent === agent
        ? rev.title
        : goalHead(m.goal).replace(/\s+/g, " ").slice(0, 60);
  const s = {
    id: newId(),
    missionId: m.id,
    agent,
    title,
    kind: parts.length === 1 ? parts[0].kind : "통합 결과물",
    content: content.slice(0, 90000),
    ext,
    isFile: forceExt ? true : want.file,
    filename: want.name && !forceExt ? withExt(want.name, ext) : `${safeName(title)}.${ext}`,
    parts: parts.map((p) => ({ agent: p.agent, title: p.title, kind: p.kind })),
    createdAt: nowIso(),
    review: "pending",
    ...notebookFile(parts),
    ...extra,
    ...(rev && rev.agent === agent
      ? { parentId: rev.id, version: (rev.version || 1) + 1, ...(rev.kyoCheck ? { kyoCheck: rev.kyoCheck } : {}) }
      : {}),
  };
  const ck =
    agent === "manager" ? null : (m.after || []).find((x) => x.state === "wait" && x.from.includes(agent) && kyoCheckOf(x));
  if (ck)
    Object.assign(s, {
      review: "draft",
      kyo: { state: "wait", at: nowIso(), name: ck.name },
      kyoCheck: { name: ck.name, task: ck.task, format: ck.format, as: ck.as || "" },
    });
  store.scrolls.set(s.id, s);
  saveCapsule(s.id, s);
  return s;
}
export const ERROR_TEXT = {
  not_granted: "Crew를 움직이려면 Claude 사용을 허락해야 합니다. 페이지의 권한 메뉴에서 다시 허용할 수 있습니다.",
  timeout: "Claude가 10분 동안 답하지 않아서 멈췄어요.",
  rate_limited:
    "Claude 사용량 한도에 걸렸어요. 45초·90초·180초 쉬며 세 번 다시 해 봤지만 계속 막혀서 멈췄어요. 사용량이 풀린 뒤(보통 몇 분~몇 시간) 다시 보내 주세요.",
  bad_plan: "Nova가 임무를 나누지 못했습니다. 조금 더 구체적으로 적어 다시 보내 주세요.",
  no_output: "결과물을 남기지 못했습니다. 같은 일을 다시 맡겨 보세요.",
};

export async function launch({
  goal,
  material = "",
  agent,
  revisionOf = null,
  tasks: preset = null,
  lib = null,
  urgent = false,
  again = 0,
  sos = null,
}) {
  const novaOrder = String((preset || []).find((t) => t.after)?.task || ""),
    fullGoal = goal;
  if (preset) {
    preset = preset.filter((t) => !t.after);
    if (!preset.length) preset = null;
  }
  if (novaOrder) goal = crewGoal({ goal, novaOrder }); // 옛 캡슐·교안 찾기는 Crew 몫의 글로만 한다
  const attachedMat = material,
    refGoal = String(goal).replace(/(스타)?\s*캡슐\s*(에|에다|에다가|로|으로)?\s*(올려|올리|넣어|넣고|제출|저장)/g, " ");
  let libList0 = [],
    libBase = "";
  if (agent === "manager" && !preset && runtime.sample && JUDGE_RE.test(goal) && !/캡슐|파일|만들/.test(goal))
    return learnJudge(false);
  if (agent === "manager" && !preset && runtime.sample && STYLE_RE.test(goal)) return learnStyle();
  const xref = !revisionOf && !FIX_RE.test(goal) ? capsuleRef(goal, agent) : null; // 다른 Crew가 만든(승인된) 캡슐 파일을 열어 쓴다
  if (xref) {
    material = [material, await capsuleMaterial(xref, goal, agent)].filter(Boolean).join("\n\n").slice(0, MAT_TOTAL);
  } else if (!revisionOf && !hasNotebook(material) && (REF_RE.test(refGoal) || (REF_WEAK.test(goal) && !material))) {
    const recent = capsuleList().filter(
      (x) => x.content && (agent === "manager" || x.agent === agent) && Date.parse(x.createdAt) > Date.now() - 3 * 864e5,
    );
    const prev = recent.find((x) => goal.includes(String(x.title).slice(0, 14))) || recent[0];
    if (prev) {
      const chk =
        isMarkdownExt(prev.ext || "md") && (prev.ext === "pdf" || /pdf|피디에프|잘림|잘려|잘리|넘쳐|넘침|쪽수/i.test(goal))
          ? pdfCheck(prev)
          : "";
      if (FIX_RE.test(goal)) {
        revisionOf = prev;
        if (chk) material = [material, chk].filter(Boolean).join("\n\n");
      } else
        material = [
          material,
          `[이전 캡슐 · ${CREW[prev.agent]?.name || ""} · ${prev.title} · .${prev.ext || "md"}]\n${String(prev.content).slice(0, 20000)}`,
          chk,
        ]
          .filter(Boolean)
          .join("\n\n")
          .slice(0, MAT_TOTAL);
    }
  }
  if (KMOOC_RE.test(goal) && store.kmooc && !/\[K-MOOC 강좌 목록/.test(material))
    material = [kmoocText(goal, 45), material].filter(Boolean).join("\n\n").slice(0, MAT_TOTAL);
  if (!lib?.length && !/\[굿노트 교안|\[교안 |\[실습노트북|📚 /.test(material)) {
    const keepLib =
      revisionOf && !examAsk(goal, revisionOf)
        ? (store.missions.get(revisionOf.missionId)?.libIds || []).map((id) => store.lib.get(id)).filter(Boolean)
        : [];
    const auto = keepLib.length
      ? keepLib
      : autoLib([goal, ...(preset || []).map((t) => t.task)].join(" "), agent, examAsk(goal, revisionOf) ? 12 : 40);
    if (auto.length) {
      if (examAsk(goal, revisionOf) && runtime.sample) lib = auto.map((e) => e.id);
      else {
        libList0 = auto;
        libBase = material;
        material = libMaterial(auto, material);
      }
    } else if (revisionOf || FOLLOW_RE.test(goal)) {
      const pl = prevLibList(agent, revisionOf),
        prev = pl.length ? "" : prevLibMaterial(agent, revisionOf);
      if (pl.length) {
        libList0 = pl;
        libBase = material;
        material = libMaterial(pl, material);
      } else if (prev) material = [material, prev].filter(Boolean).join("\n\n").slice(0, MAT_TOTAL);
    }
  }
  if (!lib?.length) {
    const who = [agent, ...(preset || []).map((t) => t.agent)];
    const refs = expertRefs([goal, ...(preset || []).map((t) => t.task)].join(" "), who, material);
    const room = MAT_TOTAL - material.length - 200;
    if (refs.length && room > 3000)
      material = [
        material,
        fairJoin(
          refs.map((e) => ({ head: refHead(e), text: libText(e) })),
          room,
        ),
      ]
        .filter(Boolean)
        .join("\n\n");
  }
  if (lib?.length && runtime.sample) {
    const n0 = new Set(store.scrolls.keys()),
      ex = launchExam({ goal, material, agent, lib, revisionOf, sos, again });
    if (!novaOrder) return ex;
    return Promise.resolve(ex).then(() => {
      // 시험지가 다 만들어지면 Nova에게 한 요청을 이어서 한다
      const made = capsuleList().filter((x) => !n0.has(x.id) && lib && x.agent !== "finder");
      if (made.length)
        return launch({
          goal: `방금 만든 ${made.map((x) => `「${fileNameOf(x)}」`).join(", ")}에 대해: ${novaOrder}`,
          agent: "manager",
        });
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Nova] 시험지가 만들어지지 않아서 이어서 할 일은 하지 않았어요: ${novaOrder.slice(0, 200)}`,
      });
    });
  }
  const direct = agent !== "manager";
  const m = {
    id: newId(),
    goal: fullGoal,
    ...(novaOrder ? { novaOrder } : {}),
    material,
    createdAt: nowIso(),
    chat: agent,
    status: direct ? "running" : "planning",
    summary: "",
    ...(urgent ? { urgent: true } : {}),
    ...(again ? { again } : {}),
    ...(sos ? { sos } : {}),
    ...(revisionOf ? { rev: true, revSrc: revisionInfo(revisionOf) } : {}),
    ...(libList0.length ? { libIds: libList0.map((e) => e.id), libBase: String(libBase || "").slice(0, 60000) } : {}),
    tasks: direct ? [{ agent, task: goal, status: "queued", steps: [], scrollIds: [] }] : [],
    log: direct ? [] : [{ t: nowIso(), text: "부탁 접수, 임무 배정 중" }],
  };
  const run = {
    m,
    ctl: new AbortController(),
    settled: new Set(),
    sends: [],
    revisionOf,
    libList: libList0,
    libBase,
    talkOnly: direct && !revisionOf && !wantFile(goal).file && !(agent === "paper" && scoutDataAsk(goal)),
    paperSearch: agent === "paper" && !revisionOf && !wantFile(goal).file && paperFindAsk(goal, attachedMat),
  };
  if (revisionOf?.kyoCheck && agent !== "manager" && !museBorn(m))
    m.after = [{ from: [agent], files: [], ...revisionOf.kyoCheck, state: "wait" }];
  store.live.set(m.id, run);
  sync(run);
  let errText = "";
  try {
    if (!direct && preset?.length) {
      // The Command Deck already says who does what: Nova hands it over without a planning call.
      m.tasks = preset
        .filter((t) => CREW[t.agent])
        .map((t) => ({ agent: t.agent, task: String(t.task).slice(0, 600), status: "queued", steps: [], scrollIds: [] }));
      m.summary = `우기의 지시대로 ${m.tasks.map((t) => CREW[t.agent].name).join(", ")}에게 업무를 전달합니다.`;
      m.log.push({ t: nowIso(), text: `업무 전달: ${m.tasks.map((t) => CREW[t.agent].name).join(" · ")}` });
      await orderTasks(run, novaOrder);
      m.summary = `우기의 지시대로 ${crewNames(m.tasks)}에게 업무를 전달합니다.`;
      if (m.tasks.length < 2) scene.say("manager", "지시받은 업무를 전달!", "ok");
      m.status = "running";
      sync(run);
      tellOrder(run);
      if (novaOrder) run.orderRead = readNovaOrder(run, novaOrder).then(() => afterTick(run));
    } else if (!direct) {
      await planTry(run);
      m.status = "running";
      sync(run);
      tellOrder(run);
      afterTick(run);
    }
    // 한 번에 하나씩: 앞 일이 Nova 결재까지 끝나야 다음 차례가 시작한다. 결재 뒤에 하는 Nova의 일(after)은 맨 마지막.
    let fatal = null;
    const runOne = async (t) => {
      heldMails.set(t, []);
      try {
        await runTask(run, t, direct);
      } finally {
        kyoFlush(run, t);
      }
      if (direct && partsOf(t).length) {
        if (t.agent === "paper") filedParts.set(t, await scoutRoute(run, t, true));
        else if (await reviewLoop(run, t, true))
          filedParts.set(t, [fileCapsule(run, t.agent, partsOf(t), t.novaReview ? { novaReview: t.novaReview } : {})]);
      }
      // 우기 지시(2026-12-23): 결재가 나면 다른 Crew를 기다리지 않고 바로 캡슐에 올린다.
      if (!direct && t.agent !== "manager" && (await reviewLoop(run, t, false)) && partsOf(t).length) {
        filedParts.set(t, t.agent === "paper" ? await scoutRoute(run, t, false) : [crewCapsule(run, t, crewNote(run.m, [t]))]);
        sync(run);
      }
    };
    const runGroup = async (list) => {
      for (const t of list) {
        if (run.ctl.signal.aborted || fatal) break;
        try {
          await runOne(t);
          run.settled.add(t);
          afterTick(run);
        } catch (e0) {
          let e = e0;
          if (e?.code === "cancelled" || run.ctl.signal.aborted) {
            t.status = "stopped";
            break;
          }
          // 오류: Crew가 Nova에게 즉시 보고 → Nova가 다시 시도 → 그래도 안 되면 📞 크요롱(Muse)에게 긴급 요청
          try {
            if (await crewError(run, t, e, () => runOne(t))) {
              run.settled.add(t);
              afterTick(run);
              continue;
            }
          } catch (e2) {
            if (e2?.code === "cancelled" || run.ctl.signal.aborted) {
              t.status = "stopped";
              break;
            }
            e = e2;
          }
          if (e?.code === "not_granted" || e?.code === "rate_limited" || direct) {
            fatal = fatal || e;
            break;
          }
          t.status = "error";
          t.steps.push({ t: nowIso(), text: ERROR_TEXT[e?.code] || "작업 중 문제가 생겼습니다" });
          sync(run);
          run.settled.add(t);
          afterTick(run);
        }
      }
    };
    const line = m.tasks.filter((t) => !t.after);
    for (const [i, t] of line.entries()) {
      if (run.ctl.signal.aborted || fatal) break;
      if (i) {
        t.steps.push({ t: nowIso(), text: `${t.no}번째 차례 시작` });
        m.log.push({ t: nowIso(), text: `${t.no}번째 차례: ${CREW[t.agent].name}` });
        if (t.agent !== "manager") scene.say("manager", `${CREW[t.agent].short}, 이제 시작해 주세요!`, "ok");
        sync(run);
      }
      await runGroup([t]);
    }
    if (run.orderRead) await run.orderRead;
    await runGroup(m.tasks.filter((t) => t.after));
    await Promise.all(run.sends);
    if (fatal) throw fatal;
    if (!direct && !run.ctl.signal.aborted && m.tasks.some((t) => t.status === "done" && partsOf(t).length))
      await novaReport(run);
    if (run.ctl.signal.aborted) {
      m.status = "stopped";
      m.tasks.forEach((t) => {
        if (t.status === "queued" || t.status === "running") t.status = "stopped";
      });
      m.log.push({ t: nowIso(), text: "임무 중단" });
    } else {
      const ok = m.tasks.filter((t) => t.status === "done").length;
      m.status = ok || m.mode ? "done" : "error";
      if (!direct) m.log.push({ t: nowIso(), text: ok ? "임무 완료: Crew별 캡슐 결재 요청" : "임무 실패" });
    }
  } catch (e) {
    const stopped = e?.code === "cancelled" || run.ctl.signal.aborted;
    m.status = stopped ? "stopped" : "error";
    m.tasks.forEach((t) => {
      if (t.status === "queued" || t.status === "running") t.status = stopped ? "stopped" : "error";
    });
    errText = stopped ? "" : ERROR_TEXT[e?.code] || "임무 중 문제가 생겼습니다. 잠시 뒤 다시 보내 주세요.";
    if (!stopped && !run.sosed && !m.sos) {
      run.sosed = true;
      setTimeout(() => sosAsk(sosJob(m, null), `${e?.code || errorReason(e)}`, errorReason(e)), 1200);
    }
    if (e?.text && direct && m.tasks[0]) m.tasks[0].reply = e.text;
    m.log.push({ t: nowIso(), text: stopped ? "임무 중단" : errText });
  } finally {
    (m.after || []).forEach((x) => {
      if (x.state === "wait") x.state = m.status === "stopped" ? "stopped" : "skipped";
    });
    store.live.delete(m.id);
    store.missions.set(m.id, m);
    sync(run);
    if (m.sos && m.status !== "stopped") setTimeout(() => sosDone(run, errText), 1200);
    // Reply in the thread the mission came from.
    const caps = missionCapsules(run).map((s) => s.id),
      kwait = missionCapsules(run).filter((s) => s.review === "draft" && s.kyo);
    const kline = kwait.length
      ? `\n\n🦖 크요롱이 ${kwait.some((s) => s.kyo.ask === "fix") ? "고치는" : "확인하는"} 중이에요: ${kwait.map((s) => `「${s.title}」`).join(", ")}. 답이 오면 담당 Crew가 승인 검토를 요청할게요.`
      : "";
    if (m.status === "stopped") postMessage({ agent, role: "system", text: "임무를 멈췄습니다", missionId: m.id });
    if (direct) {
      const t = m.tasks[0];
      const text =
        (t?.held
          ? `${t.reply ? t.reply + "\n\n" : ""}${t.held.kyo ? `📨 Nova 반려: 「${t.held.title}」\n이유: ${t.held.reason}\n제가 고칠 수 없는 부분이라 Nova에게 크요롱에게 수정을 부탁해 달라고 했어요. 크요롱이 고쳐 보내면 StarCapsule에 올라와요.` : `⚠️ Nova 결재 보류: 「${t.held.title}」은 두 번 고쳐도 우기님이 원하는 방향과 맞지 않아 StarCapsule에 올리지 않았어요. 이유: ${t.held.reason}`}`
          : (t?.reply || (caps.length ? "결과물을 StarCapsule에 올렸습니다. 확인해 주세요." : "")) +
            (t?.novaReview?.ok && caps.length ? `\n✅ Nova 결재 통과: ${t.novaReview.reason}` : "")) +
        (t?.papers || t?.memo ? `\n🌙 Lunaria(시계 옆 달)에 정리했어요${t.papers ? ` (논문 ${t.papers}편)` : ""}.` : "");
      if (text || caps.length) {
        postMessage({ agent, role: "agent", text: (text || " ") + kline, capsuleIds: caps, missionId: m.id });
        if (m.status === "done") {
          setHandUp(agent, true);
          notify();
        }
      }
    } else if (m.mode && m.status !== "stopped") {
      if (m.mode === "announce") announceToCrew(m);
      postMessage({
        agent,
        role: "agent",
        text:
          m.mode === "announce"
            ? `${m.reply}\n\n📢 전달한 공지: ${m.notice}\n${(m.to?.length ? m.to : SUBJECT_CREW.map((a) => a.id)).map((a) => CREW[a].name).join(" · ")}: "네, 알겠습니다!"`
            : m.reply,
        missionId: m.id,
      });
    } else if (m.status !== "stopped") {
      const lines = m.tasks.map(
        (t) =>
          `- **${CREW[t.agent].name}**: ${STATE_LABEL[t.status]}${t.reviewNote ? ` · ${t.reviewNote}` : ""}${t.held ? ` (이유: ${t.held.reason})` : ""}${t.rejections ? ` · 반려 후 재작업 ${t.rejections}회` : ""}${partsOf(t).length && t.agent !== "manager" ? " (결과물 제출)" : ""}`,
      );
      const own = m.tasks.find((t) => t.agent === "manager" && t.reply)?.reply;
      const text =
        m.status === "error" && !caps.length
          ? errText || ERROR_TEXT.no_output
          : `${m.summary || "맡기신 일을 마쳤습니다."}\n\n${lines.join("\n")}${m.after?.length ? `\n${m.after.map((x) => `- **이어서 할 일**: ${afterLine(x)}`).join("\n")}` : ""}${own ? `\n\n${own}` : ""}${caps.length ? `\n\nCrew마다 결과물을 제가 검토해서 각자 캡슐로 올렸어요(${caps.length}개). StarCapsule에서 하나씩 승인하면 다운로드할 수 있어요.` : ""}${m.tasks.some((x) => x.papers || x.memo) ? `\n\n📚 Scout가 정리한 논문${m.tasks.reduce((n, x) => n + (x.papers || 0), 0) ? ` ${m.tasks.reduce((n, x) => n + (x.papers || 0), 0)}편` : ""}은 Lunaria(시계 옆 달)에 담아 두었어요.` : ""}`;
      postMessage({ agent, role: "agent", text: text + kline, capsuleIds: caps, missionId: m.id });
    }
    if (errText)
      postMessage({
        agent,
        role: "system",
        text:
          run.sosed && !["not_granted", "rate_limited"].some((k) => ERROR_TEXT[k] === errText)
            ? "오류가 나서 멈췄어요. 어떻게 해결하는지는 Nova 채팅에 적어 둘게요."
            : errText,
        missionId: m.id,
      });
  }
}

function crewCapsule(run, x, note) {
  const ps = partsOf(x);
  return fileCapsule(run, x.agent, ps, {
    note,
    ...(ps.length > 1
      ? { title: `${CREW[x.agent].name} · ${goalHead(x.task).replace(/\s+/g, " ").slice(0, 50)}`, kind: "결과물 묶음" }
      : {}),
    ...(x.novaReview ? { novaReview: x.novaReview } : {}),
  });
}

async function novaReport(run) {
  const m = run.m;
  const t = {
    agent: "manager",
    task: "Crew별 결과물 결재 요청",
    status: "running",
    steps: [{ t: nowIso(), text: "Crew 결과물 수집 중" }],
    scrollIds: [],
    startedAt: nowIso(),
  };
  const crewTasks = m.tasks.slice();
  m.tasks.push(t);
  sync(run);
  const scoutCaps = [];
  for (const x of crewTasks.filter((x) => x.agent === "paper"))
    scoutCaps.push(...(filedParts.get(x) || (await scoutRoute(run, x, false))));
  const parts = crewTasks.filter((x) => x.agent !== "paper").flatMap(partsOf);
  if (!parts.length && scoutCaps.length) {
    t.status = "done";
    t.report = `Scout 데이터 파일 ${scoutCaps.length}개 StarCapsule에 저장`;
    t.steps.push({ t: nowIso(), text: `📦 Scout 데이터 파일 ${scoutCaps.length}개를 StarCapsule에, 논문은 Lunaria에 정리` });
    sync(run);
    return;
  }
  if (!parts.length) {
    const held = crewTasks.some((x) => x.held);
    t.status = "done";
    t.report = held
      ? crewTasks.some((x) => x.held?.kyo)
        ? "Nova 반려 → 크요롱에게 수정 요청 (캡슐 없음)"
        : "Nova 결재 보류 (캡슐 없음)"
      : "Lunaria에 정리";
    t.steps.push({
      t: nowIso(),
      text: held ? "Nova 결재 보류: 우기가 원하는 방향과 맞지 않아 캡슐을 올리지 않음" : "🌙 결과는 Lunaria에 정리됨 (캡슐 없음)",
    });
    sync(run);
    return;
  }
  const note = crewNote(
    m,
    crewTasks.filter((x) => x.agent !== "manager" || partsOf(x).length),
  );
  // One capsule per crew member (perCrewCaps): three people ordered → three results, each reviewed by Nova.
  const perCrewCaps = crewTasks
    .filter((x) => x.agent !== "paper" && partsOf(x).length)
    .flatMap((x) => filedParts.get(x) || [crewCapsule(run, x, note)]);
  t.status = "done";
  t.report = `캡슐 ${perCrewCaps.length}개 제출`;
  perCrewCaps.forEach((c) => t.steps.push({ t: nowIso(), text: `「${c.title}」 (${CREW[c.agent]?.name}) 결재 요청` }));
  scene.say("manager", perCrewCaps.length > 1 ? `캡슐 ${perCrewCaps.length}개 결재 요청` : "캡슐 결재 요청", "ok");
  sync(run);
}
export const errorReason = (e) =>
  ERROR_TEXT[e?.code] ||
  String(e?.message || e?.msg || e?.code || "알 수 없는 오류")
    .replace(/\s+/g, " ")
    .slice(0, 200);
