import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { dayPlus, mdOf, nowIso, ymd } from "../../../core/time.js";
import { gmail, mailPayload } from "../../../platform/gmail.js";
import { pumpMuseTalk } from "../../kyorong/service/chat.js";
import { inbox, museCheck } from "../../kyorong/service/inbox.js";
import { museMail } from "../../kyorong/service/requests.js";
import { TO_CLAUDE } from "../../kyorong/service/subjects.js";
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
      text: `[퇴근 전 메일 확인] ${leftEarly() ? "퇴근하기 전에" : "퇴근 10분 전이라"} 크요롱의 [Muse] 메일을 확인했어요. 확인할 것을 다 보고 퇴근할게요!`,
    });
  } catch {
  } finally {
    closingMail.running = false;
  }
}

// 우기 지시(2026-12-23): 출근하면 "[Nova] 출근", 퇴근하면 "[Nova] 퇴근"을 한 번씩만 보낸다. 크요롱은 그 사이에 2분마다 메일함을 본다.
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

// Nova는 퇴근 메일을 다 보낸 뒤에 퇴근한다(못 보내면 hold 시각까지만 기다린다).
export const shiftHold = () => shiftState.hold > Date.now();

export function shiftWait() {
  if (gmail.gm && store.db && store.shift?.kind === "in") shiftState.hold = Math.max(shiftState.hold, Date.now() + 180e3);
  return shiftHold();
}

// 우기 지시(2026-12-23): 우기가 직접 출근·퇴근시키면 기다리지 않고 바로 알린다(10시 전 출근도 같다).
export async function shiftNow(saved) {
  const g = ++shiftState.gen;
  if (!store.db) return;
  if (!gmail.gm) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[출근·퇴근 메일] Gmail에 연결되지 않아서 크요롱에게 알리지 못했어요.",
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
  // 앞 메일을 보내는 중이면 끝난 뒤에 이어서 보낸다.
  for (let i = 0; i < 60 && shiftState.busy; i++) await new Promise((ok) => setTimeout(ok, 500));
  if (g === shiftState.gen) shiftTick();
}
// 우기 지시(2026-12-27): 출근·퇴근은 크요롱과 클로드 코드에게 각각 한 통씩 알린다.
const CLAUDE_MAIL = {
  in: { subject: `${TO_CLAUDE} 출근`, body: "Nova 출근했어. 지금부터 1시간마다 부탁을 확인해 줘." },
  out: { subject: `${TO_CLAUDE} 퇴근`, body: "Nova 퇴근했어. 오늘은 그만 확인해도 돼." },
};
const SHIFT_MAIL = {
  in: { subject: "[Nova] 출근", body: "Nova 출근했어. 지금부터 메일 확인해줘." },
  out: { subject: "[Nova] 퇴근", body: "Nova 퇴근했어. 메일 확인 멈춰도 돼." },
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
const early = (kind, mail) =>
  kind === "out" && leftEarly() ? { ...mail, body: `오늘은 우기 특별 지시로 일찍 퇴근해. ${mail.body}` } : mail;
const shiftMail = (kind, days) =>
  kind !== "hol"
    ? early(kind, SHIFT_MAIL[kind])
    : {
        subject: `[Nova] 특별 휴일 안내 (${mdOf(days[0])}${days.length > 1 ? `~${mdOf(days[days.length - 1])}` : ""})`,
        body: `내일은 센터 특별 휴일이야.${days.length > 1 ? ` ${mdOf(days[0])}부터 ${mdOf(days[days.length - 1])}까지 쉬어.` : ""}`,
      };
const toWhom = (claude) =>
  claude === "sent"
    ? "크요롱과 클로드에게 각각"
    : `클로드에게는 메일을 ${claude === "draft" ? "임시보관함에 초안으로 두었고" : "보내지 못했고"}, 크요롱에게는`;
const SHIFT_NAME = { in: "출근", out: "퇴근", hol: "특별 휴일" };
const SHIFT_MAX = 8,
  SHIFT_PRESS_MAX = 20; // 하루에 보내는 출근·퇴근 메일의 한도(반복 발송 방지): 자동 / 우기가 직접 누를 때

// 무엇을 보내야 하나: 출근(in) → 내일이 특별 휴일이면 안내(hol) → 퇴근(out)
function shiftDue(st) {
  const off = offDuty();
  if (!off && !(st?.kind === "in" && st.day === ymd(new Date()))) return "in";
  if (holDays(st).length) return "hol";
  return off && st?.kind === "in" && (shiftState.press || !endMailHold()) ? "out" : null;
}

// 공개 페이지라서, 연결된 Gmail이 센터 주인의 계정일 때만 보낸다.
async function shiftOwner() {
  if (!inbox.me) {
    const l = mailPayload(
        await gmail.gm.callTool("Gmail", "search_threads", { query: "in:anywhere", pageSize: 1, view: "THREAD_VIEW_MINIMAL" }),
      ),
      t = (l.threads || [])[0];
    const au = String(t?.viewUrl || t?.messages?.[0]?.viewUrl || "").match(/authuser=([^&#]+)/);
    if (au) inbox.me = decodeURIComponent(au[1]).toLowerCase();
  }
  await centerReady;
  return !!CENTER.museTo && inbox.me === CENTER.museTo;
}

async function shiftSent(mail, since) {
  try {
    const l = mailPayload(
      await gmail.gm.callTool("Gmail", "search_threads", {
        query: `subject:"${mail.subject}" newer_than:1d`,
        pageSize: 10,
        view: "THREAD_VIEW_MINIMAL",
      }),
    );
    return (l.threads || []).some((t) =>
      (t.messages || []).some((m) => String(m.subject || "").trim() === mail.subject && Date.parse(m.date) >= since - 5000),
    );
  } catch {
    return null;
  }
}

export async function shiftTick() {
  if (shiftState.busy || !gmail.gm || !store.db || !store.loaded || !store.profileLoaded || Date.now() < shiftState.retry) return;
  // 상태가 20초 동안 그대로일 때만 보낸다(출근·퇴근 버튼을 잘못 눌렀다 되돌린 경우 제외).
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
    // 다른 탭에서 바꾼 출근·퇴근을 먼저 맞춘다(탭끼리 생각이 달라 번갈아 보내는 일 방지).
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
      mail = shiftMail(kind, days),
      name = SHIFT_NAME[kind];
    const day = ymd(new Date()),
      t = nowIso();
    // 보내던 중에 끊긴 기록: 실제로 나갔는지 보낸 메일에서 확인하고, 나갔으면 다시 보내지 않는다.
    const p0 = st?.pending;
    if (p0 && p0.tab !== shiftState.tab && Date.now() - Date.parse(p0.at) < 180000) return;
    let sent = false;
    if (p0?.kind === kind && p0.day === day) {
      const f = await shiftSent(mail, Date.parse(p0.at));
      if (f === null) return;
      sent = f;
    }
    const n = st?.countDay === day ? st.count || 0 : 0;
    if (!sent && n >= (shiftState.press ? SHIFT_PRESS_MAX : SHIFT_MAX)) {
      if (shiftState.press)
        postMessage({
          agent: "manager",
          role: "agent",
          text: `[${name} 메일] 오늘은 메일을 ${n}통 보내서 한도에 닿았어요. 이번에는 크요롱에게 보내지 않았어요.`,
        });
      shiftState.press = false;
      shiftState.hold = 0;
      return;
    }
    const at = sent ? p0.at : t,
      base = { ...(st || {}), pending: { kind, day, at, tab: shiftState.tab } };
    await saveShift(toPlain(base));
    await new Promise((ok) => setTimeout(ok, 2000));
    const chk = await readShift();
    if (chk?.pending?.tab !== shiftState.tab || chk.pending.at !== at) return; // 다른 기기가 먼저 맡음
    let status = "sent";
    const seen = kind === "out" && scene.novaHere();
    if (seen) deskWork("manager", "크요롱에게 퇴근 메일 보내는 중", 20000);
    if (!sent) {
      try {
        status = await museMail({ to: CENTER.museTo, ...mail });
        if (seen) {
          deskWork("manager", "퇴근 메일 보냄", 2500);
          scene.say("manager", "크요롱에게 퇴근 메일 보냈어요!", "ok");
        }
      } catch (e) {
        shiftState.retry = Date.now() + 5 * 60e3;
        shiftState.hold = 0;
        postMessage({
          agent: "manager",
          role: "agent",
          text: `[${name} 메일] 크요롱에게 보내지 못했어요 (${String(e?.message || e?.code || e).slice(0, 120)}). 5분 뒤 다시 확인할게요.`,
        });
        if (seen) deskWork("manager", "메일을 보내지 못함", 2500);
        return;
      }
    }
    // 크요롱 메일이 나간 뒤에 보낸다. 실패해도 크요롱에게 다시 보내지 않게 여기서 끝낸다.
    const forClaude = CLAUDE_MAIL[kind] && early(kind, CLAUDE_MAIL[kind]);
    let claude = "";
    if (forClaude)
      try {
        claude =
          sent && (await shiftSent(forClaude, Date.parse(at))) ? "sent" : await museMail({ to: CENTER.museTo, ...forClaude });
      } catch {
        claude = "failed";
      }
    const done = {
      ...(st || {}),
      ...(kind === "hol" ? { told: [...(st?.told || []), ...days].slice(-60) } : { kind, day, at }),
      count: n + 1,
      countDay: day,
      pending: null,
      log: [
        ...(st?.log || []),
        { kind, at, status, subject: mail.subject, body: mail.body, ...(claude ? { claude } : {}) },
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
        status === "draft"
          ? `[${name} 메일] "${mail.subject}" 메일이 Gmail 임시보관함에 있어요. 보내기를 눌러 주세요.`
          : kind === "hol"
            ? `[특별 휴일 메일] 크요롱에게 내일(${days.map(mdOf).join(", ")})이 센터 특별 휴일이라고 알렸어요.`
            : kind === "in"
              ? `[출근 메일] ${toWhom(claude)} 출근했다고 알렸어요.`
              : `[퇴근 메일] ${toWhom(claude)} 퇴근했다고 알렸어요.`,
    });
  } catch {
  } finally {
    shiftState.busy = false;
    if (gen === shiftState.gen && shiftState.loaded && !endMailHold() && !shiftDue(store.shift)) shiftState.hold = 0;
  }
}
