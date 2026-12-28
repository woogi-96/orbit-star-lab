import { store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";

export const WORK_HOURS = { s: 10 * 60, e: 19 * 60, label: "10:00–19:00" };
export const BREAKS = [
  { id: "lunch", name: "점심시간", s: 12 * 60, e: 12 * 60 + 30, label: "12:00–12:30" },
  { id: "dinner", name: "저녁시간", s: 18 * 60, e: 18 * 60 + 30, label: "18:00–18:30" },
];
export const minuteOf = (d) => d.getHours() * 60 + d.getMinutes();

// Extra shift: 우기 can call the crew in after hours; it lasts until midnight or until 우기 sends them home.
export const extraOn = (d = new Date()) =>
  d.getTime() < (+store.profile?.extraUntil || 0) ||
  ((store.profile?.otDays || []).includes(ymd(d)) && minuteOf(d) >= WORK_HOURS.s);

// 특별휴가: the whole day is off (no quizzes, no work; "지금 출근" still calls an extra shift). Nova adds days from 우기's notices.
const LEAVE_SEED = ["2026-12-16"];

// 우기가 취소한 휴가: 저장된 휴가 목록에 남아 있어도 정상 출근일로 본다.
export const LEAVE_CANCEL = ["2026-12-19"];
export const leaveDays = () =>
  [...new Set([...LEAVE_SEED.filter((k) => !(store.profile?.unleaves || []).includes(k)), ...(store.profile?.leaves || [])])]
    .filter((k) => !LEAVE_CANCEL.includes(k))
    .sort();
export const leaveDay = (d = new Date()) => leaveDays().includes(ymd(d));

// 우기 지시(2026-12-28): "오늘만 일찍 퇴근"이라고 하면 근무 시간이어도 그때 퇴근한다. 다음 날은 평소대로 출근한다.
export const leftEarly = (d = new Date()) => {
  const at = +store.profile?.earlyOffAt || 0;
  return at > 0 && d.getTime() >= at && ymd(new Date(at)) === ymd(d);
};

export function offDuty(d = new Date()) {
  if (extraOn(d)) return false;
  if (leaveDay(d) || leftEarly(d)) return true;
  const mm = minuteOf(d);
  return mm < WORK_HOURS.s || mm >= WORK_HOURS.e;
}
export const regularOff = (d = new Date()) => {
  if (leaveDay(d) || leftEarly(d)) return true;
  const mm = minuteOf(d);
  return mm < WORK_HOURS.s || mm >= WORK_HOURS.e;
};

// Crew stroll (window, snacks, plants) only from 30 minutes before a break to 30 minutes after it.
export const strollTime = (d = new Date()) => {
  const mm = minuteOf(d);
  return BREAKS.some((b) => mm >= b.s - 30 && mm < b.e + 30);
};

export function currentBreak(d = new Date()) {
  const mm = minuteOf(d);
  return offDuty(d) ? null : BREAKS.find((b) => mm >= b.s && mm < b.e) || null;
}

// Anything that makes a request wait: being off duty or on a break.
export function currentPause(d = new Date()) {
  return offDuty(d)
    ? leaveDay(d)
      ? { id: "off", leave: true, name: "특별휴가", label: "하루" }
      : { id: "off", name: "퇴근 시간", label: "19:00–10:00" }
    : currentBreak(d);
}

export function pauseText(p) {
  return p.leave
    ? `📌 오늘은 특별휴가라 예약해 두었어요. 다음 출근일 10:00에 Nova가 예약 목록을 보고 순서대로 처리해요. 급하면 메시지 아래 "지금 바로 처리"를 눌러 주세요.`
    : p.id === "off"
      ? `📌 퇴근 시간이라 예약해 두었어요 (업무 시간 ${WORK_HOURS.label}). 다음 출근 10:00에 Nova가 예약 목록을 보고 순서대로 처리해요. 급하면 메시지 아래 "지금 바로 처리"를 눌러 주세요.`
      : `지금은 ${p.name}(${p.label})이에요. 휴게가 끝나면 바로 시작합니다. 급하면 메시지 아래 "지금 바로 처리"를 눌러 주세요.`;
}
