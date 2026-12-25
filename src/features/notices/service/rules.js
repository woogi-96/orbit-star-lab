import { CREW_LIST } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { saveProfile } from "../../../platform/database.js";
import { sendTask } from "../../missions/service/send-task.js";
import { clockIn, clockOut } from "../../shift/service/clock.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { readsOf } from "./board.js";

// A notice is split into lines/sentences; each clause is matched to the first rule below (order matters:
// cancellations before the thing they cancel, the generic "업무 지시" last). Dates are read from the clause,
// or carried from a clause that had dates but no rule (e.g. title "12/16, 12/19" + text "센터 휴무").
export const NOTICE_RULES = [
  {
    type: "overtimeOff",
    icon: "🌙",
    name: "야근 취소",
    re: /(야근|특근|연장\s*근무)\s*(은|는|을|를)?\s*(취소|없|안\s*해|하지\s*않|그만|끝)/,
    desc: "그날 야근을 없애요(오늘이면 바로 퇴근). 날짜가 없으면 오늘.",
  },
  {
    type: "overtime",
    icon: "🌙",
    name: "야근",
    re: /야근|특근|연장\s*근무|특별\s*근무|남아서\s*(일|근무)/,
    desc: "그날 Crew가 19:00에 퇴근하지 않고 24:00까지 근무해요. 날짜가 없으면 오늘.",
  },
  {
    type: "leaveOff",
    icon: "🏖",
    name: "휴무 취소",
    re: /(휴무|휴가|쉬는\s*날)\s*(은|는|을|를)?\s*(취소|없던|철회)|정상\s*(출근|근무)/,
    desc: "정했던 휴무를 취소해요.",
  },
  {
    type: "leave",
    icon: "🏖",
    name: "휴무",
    re: /휴무|휴가|쉬는\s*날|쉽니다|쉬어|출근\s*(을\s*)?(안|하지\s*않)/,
    desc: "그날 센터 전체가 쉬어요(퀴즈·업무 없음, 메시지는 다음 출근일에 처리). 날짜가 꼭 있어야 해요.",
  },
  { type: "noquizOff", icon: "📝", name: "퀴즈 재개", re: /퀴즈\s*(를|는)?\s*(다시|재개)/, desc: "퀴즈 쉬는 날을 취소해요." },
  {
    type: "noquiz",
    icon: "📝",
    name: "퀴즈 쉼",
    re: /퀴즈\s*(를|는|도)?\s*(내지\s*마|내지\s*않|출제하지|없|쉬|중단|안\s*내|금지)/,
    desc: "그날 Orbit·Quanty·Pyro가 퀴즈를 내지 않아요. 날짜가 없으면 오늘.",
  },
  {
    type: "task",
    icon: "📋",
    name: "업무 지시",
    re: /해\s*줘|해\s*주세요|하세요|할\s*것|하라|만들어|정리해|준비해|조사해|찾아|보고해|제출해|공부해|복습해|올려\s*줘/,
    desc: "Nova에게 업무 지시로 넘겨요. Nova가 Crew를 정해 일을 맡기고 결과는 StarCapsule로 와요.",
  },
];
export const NOTICE_INFO = {
  type: "info",
  icon: "ℹ️",
  name: "안내",
  desc: "위에 해당하지 않는 공지는 Nova와 Crew가 30일 동안 업무·퀴즈를 할 때 읽고 지켜요.",
};
export const shortDate = (k) => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;

export function noticeDates(s, base = new Date()) {
  const out = new Set(),
    Y = base.getFullYear(),
    t0 = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const add = (m, d) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return;
    let dt = new Date(Y, m - 1, d);
    if (dt < new Date(t0 - 60 * 864e5)) dt = new Date(Y + 1, m - 1, d);
    out.add(ymd(dt));
  };
  let x = String(s);
  // ranges: 12/24~12/26, 12월 24일~26일, 24~26일
  x = x.replace(
    /(?:(\d{1,2})\s*[\/.월]\s*)?(\d{1,2})\s*일?\s*(?:\([^)]*\))?\s*(?:~|-|–|부터)\s*(?:(\d{1,2})\s*[\/.월]\s*)?(\d{1,2})(?!\s*(?:주|회|개|명|시간|시|분|장|쪽|%|번|배|점|위))\s*일?(?:\s*까지)?/g,
    (all, m1, d1, m2, d2) => {
      const ma = +(m1 || base.getMonth() + 1),
        mb = +(m2 || ma);
      let a = new Date(Y, ma - 1, +d1),
        b = new Date(Y, mb - 1, +d2);
      if (b < a || (b - a) / 864e5 > 31) return all;
      for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) add(d.getMonth() + 1, d.getDate());
      return " ";
    },
  );
  x = x.replace(
    /(\d{1,2})\s*월\s*(\d{1,2})\s*일?|(\d{1,2})\s*[\/.]\s*(\d{1,2})(?!\d)(?!\s*(?:주|회|개|명|시간|시|분|장|쪽|%|번|배|점|위))/g,
    (all, a, b, c, d) => {
      add(+(a || c), +(b || d));
      return " ";
    },
  );
  x = x.replace(/(\d{1,2})\s*일(?!\s*[간동])/g, (all, d) => {
    add(base.getMonth() + 1, +d);
    return " ";
  });
  const rel = { 오늘: 0, 금일: 0, 내일: 1, 모레: 2 };
  Object.entries(rel).forEach(([w, k]) => {
    if (x.includes(w)) out.add(ymd(new Date(t0.getTime() + k * 864e5)));
  });
  const wd = x.match(/(?:이번\s*주\s*)?([월화수목금토일])요일/);
  if (wd) {
    const want = "일월화수목금토".indexOf(wd[1]);
    out.add(ymd(new Date(t0.getTime() + ((want - t0.getDay() + 7) % 7) * 864e5)));
  }
  return [...out].sort();
}

function parseNotice(n) {
  const clauses = `${n.title}\n${n.text || ""}`
    .split(/\n+|(?<=[다요함음])\.\s*|[!！]\s*|\s+그리고\s+/)
    .map((c) => c.trim())
    .filter(Boolean);
  const acts = [];
  let carry = [];
  clauses.forEach((c) => {
    const r = NOTICE_RULES.find((x) => x.re.test(c)),
      ds = noticeDates(c);
    if (!r) {
      if (ds.length) carry = ds;
      return;
    }
    const dates = ds.length ? ds : carry.length ? carry : [];
    const prev = acts.find((a) => a.type === r.type);
    if (prev) {
      prev.dates = [...new Set([...prev.dates, ...dates])].sort();
      prev.src += " / " + c;
      return;
    }
    acts.push({ type: r.type, dates, src: c });
  });
  return acts;
}

// Apply one notice's actions. Returns the result lines shown on the notice and told by Nova.
function applyNotice(n, dry) {
  const acts = parseNotice(n),
    today = ymd(new Date()),
    res = [];
  let p = { ...store.profile };
  const setList = (k, add, del) => {
    p[k] = [...new Set([...(p[k] || []).filter((x) => !(del || []).includes(x)), ...(add || [])])]
      .filter((x) => x >= ymd(new Date(Date.now() - 60 * 864e5)))
      .sort();
  };
  let clock = null,
    task = false;
  acts.forEach((a) => {
    const R = NOTICE_RULES.find((x) => x.type === a.type);
    const dd = a.dates.length ? a.dates : ["overtime", "overtimeOff", "noquiz", "noquizOff"].includes(a.type) ? [today] : [];
    const when = dd.map((k) => (k === today ? "오늘" : shortDate(k))).join(", ");
    if (a.type === "overtime") {
      setList(
        "otDays",
        dd.filter((k) => k !== today),
      );
      if (dd.includes(today)) clock = "in";
      res.push({ icon: R.icon, name: R.name, detail: `${when} 24:00까지 근무` });
    } else if (a.type === "overtimeOff") {
      setList("otDays", [], dd);
      if (dd.includes(today)) clock = "out";
      res.push({ icon: R.icon, name: R.name, detail: `${when} 야근 없음` });
    } else if (a.type === "leave") {
      if (!dd.length) {
        res.push({ icon: "⚠️", name: R.name, detail: "날짜를 찾지 못해 적용하지 않았어요(예: 12월 16일, 12/16~12/18)" });
        return;
      }
      setList("leaves", dd);
      setList("unleaves", [], dd);
      res.push({ icon: R.icon, name: R.name, detail: `${when} 센터 전체 휴무` });
    } else if (a.type === "leaveOff") {
      if (!dd.length) {
        res.push({ icon: "⚠️", name: R.name, detail: "날짜를 찾지 못해 적용하지 않았어요" });
        return;
      }
      setList("leaves", [], dd);
      setList("unleaves", dd);
      res.push({ icon: R.icon, name: R.name, detail: `${when} 휴무 취소 · 정상 근무` });
    } else if (a.type === "noquiz") {
      setList("noQuizDays", dd);
      res.push({ icon: R.icon, name: R.name, detail: `${when} 퀴즈 없음` });
    } else if (a.type === "noquizOff") {
      setList("noQuizDays", [], dd);
      res.push({ icon: R.icon, name: R.name, detail: `${when} 퀴즈 다시 냄` });
    } else if (a.type === "task") task = true;
  });
  if (dry) {
    if (task) res.push({ icon: "📋", name: "업무 지시", detail: "Nova가 Crew에게 배정 · 결과는 StarCapsule로" });
    if (!res.length) res.push({ icon: NOTICE_INFO.icon, name: NOTICE_INFO.name, detail: "Nova와 Crew가 읽고 업무에 반영해요" });
    return res;
  }
  store.profile = p;
  saveProfile();
  if (clock === "in") clockIn();
  else if (clock === "out") clockOut();
  if (task) {
    const err = sendTask("manager", `[게시판 공지 업무 지시] 「${n.title}」${n.text ? "\n" + n.text : ""}`, "", false);
    res.push({
      icon: "📋",
      name: "업무 지시",
      detail: err ? `Nova에게 넘기지 못했어요: ${err}` : "Nova에게 넘겼어요 · Crew 배정 후 결과는 StarCapsule로",
    });
  }
  if (!res.length) res.push({ icon: NOTICE_INFO.icon, name: NOTICE_INFO.name, detail: "Nova와 Crew가 읽고 업무에 반영해요" });
  notify();
  return res;
}

// Each notice is handled once (n.acts). Runs at posting time, and on load for today's notices posted before this rule existed.
function processNotice(id) {
  const n = (store.profile.board || []).find((x) => x.id === id);
  if (!n || n.acts) return null;
  const acts = applyNotice(n);
  store.profile = {
    ...store.profile,
    board: (store.profile.board || []).map((x) => (x.id === id ? { ...x, acts, actsAt: nowIso() } : x)),
  };
  saveProfile();
  notify();
  const line = acts.map((a) => `${a.icon} ${a.name}: ${a.detail}`).join("\n");
  const all = CREW_LIST.every((a) => readsOf(n)[a.id]);
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[공지 처리] 게시판 공지 「${n.title}」${all ? "를 전 Crew가 확인해서" : "를"} 이렇게 반영했어요.\n${line}`,
  });
  const say = acts
    .filter((a) => a.name !== "안내" && a.icon !== "⚠️")
    .map((a) => `${a.name} ${a.detail}`)
    .join(" · ");
  try {
    scene.announce(say ? `공지 반영: ${say}` : `게시판에 새 공지가 올라왔어요: ${n.title}`);
  } catch {}
  return acts;
}

// Posting only records the plan (no tokens). The notice is applied once every crew member has read it,
// or right away when nobody can come to read it (off duty), or after 10 minutes as a safety net.
export function planNotice(id) {
  const n = (store.profile.board || []).find((x) => x.id === id);
  if (!n || n.acts) return null;
  const plan = applyNotice(n, true);
  store.profile = { ...store.profile, board: (store.profile.board || []).map((x) => (x.id === id ? { ...x, plan } : x)) };
  saveProfile();
  notify();
  return plan;
}

export function flushNotices() {
  if (store.db && !store.profileLoaded) return 0;
  const cut = Date.now() - 864e5,
    off = offDuty();
  let c = 0;
  (store.profile.board || [])
    .filter((n) => n && n.title && !n.acts && Date.parse(n.t) > cut)
    .forEach((n) => {
      const all = CREW_LIST.every((a) => readsOf(n)[a.id]),
        late = Date.now() - Date.parse(n.t) > 10 * 60000;
      if (all || off || late) {
        processNotice(n.id);
        c++;
      }
    });
  return c;
}

export function processPendingNotices() {
  flushNotices();
}
