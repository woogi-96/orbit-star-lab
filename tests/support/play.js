import { createNamer, screenText, traceText } from "./snapshot.js";
import { openLab } from "./lab.js";

/** 시나리오 하나를 끝까지 해 보고, 단계마다의 화면과 남긴 기록을 돌려준다. */
export async function play(page, { opts, run }) {
  const lab = await openLab(page, opts);
  const clean = createNamer();
  const steps = [];
  const look = (name) => steps.push([name, screenText(lab.w.document, clean)]);
  try {
    await run(lab, look);
  } finally {
    steps.push(["남긴 기록", traceText(lab.trace, clean)]);
    lab.close();
  }
  return steps;
}

export const stepsText = (steps) => steps.map(([name, text]) => `════ ${name} ════\n${text}\n`).join("\n");
