import { CREW, CREW_LIST } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";
import { capsuleList, reviewOf } from "../../capsules/service/capsules.js";
import { academicText } from "../../contests/service/academic.js";
import { activeContests } from "../../contests/service/contests.js";
import { myEvents } from "../../contests/service/joins.js";
import { agentState } from "../../missions/service/missions.js";
import { noticeText } from "../../notices/service/board.js";
import { PAPER_STAGES, stageOf } from "../../papers/service/papers.js";
import { doneCount, nextWeek, openWeek, practiceWeeks } from "../../practice/service/practice.js";
import {
  QZ_AGENTS,
  QZ_DAY_MAX,
  isSide,
  nextLecture,
  qLabel,
  quizLecs,
  quizList,
  scoreText,
  weekDone,
} from "../../quizzes/service/quizzes.js";
import { clockText } from "../../shift/service/clock.js";
import { BREAKS, WORK_HOURS, leaveDays } from "../../shift/service/hours.js";
import { comingWorklogs, nextWorkday, todaysWorklogs, worklogWho } from "../../worklog/service/worklog.js";
import { studyRecord } from "./records.js";

// 우기 지시(2027-01-01): 회의에서 센터 운영을 물으면 노바가 다 알고 대답한다. 화면에 있는 것을 추려 노바에게만 건넨다.
// 저장된 기록을 모으기만 하므로 Claude를 따로 부르지 않는다.
const MANY = 12;
const WEEKDAY = "일월화수목금토";
const dayOf = (key) => `${key}(${WEEKDAY[new Date(`${key}T12:00:00`).getDay()]})`;

const resultOf = (quiz) => `${qLabel(quiz)}: ${quiz.status === "graded" ? scoreText(quiz) : "아직 안 풂"}`;

function quizNow(agent, today) {
  const todays = quizList(agent).filter((q) => q.date === today);
  const weeks = [...new Set(quizLecs(agent).map((e) => e.week))];
  const now = todays.find((q) => !isSide(q))?.week ?? nextLecture(agent)?.week;
  return {
    과목: CREW[agent].subj,
    담당: CREW[agent].name,
    지금_주차: now ? `${now}주차` : "모두 끝냄",
    오늘_나온_퀴즈: todays.length ? todays.map(resultOf) : "없음",
    끝낸_주차: weeks.filter((week) => weekDone(agent, week)).join(", ") || "없음",
    남은_주차: weeks.filter((week) => !weekDone(agent, week)).join(", ") || "없음",
  };
}

function practiceNow() {
  const weeks = practiceWeeks();
  if (!weeks.length) return {};
  const name = (week) => (week ? `${week.label} ${week.title}` : "없음");
  return {
    파이썬_연습: {
      지금_하는_주차: name(openWeek()),
      다음_주차: name(nextWeek()),
      끝낸_주차_수: `${doneCount()}/${weeks.length}`,
    },
  };
}

const crewNow = () =>
  Object.fromEntries(
    CREW_LIST.map((a) => {
      const { state, task } = agentState(a.id);
      return [
        `${a.name}(${a.subj})`,
        state === "running" || state === "queued" ? `일하는 중: ${task.task.slice(0, 80)}` : "대기",
      ];
    }),
  );

const worklogNow = (l) => ({
  날짜: dayOf(l.date),
  담당: worklogWho(l).join(", "),
  할_일: Object.values(l.rows || {})
    .join(" / ")
    .slice(0, 300),
  상태: l.status === "sent" ? "전달함" : "전달 예정",
});

/** 노바가 회의에서 볼 센터의 지금 모습. 저장소를 아직 읽지 못했으면 null */
export function centerRecord(m) {
  if (!store.loaded) return null;
  const today = ymd(new Date());
  const pending = capsuleList().filter((c) => reviewOf(c) === "pending");
  const papers = [...store.papers.values()].filter((p) => p.kind !== "memo");
  const worklogs = new Map([...todaysWorklogs(), ...comingWorklogs()].map((l) => [l.id, l]));
  const study = studyRecord(m);
  return {
    오늘: dayOf(today),
    지금: clockText().join("").trim(),
    근무: `${WORK_HOURS.label}, ${BREAKS.map((b) => `${b.name} ${b.label}`).join(", ")}`,
    특별휴일:
      leaveDays()
        .filter((k) => k >= today)
        .map(dayOf)
        .join(", ") || "없음",
    다음_출근일: dayOf(nextWorkday()),
    퀴즈_쉬는_날:
      (store.profile.noQuizDays || [])
        .filter((k) => k >= today)
        .map(dayOf)
        .join(", ") || "없음",
    퀴즈_규칙: `과목마다 하루에 한 주차를 ${QZ_DAY_MAX}회차까지 푼다. 다 못 풀면 다음 출근일에 같은 주차를 다시 낸다. 일요일은 새 주차 없이 복습 퀴즈만 내고, 특별휴일에는 퀴즈가 없다.`,
    퀴즈: QZ_AGENTS.map((agent) => quizNow(agent, today)),
    ...practiceNow(),
    공지_게시판: noticeText() || "공지 없음",
    업무일지: [...worklogs.values()].slice(0, MANY).map(worklogNow),
    크루: crewNow(),
    결재를_기다리는_캡슐: pending.slice(0, MANY).map((c) => c.title),
    학사일정: academicText(60).slice(0, 1500),
    참가하는_대회_일정: myEvents()
      .filter((e) => e.date >= today)
      .slice(0, MANY)
      .map((e) => `${dayOf(e.date)} ${e.text}`),
    찾아_둔_대회: activeContests()
      .slice(0, MANY)
      .map((c) => `${c.name} (마감 ${c.end})`),
    논문_서재: papers.slice(0, MANY).map((p) => `${p.title} (${PAPER_STAGES[stageOf(p)]})`),
    ...(study ? { 학습_기록: study } : {}),
  };
}
