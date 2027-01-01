import { base64ToBytes, withExt } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { loadBigFile } from "../../capsules/repository.js";
import {
  NOTEBOOK_RE,
  applyEdits,
  bookFromText,
  notebookBase64,
  notebookEdits,
  notebookText,
  parseNotebook,
  withoutOutputs,
} from "../../files/service/notebook.js";
import { practiceCheckPrompt } from "../../practice/prompts.js";
import { practiceOf, recordPractice, readyForQuiz } from "../../practice/service/practice.js";
import { practiceLines, practiceResult, practiceTalk } from "../../practice/service/result.js";
import { originalNotebook } from "../../talk/service/talk.js";
import { agentPrompt, notebookCheckPrompt } from "../prompts.js";
import { crewGoal, wantFile } from "./formats.js";
import { sync } from "./missions.js";
import { addPart, partsByTask } from "./parts.js";

// 우기 지시(2027-01-01): 파이썬은 퀴즈 대신, 우기가 가상 데이터로 연습한 Colab 노트북을 Pyro에게 주면 Pyro가 확인하고
// 부족하거나 고쳐야 할 곳을 고쳐서 다시 Colab 노트북(.ipynb)으로 StarCapsule에 올린다. 우기가 쓴 셀은 지우지 않는다.
const MAX_TEXT = 100000;
const MAX_B64 = 2400000; // 크요롱 파일과 같은 한도
const CHECK_RE = /확인|검토|점검|검사|리뷰|체크|피드백|봐\s*(줘|주|줄)|고쳐|고칠|수정|보완|부족|채워|맞는지|맞아|틀린/;
const OTHER_RE = /[?？]|왜\s|무엇|뭐|설명|알려|어떻게|정리|요약|퀴즈|문제|만들어/;

const lastTry = new WeakMap(); // Nova가 반려했을 때 다시 보여 줄 앞선 수정

/** 학습 자료 글에 붙어 있는 노트북의 이름과 글 */
function notebookIn(material) {
  const head = /^\[([^\]\n]+\.ipynb)\]( \(앞부분만\))?$/im.exec(String(material || ""));
  return head && { name: head[1], cut: !!head[2], text: material.slice(head.index + head[0].length) };
}
export const hasNotebook = (material) => !!notebookIn(material);

/** 이 일이 노트북을 확인해 달라는 일인가. 질문이나 다른 파일을 만들어 달라는 말은 아니다. */
export function notebookAsk(run, task, direct) {
  if (task.agent !== "python" || task.after) return false;
  const given = notebookIn(run.m.material);
  if (!given) return !!run.revisionOf?.notebook;
  const practice = practiceOf(given.name, given.text);
  const said = direct ? run.m.goal : task.task;
  const text = practice ? said.replaceAll(practice.week.label, "") : said;
  const want = wantFile(crewGoal(run.m), run.revisionOf);
  if (want.ext && want.ext !== "ipynb") return false;
  return CHECK_RE.test(text) || !OTHER_RE.test(text);
}

async function openNotebook(run) {
  const given = notebookIn(run.m.material);
  if (!given) {
    const c = await loadBigFile(run.revisionOf);
    return { name: c.srcName || c.filename, book: parseNotebook(new TextDecoder().decode(base64ToBytes(c.b64))) };
  }
  const file = originalNotebook(given.name);
  if (file) return { name: given.name, book: parseNotebook(await file.text()) };
  return { name: given.name, book: given.cut ? null : bookFromText(given.text) };
}

const line = (x, n = 300) =>
  String(x || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const lines = (list, n) =>
  (Array.isArray(list) ? list : [])
    .map((x) => line(x))
    .filter(Boolean)
    .slice(0, n);
const where = (e) => `${e.cell}번 셀 ${{ replace: "고침", before: "앞에 더함", after: "뒤에 더함" }[e.action]}`;
const bullets = (title, list) => (list.length ? [`### ${title}`, ...list.map((x) => `- ${x}`), ""] : []);

const cell = (x) => x.replace(/\|/g, "\\|");

/** 캡슐에서 바로 읽는 확인 결과. withCode면 고친 코드까지 보여 준다. */
function report({ name, res, edits, practice, withCode }) {
  return [
    line(res.summary, 600),
    "",
    ...practiceLines(practice),
    "### 고친 곳",
    "| 어디 | 이유 |",
    "|---|---|",
    ...edits.map((e) => `| ${where(e)} | ${cell(e.why) || "-"} |`),
    "",
    ...bullets("잘한 점", lines(res.good, 5)),
    ...bullets("다음에 연습하면 좋은 것", lines(res.next, 4)),
    ...(withCode
      ? edits.flatMap((e) => [`### ${where(e)}`, ...(e.type === "code" ? ["```python", e.source, "```"] : [e.source]), ""])
      : []),
    `> 「${name}」에서 고친 셀 위에는 ✏️, 더한 셀 위에는 ➕ 표시가 있어요. Pyro는 코드를 읽고 고쳤을 뿐 실행해 보지는 못했어요. Colab에서 **런타임 → 모두 실행**으로 확인해 주세요.`,
  ].join("\n");
}

/** 노트북을 확인하고 고쳐서 결과물로 둔다. 결재와 캡슐은 다른 일과 같다. */
export async function checkNotebook(run, task, direct) {
  const step = (text) => {
    task.steps.push({ t: nowIso(), text });
    sync(run);
  };
  const tell = (text) => {
    task.told = true; // 결과물 없이 말로 끝내는 일
    task.reply = text;
    task.report = text.slice(0, 300);
  };
  const { name, book } = await openNotebook(run).catch(() => ({}));
  if (!book?.cells.length)
    return tell(
      "노트북을 끝까지 읽지 못했어요. Colab에서 **파일 → 다운로드 → .ipynb 다운로드**로 받은 파일을 다시 첨부해 주세요.",
    );
  const full = notebookText(book),
    text = full.length > MAX_TEXT ? notebookText(book, 0) : full;
  if (text.length > MAX_TEXT) return tell(`「${name}」이 너무 길어서 한 번에 확인할 수 없어요. 노트북을 둘로 나눠 보내 주세요.`);
  step(`노트북 「${name}」 ${book.cells.length}셀을 끝까지 읽는 중`);
  scene.say("python", `노트북 ${book.cells.length}셀 확인 중`, null);

  const found = practiceOf(name, full);
  const plain = { ...run, m: { ...run.m, material: "" } };
  const res =
    (await runtime.sample.json(
      agentPrompt(plain, task, direct).replace(/일하는 방법:[\s\S]*$/, "") +
        notebookCheckPrompt({ name, text, last: task.fix ? lastTry.get(task) : null }) +
        (found ? practiceCheckPrompt(found) : ""),
      { signal: run.ctl.signal, cache: false },
    )) || {};
  const edits = notebookEdits(book, res.edits);
  if (!line(res.summary) && !edits.length) throw { code: "no_output" };
  const practice = practiceResult(found, res);
  const after = practice ? recordPractice(practice, practice.codes) : "";
  if (!edits.length) {
    if (found) readyForQuiz(found.week); // 승인할 캡슐이 없으니 바로 복습 퀴즈를 낸다
    const good = lines(res.good, 5);
    tell(
      `「${name}」을 끝까지 확인했어요. 고칠 곳이 없어서 새 파일은 만들지 않았어요.\n\n${line(res.summary, 600)}${good.length ? `\n${good.map((x) => `- ${x}`).join("\n")}` : ""}${practice ? `\n\n${practiceLines(practice).join("\n")}\n${after}` : ""}`,
    );
    return step("확인 완료: 고칠 곳 없음");
  }
  lastTry.set(task, edits);

  const intro = `# 🔥 Pyro 확인 결과\n\n${report({ name, res, edits, practice })}`;
  const made = applyEdits(book, edits, intro);
  let b64 = notebookBase64(made);
  if (b64.length > MAX_B64) b64 = notebookBase64(withoutOutputs(made));
  if (b64.length > MAX_B64) return tell(`「${name}」이 너무 커서 캡슐에 담을 수 없어요. 그림 셀을 나눠 다시 보내 주세요.`);

  const base = safeName(name.replace(NOTEBOOK_RE, "").replace(/ \(Pyro 확인\)$/, ""));
  const want = wantFile(crewGoal(run.m), run.revisionOf).name;
  const filename = want && want !== name ? withExt(want, "ipynb") : `${base} (Pyro 확인).ipynb`;
  partsByTask.delete(task);
  const part = addPart(task, {
    title: `${base} 노트북 확인`,
    kind: "노트북 확인",
    file_type: "ipynb",
    content: report({ name, res, edits, practice, withCode: true }),
  });
  part.notebook = { b64, filename, srcName: name, ...(found ? { practice: found.week.lib } : {}) };
  task.libRead = `우기의 노트북 「${name}」 ${book.cells.length}셀을 끝까지 읽었다. 페이지가 아래 수정만 넣고 나머지 셀은 원본 그대로 두어 .ipynb 파일을 만들었다. 결과물 글은 그 파일의 확인 결과다. 코드를 실행해 보지 못했다는 이유로는 반려하지 않는다.`;
  task.reply = `「${name}」을 확인하고 ${edits.length}곳을 고쳐서 Colab 노트북 「${filename}」으로 만들었어요.\n\n${line(res.summary, 600)}\n${edits
    .slice(0, 6)
    .map((e) => `- ${where(e)}: ${e.why}`)
    .join(
      "\n",
    )}${practiceTalk(practice)}\n\n실행해 보지는 못했으니 Colab에서 **런타임 → 모두 실행**으로 확인해 주세요.${after ? `\n\n${after}` : ""}`;
  task.report = `노트북 ${book.cells.length}셀 확인, ${edits.length}곳 수정`;
  step(`「${filename}」 작성 완료 (${edits.length}곳 수정)`);
}

/** 노트북 결과물이면 캡슐에 파일을 함께 담는다. */
export const notebookFile = (parts) => {
  const book = parts.length === 1 && parts[0].notebook;
  return book ? { ext: "ipynb", isFile: true, notebook: true, ...book } : {};
};
