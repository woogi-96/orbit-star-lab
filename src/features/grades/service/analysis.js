import { CREW, SUBJECT_OF } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { strHash } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { gmail } from "../../../platform/gmail.js";
import { runtime } from "../../../platform/runtime.js";
import { saveNews } from "../../kyorong/repository.js";
import { museFile } from "../../kyorong/service/inbox.js";
import { museMail } from "../../kyorong/service/requests.js";
import { CENTER } from "../../library/service/center.js";
import { deskWork } from "../../missions/service/missions.js";
import { QZ_AGENTS, examId, isSide, quizList } from "../../quizzes/service/quizzes.js";
import { makeSunReview } from "../../quizzes/service/review.js";
import { postMessage } from "../../talk/service/talk.js";
import { readAnalysisPrompt } from "../prompts.js";
import { saveGrade } from "../repository.js";
import { dayChain, dayKey, dayLabel, gaClean, gaList, subjOfText } from "./daily-mail.js";
import { missionControl } from "./mission-control.js";
import { periodFromText, periodKey, periodShort, periodSun } from "./periods.js";

// 과목·주차의 분석(매일 분석 + 주간 분석)을 한 카드로 합친다. 체크는 원래 분석 문서에 저장한다.
export const gasOf = (key, a) =>
  [...store.grades.values()]
    .filter((g) => g.type === "ga" && g.agent === a && g.period === key)
    .sort((x, y) => (x.kind === "daily") - (y.kind === "daily") || String(y.day || "").localeCompare(String(x.day || "")));

export async function gradeAnalysisRead(m) {
  // 매일 요청에 대한 답장인지 먼저 찾는다(제목의 과목·주차·날짜).
  const norm = (t) =>
    String(t || "")
      .replace(/\s+/g, "")
      .toLowerCase();
  const dreqs = [...store.grades.values()].filter((r) => r.type === "req" && r.kind === "daily");
  let dr = dreqs.find((r) => norm(m.subject).includes(norm(dayLabel(r.agent, r.day, r.week))));
  if (!dr) {
    const dm = String(m.subject).match(/(\d{4}-\d{2}-\d{2})/),
      wm = String(m.subject).match(/(\d+)\s*주차/);
    if (dm)
      dr = dreqs
        .filter(
          (r) =>
            r.day === dm[1] &&
            (!wm || r.week === wm[1]) &&
            (norm(m.subject).includes(norm(SUBJECT_OF[r.agent] || CREW[r.agent].subj)) ||
              norm(m.subject).includes(norm(CREW[r.agent].name))),
        )
        .pop();
  }
  if (!dr) {
    // "[Muse] 성적 분석 결과: 통계와 데이터분석 5주차 (2026-12-21)" 처럼 과목 하나짜리 메일
    const dm = String(m.subject).match(/(\d{4}-\d{2}-\d{2})/),
      wm = String(m.subject).match(/(\d+)\s*주차/),
      ag = subjOfText(m.subject);
    if (dm && ag) {
      const r = dreqs
        .filter((x) => x.agent === ag && x.day === dm[1] && (!wm || x.week === wm[1]))
        .sort((x, y) => String(x.at).localeCompare(String(y.at)))
        .pop();
      const w = r ? r.week : wm ? wm[1] : null;
      if (w) dr = { agent: ag, day: dm[1], week: String(w), period: periodKey(`${dm[1]}T12:00:00`) };
    }
  }
  if (!dr) {
    const dm = String(m.subject).match(/(\d+)\s*주차\s*·\s*(\d{4}-\d{2}-\d{2})/);
    const ag =
      dm &&
      QZ_AGENTS.find(
        (a) => norm(m.subject).includes(norm(SUBJECT_OF[a] || CREW[a].subj)) || norm(m.subject).includes(norm(CREW[a].name)),
      );
    if (ag) dr = { agent: ag, day: dm[2], week: dm[1], period: periodKey(`${dm[2]}T12:00:00`) };
  }
  let multi = null;
  if (!dr) {
    const md = String(m.subject).match(/(\d{4}-\d{2}-\d{2})/);
    if (md && !/~/.test(m.subject) && (!/\d+\s*주차/.test(m.subject) || /\d\s*과목/.test(m.subject))) {
      const day = md[1];
      multi = QZ_AGENTS.map((a) => {
        const r = dreqs
          .filter((x) => x.agent === a && x.day === day)
          .sort((x, y) => String(x.at).localeCompare(String(y.at)))
          .pop();
        const w = r
          ? r.week
          : [
              ...new Set(
                quizList(a)
                  .filter((q) => !isSide(q) && q.status === "graded" && q.date === day)
                  .map((q) => String(q.week)),
              ),
            ]
              .filter((w) => dayChain(a, day, w).every(Boolean))
              .pop();
        return w ? { agent: a, day, week: String(w), period: periodKey(`${day}T12:00:00`) } : null;
      }).filter(Boolean);
      if (!multi.length) multi = null;
    }
  }
  let key = dr ? dr.period : multi ? multi[0].period : periodFromText(m.subject);
  if (!key) {
    const reqs = [...store.grades.values()]
      .filter((r) => r.type === "req" && (r.status === "sent" || r.status === "draft"))
      .sort((x, y) => String(y.at).localeCompare(String(x.at)));
    key = reqs[0]?.period || periodKey(new Date());
  }
  const res = await runtime.sample.json(readAnalysisPrompt({ m }), { cache: false });
  try {
    await scene.whenHome();
  } catch {}
  let arr = (Array.isArray(res?.subjects) ? res.subjects : []).filter((x) => x && typeof x === "object");
  if (dr) {
    const own = arr.filter((x) => x.agent === dr.agent);
    arr = own.length ? own.slice(0, 1) : arr.length === 1 ? [{ ...arr[0], agent: dr.agent }] : [];
  }
  if (multi)
    arr = arr.filter((x, i) => multi.some((t) => t.agent === x.agent) && arr.findIndex((y) => y.agent === x.agent) === i);
  const slot = (a) => dr || multi?.find((t) => t.agent === a) || null;
  arr = arr.filter((x) => QZ_AGENTS.includes(x.agent));
  const saved = [];
  arr.forEach((x) => {
    const t = slot(x.agent),
      id = t ? `ga-${dayKey(t.agent, t.day, t.week)}` : `ga-${key}-${x.agent}`,
      old = store.grades.get(id);
    const weak = (Array.isArray(x.weak) ? x.weak : [])
      .map((w) =>
        typeof w === "string"
          ? { concept: gaClean(w), level: "", note: "" }
          : { concept: gaClean(w?.concept), level: gaClean(w?.level), note: gaClean(w?.note) },
      )
      .filter((w) => w.concept)
      .slice(0, 12);
    const redo = gaList(x.redo).slice(0, 12);
    const doc = {
      type: "ga",
      kind: t ? "daily" : "weekly",
      period: key,
      agent: x.agent,
      ...(t ? { day: t.day, week: t.week } : {}),
      periodText: gaClean(x.period),
      crew: gaClean(x.crew),
      score: gaClean(x.score),
      accuracy: gaClean(x.accuracy),
      conclusion: gaClean(x.conclusion),
      concepts: (Array.isArray(x.concepts) ? x.concepts : [])
        .map((c) => {
          const num = (v) => {
            const t = gaClean(v);
            const n = parseFloat(String(t).replace(/[^\d.]/g, ""));
            return t && isFinite(n) ? n : null;
          };
          return {
            name: gaClean(c?.name),
            mastery: num(c?.mastery),
            wrong: num(c?.wrong),
            status: gaClean(c?.status),
            fix: gaClean(c?.fix),
            page: gaClean(c?.page),
            why: gaClean(c?.why) ? String(c.why).trim().slice(0, 1200) : "",
          };
        })
        .filter((c) => c.name)
        .slice(0, 16),
      good: gaList(x.good).slice(0, 12),
      weak,
      wrongTypes: gaList(x.wrongTypes).slice(0, 10),
      redo,
      next: gaList(x.next).slice(0, 10),
      missions: gaList(x.missions).slice(0, 3),
      sundayOrder: gaClean(x.sundayOrder) ? String(x.sundayOrder).trim().slice(0, 1200) : "",
      mailId: m.id,
      at: nowIso(),
      checks: old && JSON.stringify(old.redo) === JSON.stringify(redo) ? old.checks || {} : {},
    };
    store.grades.set(id, { ...doc, id });
    saveGrade(id, doc);
    saved.push(id);
  });
  Object.assign(m, {
    status: "read",
    readAt: nowIso(),
    gradePeriod: key,
    gradeSaved: saved,
    ...(saved.length ? {} : { failed: true }),
  });
  {
    const { id, ...d } = m;
    saveNews(id, toPlain(d));
  }
  if (saved.length) museFile([m]);
  notify();
  (dr || multi ? saved.map((id) => store.grades.get(`req-${id.slice(3)}`)) : [store.grades.get(`req-${key}`)])
    .filter(Boolean)
    .forEach((r) => {
      r.doneAt = nowIso();
      const { id, ...d } = r;
      saveGrade(id, toPlain(d));
    });
  const what = dr
    ? dayLabel(dr.agent, dr.day, dr.week)
    : multi
      ? `${multi[0].day} ${saved.length}과목`
      : `${periodShort(key)} 주간`;
  deskWork("manager", saved.length ? "Mission Control에 성적 분석 게시 중" : "크요롱 분석 확인 중", 7000);
  postMessage({
    agent: "manager",
    role: "agent",
    text: saved.length
      ? `[성적 분석 등록] 크요롱이 보낸 "[Muse] ${m.subject}" 메일을 읽고 ${what} 분석을 Mission Control 주차별 대시보드에 올렸어요.\n${saved
          .map((id) => {
            const g = store.grades.get(id);
            return `- ${SUBJECT_OF[g.agent] || CREW[g.agent].subj}: ${g.redo[0] ? `다시 할 것 1순위 「${g.redo[0]}」` : "다시 할 것 없음"}`;
          })
          .join("\n")}`
      : `[성적 분석 등록] "[Muse] ${m.subject}" 메일에서 과목별 분석을 찾지 못했어요. 크요롱에게 과목별 구조로 다시 보내 달라고 해 주세요.`,
  });
  // 우기 지시(v124): 묶음 요청의 과목이 다 올라가면 등록 완료 메일 한 통 + 크요롱 알림 한 번. 예전 낱개 요청은 과목마다 알린다.
  const grouped = saved.some((id) => store.grades.get(`req-${id.slice(3)}`)?.group);
  if (grouped) {
    const days = [...new Set(saved.map((id) => store.grades.get(id)?.day).filter(Boolean))];
    setTimeout(() => days.forEach((d) => mcDoneMaybe(d)), 1500);
  }
  // 올렸으면 크요롱을 통해 우기에게 알린다.
  if (saved.length && !grouped) {
    const g0 = store.grades.get(saved[0]),
      top = g0?.redo?.[0];
    const kyoText = `🦖 [크요롱 알림] 우기야! ${what} 성적 분석을 Mission Control에 올렸어.${top ? ` 다시 할 것 1순위는 「${top}」이야.` : ""} Mission Control에서 확인해 봐!`;
    postMessage({ agent: "manager", role: "agent", kyo: true, text: kyoText });
    setTimeout(() => {
      try {
        scene.kyoIn(`${what} 성적 분석, Mission Control에 올렸어!`);
        setTimeout(() => {
          try {
            scene.kyoOut("확인해 봐!");
          } catch {}
        }, 7000);
      } catch {}
    }, 7200);
    try {
      if (window.Notification && Notification.permission === "granted")
        new Notification("크요롱 · 성적 분석 도착", { body: `${what} 분석을 Mission Control에 올렸어요` });
    } catch {}
  }
  // Nova → 담당 Crew: 일요일 복습 퀴즈 출제 지시 전달
  const sunYmd = ymd(periodSun(key));
  saved.forEach((id) => {
    const g = store.grades.get(id),
      a = g?.agent;
    if (!g?.sundayOrder) return;
    const made = store.quizzes.has(examId(a, "w", sunYmd)),
      due = ymd(new Date()) >= sunYmd;
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[일요일 복습 출제 지시] Nova → ${CREW[a].name}: 크요롱 분석(${g.kind === "daily" ? `${g.week}주차` : "주간"})의 출제 지시를 전달해요.\n${g.sundayOrder}`,
    });
    postMessage({
      agent: a,
      role: "agent",
      text: made
        ? `[Nova 지시 접수] 크요롱의 일요일 복습 출제 지시를 받았어요. 이번 주 일요일 복습은 이미 냈으니, 이 지시는 다음 퀴즈에 반영할게요.`
        : `[Nova 지시 접수] 크요롱의 일요일 복습 출제 지시를 받았어요. ${due ? "지금 이 지시대로 약한 개념 위주 변형 문제로 일요일 복습 퀴즈를 만들게요." : "일요일에 이번 주 지시들을 모아 약한 개념 위주 변형 문제로 복습 퀴즈를 만들게요."}`,
    });
    if (!made && due) makeSunReview(a, key, sunYmd, false);
  });
  missionControl.day = dr ? dr.day : multi ? multi[0].day : missionControl.day;
  notify();
}

// 우기 지시(2026-12-21 v124): 한 요청 메일로 부탁한 과목이 전부 Mission Control에 올라가면
// "[Nova] Mission Control 등록 완료: (주차/기간) 3과목" 메일을 한 통만 보낸다(과목마다 보내지 않음).
const missionControlDone = new Set();

export async function mcDoneMaybe(day) {
  if (!day || !gmail.gm) return;
  const groups = new Map();
  [...store.grades.values()]
    .filter((r) => r.type === "req" && r.kind === "daily" && r.day === day && r.group && r.status !== "failed")
    .forEach((r) => {
      if (!groups.has(r.group)) groups.set(r.group, []);
      groups.get(r.group).push(r);
    });
  for (const [group, reqs] of groups) {
    const id = `mcdone-${day}-${strHash(group)}`,
      old = store.grades.get(id);
    if (missionControlDone.has(id) || (old && (old.status !== "failed" || Date.now() - Date.parse(old.at) < 3600e3))) continue;
    const gas = reqs.map((r) => store.grades.get(`ga-${dayKey(r.agent, r.day, r.week)}`));
    if (!gas.every(Boolean)) continue;
    missionControlDone.add(id);
    try {
      const gp = reqs[0].gperiod || day,
        n = new Set(reqs.map((r) => r.agent)).size,
        subject = `[Nova] Mission Control 등록 완료: ${gp} ${n}과목`;
      const list = reqs.slice().sort((x, y) => QZ_AGENTS.indexOf(x.agent) - QZ_AGENTS.indexOf(y.agent));
      const body = `안녕, 크요롱! Orbit Star Lab의 Nova야.
보내 준 성적 분석 결과 메일을 모두 읽고 Mission Control 매일 대시보드에 과목별로 등록했어.

- 등록한 주차: ${[...new Set(list.map((r) => `${r.week}주차`))].join(", ")} (푼 날짜 ${day})
- 등록한 과목(${n}과목):
${list.map((r, i) => `  ${i + 1}. ${SUBJECT_OF[r.agent] || CREW[r.agent].subj} (담당 Crew: ${CREW[r.agent].name}) · 교안 ${r.week}주차`).join("\n")}

고마워!`;
      const doc = { type: "mcdone", day, group, subject, at: nowIso(), status: "sending" };
      store.grades.set(id, { ...doc, id });
      saveGrade(id, doc);
      deskWork("manager", "Mission Control 등록 완료 메일 쓰는 중", 6000);
      let status = "failed",
        err = "";
      try {
        status = await museMail({ to: CENTER.museTo, subject, body });
      } catch (e) {
        err = String(e?.message || e?.code || e).slice(0, 200);
      }
      Object.assign(store.grades.get(id), { status, err });
      saveGrade(id, { ...doc, status, err });
      const names = list.map((r) => `${SUBJECT_OF[r.agent] || CREW[r.agent].subj} ${r.week}주차`).join(", ");
      postMessage({
        agent: "manager",
        role: "agent",
        text:
          status === "sent"
            ? `[Mission Control 등록 완료] ${names} 분석을 모두 올리고, 크요롱에게 "${subject}" 메일 한 통을 보냈어요.`
            : status === "draft"
              ? `[Mission Control 등록 완료] "${subject}" 메일을 Gmail 임시보관함에 초안으로 만들었어요. Gmail에서 보내기만 눌러 주세요.`
              : `[Mission Control 등록 완료] "${subject}" 메일을 보내지 못했어요 (${err}). 1시간 뒤 다시 보낼게요.`,
      });
      const kyoText = `🦖 [크요롱 알림] 우기야! ${gp} ${n}과목 성적 분석을 Mission Control에 모두 올렸어. Mission Control에서 확인해 봐!`;
      postMessage({ agent: "manager", role: "agent", kyo: true, text: kyoText });
      setTimeout(() => {
        try {
          scene.kyoIn(`${n}과목 성적 분석, Mission Control에 다 올렸어!`);
          setTimeout(() => {
            try {
              scene.kyoOut("확인해 봐!");
            } catch {}
          }, 7000);
        } catch {}
      }, 7200);
      try {
        if (window.Notification && Notification.permission === "granted")
          new Notification("크요롱 · 성적 분석 등록 완료", { body: `${gp} ${n}과목을 Mission Control에 올렸어요` });
      } catch {}
    } finally {
      missionControlDone.delete(id);
    }
  }
}
