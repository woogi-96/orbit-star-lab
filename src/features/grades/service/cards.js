import { CREW, SUBJECT_OF } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { QZ_DAY_MAX, isNote, isSide, lecOf, quizList } from "../../quizzes/service/quizzes.js";
import { postMessage } from "../../talk/service/talk.js";
import { saveGrade } from "../repository.js";
import { dayChain, dayKey } from "./daily-mail.js";
import { periodKey, quizPeriod, roundName } from "./periods.js";

const qConcept = (q, r) =>
  String(r?.concept || String(q.point || "").split(",")[0] || q.answer || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);

export function scoreCard(q) {
  const A = CREW[q.agent],
    rs = q.results || [];
  const right = [...new Set(q.questions.map((x, i) => (rs[i]?.ok ? qConcept(x, rs[i]) : "")).filter(Boolean))];
  const wrong = q.questions
    .map((x, i) =>
      rs[i]?.ok
        ? null
        : {
            q: String(x.q || "")
              .replace(/\s+/g, " ")
              .slice(0, 160),
            concept: qConcept(x, rs[i]),
          },
    )
    .filter(Boolean);
  return {
    period: quizPeriod(q),
    week: isSide(q) ? "" : String(q.week),
    subject: SUBJECT_OF[q.agent] || A.subj,
    crew: A.name,
    round: roundName(q),
    score: q.score,
    total: q.questions.length,
    right,
    wrong,
    at: q.gradedAt,
  };
}

// 우기 지시(2026-12-21 최종): 성적표는 회차별이 아니라 한 주차 1~3회차를 합친 것 하나. 일요일 복습은 넣지 않는다.
export function weekCard(a, day, week) {
  const ch = dayChain(a, day, week);
  if (!ch.every(Boolean)) return null;
  const A = CREW[a],
    conc = new Map(),
    wrong = [];
  ch.forEach((q) =>
    q.questions.forEach((x, i) => {
      const r = q.results?.[i],
        c = qConcept(x, r);
      if (c) {
        const o = conc.get(c) || { ok: 0, ng: 0 };
        if (r?.ok) o.ok++;
        else o.ng++;
        conc.set(c, o);
      }
      if (!r?.ok)
        wrong.push({
          q: String(x.q || "")
            .replace(/\s+/g, " ")
            .slice(0, 160),
          concept: c,
        });
    }),
  );
  const score = ch.reduce((t, q) => t + (q.score || 0), 0),
    total = ch.reduce((t, q) => t + (q.questions?.length ?? 10), 0);
  return {
    period: periodKey(`${day}T12:00:00`),
    day,
    week: String(week),
    title: ch[0]?.title || lecOf(ch[0])?.title || "",
    subject: SUBJECT_OF[a] || A.subj,
    crew: A.name,
    score,
    total,
    ...(ch.some(isNote) ? { noteRound: true } : {}),
    right: [...conc].filter(([, o]) => !o.ng).map(([c]) => c),
    wrong,
  };
}
export const weekCardText = (c) => `- 교안 주차: ${c.week}주차${c.title ? ` 「${c.title}」` : ""} · 푼 날짜: ${c.day}
- 과목: ${c.subject} · 담당 Crew: ${c.crew}
- 3회차 합산 점수: ${c.score}/${c.total} (${c.total ? Math.round((100 * c.score) / c.total) : 0}%)${c.noteRound ? " · 1회차 개념 빈칸과 2회차 객관식 점수예요. 3회차는 문제 없이 오늘 내용을 정리하는 시간이라 점수가 없어요." : ""}
- 맞힌 개념: ${c.right.join(", ") || "없음"}
- 틀린 문제와 개념:
${c.wrong.length ? c.wrong.map((w, i) => `  ${i + 1}. ${w.q} → 개념: ${w.concept || "-"}`).join("\n") : "  (없음)"}`;

// 1) 한 주차 3회차가 끝나면 Crew가 합산 성적표를 Nova에게 보내고, 2) Nova가 바로 크요롱에게 분석을 부탁한다.
export function sendWeekCard(a, day, week) {
  const dk = dayKey(a, day, week),
    cid = `card-${dk}`;
  if (store.grades.has(cid)) return store.grades.get(cid);
  const c = weekCard(a, day, week);
  if (!c) return null;
  const doc = { type: "card", agent: a, ...c, at: nowIso() };
  store.grades.set(cid, { ...doc, id: cid });
  saveGrade(cid, doc);
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[성적표] ${CREW[a].name} → Nova (${week}주차 1~${QZ_DAY_MAX}회차 합산)\n${weekCardText(c)}`,
  });
  scene.say(a, `Nova에게 ${week}주차 성적표 보고`, null);
  return doc;
}

// v119(우기 최종 지시): 주차(월~일)별 대시보드. 과목 카드 = 주차별 분석 보고서(3회차 합산). 회차별 점수·일요일 복습은 보여 주지 않는다.
export function weekBlocks(key, a) {
  const wk = quizList(a).filter((q) => !isSide(q) && q.status === "graded" && quizPeriod(q) === key);
  const pairs = [...new Map(wk.map((q) => [`${q.date}|${q.week}`, [q.date, String(q.week)]])).values()];
  return pairs
    .map(([day, week]) => {
      const ch = dayChain(a, day, week),
        dk = dayKey(a, day, week);
      return {
        day,
        week,
        title: ch.find(Boolean)?.title || "",
        done: ch.filter(Boolean).length,
        card: ch.every(Boolean) ? store.grades.get(`card-${dk}`) || weekCard(a, day, week) : null,
        ga: store.grades.get(`ga-${dk}`) || null,
        req: store.grades.get(`req-${dk}`) || null,
        chain: ch,
      };
    })
    .sort((x, y) => String(y.day).localeCompare(String(x.day)) || Number(y.week) - Number(x.week));
}

// v119(2026-12-21 우기 지시): 매일 성적 대시보드. 날짜를 고르면 그날 과목별로 푼 교안 주차(1~3회차 합산) 보고서가 보인다.
export const dayBlocks = (day, a) => weekBlocks(periodKey(`${day}T12:00:00`), a).filter((b) => b.day === day);
export const fmtDay = (d) => {
  const x = new Date(`${d}T12:00:00`);
  return `${x.getMonth() + 1}/${x.getDate()}(${"일월화수목금토"[x.getDay()]})`;
};
