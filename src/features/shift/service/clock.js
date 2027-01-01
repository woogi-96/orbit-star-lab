import { SUBJECT_CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { reportState } from "../../grades/service/report-card.js";
import { saveProfile } from "../../profile/repository.js";
import { postMessage } from "../../talk/service/talk.js";
import { BREAKS, LEAVE_CANCEL, currentBreak, extraOn, leaveDay, leftEarly, minuteOf, offDuty, regularOff } from "./hours.js";
import { shiftNow } from "./shift-mail.js";

const CLOCK = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit", second: "2-digit" });

export function clockIn() {
  const m = new Date();
  m.setHours(24, 0, 0, 0);
  store.profile = { ...store.profile, extraUntil: m.getTime() };
  shiftNow(saveProfile());
  notify();
}

// Nova reads an overtime order to the crew in the office, like any other notice.
export function overtimeNotice() {
  const t = "오늘은 특별 야근입니다. 19:00에 퇴근하지 않고 24:00까지 남아서 근무합니다.";
  scene.announce(
    t,
    SUBJECT_CREW.map((a) => a.id),
  );
  store.profile = { ...store.profile, notices: [...(store.profile.notices || []), { t: nowIso(), text: t }].slice(-12) };
  saveProfile();
}

export function clockOut() {
  const td = ymd(new Date());
  store.profile = { ...store.profile, extraUntil: 0, otDays: (store.profile.otDays || []).filter((k) => k !== td) };
  shiftNow(saveProfile());
  notify();
}

/** 지금 모두 퇴근시킨다. 근무 시간이면 오늘만 일찍 퇴근한 것으로 적어 둔다. */
export function leaveNow() {
  const now = new Date();
  store.profile = { ...store.profile, extraUntil: 0, otDays: (store.profile.otDays || []).filter((k) => k !== ymd(now)) };
  if (!offDuty(now)) store.profile.earlyOffAt = now.getTime();
  shiftNow(saveProfile());
  notify();
}

/** 일찍 퇴근한 날 근무 시간에 다시 부르면 평소 근무로 돌아간다. 그 밖에는 특근이다. */
export function callIn() {
  const before = store.profile;
  if (leftEarly()) {
    store.profile = { ...before, earlyOffAt: 0 };
    if (!offDuty()) {
      shiftNow(saveProfile());
      notify();
      return "[출근] 알겠어요! 모두 다시 출근합니다. 평소대로 19:00까지 근무할게요.";
    }
    store.profile = before;
  }
  clockIn();
  return "";
}

const LEAVE_ORDER = /퇴근\s*(을\s*)?(시켜|시키|해|하자|하라|하세요|하게|지시|명령|좀)|퇴근\s*(이야|이다|입니다)?\s*[.!~]*$/;
const NOT_NOW =
  /[?？\d]|왜|언제|내일|모레|다음|이따|나중|까지|말고|하지\s*마|안\s*퇴근|못\s*퇴근|취소|했(어|니|나|지)|(Orbit|Quanty|Query|Pyro|Scout|Finder|오빗|퀀티|쿼리|파이로|스카우트|파인더)/i;
const OTHER_WORK = /만들|퀴즈|정리|찾아|조사|작성|요약|분석|제출|검토|공부|번역|보고/;
/** 모두 지금 퇴근하라는 지시인가. 다른 일이 섞여 있으면 Nova가 읽고 정한다. */
export const isLeaveOrder = (text) => {
  const t = String(text).trim();
  return t.length <= 100 && LEAVE_ORDER.test(t) && !NOT_NOW.test(t) && !OTHER_WORK.test(t);
};
export const LEAVE_TEXT =
  "[특별 퇴근] 알겠어요! 모두에게 전했어요. 오늘은 우기 지시로 지금 퇴근합니다. 하던 업무가 있으면 마치고 가요. 저는 크요롱과 클로드가 볼 수 있게 요청함에 퇴근을 적고 마지막에 퇴근할게요.";

/** 위쪽 시계에 쓸 글자. [평소 글, 굵은 글] */
export function clockText(d = new Date()) {
  const rest = currentBreak(d);
  const working = store.live.size || reportState.busy.size;
  const time = `${d.getMonth() + 1}/${d.getDate()}(${"일월화수목금토"[d.getDay()]}) ` + CLOCK.format(d) + " · ";
  if (extraOn(d) && regularOff(d)) return [time, "특근 중 · 24:00까지"];
  if (offDuty(d) && leaveDay(d)) return [time, working ? "특별휴가 · 남은 업무만 마무리" : "특별휴가 · 다음 출근일 10:00"];
  if (leftEarly(d) && !working) return [time, "일찍 퇴근 · 다음 업무 시작 10:00"];
  if (offDuty(d)) return [time, working ? "야근 중 · 업무를 마치면 퇴근" : "퇴근 · 업무 시작 10:00"];
  if (rest) return [time, `${rest.name} ~${rest.label.split("–")[1]}`];
  const next = BREAKS.find((x) => minuteOf(d) < x.s);
  const plain = next
    ? `근무 중 · 다음 휴게 ${next.name.replace("시간", "")} ${next.label.split("–")[0]}`
    : "근무 중 · 퇴근 19:00";
  return [time + plain, extraOn(d) ? " · 오늘 특별 야근(24:00까지)" : ""];
}

/** 출근·퇴근 버튼에 쓸 글자. 근무 시간에는 버튼이 없다. */
export const shiftButtonLabel = (d = new Date()) => (extraOn(d) && regularOff(d) ? "퇴근시키기" : offDuty(d) ? "지금 출근" : "");

export function toggleShift() {
  if (extraOn() && regularOff()) {
    clockOut();
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[특근 종료] 우기 지시예요. 모두 퇴근하세요! 하던 업무가 있으면 마치고 가요. 저는 요청함에 퇴근을 적고 마지막에 퇴근할게요.",
    });
    return;
  }
  const back = callIn();
  postMessage({
    agent: "manager",
    role: "agent",
    text: back || "[특근] 우기 지시로 모두 지금 출근합니다. 24:00까지 근무하고, 예약된 업무가 있으면 순서대로 처리할게요.",
  });
}

/** 취소된 특별휴가 날에 한 번만 알린다. */
export function leaveCancelNotice() {
  if (!store.loaded) return;
  const today = ymd(new Date());
  if (!LEAVE_CANCEL.includes(today) || [...store.talk.values()].some((m) => m.leaveCancel === today)) return;
  postMessage({
    agent: "manager",
    role: "agent",
    leaveCancel: today,
    text: `[Nova 공지] 오늘(${today.slice(5).replace("-", "/")}) 특별휴가는 취소됐어요. 모두 정상 출근해서 10:00–19:00 근무합니다. 퀴즈와 업무도 평소대로 진행해요.`,
  });
}
