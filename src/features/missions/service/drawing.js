import { CREW } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { forClaude } from "../../kyorong/service/claude-code.js";
import { crewMuse, museBorn } from "../../kyorong/service/requests.js";
import { agentPrompt, drawingPrompt } from "../prompts.js";
import { drawingAsk } from "./formats.js";
import { sync } from "./missions.js";
import { briefParts } from "./parts.js";

// 우기 지시(2026-12-27): 마인드맵처럼 그려야 하는 것은 표나 목록으로 대신하지 않는다.
// Crew는 넣을 내용과 요구사항을 정리하고, 그리는 일은 Nova를 통해 크요롱(우기가 말하면 클로드)에게 부탁한다.

// "pdf로 만들어"처럼 앞 말을 이어서 하는 짧은 말
const GO_ON =
  /^(응|네|그래|좋아|이대로|그대로)?[\s,.!]*(pdf|피디에프|파일|이미지|그림|이거|이걸|그거|그걸)?\s*(로|으로)?\s*(한\s*장(으로)?)?\s*(다시\s*)?(만들어|그려|해)\s*(줘|주세요|줄래|봐|봐줘)?[\s.!~?]*$/i;

function askedBefore(m) {
  const said = [...store.talk.values()]
    .filter((x) => x.agent === m.chat && x.role === "user" && String(x.createdAt) <= m.createdAt)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  if (said.at(-1)?.text === m.goal) said.pop();
  const last = said.at(-1);
  return last && Date.parse(m.createdAt) - Date.parse(last.createdAt) < 3 * 36e5 ? String(last.text) : "";
}

/** 이 일이 그림 부탁이면 우기가 한 말, 아니면 빈 글 */
export function drawingOf(run, task, direct) {
  const m = run.m;
  if (museBorn(m) || task.after) return "";
  const alone = direct || m.tasks.length === 1;
  const said = alone ? [task.task, m.goal] : [task.task];
  const hit = said.find(drawingAsk);
  if (hit) return hit;
  if (!direct) return "";
  const first = run.revisionOf ? store.missions.get(run.revisionOf.missionId)?.goal : GO_ON.test(m.goal) ? askedBefore(m) : "";
  return drawingAsk(first) ? String(first) : "";
}

export async function askDrawing(run, task, direct, asked) {
  const m = run.m;
  if (asked !== m.goal && !m.goal.includes(asked)) m.before = asked; // 앞에서 클로드에게 맡기라고 했으면 그대로 따른다
  const prompt =
    agentPrompt(run, task, direct).replace(/일하는 방법:[\s\S]*$/, "") + drawingPrompt({ asked, fix: run.revisionOf });
  const res = (await runtime.sample.json(prompt, { signal: run.ctl.signal, cache: false })) || {};
  const content = String(res.content || "").trim();
  if (!content) throw { code: "no_output" };
  const line = (x) =>
    String(x || "")
      .replace(/\s+/g, " ")
      .trim();
  const name = line(res.name).slice(0, 30) || "마인드맵 그리기";
  const needs = (Array.isArray(res.needs) ? res.needs : []).map(line).filter(Boolean).slice(0, 12);
  const format = line(res.format).slice(0, 200) || "PDF 한 장 (가로)";
  const spec = `${line(res.work) || `${name}을(를) 그림으로 그려 줘.`}\n\n[요구사항]\n${[
    `우기의 부탁: "${line(asked).slice(0, 300)}"${asked === m.goal ? "" : ` → "${line(m.goal).slice(0, 200)}"`}`,
    ...needs,
    "표나 글 목록으로 대신하지 말고 실제 그림으로 그린다.",
    `넣을 내용은 함께 보낸 「${name} 내용과 요구사항」 파일에 있다. 파일에 없는 사실은 지어내지 않는다.`,
  ]
    .map((x, i) => `${i + 1}. ${x}`)
    .join("\n")}`;
  briefParts.set(task, [
    {
      title: `${name} 내용과 요구사항`,
      ext: "md",
      agent: task.agent,
      createdAt: nowIso(),
      content: `${spec}\n\n[결과 형식]\n${format}\n\n[넣을 내용]\n${content}`,
    },
    ...(run.revisionOf?.content || run.revisionOf?.b64 ? [run.revisionOf] : []),
  ]);
  const request = { must: true, name, task: spec, format };
  const sent = crewMuse(run, task, [request]);
  const who = forClaude(request, m) ? "클로드 코드" : "크요롱";
  task.reply = sent
    ? `「${name}」은 그림이라 저희 Crew가 직접 그릴 수 없어요. 표로 대신하지 않고, Nova에게 ${who}에게 부탁해 달라고 했어요.\n${line(res.say)}\n제가 정리한 내용과 요구사항을 파일로 함께 보내고, 완성본이 오면 알려 드릴게요.`
    : `「${name}」은 그림이라 저희 Crew가 직접 그릴 수 없어요. 한 시간에 부탁할 수 있는 횟수를 다 써서 이번에는 보내지 않았어요. 조금 뒤 다시 말해 주세요.`;
  task.report = task.reply.slice(0, 300);
  task.steps.push({
    t: nowIso(),
    text: sent ? `${CREW[task.agent].name}가 내용과 요구사항을 정리해 ${who}에게 부탁` : "부탁을 보내지 못함",
  });
  sync(run);
}
