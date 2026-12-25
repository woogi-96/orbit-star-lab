import { CREW } from "../../core/crew.js";

/** 색(tone) 하나를 받아 쓰는 부품들의 style. 색은 CSS에서 var(--tone)으로 읽는다. */
export const tone = (color, more) => ({ "--tone": color, ...more });

/** Crew의 색. 모르는 Crew면 기본 하늘색 */
export const crewTone = (id, more) => tone(CREW[id]?.tone || "#6fd6e0", more);
