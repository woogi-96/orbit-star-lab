import { scene } from "../../../core/scene.js";
import { notify, store, ui } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { STAGE, stageOf, updatePaper } from "./papers.js";

// 우기 지시(2026-12-28): 일주일 동안 계속 「읽는 중」인 논문은 Scout가 재촉한다. 그 뒤에도 일주일마다 한 번씩.
const DAY = 24 * 60 * 60000;
const WEEK = 7 * DAY;
const startedAt = (p) => Date.parse(p.readingAt || p.updatedAt);
const isLate = (p) =>
  p.kind !== "memo" && stageOf(p) === STAGE.reading && Date.now() - (Date.parse(p.nudgedAt) || startedAt(p)) >= WEEK;

/** 근무 시간에만 알린다. 늦은 논문이 여러 편이면 한 번에 묶는다. */
export function nudgeTick() {
  if (!store.loaded || offDuty()) return;
  const late = [...store.papers.values()].filter(isLate);
  if (!late.length) return;
  const lines = late.map((p) => `「${p.title}」 (${Math.floor((Date.now() - startedAt(p)) / DAY)}일째)`);
  late.forEach((p) => {
    p.nudgedAt = nowIso();
    updatePaper(p);
  });
  const rest = lines.length > 1 ? ` 외 ${lines.length - 1}편` : "";
  const text = `우기, ${lines[0]}${rest} 아직 읽는 중이에요! 다 읽으셨으면 「읽음 완료」를 눌러 주세요.`;
  postMessage({
    agent: "paper",
    role: "agent",
    text: `[읽기 재촉] 우기, 아직 읽는 중인 논문이 있어요. 📖\n${lines.map((x) => `· ${x}`).join("\n")}\n오늘 조금이라도 이어서 읽어 볼까요? 다 읽으셨으면 Lunaria에서 「읽음 완료」를 눌러 주세요. 바로 분석으로 넘어갈게요.`,
  });
  setHandUp("paper", true);
  scene.say("paper", "논문 아직 읽는 중이에요?", "err");
  ui.alert = { text, who: "SCOUT", paper: true };
  notify();
  try {
    if (window.Notification && Notification.permission === "granted") new Notification("Scout · 읽기 재촉", { body: text });
  } catch {}
}
