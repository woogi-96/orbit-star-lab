import { runtime } from "../../../platform/runtime.js";
import { history } from "../../missions/service/missions.js";
import { claudeBriefPrompt } from "../prompts.js";
import { forCode } from "./claude-code.js";

// 우기 지시(2026-12-27): 클로드에게 부탁할 때는 무엇이 필요한지 요구사항을 구체적으로 써서 보낸다.
const NEEDS = "[요구사항]";
const MATERIAL = "\n\n[함께 보낸 자료]";

/** 클로드에게 보낼 할 일. 부탁한 말은 그대로 두고 요구사항을 붙인다. */
export async function claudeTask(q, m, files) {
  const task = String(q.task);
  if (task.includes(NEEDS)) return task;
  const [said, ...material] = task.split(MATERIAL),
    goal = String(m?.goal || "").trim(),
    names = files.map((x) => x.filename);
  let needs = [];
  try {
    const res = await runtime.sample.json(
      claudeBriefPrompt({
        duet: !forCode(q, m),
        said,
        goal,
        format: q.format,
        names,
        talk: history("manager", new Date().toISOString()),
      }),
      { cache: false },
    );
    needs = (Array.isArray(res?.needs) ? res.needs : [])
      .map((x) => String(x).replace(/\s+/g, " ").trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 12);
  } catch {} // Claude를 쓸 수 없으면 아는 것만 적어 보낸다
  const lines = [
    ...(goal && !said.includes(goal) ? [`우기의 부탁: "${goal.replace(/\s+/g, " ").slice(0, 600)}"`] : []),
    ...needs,
    ...(names.length ? [`함께 보낸 파일: ${names.join(", ")}`] : []),
    ...(needs.length ? [] : [`결과 형식: ${q.format || "마크다운 정리"}`]),
  ];
  return [`${said}\n\n${NEEDS}\n${lines.map((x, i) => `${i + 1}. ${x}`).join("\n")}`, ...material].join(MATERIAL);
}
