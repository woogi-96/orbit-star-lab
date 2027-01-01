import { CREW, SUBJECT_OF } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty } from "../../../design-system/components/Labels.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { runtime } from "../../../platform/runtime.js";
import { openMC } from "../../grades/service/mission-control.js";
import { doneCount, openWeek, practiceWeeks, quizCrew } from "../../practice/service/practice.js";
import { makeQuiz } from "../service/make.js";
import {
  QZ_DAY_MAX,
  codeRounds,
  isCodeQuiz,
  isExam,
  isNote,
  isReview,
  isSide,
  nextLecture,
  quizList,
  quizState,
  restDay,
  reviewId,
  scoreText,
  showQuiz,
  todayQuiz,
  weekDone,
} from "../service/quizzes.js";
import { QuizActions } from "./QuizActions.jsx";
import { QuizSheet } from "./QuizSheet.jsx";
import "./quizzes.css";

/** REVIEW DB: Crew가 낸 퀴즈를 과목·주차별로 모아 두고 푸는 곳 */
export function ReviewDb() {
  const quiz = quizState.open && store.quizzes.get(quizState.open);
  const open = isDialogOpen("reviewPanel");
  const agent = quizState.subj;
  return (
    <Dialog
      id="reviewPanel"
      label="Review DB 퀴즈 보관소"
      title="REVIEW "
      accent="DB"
      sub="Orbit·Quanty: 1회차 개념 정리 빈칸 → 2회차 객관식(쉬움→중간→어려움) → 3회차 오늘 배운 내용 정리"
      actions={
        <Button id="rvToMC" onClick={openMC}>
          결과판
        </Button>
      }
    >
      <div className="pl-tools">
        <div className="chips" id="rvFilters">
          {quizCrew().map((a) => (
            <Button key={a} kind="chip" aria-pressed={agent === a} onClick={() => showQuiz(null, a)}>
              {CREW[a].name} · {SUBJECT_OF[a]} {quizList(a).length}
            </Button>
          ))}
        </div>
        <div className="rv-today" id="rvToday">
          {open && !quiz && (agent === "python" ? <CodeQuizLine /> : <TodayLine agent={agent} />)}
        </div>
      </div>
      <div className="pl-list" id="rvList">
        {open && (quiz ? <QuizSheet key={quiz.id} quiz={quiz} /> : <QuizShelf agent={agent} />)}
      </div>
      <div className="lec-send" id="rvBar">
        {quizState.err && <span className="ev-warn">{quizState.err}</span>}
        {open && quiz && <QuizActions quiz={quiz} />}
      </div>
      <Disclaimer>
        출근 시간(10:00–19:00)에 사이트가 열려 있으면 Orbit·Quanty가 하루에 1주차씩 교안 순서대로 퀴즈를 내요. 한 주차는 그날
        3회차까지 풀어야 다음 날 다음 주차로 넘어가고, 못 끝내면 다음 날도 같은 주차를 1회차부터 다시 내요. 전날 풀지 않은 퀴즈는
        쌓이지 않고 지워져서 오늘 퀴즈만 보여요. 퀴즈를 하나도 풀지 않은 날은 18:00에 각 Crew가 Nova에게 "보고드릴 게 없다"고
        보고해요. Nova에게 제출하면 Nova가 담당 Crew에게 전달하고, Crew가 채점과 오답 분석을 한 뒤 다음 회차를 준비해요. 3회차는
        문제 없이 정리하는 시간이에요. 정리글을 내면 Crew가 코멘트를 달고, 승인을 누르면 그날 퀴즈가 끝나요. 그래서 점수는
        1·2회차(20문제)로 매겨요. Pyro는 캡슐에서 노트북 확인 결과를 승인하면 그 주차 코드 복습 퀴즈(1회차 빈칸 → 2회차 직접 쓰기
        → 3회차 코드 설명)를, 일요일에는 그 주에 연습한 실습파일로 코드 퀴즈를 내요. 출제·채점마다 Claude 사용량이 들어요.
      </Disclaimer>
    </Dialog>
  );
}

function CodeQuizLine() {
  const week = openWeek();
  return (
    <span>
      {quizState.busy.has("code:python")
        ? "Pyro가 코드 퀴즈를 만들고 있어요…"
        : "캡슐에서 노트북 확인 결과를 승인하면 그 주차 코드 복습 퀴즈를 올려요."}{" "}
      지금까지 연습 {doneCount()}/{practiceWeeks().length}
      {week ? ` · 오늘의 연습: ${week.label} 「${week.title}」 (Pyro 채팅에서 받기)` : ""}
    </span>
  );
}

/** 오늘 어떤 퀴즈가 나왔는지 */
function TodayLine({ agent: a }) {
  const { name } = CREW[a];
  const today = todayQuiz(a);
  const next = nextLecture(a);
  const making = quizState.busy.has(a);
  const review = store.quizzes.get(reviewId(a, ymd(new Date())));
  const reviewWaits = review && review.status !== "graded";
  const line = making
    ? `${name}가 퀴즈를 만들고 있어요…`
    : today
      ? `오늘의 퀴즈: ${today.week}주차 「${today.title}」 · ${QZ_DAY_MAX}회차까지 풀어야 다음 주차로`
      : next
        ? `다음 출제: ${next.week}주차 「${next.title}」 (출근 시간에 자동 출제)`
        : "교안 끝까지 출제했어요.";
  return (
    <>
      {reviewWaits && <span>① 오늘 첫 퀴즈: 전날 오답 복습을 먼저 풀어 주세요 → </span>}
      <span>{line}</span>
      {restDay() && !today && (
        <span>
          {" "}
          · 일요일은 새 주차 없이 전날 오답 복습과 일요일 복습(이번 주 성적표 기반)만 풀어요. 다음 주차는 월요일에 나와요.
        </span>
      )}
      {!today && next && !restDay() && !making && !reviewWaits && (
        <Button kind="rv-round" disabled={!runtime.sample} onClick={() => makeQuiz(a, next, 1, null)}>
          지금 출제
        </Button>
      )}
    </>
  );
}

/** 계획에 적힌 주차 순서 */
const weekNo = (q) => practiceWeeks().findIndex((w) => w.lib === q.lib);
const byDate = (a, b) => String(b.date).localeCompare(String(a.date));

/** 과목 하나의 퀴즈 목록: 복습, 일요일 복습, 주차별 */
function QuizShelf({ agent }) {
  const quizzes = quizList(agent);
  const reviews = quizzes.filter(isReview).sort(byDate);
  const practiced = quizzes.filter((q) => q.lib && q.round === 1).sort((a, b) => weekNo(a) - weekNo(b) || byDate(b, a));
  const exams = quizzes.filter((q) => isExam(q) && !q.lib).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const weeks = groupByWeek(quizzes.filter((q) => !isSide(q)));
  const roundState = (q) => {
    if (q.status === "graded") return isNote(q) ? `${scoreText(q)} ✓` : score(q);
    return isNote(q) ? (q.check ? "코멘트 확인 · 승인" : "설명하기") : `${q.questions.length}문제 풀기`;
  };
  const score = (q) => `${q.score}/${q.questions.length}${q.mastered ? " ✓" : ""}`;
  return (
    <>
      {reviews.length > 0 && (
        <ShelfCard color="#ffb547" badge="복습" title="전날 오답 복습 · 매일 첫 퀴즈">
          {reviews.slice(0, 14).map((q) => (
            <QuizChip key={q.id} quiz={q}>
              {shortDay(q.date)} · {q.status === "graded" ? score(q) : "풀기"}
            </QuizChip>
          ))}
        </ShelfCard>
      )}
      {practiced.map((first) => {
        const rounds = codeRounds(first.lib);
        return (
          <ShelfCard
            key={first.id}
            color={CREW.python.tone}
            badge={first.title}
            title={first.period}
            done={first.rounds ? rounds.some((q) => q.round === 3 && q.status === "graded") : first.status === "graded"}
          >
            {rounds.map((q) => (
              <QuizChip key={q.id} quiz={q}>
                {first.rounds ? `${q.round}회차 · ` : ""}
                {roundState(q)}
              </QuizChip>
            ))}
          </ShelfCard>
        );
      })}
      {exams.length > 0 && (
        <ShelfCard
          color="#c39bff"
          badge="일요일"
          title={agent === "python" ? "일요일 코드 퀴즈 · 이번 주에 연습한 실습파일 코드" : "일요일 복습 · 이번 주 성적표 기반"}
        >
          {exams.slice(0, 12).map((q) => (
            <QuizChip key={q.id} quiz={q} title={isCodeQuiz(q) ? q.period : `${q.period} 오답`}>
              {q.title} · {q.status === "graded" ? score(q) : `${q.questions.length}문제 풀기`}
            </QuizChip>
          ))}
        </ShelfCard>
      )}
      {!weeks.length && !(agent === "python" && quizzes.length) && (
        <Empty>
          {quizState.loaded && agent === "python"
            ? "아직 코드 퀴즈가 없어요. 캡슐에서 노트북 확인 결과를 승인하면 그 주차 복습 퀴즈를 올려요."
            : quizState.loaded
              ? `아직 ${CREW[agent].name}가 낸 퀴즈가 없어요. 출근 시간에 1주차부터 자동으로 출제해요.`
              : "퀴즈를 불러오는 중이에요."}
        </Empty>
      )}
      {weeks.map(([week, list]) => (
        <WeekCard key={week} agent={agent} week={week} quizzes={list} />
      ))}
    </>
  );
}

function groupByWeek(quizzes) {
  const weeks = new Map();
  quizzes
    .sort((a, b) => Number(a.week) - Number(b.week) || String(a.date).localeCompare(String(b.date)) || a.round - b.round)
    .forEach((q) => weeks.set(String(q.week), [...(weeks.get(String(q.week)) || []), q]));
  return [...weeks];
}

function WeekCard({ agent, week, quizzes }) {
  const severalDays = new Set(quizzes.map((q) => q.date)).size > 1;
  const state = (q) => {
    if (q.status === "graded") return `${scoreText(q)}${q.mastered ? " ✓" : ""}`;
    if (!isNote(q)) return "풀기";
    return q.check ? "코멘트 확인 · 승인" : "정리하기";
  };
  return (
    <ShelfCard color={CREW[agent].tone} badge={`${week}주차`} title={quizzes[0].title || ""} done={weekDone(agent, week)}>
      {quizzes.map((q) => (
        <QuizChip key={q.id} quiz={q} title={`${q.date} 출제`}>
          {severalDays ? shortDay(q.date) + " " : ""}
          {q.round}회차 · {state(q)}
        </QuizChip>
      ))}
    </ShelfCard>
  );
}

const shortDay = (date) => date.slice(5).replace("-", "/");

const ShelfCard = ({ color, badge, title, done, children }) => (
  <div className="rv-week" style={tone(color)}>
    <h4>
      <b>{badge}</b>
      {title}
      {done && <span className="rv-done">완료</span>}
    </h4>
    <div className="rv-rounds">{children}</div>
  </div>
);

const QuizChip = ({ quiz, ...rest }) => (
  <Button
    kind="rv-round"
    className={quiz.status === "graded" ? (quiz.mastered ? "ok" : "") : "open"}
    onClick={() => showQuiz(quiz.id)}
    {...rest}
  />
);
