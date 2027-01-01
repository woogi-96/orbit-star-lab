import { CREW } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";
import { doneCount, practiceWeeks, quizCrew } from "../../practice/service/practice.js";
import {
  gradedList,
  isNote,
  isSide,
  mineText,
  qLabel,
  quizLecs,
  quizList,
  rightText,
  scoreText,
  weekDone,
} from "../../quizzes/service/quizzes.js";

// 우기 지시(2027-01-01): 노바는 학습 총괄 매니저라서, 회의에서도 크루들이 낸 퀴즈와 우기가 푼 결과를 보고 뮤즈와 클로드에게 알려 준다.
// 공부 이야기가 나온 회의에서만 노바에게 건넨다. 저장된 기록을 추리기만 하므로 Claude를 따로 부르지 않는다.
const STUDY =
  /퀴즈|문제|성적|점수|정답|오답|틀린|틀렸|풀었|푼\s*거|복습|회독|공부|학습|주차|교안|실습|시험|review\s*db|mission\s*control/i;
const RECENT = 6; // 과목마다 최근에 채점한 퀴즈 수
const WRONG = 30; // 과목마다 보여 줄 틀린 문제 수
const short = (text, max) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export const aboutStudy = (m) => [m.topic, ...m.lines.slice(-8).map((l) => l.text)].some((text) => STUDY.test(text));

const wrongOf = (quiz) =>
  isNote(quiz)
    ? []
    : quiz.questions.flatMap((q, i) =>
        quiz.results?.[i]?.ok
          ? []
          : [
              {
                퀴즈: qLabel(quiz),
                문제: short(q.q, 140),
                우기_답: short(mineText({ q, mine: String(quiz.answers?.[i] ?? "") }), 80),
                정답: short(rightText(q), 80),
              },
            ],
      );

function progressOf(agent) {
  if (agent === "python") return { 연습을_끝낸_주차: `${doneCount()}/${practiceWeeks().length}` };
  const weeks = [...new Set(quizLecs(agent).map((e) => e.week))];
  if (!weeks.length) return {};
  const left = weeks.filter((week) => !weekDone(agent, week));
  return { 퀴즈를_끝낸_주차: `${weeks.length - left.length}/${weeks.length}`, 남은_주차: left.join(", ") || "없음" };
}

function subjectRecord(agent) {
  const graded = gradedList(agent).slice(0, RECENT);
  const waiting = quizList(agent).filter((quiz) => quiz.status !== "graded");
  return {
    과목: CREW[agent].subj,
    담당: CREW[agent].name,
    ...progressOf(agent),
    최근_결과: graded.map((quiz) => ({
      날짜: ymd(new Date(quiz.gradedAt)),
      퀴즈: qLabel(quiz),
      결과: scoreText(quiz),
      ...(isSide(quiz) && !quiz.rounds ? { 참고: "복습 퀴즈" } : {}),
    })),
    아직_안_푼_퀴즈: waiting.map(qLabel),
    틀린_문제: graded.flatMap(wrongOf).slice(0, WRONG),
  };
}

/** 노바가 회의에서 볼 학습 기록. 공부 이야기가 아니거나 아직 기록이 없으면 null */
export function studyRecord(m) {
  if (!store.loaded || !aboutStudy(m)) return null;
  const list = quizCrew().map(subjectRecord);
  return list.some((x) => x.최근_결과.length || x.아직_안_푼_퀴즈.length) ? { 오늘: ymd(new Date()), 과목별: list } : null;
}
