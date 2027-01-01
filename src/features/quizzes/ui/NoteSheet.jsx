import { CREW } from "../../../core/crew.js";
import { DraftField } from "../../../design-system/components/fields.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { draftAnswer, isGrading, writeAnswer } from "../service/quizzes.js";

/** 코드 복습 3회차: 이번 주차 코드 → 틀린 것 → 내 말로 설명. 그 밖의 3회차 정리: 핵심 요약 → 핵심 개념 → 헷갈리는 짝 → 오늘 틀린 것 → 내 말로 정리 */
export function NoteSheet({ quiz }) {
  const note = quiz.note || {};
  const wrong = note.wrong || [];
  const codes = note.codes;
  return (
    <div className="nt" style={tone(CREW[quiz.agent].tone)}>
      {codes ? <Codes codes={codes} /> : <Lesson note={note} />}
      <Section title={`${codes ? "" : "오늘 "}틀린 것 다시 보기${wrong.length ? ` · ${wrong.length}개` : ""}`}>
        {!wrong.length && <p>{codes ? "1·2회차에서" : "오늘은"} 틀린 문제가 없어요.</p>}
        {wrong.map((x, i) => (
          <details key={i} className="nt-w">
            <summary>
              <b>{x.answer}</b>
              <span>
                {x.round}회차 · 내 답 {x.mine}
              </span>
            </summary>
            <p>{x.q}</p>
            {x.why && <p className="why">{x.why}</p>}
          </details>
        ))}
      </Section>
      <Section title={codes ? "내 말로 설명하기" : "내 말로 정리하기"}>
        <MyWords quiz={quiz} note={note} />
      </Section>
    </div>
  );
}

const Codes = ({ codes }) => (
  <Section title="이번 주차 코드">
    {codes.map((x, i) => (
      <div key={i} className="nt-v">
        <b>
          {i + 1}. {x.q}
        </b>
        <pre className="qz-code">{x.code}</pre>
      </div>
    ))}
  </Section>
);

const Lesson = ({ note }) => (
  <>
    <Section title="오늘 배운 것">
      <p>{note.summary || ""}</p>
    </Section>
    <Section title="핵심 개념">
      <dl className="nt-c">
        {(note.concepts || []).map((x, i) => (
          <div key={i}>
            <dt>{x.term}</dt>
            <dd>{x.desc}</dd>
            {x.ex && <dd className="ex">예: {x.ex.replace(/^예\s*[:：]\s*/, "")}</dd>}
          </div>
        ))}
      </dl>
    </Section>
    {note.compare?.length > 0 && (
      <Section title="헷갈리기 쉬운 짝">
        {note.compare.map((x, i) => (
          <div key={i} className="nt-v">
            <b>
              {x.a} ↔ {x.b}
            </b>
            <p>{x.diff}</p>
          </div>
        ))}
      </Section>
    )}
  </>
);

const Section = ({ title, children }) => (
  <section className="nt-s">
    <h4>{title}</h4>
    {children}
  </section>
);

function MyWords({ quiz, note }) {
  const crew = CREW[quiz.agent].name;
  const mine = quiz.answers?.[0];
  if (quiz.check)
    return (
      <>
        <p className="nt-mine">{mine || ""}</p>
        <Comment crew={crew} check={quiz.check} />
      </>
    );
  if (quiz.status === "graded")
    return (
      <>
        <p>{mine || "이번에는 적지 않았어요."}</p>
        {quiz.feedback && (
          <div className="nt-f">
            <b>{crew}의 답</b>
            <p>{quiz.feedback}</p>
          </div>
        )}
      </>
    );
  return (
    <>
      {note.asks?.length > 0 && (
        <ul>
          {note.asks.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}
      <DraftField
        className="nt-t"
        rows={6}
        maxLength={3000}
        placeholder={
          note.codes ? "위 코드가 하는 일을 편하게 설명해 보세요." : "위 물음을 떠올리며 오늘 배운 것을 편하게 적어 보세요."
        }
        aria-label={note.codes ? "이번 주차 코드를 내 말로 설명" : "오늘 배운 내용을 내 말로 정리"}
        disabled={isGrading(quiz)}
        value={draftAnswer(quiz, 0)}
        onDraft={(value) => writeAnswer(quiz, 0, value)}
      />
    </>
  );
}

/** 정리글을 읽은 Crew의 코멘트 */
const Comment = ({ crew, check }) => (
  <div className="nt-f nt-k">
    <b>{crew}의 코멘트</b>
    {check.comment && <p>{check.comment}</p>}
    <CommentList className="ok" title="제대로 이해했어요" items={check.right} />
    <CommentList className="ng" title="바로잡을 내용" items={check.fix} />
    <CommentList className="add" title="더 알아 두면 좋은 내용" items={check.missing} />
  </div>
);

const CommentList = ({ className, title, items }) =>
  items.length > 0 && (
    <div className={`nt-g ${className}`}>
      <h5>{title}</h5>
      <ul>
        {items.map((x, i) => (
          <li key={i}>
            {x.correct && x.mine && <span className="was">내가 쓴 말: {x.mine}</span>}
            {x.correct || x}
          </li>
        ))}
      </ul>
    </div>
  );
