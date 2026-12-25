import { ymd } from "../../../core/time.js";
import { isExam, isReview, quizList } from "../../quizzes/service/quizzes.js";

export const GA_RES_RE = /성적\s*분석\s*결과/;
export const mondayOf = (d) => {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
export const periodKey = (d) => ymd(mondayOf(d));
export const periodSun = (key) => {
  const x = new Date(key + "T12:00:00");
  x.setDate(x.getDate() + 6);
  return x;
};
export const periodLabel = (key) => `${key}~${ymd(periodSun(key)).slice(5)}`;
export const periodShort = (key) => {
  const m = new Date(key + "T12:00:00"),
    e = periodSun(key);
  return `${m.getMonth() + 1}/${m.getDate()}(월)~${e.getMonth() + 1}/${e.getDate()}(일)`;
};
const isSunExam = (q) => isExam(q) && q.examType === "week";

export function quizPeriod(q) {
  if (isSunExam(q) && q.period) return periodKey(String(q.period).slice(0, 10) + "T12:00:00");
  return periodKey(q.gradedAt || `${q.date}T12:00:00`);
}
export const periodQuizzes = (key, a) =>
  quizList(a)
    .filter((q) => q.status === "graded" && !(isExam(q) && q.examType === "month") && quizPeriod(q) === key)
    .sort((x, y) => String(x.gradedAt || "").localeCompare(String(y.gradedAt || "")));
export const roundName = (q) =>
  isExam(q) ? (isSunExam(q) ? "일요일 복습" : q.title) : isReview(q) ? "전날 오답 복습" : `${q.round}회차`;

// 2026-12-21: 자동 분석 요청은 매일(과목별 1~3회차 완료 시)로 바뀌었다. 주간 요청은 Mission Control 버튼으로만 보낸다.
// 3) "[Muse] 성적 분석 결과: (주차/기간)" 메일을 과목별로 나눠 대시보드에 등록한다(지어내지 않는다).
export function periodFromText(t) {
  const s = String(t || "");
  let x = s.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (x) return periodKey(new Date(+x[1], +x[2] - 1, +x[3], 12));
  x = s.match(/(\d{1,2})\s*[/.월]\s*(\d{1,2})/);
  if (x) {
    const t0 = new Date(),
      dt = new Date(t0.getFullYear(), +x[1] - 1, +x[2], 12);
    if (dt - t0 > 60 * 864e5) dt.setFullYear(dt.getFullYear() - 1);
    return periodKey(dt);
  }
  return null;
}
