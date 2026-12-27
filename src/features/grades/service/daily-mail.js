import { CREW, SUBJECT_OF } from "../../../core/crew.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { gmail } from "../../../platform/gmail.js";
import { museMail } from "../../kyorong/service/requests.js";
import { TO_MUSE } from "../../kyorong/service/subjects.js";
import { CENTER } from "../../library/service/center.js";
import { deskWork } from "../../missions/service/missions.js";
import { QZ_AGENTS, QZ_DAY_MAX, isSide, quizList, quizState } from "../../quizzes/service/quizzes.js";
import { postMessage } from "../../talk/service/talk.js";
import { gradeMailBody } from "../prompts.js";
import { saveGrade } from "../repository.js";
import { mcDoneMaybe } from "./analysis.js";
import { sendWeekCard, weekCard } from "./cards.js";
import { periodKey } from "./periods.js";

export const gaClean = (v) => {
  const t = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return !t || /^(자료\s*없음|없음|해당\s*없음|-|n\/a|null|none)\.?$/i.test(t) ? "" : t.slice(0, 300);
};
export const gaList = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(gaClean).filter(Boolean);

// 우기 지시(2026-12-21): 과목별로 그날 1~3회차를 다 풀면 바로 그 과목 분석을 크요롱에게 부탁한다.
export const dayKey = (a, day, week) => `d-${day}-${a}-w${week}`;
export const dayLabel = (a, day, week) => `${SUBJECT_OF[a] || CREW[a].subj} ${week}주차 · ${day}`;
export const dayChain = (a, day, week) =>
  Array.from(
    { length: QZ_DAY_MAX },
    (_, i) =>
      quizList(a)
        .filter(
          (q) => !isSide(q) && q.status === "graded" && q.date === day && String(q.week) === String(week) && q.round === i + 1,
        )
        .pop() || null,
  );

// 우기 지시(2026-12-21): 3과목 성적표를 메일 한 통에 과목별로 따로 담아 한 번에 요청한다(통합 분석 아님).
// 오늘 3과목이 모두 1~3회차를 끝내면 바로, 아니면 21:00에 끝낸 과목만, 어제 것은 다음 날 따라잡기. 실패는 1시간 뒤 다시.
const DAYREQ = new Set();
const dayPending = (day, manual) =>
  QZ_AGENTS.flatMap((a) =>
    [
      ...new Set(
        quizList(a)
          .filter((q) => !isSide(q) && q.status === "graded" && q.date === day)
          .map((q) => String(q.week)),
      ),
    ]
      .filter((w) => dayChain(a, day, w).every(Boolean))
      .filter((w) => {
        const r = store.grades.get(`req-${dayKey(a, day, w)}`);
        return manual || !r || (r.status === "failed" && Date.now() - Date.parse(r.at) >= 3600e3);
      })
      .map((w) => ({ a, w })),
  );
const dayAllDone = (day) =>
  QZ_AGENTS.every((a) =>
    quizList(a).some((q) => !isSide(q) && q.status === "graded" && q.date === day && dayChain(a, day, q.week).every(Boolean)),
  );

// 우기 지시(2026-12-21 v124): 제목의 (주차/기간). 3과목 주차가 같으면 "5주차 (2026-12-21)", 다르면 "2026-12-21 (Orbit 5주차·Quanty 6주차·Pyro 5주차)".
const dayPeriod = (day, items) => {
  const ws = [...new Set(items.map((x) => String(x.w)))];
  return ws.length === 1 ? `${ws[0]}주차 (${day})` : `${day} (${items.map((x) => `${CREW[x.a].name} ${x.w}주차`).join("·")})`;
};
export const subjCount = (items) => new Set(items.map((x) => x.a)).size;
export const gaResSubject = (a, w, day) => `[Muse] 성적 분석 결과: ${SUBJECT_OF[a] || CREW[a].subj} ${w}주차 (${day})`;

// 메일 제목에서 과목 찾기(과목명 일부나 담당 Crew 이름으로도)
const SUBJ_RE = {
  predict: /데이터\s*기반|예측|orbit/i,
  stats: /통계와\s*데이터|quanty/i,
  python: /실습\s*노트북|파이썬|python|pyro/i,
};
export const subjOfText = (t) => {
  const hit = QZ_AGENTS.filter((a) => SUBJ_RE[a]?.test(String(t || "")));
  return hit.length === 1 ? hit[0] : null;
};

async function gradeMailDay(day, opts = {}) {
  if (DAYREQ.has(day)) return false;
  const items = (opts.only || dayPending(day, !!opts.manual))
    .map((x) => ({ ...x, c: weekCard(x.a, day, x.w) }))
    .filter((x) => x.c);
  if (!items.length) return false;
  if (!gmail.gm) {
    if (opts.manual)
      postMessage({
        agent: "manager",
        role: "agent",
        text: "[성적 분석 요청] Gmail에 연결되지 않아서 크요롱에게 메일을 보낼 수 없어요.",
      });
    return false;
  }
  DAYREQ.add(day);
  try {
    items.forEach((x) => sendWeekCard(x.a, day, x.w));
    const gp = dayPeriod(day, items),
      label = `${gp} ${subjCount(items)}과목`,
      urgent = !!opts.urgent,
      subject = `${urgent ? "📞 " : ""}${TO_MUSE} 성적 분석 요청: ${label}`;
    const body = gradeMailBody({ urgent, day, items, gp });
    const docs = items.map((x) => {
      const rid = `req-${dayKey(x.a, day, x.w)}`,
        doc = {
          type: "req",
          kind: "daily",
          group: label,
          gperiod: gp,
          gcount: subjCount(items),
          agent: x.a,
          day,
          week: String(x.w),
          period: periodKey(`${day}T12:00:00`),
          subject,
          count: 1,
          urgent,
          at: nowIso(),
          status: "sending",
        };
      store.grades.set(rid, { ...doc, id: rid });
      saveGrade(rid, doc);
      return [rid, doc];
    });
    notify();
    deskWork("manager", `${items.length}과목 성적 분석 요청 메일 쓰는 중`, 7000);
    let status = "failed",
      err = "";
    try {
      status = await museMail({ to: CENTER.museTo, subject, body });
    } catch (e) {
      err = String(e?.message || e?.code || e).slice(0, 200);
    }
    docs.forEach(([rid, doc]) => {
      Object.assign(store.grades.get(rid), { status, err });
      saveGrade(rid, { ...doc, status, err });
    });
    notify();
    const names = items.map((x) => `${SUBJECT_OF[x.a] || CREW[x.a].subj} ${x.w}주차`).join(", ");
    postMessage({
      agent: "manager",
      role: "agent",
      text:
        status === "sent"
          ? `[성적 분석 요청] ${names} 성적표가 다 모여서, 메일 한 통에 과목별로 따로 담아 "${subject}"로 크요롱에게 분석을 부탁했어요. 크요롱이 과목별 결과 메일 ${items.length}통을 보내면 Mission Control에 과목별로 올리고, 다 올리면 등록 완료 메일 한 통을 보낼게요.`
          : status === "draft"
            ? `[성적 분석 요청] Gmail 연결이 바로 보내기를 지원하지 않아서 "${subject}" 메일을 Gmail 임시보관함에 초안으로 만들었어요. Gmail에서 보내기만 눌러 주세요.`
            : `[성적 분석 요청] "${subject}" 메일을 보내지 못했어요 (${err}). 1시간 뒤 다시 보내고, Mission Control에서 바로 다시 요청할 수도 있어요.`,
    });
    return status === "sent" || status === "draft";
  } finally {
    DAYREQ.delete(day);
  }
}

function gradeDayMaybe(day) {
  if (!dayPending(day, false).length) return;
  if (dayAllDone(day)) gradeMailDay(day);
}

// 3회차 채점 직후 + 2분마다
export function gradeDailyCheck(q) {
  if (!q || isSide(q) || !QZ_AGENTS.includes(q.agent)) return;
  if (dayChain(q.agent, q.date, q.week).every(Boolean)) {
    sendWeekCard(q.agent, q.date, q.week);
    gradeDayMaybe(q.date);
  }
}

export function gradeDailyTick() {
  if (!store.loaded || !store.db || !quizState.loaded || !gmail.gm) return;
  const d = new Date(),
    today = ymd(d),
    yest = ymd(new Date(Date.now() - 864e5));
  [today, yest].forEach((day) =>
    QZ_AGENTS.forEach((a) =>
      [
        ...new Set(
          quizList(a)
            .filter((q) => !isSide(q) && q.status === "graded" && q.date === day)
            .map((q) => String(q.week)),
        ),
      ].forEach((w) => {
        if (dayChain(a, day, w).every(Boolean)) sendWeekCard(a, day, w);
      }),
    ),
  );
  gradeDayMaybe(yest);
  gradeDayMaybe(today);
  mcDoneMaybe(yest);
  mcDoneMaybe(today);
}

/** 우기가 결과판에서 누른 분석 요청 */
export function askAnalysisAgain(day, urgent) {
  if (dayAllDone(day)) {
    gradeMailDay(day, { manual: true, urgent });
    return;
  }
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[성적 분석 요청] ${day}에는 아직 3과목 성적표가 다 모이지 않았어요. 3과목이 다 모이면 Nova가 메일 한 통으로 부탁해요.`,
  });
}
