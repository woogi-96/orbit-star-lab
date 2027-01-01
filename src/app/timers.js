import { actDocTick } from "../features/activities/service/activities.js";
import { clearLastMonthCapsules } from "../features/capsules/service/approval.js";
import { announceNewAcademic } from "../features/contests/service/academic.js";
import { announceNewContests, checkDeadlines, purgeEnded } from "../features/contests/service/deadlines.js";
import { checkResults } from "../features/contests/service/joins.js";
import { sqlLabNote } from "../features/crew/service/nova-notices.js";
import { gradeDailyTick } from "../features/grades/service/daily-mail.js";
import { reportTick } from "../features/grades/service/report-card.js";
import { roundReportTick } from "../features/grades/service/round-report.js";
import { replyTick } from "../features/kyorong/service/chat.js";
import { claudeTick } from "../features/kyorong/service/claude-code.js";
import { claudeFilesTick } from "../features/kyorong/service/claude-files.js";
import { kyoLate, kyoTick } from "../features/kyorong/service/files.js";
import { inboxTick, museTrashTick, novaTidyTick } from "../features/kyorong/service/inbox.js";
import { museJudge } from "../features/kyorong/service/news.js";
import { sosTick } from "../features/kyorong/service/sos.js";
import { judgeTick } from "../features/learning/service/learning.js";
import { meetingTick } from "../features/meeting/service/talk.js";
import { crewReqTick } from "../features/missions/service/crew-requests.js";
import { startWaitingTasks } from "../features/missions/service/queue.js";
import { beatTick, cutTick } from "../features/missions/service/resume.js";
import { deckTick } from "../features/papers/service/deck.js";
import { nudgeTick } from "../features/papers/service/nudge.js";
import { codeQuizTick, weekQuizTick } from "../features/practice/service/code-quiz.js";
import { practiceTick } from "../features/practice/service/practice.js";
import { dailyQuizTick, dropStaleQuizzes } from "../features/quizzes/service/make.js";
import { examTick } from "../features/quizzes/service/review.js";
import { clearLastMonthNotices } from "../features/notices/service/board.js";
import { leaveCancelNotice } from "../features/shift/service/clock.js";
import { endMailTick, shiftTick } from "../features/shift/service/shift-mail.js";
import { clearDoneWorklogs, worklogTick } from "../features/worklog/service/worklog.js";
import { syncWake } from "../platform/wake-lock.js";

// 페이지가 열려 있는 동안 스스로 돌아가는 일 전부. 무엇이 얼마나 자주 도는지 여기서 한눈에 본다.
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const JOBS = [
  // 시계와 화면
  [syncWake, 3 * SECOND],
  [leaveCancelNotice, 5 * SECOND],

  // 회의실(열어 둔 동안에만 우체통 서버를 확인한다)
  [meetingTick, SECOND],

  // 업무
  [startWaitingTasks, 5 * SECOND],
  [crewReqTick, 4 * SECOND],
  [worklogTick, 5 * SECOND],
  [clearDoneWorklogs, MINUTE],
  [beatTick, MINUTE],
  [cutTick, 20 * SECOND],

  // 새 실습 SQL 알림과 결재 기준 학습
  [sqlLabNote, 20 * SECOND],
  [judgeTick, 15 * SECOND],

  // 공지와 캡슐의 달마다 정리
  [clearLastMonthNotices, 10 * MINUTE],
  [clearLastMonthCapsules, 10 * MINUTE],

  // 대회와 학사일정
  [checkDeadlines, MINUTE],
  [checkResults, MINUTE],
  [announceNewContests, MINUTE],
  [announceNewAcademic, MINUTE],
  [purgeEnded, 10 * MINUTE],
  [actDocTick, 10 * MINUTE],

  // 논문
  [deckTick, MINUTE],
  [nudgeTick, MINUTE],

  // 파이썬 연습과 일요일 코드 퀴즈
  [practiceTick, MINUTE],
  [weekQuizTick, MINUTE],
  [codeQuizTick, MINUTE],

  // 퀴즈와 성적
  [dailyQuizTick, MINUTE],
  [dropStaleQuizzes, MINUTE],
  [reportTick, MINUTE],
  [examTick, MINUTE],
  [roundReportTick, MINUTE],
  [gradeDailyTick, 2 * MINUTE],

  // 크요롱과 메일
  [shiftTick, 10 * SECOND],
  [endMailTick, 30 * SECOND],
  [kyoTick, 15 * SECOND],
  [replyTick, 15 * SECOND],
  [sosTick, 30 * SECOND],
  [museJudge, MINUTE],
  [kyoLate, MINUTE],
  [claudeTick, MINUTE],
  [claudeFilesTick, MINUTE],
  [inboxTick, MINUTE],
  [museTrashTick, 5 * MINUTE],
  [novaTidyTick, 10 * MINUTE],
];

export const startTimers = () => JOBS.forEach(([job, every]) => setInterval(job, every));
