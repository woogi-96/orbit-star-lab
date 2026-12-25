import { openLab } from "./lab.js";
import { createNamer, screenText, traceText } from "./snapshot.js";

/**
 * 시나리오 하나를 끝까지 해 보고, 단계마다의 화면과 남긴 기록을 돌려준다.
 * onLook(document)를 주면 화면을 볼 때마다 불러 준다.
 */
export async function play(page, { opts, run }, onLook) {
  const lab = await openLab(page, opts);
  const clean = createNamer();
  const steps = [];
  const look = (name) => {
    steps.push([name, screenText(lab.w.document, clean)]);
    onLook?.(lab.w.document);
  };
  try {
    await run(lab, look);
  } catch (e) {
    look("멈춘 화면");
    steps.push(["실패", e.message]);
  } finally {
    steps.push(["남긴 기록", traceText(lab.trace, clean)]);
    lab.close();
  }
  return steps;
}

const title = (name, text) => `════ ${name} ════\n${text}\n`;

/** 모든 단계를 그대로 적은 글 */
export const fullText = (steps) => steps.map(([name, text]) => title(name, text)).join("\n");

/** 앞 단계와 달라진 부분만 적은 글. 저장소에 두고 비교하는 기준 파일에 쓴다. */
export function changesText(steps) {
  let before = new Set();
  return steps
    .map(([name, text]) => {
      if (name === "남긴 기록" || name === "실패") return title(name, text);
      const parts = partsOf(text);
      const fresh = parts.filter((part) => !before.has(part));
      before = new Set(parts);
      return title(name, fresh.join("\n") || "(달라진 것 없음)");
    })
    .join("\n");
}

/** 화면 글을 막대, 창, 서랍 단위로 자른다. */
const partsOf = (text) => text.split(/\n(?=(?: {2})?\S)/);
