import { KINDS } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { crewGoal, wantFile } from "../../missions/service/formats.js";
import { fileCapsule } from "../../missions/service/launch.js";
import { sync } from "../../missions/service/missions.js";
import { reviewLoop } from "../../missions/service/nova-review.js";
import { addPart, partsOf } from "../../missions/service/parts.js";
import { dataSearchPrompt, paperSearchPrompt } from "../prompts.js";
import { PAPER_ASK_RE, linkSafe, paperMemo, savePapers } from "./papers.js";

export async function scoutSearch(run, task) {
  const m = run.m;
  task.steps.push({ t: nowIso(), text: "논문 사이트에서 검색 중" });
  sync(run);
  scene.say("paper", "논문 사이트에서 찾는 중…", null);
  const prompt = paperSearchPrompt({ m });
  const res = await runtime.sample.json(prompt, { signal: run.ctl.signal, cache: false, webSearch: true });
  const papers = (Array.isArray(res?.papers) ? res.papers : []).filter((p) => p && p.title).slice(0, 20);
  const clean = (t) =>
    String(t || "")
      .replace(/[\[\]]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const lines = papers.map((p, i) => {
    const u = linkSafe(p.url),
      title = clean(p.title);
    return [
      `### ${i + 1}. ${u ? `[${title}](${u})` : title}`,
      `- ${[clean(p.authors), clean(p.year), clean(p.venue), clean(p.site)].filter(Boolean).join(" · ")}`,
      ...(p.summary ? [`- 요약: ${clean(p.summary)}`] : []),
      ...(p.why ? [`- 고른 이유: ${clean(p.why)}`] : []),
      ...(u ? [] : ["- (링크를 확인하지 못했어요)"]),
      "",
    ].join("\n");
  });
  task.reply = papers.length
    ? `${clean(res?.reply) || "요청하신 논문을 논문 사이트에서 찾았어요."}\n\n${lines.join("\n")}${res?.note ? `\n${clean(res.note)}` : ""}\n제목을 누르면 논문 사이트로 이동해요.`
    : `논문 사이트에서 요청에 맞는 논문을 찾지 못했어요.${res?.note ? ` ${clean(res.note)}` : ""} 검색어를 조금 바꿔서 다시 부탁해 주세요.`;
  task.report = `논문 ${papers.length}편 검색`;
  task.papers = savePapers(
    run,
    task,
    papers.map((p) => ({
      title: clean(p.title),
      authors: p.authors,
      year: p.year,
      venue: p.venue,
      url: linkSafe(p.url),
      summary: [p.summary, p.why].filter(Boolean).join(" "),
    })),
  );
  task.steps.push({ t: nowIso(), text: `논문 ${papers.length}편 찾음` });
  sync(run);
}

// Scout에게 파일·캡슐을 달라고 했으면 Lunaria 메모가 아니라 다른 Crew처럼 Nova 결재 → StarCapsule로 보낸다.
const scoutWantsCapsule = (run) =>
  !!run.revisionOf ||
  wantFile(crewGoal(run.m), run.revisionOf).file ||
  /캡슐|결재|엑셀|excel|xlsx|pdf|워드|word|docx|ppt|파일로/i.test(String(run.m.goal || ""));

// Scout이 찾은 데이터(엑셀·CSV·파이썬 등 논문이 아닌 파일)는 Lunaria가 아니라 StarCapsule에 올려 우기가 내려받게 한다.
const SCOUT_DATA_EXTS = ["xlsx", "csv", "py", "ipynb", "sql", "json", "txt"];
const DATA_FILE_RE =
  /데이터\s*셋|dataset|공공\s*데이터|원\s*데이터|raw\s*data|엑셀|excel|xlsx|csv|파이썬|python|\.py\b|\.ipynb|노트북|크롤링|스크립트/i;
const DATA_WORD_RE = /데이터|통계\s*자료|통계표|수치|지표/;
const DATA_ACT_RE = /찾아|찾기|찾을|구해|구할|모아|수집|만들어|정리해|뽑아|받을|다운|가져와|긁어/;
export const scoutDataAsk = (g) => {
  const t = String(g || "");
  return DATA_ACT_RE.test(t) && (DATA_FILE_RE.test(t) || (DATA_WORD_RE.test(t) && !PAPER_ASK_RE.test(t)));
};
const isDataPart = (p) => SCOUT_DATA_EXTS.includes(p.ext);

export async function scoutData(run, task, ask) {
  task.steps.push({ t: nowIso(), text: "데이터 찾는 중" });
  sync(run);
  scene.say("paper", "데이터 찾는 중…", null);
  const prompt = dataSearchPrompt({ ask, run });
  const res = await runtime.sample.json(prompt, { signal: run.ctl.signal, cache: false, webSearch: true });
  const files = (Array.isArray(res?.files) ? res.files : []).filter((f) => f && String(f.content || "").trim()).slice(0, 3);
  files.forEach((f) => {
    const ext = ["xlsx", "csv", "py", "ipynb", "json", "txt", "sql"].includes(f.file_type) ? f.file_type : "xlsx";
    let content = String(f.content);
    if (ext === "py" && f.source && !/출처/.test(content.slice(0, 400)))
      content = `# 출처: ${String(f.source).slice(0, 300)}\n` + content;
    const p = addPart(task, {
      title: f.title || "데이터",
      kind: KINDS.includes("보조자료") ? "보조자료" : KINDS[0],
      content,
      file_type: ext,
    });
    if (p.ext !== ext) {
      p.ext = ext;
    }
    task.steps.push({ t: nowIso(), text: `📦 「${p.title}」 ${ext.toUpperCase()} 파일 준비` });
  });
  const links = (Array.isArray(res?.links) ? res.links : [])
    .map((l) => ({ t: String(l?.title || "원본 데이터").replace(/[\[\]]/g, ""), u: linkSafe(l?.url) }))
    .filter((l) => l.u)
    .slice(0, 6);
  task.reply = `${String(res?.reply || (files.length ? "요청하신 데이터를 파일로 만들었어요." : "요청에 맞는 데이터를 찾지 못했어요.")).slice(0, 2000)}${files.length ? `\n\n${files.map((f) => `- 📦 ${String(f.title || "데이터").replace(/[\[\]]/g, "")}${f.source ? ` · 출처: ${String(f.source).slice(0, 200)}` : ""}`).join("\n")}\n\n파일은 Nova 결재를 거쳐 StarCapsule에 올라가요. 승인하면 내려받을 수 있어요.` : ""}${links.length ? `\n\n원본 데이터: ${links.map((l) => `[${l.t}](${l.u})`).join(" · ")}` : ""}`;
  task.report = files.length ? `데이터 파일 ${files.length}개 준비` : "데이터를 찾지 못함";
  if (files.length) scene.say("paper", `데이터 파일 ${files.length}개 준비 완료!`, "ok");
}

// Scout 결과 나누기: 논문은 이미 Lunaria(savePapers), 메모는 Lunaria, 데이터 파일은 Nova 결재 → StarCapsule.
export async function scoutRoute(run, t, direct) {
  const parts = partsOf(t),
    data = parts.filter(isDataPart),
    notes = parts.filter((p) => !isDataPart(p));
  if (scoutWantsCapsule(run) && !data.length) {
    if (!direct || (await reviewLoop(run, t, true)))
      return [fileCapsule(run, t.agent, notes, t.novaReview ? { novaReview: t.novaReview } : {})];
    return [];
  }
  if (notes.length) paperMemo(run, t, notes);
  if (!data.length) return [];
  if (direct && !(await reviewLoop(run, t, true))) return [];
  const caps = partsOf(t)
    .filter(isDataPart)
    .map((p) => fileCapsule(run, t.agent, [p], { forceExt: p.ext, ...(t.novaReview ? { novaReview: t.novaReview } : {}) }));
  t.steps.push({ t: nowIso(), text: `📦 데이터 파일 ${caps.length}개를 StarCapsule에 저장` });
  sync(run);
  return caps;
}
