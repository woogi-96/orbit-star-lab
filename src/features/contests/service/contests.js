import { openDialog } from "../../../core/navigation.js";
import { notify, store } from "../../../core/store.js";
import { isDate, ymd } from "../../../core/time.js";

export const KIND_TONE = { 학사일정: "#8be36b", 공모전: "#ff8ab0", 해커톤: "#6fd6e0", 경진대회: "#b48cff", Kaggle: "#7fb2ff" };
// 우기 지시(2026-12-27): 일정을 통합("all"), 학사일정("academic"), 공모전 일정("contest")으로 나눠 본다. month "all" = 모든 달
export const calendarView = { scope: "all", month: "all", day: null };
export function showCalendar(change) {
  Object.assign(calendarView, change);
  notify();
}
export function openCalendar(scope) {
  openDialog("calPanel");
  showCalendar({ scope, month: "all", day: null });
}
export const contestList = () =>
  [...store.contests.values()].filter((c) => isDate(c.end)).sort((a, b) => String(a.end).localeCompare(String(b.end)));

// 같은 대회가 두 번 들어와도(이름·마감 같음) 하나만 보인다. 참여한 것 → 원래 조사한 것 순으로 고른다. 저장된 기록은 지우지 않는다.
export const contestKey = (c) =>
  `${String(c.name || "")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, "")}|${c.end}`;
const contestRank = (c) => (store.joins?.has(c.id) ? 0 : /^[ac]-/.test(c.id) ? 1 : 2);
const contestDedupe = (l) => {
  const m = new Map();
  l.forEach((c) => {
    const k = contestKey(c),
      o = m.get(k);
    if (!o || contestRank(c) < contestRank(o)) m.set(k, c);
  });
  return [...m.values()];
};
export const activeContests = () => {
  const today = ymd(new Date());
  return contestDedupe(contestList().filter((c) => c.end >= today));
};

export function monthsOf(c) {
  const out = [];
  let [y, m] = (isDate(c.start) ? c.start : c.end).split("-").map(Number);
  const [ey, em] = c.end.split("-").map(Number);
  for (let g = 0; g < 24 && (y < ey || (y === ey && m <= em)); g++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export function contestText() {
  const l = activeContests();
  return l.length
    ? l
        .map(
          (c) =>
            `- [${c.kind}] ${c.name} | 주최 ${c.host || "-"} | ${c.start || "?"} ~ ${c.end} | 개인 참가 ${c.individual || "확인 필요"} | ${c.online || ""} | ${c.url}${c.note ? " | " + c.note : ""}`,
        )
        .join("\n")
    : "(등록된 대회 없음)";
}
