import { CREW } from "../../../core/crew.js";
import { ymd } from "../../../core/time.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { runtime } from "../../../platform/runtime.js";
import { openMC } from "../../grades/service/mission-control.js";
import { makeCodeRound } from "../../practice/service/code-quiz.js";
import { approveNote, finishNote, gradeQuiz } from "../service/grade.js";
import { makeQuiz } from "../service/make.js";
import {
  QZ_DAY_MAX,
  codeRoundGo,
  codeRoundWord,
  hasCodeRounds,
  isExam,
  isGrading,
  isNote,
  isReview,
  lecOf,
  nextCodeRound,
  nextRoundOf,
  quizState,
  roundGo,
  roundWord,
  showQuiz,
} from "../service/quizzes.js";

/** 퀴즈 아래 줄: 지금 할 일 안내와 버튼 */
export function QuizActions({ quiz }) {
  if (quiz.status !== "graded") return isNote(quiz) ? <NoteActions quiz={quiz} /> : <SubmitQuiz quiz={quiz} />;
  if (hasCodeRounds(quiz)) return <NextCodeRound quiz={quiz} />;
  if (isExam(quiz))
    return (
      <Hint>
        {quiz.mastered
          ? "복습 문제를 모두 맞혔어요!"
          : `${quiz.questions.length}문제 중 ${quiz.score}문제 정답. 틀린 문제의 해설을 다시 확인해 보세요.`}
      </Hint>
    );
  if (isReview(quiz))
    return (
      <SeeResults>
        {quiz.mastered
          ? "전날 오답을 모두 해결했어요. 다음 주차 퀴즈로 넘어가요."
          : "아직 틀린 문제는 내일 다시 복습해요. 다음 주차 퀴즈로 넘어가요."}
      </SeeResults>
    );
  if (quiz.round >= QZ_DAY_MAX)
    return (
      <SeeResults>
        {QZ_DAY_MAX}회차까지 {isNote(quiz) ? "마쳤어요" : "풀었어요"}. {quiz.week}주차 완료! 내일은 다음 주차로 넘어가요.
      </SeeResults>
    );
  return <NextRound quiz={quiz} />;
}

const Hint = ({ children }) => <span className="muted">{children}</span>;

const SeeResults = ({ children }) => (
  <>
    <Hint>{children}</Hint>
    <Button onClick={openMC}>결과판 보기</Button>
  </>
);

/** 3회차 정리: 제출하면 Crew가 코멘트를 달고, 우기가 승인하면 끝난다. */
function NoteActions({ quiz }) {
  const { name } = CREW[quiz.agent];
  const sending = isGrading(quiz);
  if (quiz.check)
    return (
      <>
        <Hint>
          {name}의 코멘트를 확인했으면 승인을 눌러 주세요. 승인하면{" "}
          {hasCodeRounds(quiz) ? `${quiz.title}이` : `${quiz.week}주차 퀴즈가`} 끝나요.
        </Hint>
        <Button kind="primary" disabled={sending} onClick={() => approveNote(quiz.id)}>
          승인
        </Button>
      </>
    );
  return (
    <>
      <Hint>
        {sending
          ? `Nova가 ${name}에게 전달했어요. ${name}가 제대로 이해했는지 확인하는 중…`
          : `점수는 없어요. ${hasCodeRounds(quiz) ? "코드 설명을" : "정리한 글을"} 내면 Nova가 ${name}에게 전달하고, ${name}가 확인해서 글 아래에 코멘트를 남겨요.`}
      </Hint>
      <Button disabled={sending} onClick={() => finishNote(quiz.id)}>
        {sending ? "확인 중…" : "Nova에게 제출"}
      </Button>
    </>
  );
}

function howToAnswer(quiz) {
  if (hasCodeRounds(quiz)) return quiz.round === 1 ? "빈칸을 모두 채우고" : "코드를 모두 써서";
  if (quiz.questions.some((q) => q.kind === "write")) return "빈칸을 채우고 코드를 써서";
  if (quiz.plan && quiz.round === 1) return "빈칸을 채워 개념 정리를 완성하고";
  if (quiz.plan && quiz.round === 2) return "답을 골라";
  if (quiz.type === "mixed") return "빈칸을 채우고 객관식 답을 골라";
  if (quiz.type === "blank") return "빈칸을 모두 채우고";
  return "10문제를 모두 적고";
}

function SubmitQuiz({ quiz }) {
  const { name } = CREW[quiz.agent];
  const grading = isGrading(quiz);
  return (
    <>
      <Hint>
        {grading
          ? `Nova가 ${name}에게 전달했어요. ${name}가 채점하고 오답을 분석하는 중…`
          : `${howToAnswer(quiz)} Nova에게 제출하면 ${name}가 채점해요.`}
      </Hint>
      <Button disabled={grading || !runtime.sample} onClick={() => gradeQuiz(quiz.id)}>
        {grading ? "채점 중…" : "Nova에게 제출"}
      </Button>
    </>
  );
}

/** 주차 코드 복습: 1회차 빈칸 → 2회차 직접 쓰기 → 3회차 설명 */
function NextCodeRound({ quiz }) {
  const round = quiz.round + 1;
  const next = nextCodeRound(quiz);
  const making = quizState.busy.has("code:python");
  if (isNote(quiz)) return <Hint>3회차까지 마쳤어요. {quiz.title} 완료!</Hint>;
  if (next)
    return (
      <>
        <Hint>
          {round}회차({codeRoundWord(round)})가 올라와 있어요. 3회차까지 마치면 끝나요.
        </Hint>
        <Button onClick={() => showQuiz(next.id)}>{codeRoundGo(round)}</Button>
      </>
    );
  return (
    <>
      <Hint>
        {making
          ? `Pyro가 ${round}회차(${codeRoundWord(round)})를 만들고 있어요…`
          : `${round}회차(${codeRoundWord(round)})를 만들 수 있어요.`}
      </Hint>
      <Button disabled={making || !runtime.sample} onClick={() => makeCodeRound(quiz)}>
        {round}회차 만들기
      </Button>
    </>
  );
}

function NextRound({ quiz }) {
  const a = quiz.agent;
  const round = quiz.round + 1;
  const next = nextRoundOf(quiz);
  const stopped = quiz.date !== ymd(new Date());
  const making = quizState.busy.has(a);
  const finish = `${QZ_DAY_MAX}회차까지 마쳐야 다음 주차로 넘어가요.`;
  const make = async () => {
    const id = await makeQuiz(a, lecOf(quiz), round, quiz);
    if (id) showQuiz(id);
  };
  if (next)
    return (
      <>
        <Hint>
          {round}회차가 올라와 있어요. {finish}
        </Hint>
        <Button onClick={() => showQuiz(next.id)}>{roundGo(round)}</Button>
      </>
    );
  if (stopped)
    return (
      <Hint>
        이 날은 {quiz.round}회차에서 멈췄어요. 오늘 {quiz.week}주차를 1회차부터 다시 풀어요.
      </Hint>
    );
  return (
    <>
      <Hint>
        {making
          ? `${CREW[a].name}가 ${round}회차(${roundWord(round)})를 만들고 있어요…`
          : `${round}회차(${roundWord(round)})를 만들 수 있어요. ${finish}`}
      </Hint>
      <Button disabled={making || !runtime.sample} onClick={make}>
        {round}회차 만들기
      </Button>
    </>
  );
}
