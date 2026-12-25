import { CREW, SUBJECT_OF } from "../../../core/crew.js";
import { notify, store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { QZ_AGENTS, QZ_DAY_MAX, isSide, openReview } from "../../quizzes/service/quizzes.js";
import { dayBlocks, fmtDay } from "../service/cards.js";
import { missionControl } from "../service/mission-control.js";
import { roundReports } from "../service/round-report.js";
import { WeekReport } from "./WeekReport.jsx";
import "./grades.css";

/** MISSION CONTROL: 매일 성적 대시보드 */
export function MissionControl() {
  return (
    <Dialog
      id="mcPanel"
      label="Orbit Mission Control 퀴즈 결과판"
      title="MISSION "
      accent="CONTROL"
      sub="매일 성적 대시보드 · 과목별 교안 주차 1~3회차 → Crew 성적표 → Nova → 크요롱 분석 → 날짜별로 올라와요"
      actions={
        <Button id="mcToReview" onClick={() => openReview()}>
          Review DB 열기
        </Button>
      }
    >
      <div className="pl-list" id="mcList">
        {isDialogOpen("mcPanel") && <DayDashboard />}
      </div>
    </Dialog>
  );
}

/** 퀴즈를 채점한 날들. 오늘은 늘 들어간다. */
function gradedDays(today) {
  const days = [...store.quizzes.values()]
    .filter((q) => q.status === "graded" && !isSide(q) && QZ_AGENTS.includes(q.agent) && q.date)
    .map((q) => q.date);
  const sorted = [...new Set(days)].sort();
  return sorted.includes(today) ? sorted : [...sorted, today];
}

function DayDashboard() {
  const today = ymd(new Date());
  const days = gradedDays(today);
  if (!days.includes(missionControl.day)) {
    const hasToday = QZ_AGENTS.some((a) => dayBlocks(today, a).length);
    missionControl.day = hasToday ? today : days.filter((d) => d !== today).at(-1) || today;
  }
  const { day } = missionControl;
  const subjects = QZ_AGENTS.map((agent) => ({ agent, blocks: dayBlocks(day, agent) }));
  const finished = subjects.flatMap((s) => s.blocks.filter((b) => b.card));
  return (
    <div className="gd">
      <DayNav days={days} day={day} today={today} />
      <div className="gd-req">
        <span>
          <b>
            {finished.length
              ? `${fmtDay(day)} 성적표 ${finished.length}건 · 분석 도착 ${finished.filter((b) => b.ga).length}건`
              : `${fmtDay(day)}에 1~3회차를 다 푼 과목이 아직 없어요`}
          </b>{" "}
          · 3과목이 모두 1~3회차를 끝내면(늦어도 21시) Nova가 메일 한 통에 과목별로 따로 담아 크요롱에게 분석을 부탁해요
        </span>
      </div>
      <div className="gd-sum">
        {subjects.map((s) => (
          <SubjectSummary key={s.agent} {...s} />
        ))}
      </div>
      <div className="gd-cards">
        {subjects.map((s) => (
          <SubjectCard key={s.agent} {...s} />
        ))}
      </div>
    </div>
  );
}

function DayNav({ days, day, today }) {
  const at = days.indexOf(day);
  const go = (to) => {
    missionControl.day = to;
    notify();
  };
  return (
    <div className="gd-nav">
      <Button disabled={at <= 0} onClick={() => go(days[at - 1])}>
        ◀ 이전 날
      </Button>
      <span className="gd-per">{fmtDay(day)}</span>
      {day === today && <span className="gd-now">오늘</span>}
      <span className="sp" />
      <Button disabled={at >= days.length - 1} onClick={() => go(days[at + 1])}>
        다음 날 ▶
      </Button>
      {day !== today && <Button onClick={() => go(today)}>오늘로</Button>}
    </div>
  );
}

/** 과목 하나를 한눈에: 정답률과 가장 먼저 할 일 */
function SubjectSummary({ agent, blocks }) {
  const crew = CREW[agent];
  const done = blocks.filter((b) => b.card);
  const total = done.reduce((n, b) => n + b.card.total, 0);
  const score = done.reduce((n, b) => n + b.card.score, 0);
  const weeks = done.length ? ` · 교안 ${done.map((b) => b.week).join("·")}주차` : "";
  return (
    <div className="gd-sum-c" style={tone(crew.tone)}>
      <span className="nm">
        {SUBJECT_OF[agent] || crew.subj} · {crew.name}
        {weeks}
      </span>
      <div className="acc">
        {total ? `${Math.round((100 * score) / total)}%` : "-"}
        <small>{total ? `${score}/${total} · 3회차 합산` : "3회차 합산 정답률"}</small>
      </div>
      <FirstTodo blocks={blocks} done={done} />
    </div>
  );
}

function FirstTodo({ blocks, done }) {
  if (!done.length)
    return <div className="top wait">{blocks.length ? `${blocks[0].done}/${QZ_DAY_MAX}회차 진행 중` : "이날 푼 퀴즈 없음"}</div>;
  if (!done.some((b) => b.ga)) return <div className="top wait">⏳ 분석 대기 중</div>;
  const todo = done.flatMap((b) => (b.ga ? b.ga.redo.filter((_, i) => !b.ga.checks?.[i]) : []));
  return todo.length ? <div className="top">🔥 1순위: {todo[0]}</div> : <div className="top ok">✓ 다시 할 것 모두 완료</div>;
}

function SubjectCard({ agent, blocks }) {
  const crew = CREW[agent];
  const waiting = blocks.some((b) => b.card && !b.ga);
  const complete = blocks.length > 0 && blocks.every((b) => b.card);
  const badge = !blocks.length ? "이날 기록 없음" : waiting ? "⏳ 분석 대기 중" : complete ? "✓ 분석 완료" : "진행 중";
  const analyst = blocks.find((b) => b.ga)?.ga.crew || crew.name;
  const [first, ...older] = blocks;
  return (
    <div className="gd-card" style={tone(crew.tone)}>
      <h3>
        {SUBJECT_OF[agent] || crew.subj}
        <small>담당 {analyst}</small>
        <span className={`gd-badge ${complete && !waiting ? "done" : "wait"}`}>{badge}</span>
      </h3>
      {first ? <WeekReport block={first} /> : <p className="gd-wait">이날 푼 퀴즈가 없어요.</p>}
      {older.map((b) => (
        <details key={b.week} className="rp-old">
          <summary>
            교안 {b.week}주차 · {b.card ? `${b.card.score}/${b.card.total}` : `${b.done}/${QZ_DAY_MAX}회차 진행 중`} ·{" "}
            {b.ga ? "분석 완료" : "분석 대기 중"}
          </summary>
          <WeekReport block={b} />
        </details>
      ))}
      {roundReports.busy.has(agent) && (
        <p className="mc-rep-wait">
          📑 {crew.name}가 {QZ_DAY_MAX}회차 분석 보고서를 쓰는 중이에요…
        </p>
      )}
    </div>
  );
}
