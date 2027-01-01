import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { dayPlus, mdOf, nowIso, ymd } from "../../../core/time.js";
import { gmail } from "../../../platform/gmail.js";
import { mailboxReady } from "../../../platform/mailbox.js";
import { dropTask } from "../../kyorong/service/box.js";
import { pumpMuseTalk } from "../../kyorong/service/chat.js";
import { inbox, museCheck } from "../../kyorong/service/inbox.js";
import { FOR_MUSE } from "../../kyorong/service/subjects.js";
import { CENTER, centerReady } from "../../library/service/center.js";
import { deskWork } from "../../missions/service/missions.js";
import { readProfile } from "../../profile/repository.js";
import { postMessage } from "../../talk/service/talk.js";
import { readShift, saveShift } from "../repository.js";
import { leaveDays, leftEarly, offDuty } from "./hours.js";

// 우기 지시(2026-12-21): Nova는 퇴근 10분 전에 꼭 크요롱 [Muse] 메일을 확인하고 퇴근한다.
// 확인이 끝날 때까지 Nova는 퇴근하지 않는다(페이지를 늦게 열었으면 퇴근 시각 뒤 30분 안에 확인).
const closingMail = { day: "", running: false };

function endMailDue(d = new Date()) {
  if (!gmail.gm || !store.loaded || !store.db || closingMail.day === ymd(d)) return false;
  const soon = !offDuty(d) && offDuty(new Date(d.getTime() + 10 * 60e3)),
    justAfter = offDuty(d) && !offDuty(new Date(d.getTime() - 30 * 60e3));
  return soon || justAfter;
}

export function endMailHold() {
  try {
    return closingMail.running || endMailDue();
  } catch {
    return false;
  }
}

export async function endMailTick() {
  if (closingMail.running || !endMailDue()) return;
  closingMail.running = true;
  const wait = (f) =>
    new Promise((res) => {
      const t0 = Date.now();
      const c = () => (!f() || Date.now() - t0 > 120000 ? res() : setTimeout(c, 1500));
      c();
    });
  try {
    deskWork("manager", "퇴근 전 메일 확인 중", 90000);
    scene.say("manager", "퇴근 전에 메일 확인할게요!", null);
    await wait(() => inbox.busy);
    await museCheck(false);
    closingMail.day = ymd(new Date());
    deskWork("manager", "메일 확인 완료", 2500);
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[퇴근 전 메일 확인] ${leftEarly() ? "퇴근하기 전에" : "퇴근 10분 전이라"} 요청함과 크요롱의 메일을 확인했어요. 확인할 것을 다 보고 퇴근할게요!`,
    });
  } catch {
  } finally {
    closingMail.running = false;
  }
}

// 우기 지시(2026-12-30): 출근·퇴근은 메일이 아니라 Meeting Station 요청함에 적는다. 크요롱과 클로드는 요청함을 열면 Nova가 출근했는지 안다.
// - 크요롱: 우체통 서버가 번호가 shift-로 시작하는 것을 부탁이 아니라 Nova의 상태로 적어 두고, check_mailbox의 nova로 보여 준다.
// - 클로드: 같은 요청함 DB의 shift/state를 읽는다.
// 마지막으로 보낸 상태를 DB(shift/state)에 적어 두어 새로고침·여러 탭·여러 기기에서도 반복해서 보내지 않는다.
export const shiftState = {
  busy: false,
  want: null,
  since: 0,
  tab: Math.random().toString(36).slice(2),
  retry: 0,
  gen: 0,
  press: false,
  hold: 0,
};

// Nova는 요청함에 퇴근을 다 적은 뒤에 퇴근한다(못 적으면 hold 시각까지만 기다린다).
export const shiftHold = () => shiftState.hold > Date.now();

export function shiftWait() {
  if (mailboxReady() && store.db && store.shift?.kind === "in") shiftState.hold = Math.max(shiftState.hold, Date.now() + 180e3);
  return shiftHold();
}

// 우기 지시(2026-12-23): 우기가 직접 출근·퇴근시키면 기다리지 않고 바로 알린다(10시 전 출근도 같다).
export async function shiftNow(saved) {
  const g = ++shiftState.gen;
  if (!store.db) return;
  if (!mailboxReady()) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[출근·퇴근 알림] 요청함에 연결되지 않아서 크요롱과 클로드에게 알리지 못했어요.",
    });
    return;
  }
  shiftState.press = true;
  shiftState.want = offDuty();
  shiftState.hold = shiftState.want ? Date.now() + 60e3 : 0;
  shiftState.since = 0;
  shiftState.retry = 0;
  shiftState.loaded = false;
  try {
    await saved;
  } catch {}
  // 앞 알림을 적는 중이면 끝난 뒤에 이어서 보낸다.
  for (let i = 0; i < 60 && shiftState.busy; i++) await new Promise((ok) => setTimeout(ok, 500));
  if (g === shiftState.gen) shiftTick();
}
const SHIFT_NOTE = {
  in: { subject: `${FOR_MUSE} 출근`, body: "Nova 출근했어. 지금부터 요청함의 부탁을 확인해 줘." },
  out: { subject: `${FOR_MUSE} 퇴근`, body: "Nova 퇴근했어. 오늘은 요청함을 그만 확인해도 돼." },
};

function holDays(st) {
  const today = ymd(new Date()),
    l = leaveDays(),
    out = [];
  let k = dayPlus(today, 1);
  if (!l.includes(k) || (st?.told || []).includes(k)) return [];
  while (l.includes(k) && out.length < 14) {
    out.push(k);
    k = dayPlus(k, 1);
  }
  return out;
}
// 우기 지시(2026-12-28): 일찍 퇴근시킨 날은 우기의 특별 지시라고 함께 알린다.
const early = (kind, note) =>
  kind === "out" && leftEarly() ? { ...note, body: `오늘은 우기 특별 지시로 일찍 퇴근해. ${note.body}` } : note;
const shiftNote = (kind, days) =>
  kind !== "hol"
    ? early(kind, SHIFT_NOTE[kind])
    : {
        subject: `${FOR_MUSE} 특별 휴일 안내 (${mdOf(days[0])}${days.length > 1 ? `~${mdOf(days[days.length - 1])}` : ""})`,
        body: `내일은 센터 특별 휴일이야.${days.length > 1 ? ` ${mdOf(days[0])}부터 ${mdOf(days[days.length - 1])}까지 쉬어.` : ""}`,
      };
const SHIFT_NAME = { in: "출근", out: "퇴근", hol: "특별 휴일" };
const SHIFT_MAX = 8,
  SHIFT_PRESS_MAX = 20; // 하루에 적는 출근·퇴근 알림의 한도(반복 방지): 자동 / 우기가 직접 누를 때

// 무엇을 보내야 하나: 출근(in) → 내일이 특별 휴일이면 안내(hol) → 퇴근(out)
function shiftDue(st) {
  const off = offDuty();
  if (!off && !(st?.kind === "in" && st.day === ymd(new Date()))) return "in";
  if (holDays(st).length) return "hol";
  return off && st?.kind === "in" && (shiftState.press || !endMailHold()) ? "out" : null;
}

// 공개 페이지라서, 센터 주인이 열었을 때만 적는다(다른 사람에게는 비공개 센터 설정이 없다).
async function shiftOwner() {
  await centerReady;
  return !!CENTER.museTo;
}

export async function shiftTick() {
  if (shiftState.busy || !mailboxReady() || !store.db || !store.loaded || !store.profileLoaded || Date.now() < shiftState.retry)
    return;
  // 상태가 20초 동안 그대로일 때만 적는다(출근·퇴근 버튼을 잘못 눌렀다 되돌린 경우 제외).
  const off = offDuty();
  if (shiftState.want !== off) {
    shiftState.want = off;
    shiftState.since = Date.now();
    return;
  }
  if (Date.now() - shiftState.since < 20000 || (shiftState.loaded && !shiftDue(store.shift))) return;
  shiftState.busy = true;
  const gen = shiftState.gen;
  try {
    if (!(await shiftOwner())) {
      shiftState.retry = Date.now() + 10 * 60e3;
      shiftState.hold = 0;
      return;
    }
    // 다른 탭에서 바꾼 출근·퇴근을 먼저 맞춘다(탭끼리 생각이 달라 번갈아 적는 일 방지).
    const q = await readProfile();
    if (gen !== shiftState.gen) return; // 그사이 우기가 버튼을 눌렀으면 새 상태로 다시 본다
    if (q) {
      store.profile = {
        ...store.profile,
        extraUntil: q.extraUntil || 0,
        earlyOffAt: q.earlyOffAt || 0,
        otDays: q.otDays || [],
        leaves: q.leaves || [],
        unleaves: q.unleaves || [],
      };
      if (offDuty() !== off) {
        notify();
        return;
      }
    }
    const st = await readShift();
    store.shift = st;
    shiftState.loaded = true;
    const kind = shiftDue(st);
    if (!kind) {
      shiftState.press = false;
      return;
    }
    const days = kind === "hol" ? holDays(st) : [],
      note = shiftNote(kind, days),
      name = SHIFT_NAME[kind];
    const day = ymd(new Date());
    // 다른 탭이 지금 적는 중이면 기다린다. 끊긴 기록이면 다시 적는다(같은 상태를 두 번 적어도 달라지는 것이 없다).
    const p0 = st?.pending;
    if (p0 && p0.tab !== shiftState.tab && Date.now() - Date.parse(p0.at) < 180000) return;
    const n = st?.countDay === day ? st.count || 0 : 0;
    if (n >= (shiftState.press ? SHIFT_PRESS_MAX : SHIFT_MAX)) {
      if (shiftState.press)
        postMessage({
          agent: "manager",
          role: "agent",
          text: `[${name} 알림] 오늘은 ${n}번 알려서 한도에 닿았어요. 이번에는 요청함에 적지 않았어요.`,
        });
      shiftState.press = false;
      shiftState.hold = 0;
      return;
    }
    const at = nowIso(),
      base = { ...(st || {}), pending: { kind, day, at, tab: shiftState.tab } };
    await saveShift(toPlain(base));
    await new Promise((ok) => setTimeout(ok, 2000));
    const chk = await readShift();
    if (chk?.pending?.tab !== shiftState.tab || chk.pending.at !== at) return; // 다른 기기가 먼저 맡음
    const seen = kind === "out" && scene.novaHere();
    if (seen) deskWork("manager", "요청함에 퇴근 적는 중", 20000);
    try {
      await dropTask({ id: `shift-${kind}-${Date.parse(at)}`, title: note.subject, body: note.body, crew: "Nova" });
      if (seen) {
        deskWork("manager", "퇴근 적음", 2500);
        scene.say("manager", "요청함에 퇴근했다고 적었어요!", "ok");
      }
    } catch (e) {
      shiftState.retry = Date.now() + 5 * 60e3;
      shiftState.hold = 0;
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[${name} 알림] 요청함에 적지 못했어요 (${String(e?.message || e?.code || e).slice(0, 120)}). 5분 뒤 다시 적을게요.`,
      });
      if (seen) deskWork("manager", "요청함에 적지 못함", 2500);
      return;
    }
    const done = {
      ...(st || {}),
      ...(kind === "hol" ? { told: [...(st?.told || []), ...days].slice(-60) } : { kind, day, at }),
      count: n + 1,
      countDay: day,
      pending: null,
      log: [
        ...(st?.log || []),
        { kind, at, status: "sent", subject: note.subject, body: note.body, ...(kind === "hol" ? {} : { claude: "sent" }) },
      ].slice(-40),
    };
    store.shift = done;
    await saveShift(toPlain(done));
    if (kind !== "hol" && gen === shiftState.gen) shiftState.press = false;
    pumpMuseTalk();
    postMessage({
      agent: "manager",
      role: "agent",
      text:
        kind === "hol"
          ? `[특별 휴일 알림] 내일(${days.map(mdOf).join(", ")})이 센터 특별 휴일이라고 요청함에 적었어요.`
          : `[${name} 알림] 요청함에 ${name}했다고 적었어요. 크요롱과 클로드가 요청함을 열면 알 수 있어요.`,
    });
  } catch {
  } finally {
    shiftState.busy = false;
    if (gen === shiftState.gen && shiftState.loaded && !endMailHold() && !shiftDue(store.shift)) shiftState.hold = 0;
  }
}
