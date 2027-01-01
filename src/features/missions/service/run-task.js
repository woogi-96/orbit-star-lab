import { CREW } from "../../../core/crew.js";
import { DOCS, DOC_LABEL } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { goalHead } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { crewMuse, museBorn } from "../../kyorong/service/requests.js";
import { kyoCheck, kyoSaid } from "../../kyorong/service/verify.js";
import { isLab, libBatches, libHead, libText, splitLib } from "../../library/service/library.js";
import { PAPER_HINT, savePapers } from "../../papers/service/papers.js";
import { scoutData, scoutDataAsk, scoutSearch } from "../../papers/service/scout-search.js";
import { agentPrompt, resultInstruction, splitBatchPrompt, splitFinishPrompt, talkOnlyInstruction } from "../prompts.js";
import { fairJoin } from "./context.js";
import { CREQ_FROM_RE, crewAsk } from "./crew-requests.js";
import { addContestTool, toolsFor } from "./crew-tools.js";
import { askDrawing, drawingOf } from "./drawing.js";
import { NB_HINT, crewGoal, wantFile } from "./formats.js";
import { sync } from "./missions.js";
import { checkNotebook, notebookAsk } from "./notebook-check.js";
import { addPart, partsByTask, partsOf } from "./parts.js";

async function runSplit(run, task, direct, list) {
  const bs = libBatches(list),
    N = bs.length,
    A = CREW[task.agent],
    want = wantFile(crewGoal(run.m), run.revisionOf),
    sig = { signal: run.ctl.signal, cache: false };
  const names = (b) =>
      b.map(
        (e) =>
          `${e.id.startsWith("lab-pybasic") ? "특강 " : ""}${isLab(e) && +e.week === 15 ? "기말" : e.week + "주차"} · ${e.title}`,
      ),
    cap = Math.floor(86000 / N) - 200;
  const step = (text) => {
    task.steps.push({ t: nowIso(), text });
    sync(run);
  };
  const old = run.libSecs?.get(task) || [],
    secs = [],
    needs = [];
  step(`교안 ${list.length}개를 ${N}묶음으로 나눠 원문을 끝까지 읽어요`);
  const one = async (i, model) => {
    const mat = fairJoin([
      { head: "", text: String(run.libBase || "").slice(0, 15000) },
      ...bs[i].map((e) => ({ head: libHead(e), text: libText(e) })),
    ]);
    const p =
      agentPrompt({ ...run, m: { ...run.m, material: mat } }, task, direct).replace(/일하는 방법:[\s\S]*$/, "") +
      splitBatchPrompt({ N, i, names, bs, cap, want, model, old });
    for (let k = 0; ; k++) {
      let res = null;
      try {
        res = await runtime.sample.json(p, sig);
      } catch (e) {
        if (
          k ||
          e?.code === "cancelled" ||
          run.ctl.signal.aborted ||
          ["not_granted", "rate_limited", "unavailable"].includes(e?.code)
        )
          throw e;
        continue;
      }
      const c = res?.same === true && old[i] ? old[i] : String(res?.content || "").trim();
      if (c) {
        if (res?.needs) needs.push(String(res.needs).slice(0, 300));
        let t = c;
        if (t.length > cap) {
          t = t.slice(0, t.lastIndexOf("\n", cap));
          if ((t.match(/^```/gm) || []).length % 2) t += "\n```";
          step(`⚠️ ${i + 1}번째 묶음이 길어 뒷부분을 줄였어요`);
        }
        secs[i] = t;
        step(
          `${secs.filter(Boolean).length}/${N}묶음 완료: ${names(bs[i])
            .map((x) => x.split(" · ")[0])
            .join(", ")}`,
        );
        scene.say(task.agent, `${i + 1}/${N}묶음 정리 완료`, "ok");
        return;
      }
      if (k) throw { code: "no_output" };
    }
  };
  await one(0, "");
  let next = 1; // 첫 묶음으로 모양을 정한 뒤, 나머지는 두 묶음씩 함께
  await Promise.all(
    [0, 1].map(async () => {
      while (next < N) {
        const i = next++;
        await one(i, secs[0]);
      }
    }),
  );
  (run.libSecs = run.libSecs || new Map()).set(task, secs);
  const heads = secs
    .join("\n")
    .split("\n")
    .filter((x) => /^#{2,3} /.test(x))
    .slice(0, 80)
    .join("\n");
  let end = {};
  try {
    end = (await runtime.sample.json(splitFinishPrompt({ A, run, direct, task, list, names, heads, needs }), sig)) || {};
  } catch (e) {
    if (e?.code === "cancelled" || run.ctl.signal.aborted) throw e;
  }
  const p = addPart(task, {
    title: end.title || goalHead(run.m.goal).slice(0, 60),
    kind: end.kind,
    file_type: want.ext === "ipynb" ? "ipynb" : "md",
    content: "-",
  });
  p.content = secs.join("\n\n");
  task.libRead = `교안 ${list.length}개를 ${N}묶음으로 나눠 원문을 끝까지 읽고 만들었다: ${names(list).join(", ")}\n결과물의 구역(전체):\n${heads}`;
  if (end.progress) step(String(end.progress).slice(0, 200));
  if (Array.isArray(end.muse) && end.muse.length) crewMuse(run, task, end.muse);
  task.reply = String(end.reply || `교안 ${list.length}개를 끝까지 읽고 「${p.title}」을 만들었어요.`).slice(0, 8000);
  task.report = task.reply.slice(0, 300);
  step(`「${p.title}」 작성 완료`);
}

export async function runTask(run, task, direct) {
  task.status = "running";
  task.startedAt = nowIso();
  task.museAsked = false;
  task.kyoSelf = false;
  delete task.told;
  if (run.m.sos?.how && !task.help) task.help = run.m.sos.how;
  task.steps.push({ t: nowIso(), text: "임무 접수" });
  sync(run);
  const scoutAsk = task.agent === "paper" && !run.revisionOf ? (direct ? run.m.goal : task.task) : "";
  const drawing = drawingOf(run, task, direct);
  if (notebookAsk(run, task, direct)) await checkNotebook(run, task, direct);
  else if (drawing) await askDrawing(run, task, direct, drawing);
  else if (scoutAsk && scoutDataAsk(scoutAsk) && (await runtime.sample.limits?.().catch(() => null))?.webSearch)
    await scoutData(run, task, scoutAsk);
  else if (run.paperSearch && (await runtime.sample.limits?.().catch(() => null))?.webSearch) await scoutSearch(run, task);
  else if (splitLib(run, task)) await runSplit(run, task, direct, splitLib(run, task));
  else if (runtime.toolsOK) {
    const { text } = await runtime.sample(agentPrompt(run, task, direct), { signal: run.ctl.signal, tools: toolsFor(run, task) });
    task.reply = text.trim().slice(0, run.talkOnly ? (task.agent === "paper" ? 40000 : 16000) : 8000);
    task.report = text.split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 300);
  } else {
    const want = wantFile(crewGoal(run.m), run.revisionOf);
    const DOC_HINT = {
      pdf: "내용은 마크다운(제목, 목록, 표)으로 쓴다. 페이지가 보기 좋은 PDF로 바꿔 준다.",
      docx: "내용은 마크다운(제목, 목록, 표)으로 쓴다. 페이지가 Word 문서로 바꿔 준다.",
      xlsx: "데이터는 마크다운 표로 쓴다. 시트를 나누려면 '### 시트이름' 줄 바로 다음에 표를 둔다. 표 밖 설명은 최소화한다.",
      pptx: "'## 슬라이드 제목' 하나가 슬라이드 한 장이 된다. 각 제목 아래에 짧은 글머리 목록 3~6줄을 쓴다(표도 가능). 슬라이드는 5~12장.",
    };
    const nameHint = want.name
      ? ` 우기가 정한 파일 이름은 「${want.name}」이다(페이지가 이 이름으로 StarCapsule에 저장한다).`
      : "";
    const kyoHint = want.kyo
      ? ` 우기가 원하는 .${want.ext} 파일은 센터 안에서 만들 수 없는 형식이다. capsule은 null로 두고, muse에 {"name": "작업 이름", "task": "크요롱이 만들 내용(구체적으로)", "format": "${want.name}", "file_name": "${want.name}"}를 넣어 Nova에게 크요롱에게 부탁해 달라고 한다. reply에는 크요롱에게 부탁했다고 쓴다.`
      : ` 요청한 파일을 네가 바로 만들 수 없으면(형식·내용 모두) capsule을 지어내지 말고 muse에 file_name과 함께 넣어 Nova에게 크요롱에게 부탁해 달라고 한다.`;
    const fileHint =
      (want.kyo
        ? ""
        : want.ext === "ipynb"
          ? ` 우기는 결과를 구글 코랩에서 바로 여는 실습 노트북(.ipynb) 파일로 받기를 원한다. file_type은 ipynb로 하고, ${NB_HINT}`
          : want.file && DOCS.includes(want.ext)
            ? ` 우기는 결과를 ${DOC_LABEL[want.ext]} 파일로 받기를 원한다. file_type은 md로 하고, ${DOC_HINT[want.ext]}`
            : want.file
              ? ` 우기는 결과를 ${want.ext ? "." + want.ext + " " : ""}파일로 받기를 원한다. file_type은 ${want.ext || "md|sql|py|csv|txt 중 알맞은 것"}로 하고, content에는 그 파일에 그대로 들어갈 내용만 쓴다(md가 아니면 코드 펜스 없이).`
              : "") + (want.file ? nameHint + kyoHint : "");
    const res = run.talkOnly
      ? await runtime.sample.json(agentPrompt(run, task, direct).replace(/일하는 방법:[\s\S]*$/, "") + talkOnlyInstruction(), {
          signal: run.ctl.signal,
          cache: false,
        })
      : await runtime.sample.json(
          agentPrompt(run, task, direct).replace(/일하는 방법:[\s\S]*$/, "") +
            resultInstruction({ fileHint, direct, task }) +
            (task.agent === "paper" ? PAPER_HINT : ""),
          { signal: run.ctl.signal, cache: false },
        );
    if (res?.progress) task.steps.push({ t: nowIso(), text: String(res.progress).slice(0, 200) });
    if (Array.isArray(res?.ask) && res.ask.length && task.agent !== "manager" && !CREQ_FROM_RE.test(String(run.m.goal || "")))
      crewAsk(run, task, res.ask);
    const got =
      res?.capsule && typeof res.capsule === "object" ? [res.capsule] : Array.isArray(res?.capsules) ? res.capsules : [];
    got
      .filter((x) => x && x.content)
      .slice(0, 4)
      .forEach((x) => {
        const p = addPart(task, x);
        task.steps.push({ t: nowIso(), text: `「${p.title}」 작성 완료` });
      });
    if (Array.isArray(res?.muse) && res.muse.length) crewMuse(run, task, res.muse);
    if (task.agent === "paper") task.papers = savePapers(run, task, res?.papers);
    if (task.agent === "finder" && Array.isArray(res?.contests)) {
      const tool = addContestTool(run, task);
      res.contests.slice(0, 10).forEach((c) => {
        try {
          tool.execute(c);
        } catch {}
      });
    }
    task.reply = String(res?.reply || "").slice(0, run.talkOnly ? (task.agent === "paper" ? 40000 : 16000) : 8000);
    task.report = task.reply.slice(0, 300);
  }
  {
    const wf = wantFile(crewGoal(run.m), run.revisionOf);
    if (wf.kyo && partsOf(task).length) partsByTask.set(task, []); // 센터가 못 만드는 형식을 다른 형식으로 흉내 내지 않는다
    if (wf.file && wf.name && !run.talkOnly && !partsOf(task).length && !task.told && !task.museAsked && !museBorn(run.m)) {
      crewMuse(run, task, [
        {
          must: true,
          name: wf.name.replace(/\.[^.]+$/, "").slice(0, 30),
          task: `우기의 부탁: ${String(run.m.goal).slice(0, 600)}\n${CREW[task.agent]?.name || "Crew"}가 이 파일을 센터 안에서 바로 만들지 못했어. 「${wf.name}」 파일로 만들어 첨부해 줘.`,
          format: wf.name,
          file_name: wf.name,
        },
      ]);
      const note = `요청하신 「${wf.name}」 파일은 제가 바로 만들 수 없어서 Nova에게 크요롱에게 부탁해 달라고 했어요. 크요롱이 만들어 보내면 Nova가 StarCapsule에 「${wf.name}」 이름 그대로 올려 드릴게요.`;
      task.reply = task.reply ? `${task.reply}\n\n${note}` : note;
      task.report = task.reply.slice(0, 300);
    }
  }
  // 크요롱에게 미루고 결과를 만들지 않았으면, 직접 하라고 한 번만 다시 시킨다. 그래도 못 하면 그때는 부탁할 수 있다.
  if (
    task.kyoSelf &&
    !task.museAsked &&
    !task.selfTry &&
    !partsOf(task).length &&
    !task.papers &&
    (!direct || kyoSaid(task.reply) || wantFile(crewGoal(run.m), run.revisionOf).file)
  ) {
    task.selfTry = true;
    const help = task.help;
    task.help = [help, "크요롱에게 부탁하려던 일은 센터 안에서 할 수 있는 일이다. 부탁하지 말고 네가 직접 끝까지 만든다."]
      .filter(Boolean)
      .join("\n");
    try {
      return await runTask(run, task, direct);
    } finally {
      task.help = help;
    }
  }
  await kyoCheck(run, task);
  if (!direct && !task.after && !partsOf(task).length && !task.papers && !task.museAsked && !task.kyoHeld && !task.told)
    throw { code: "no_output" };
  task.status = "done";
  task.steps.push({ t: nowIso(), text: direct ? "답변 완료" : "Nova에게 보고: " + (task.report || "완료") });
  sync(run);
}
