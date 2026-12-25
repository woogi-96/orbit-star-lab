import { Fragment } from "react";
import { CREW } from "../../../core/crew.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { DraftField } from "../../../design-system/components/fields.jsx";
import { tone } from "../../../design-system/components/tone.js";
import {
  CODE_QUIZ,
  NUM4,
  draftAnswer,
  isExam,
  isGrading,
  isNote,
  isReview,
  isSide,
  levelName,
  roundWord,
  scoreText,
  showQuiz,
  writeAnswer,
} from "../service/quizzes.js";
import { NoteSheet } from "./NoteSheet.jsx";

const LEVEL_CLASS = { 쉬움: "e", 보통: "m", 어려움: "h" };

/** 퀴즈 한 장. 풀 때는 답을 적는 칸이, 채점한 뒤에는 정답과 설명이 보인다. */
export function QuizSheet({ quiz }) {
  const crew = CREW[quiz.agent];
  return (
    <>
      <div className="qz-head">
        <Button kind="rv-round" onClick={() => showQuiz(null)}>
          ← 목록
        </Button>
        <b>{quizTitle(quiz, crew)}</b>
        <span className="muted">{quiz.status === "graded" ? scoreText(quiz) : `${quiz.date} 출제`}</span>
      </div>
      {quiz.analysis && (
        <div className="qz-q ng">
          <span className="qz-mark">{crew.name}의 오답 분석</span>
          <div className="qz-fb">{quiz.analysis}</div>
        </div>
      )}
      {isNote(quiz) && <NoteSheet quiz={quiz} />}
      {quiz.questions.map((question, i) => (
        <Fragment key={i}>
          <SectionTitle quiz={quiz} index={i} />
          <Question quiz={quiz} question={question} index={i} />
        </Fragment>
      ))}
    </>
  );
}

function quizTitle(quiz, crew) {
  if (isExam(quiz)) return `${crew.name} · ${quiz.title} (${quiz.questions.length}문제)`;
  if (isReview(quiz)) return `${crew.name} · ${quiz.title} (오늘 첫 퀴즈)`;
  const kind = CODE_QUIZ(quiz.agent) || quiz.plan ? ` (${roundWord(quiz.agent, quiz.round)})` : "";
  return `${crew.name} · ${quiz.week}주차 「${quiz.title}」 · ${quiz.round}회차${kind}`;
}

/** 문제가 어느 묶음인지. 개념 정리는 소제목으로, 객관식은 난이도로 나눈다. */
function sectionOf(quiz, question) {
  if (!quiz.plan || isSide(quiz) || !question) return "";
  return question.kind === "choice" ? levelName(question, quiz) : question.sec || "";
}

function SectionTitle({ quiz, index }) {
  const question = quiz.questions[index];
  const section = sectionOf(quiz, question);
  const before = quiz.questions
    .slice(0, index)
    .map((q) => sectionOf(quiz, q))
    .filter(Boolean)
    .at(-1);
  if (!section || section === before) return null;
  return (
    <div className="qz-sec" style={tone(CREW[quiz.agent].tone)}>
      <h4>{section}</h4>
      {question.kind === "choice" ? (
        <span>{quiz.questions.filter((q) => q.level === question.level).length}문제</span>
      ) : (
        question.lead && <p>{question.lead}</p>
      )}
    </div>
  );
}

const KINDS = { choice: ChoiceQuestion, write: CodeQuestion, blank: BlankQuestion };

function Question({ quiz, question, index }) {
  const result = quiz.status === "graded" ? quiz.results?.[index] : null;
  const kind = question.kind || (quiz.type === "blank" ? "blank" : "");
  const Body = KINDS[kind] || EssayQuestion;
  const mark = result ? (result.ok ? " ok" : " ng") : "";
  return (
    <div className={`qz-q${mark}`} style={tone(CREW[quiz.agent].tone)}>
      <Body quiz={quiz} q={question} i={index} graded={quiz.status === "graded"} result={result} />
    </div>
  );
}

const Ask = ({ i, tag, tagClass, children }) => (
  <p>
    <b>Q{i + 1}</b>
    {tag && <span className={`qz-lv lv-${tagClass}`}>{tag}</span>}
    {children}
  </p>
);
const Mark = ({ result, note = "" }) => <span className="qz-mark">{result?.ok ? "정답" : `오답${note}`}</span>;
const Feedback = ({ text }) => (text ? <div className="qz-fb">{text}</div> : null);
const SetupCode = ({ q, blank }) => (q.code ? <pre className={`qz-code${blank ? " setup" : ""}`}>{q.code}</pre> : null);

/** 맞은 문제 설명: 새로 채점한 퀴즈는 Crew의 설명, 예전 객관식은 출제할 때 적어 둔 정답 이유 */
const WhyRight = ({ quiz, q, result }) =>
  result?.ok ? <Feedback text={(quiz.expl && result.feedback) || (q.kind === "choice" && q.point)} /> : null;

function ChoiceQuestion({ quiz, q, i, graded, result }) {
  const mine = String(graded ? (quiz.answers?.[i] ?? "") : draftAnswer(quiz, i));
  const optionClass = (k) => (!graded ? "" : k === q.ans ? " right" : String(k) === mine ? " wrong" : "");
  return (
    <>
      <Ask i={i} tag={`객관식 · ${levelName(q, quiz)}`} tagClass={LEVEL_CLASS[q.level] || "m"}>
        {q.q}
      </Ask>
      <SetupCode q={q} />
      <div className="qz-opts">
        {q.options.map((option, k) => (
          <label key={k} className={`qz-opt${optionClass(k)}`}>
            <input
              type="radio"
              name={`${quiz.id}-${i}`}
              value={k}
              defaultChecked={String(k) === mine}
              disabled={graded || isGrading(quiz)}
              onChange={() => writeAnswer(quiz, i, String(k))}
            />
            <span>
              {NUM4[k]} {option}
            </span>
          </label>
        ))}
      </div>
      {graded && (
        <>
          <Mark result={result} note={mine === "" ? " · 고르지 않음" : ""} />
          {!result?.ok && (
            <>
              <div className="qz-ans">
                정답: {NUM4[q.ans]} {q.answer}
                {q.point ? ` — ${q.point}` : ""}
              </div>
              <Feedback text={result?.feedback} />
            </>
          )}
          <WhyRight quiz={quiz} q={q} result={result} />
        </>
      )}
    </>
  );
}

function CodeQuestion({ quiz, q, i, graded, result }) {
  const oneLine = CODE_QUIZ(quiz.agent) && !isSide(quiz) && +quiz.round === 3;
  const indentOnTab = (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const box = e.currentTarget;
    box.setRangeText("    ", box.selectionStart, box.selectionEnd, "end");
    writeAnswer(quiz, i, box.value);
  };
  return (
    <>
      <Ask i={i} tag={oneLine ? "한 줄 직접 쓰기" : "코드 작성"} tagClass="b">
        {q.q}
      </Ask>
      <SetupCode q={q} />
      {graded ? (
        <>
          <pre className="qz-code mine">{quiz.answers?.[i] || "(입력 안 함)"}</pre>
          <Mark result={result} />
          <Feedback text={result?.feedback} />
          {!result?.ok && (
            <>
              <div className="qz-ans">모범 코드</div>
              <pre className="qz-code">{q.answer}</pre>
            </>
          )}
        </>
      ) : (
        <DraftField
          className="qz-write"
          spellCheck={false}
          placeholder="여기에 파이썬 코드를 입력하세요"
          aria-label={`${i + 1}번 코드 입력`}
          disabled={isGrading(quiz)}
          value={draftAnswer(quiz, i)}
          onDraft={(value) => writeAnswer(quiz, i, value)}
          onKeyDown={indentOnTab}
        />
      )}
    </>
  );
}

function blankLabel(quiz) {
  if (!CODE_QUIZ(quiz.agent)) return "빈칸 · 개념";
  if (isSide(quiz)) return "빈칸 · 코드 완성";
  return { 1: "빈칸 · 개념", 2: "빈칸 · 무엇을 구하나" }[quiz.round] || "빈칸 · 코드 완성";
}

function BlankQuestion({ quiz, q, i, graded, result }) {
  const [before, after = ""] = q.q.split("____");
  const nextOnEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const blanks = [...document.querySelectorAll("#rvList .qz-blank")];
    blanks[blanks.indexOf(e.currentTarget) + 1]?.focus();
  };
  return (
    <>
      <Ask i={i} tag={blankLabel(quiz)} tagClass="b">
        {before}
        {graded ? (
          <span className="qz-fill">{quiz.answers?.[i] || "(빈칸)"}</span>
        ) : (
          <DraftField
            as="input"
            type="text"
            className="qz-blank"
            placeholder="빈칸"
            aria-label={`${i + 1}번 빈칸`}
            disabled={isGrading(quiz)}
            value={draftAnswer(quiz, i)}
            onDraft={(value) => writeAnswer(quiz, i, value)}
            onKeyDown={nextOnEnter}
          />
        )}
        {after}
      </Ask>
      <SetupCode q={q} blank />
      {graded && (
        <>
          <Mark result={result} />
          {!result?.ok && (
            <>
              <div className="qz-ans">정답: {q.answer}</div>
              <Feedback text={result?.feedback} />
            </>
          )}
          <WhyRight quiz={quiz} q={q} result={result} />
        </>
      )}
    </>
  );
}

function EssayQuestion({ quiz, q, i, graded, result }) {
  return (
    <>
      <Ask i={i}>{q.q}</Ask>
      <SetupCode q={q} />
      {graded ? (
        <>
          <div className="qz-mine">{quiz.answers?.[i] || "(빈칸)"}</div>
          <Mark result={result} />
          <Feedback text={result?.feedback} />
          <div className="qz-ans">모범 답안: {q.answer}</div>
        </>
      ) : (
        <DraftField
          placeholder="주관식으로 답을 적어 주세요"
          aria-label={`${i + 1}번 답`}
          disabled={isGrading(quiz)}
          value={draftAnswer(quiz, i)}
          onDraft={(value) => writeAnswer(quiz, i, value)}
        />
      )}
    </>
  );
}
