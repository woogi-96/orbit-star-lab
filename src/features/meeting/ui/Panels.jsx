import { useState } from "react";
import { Button } from "../../../design-system/components/Button.jsx";
import { agendaOf, addMemo, conclusionOf, isOpen, removeMemo, room, toggleItem } from "../service/meetings.js";
import { addAgenda, summarize } from "../service/talk.js";
import { RichText } from "./RichText.jsx";

/** 회의 테이블 아래 세 칸: 오늘의 안건, 회의 메모, AI 요약 */
export const Panels = ({ meeting }) => (
  <div className="mt-panels">
    <Agenda meeting={meeting} />
    <Memos meeting={meeting} />
    <Summary meeting={meeting} />
  </div>
);

function Panel({ title, label, onAdd, children }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const add = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.replace(/\s+/g, " ").trim());
    setText("");
  };
  return (
    <section className="mt-panel" aria-label={title}>
      <div className="mt-panel-head">
        <h3>{title}</h3>
        {onAdd && (
          <Button kind="tiny" aria-label={`${label} 추가`} aria-expanded={adding} onClick={() => setAdding(!adding)}>
            +
          </Button>
        )}
      </div>
      {onAdd && adding && (
        <form className="mt-add" onSubmit={add}>
          <input
            autoFocus
            maxLength="200"
            aria-label={label}
            placeholder={`${label} 적기`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="tiny">
            추가
          </button>
        </form>
      )}
      <div className="mt-panel-body">{children}</div>
    </section>
  );
}

function Agenda({ meeting: m }) {
  const live = isOpen(m);
  const items = m ? agendaOf(m.topic) : [];
  const done = m?.done || [];
  const now = live ? items.findIndex((_, i) => !done.includes(i)) : -1;
  return (
    <Panel title="오늘의 안건" label="안건" onAdd={live ? (text) => addAgenda(m, text) : null}>
      {!items.length && <p className="mt-dim">회의를 시작하면 안건이 번호대로 나와요</p>}
      {items.map((text, i) => {
        const on = done.includes(i);
        return (
          <button
            key={i}
            type="button"
            className={`mt-item${on ? " done" : i === now ? " now" : ""}`}
            disabled={!live}
            aria-pressed={on}
            title={live ? (on ? "누르면 완료를 취소해요" : "누르면 완료로 표시해요") : undefined}
            onClick={() => toggleItem(m, i)}
          >
            <i>{i + 1}</i>
            <span>{text}</span>
            <small>{on ? "완료" : i === now ? "이야기 중" : ""}</small>
          </button>
        );
      })}
    </Panel>
  );
}

/** 결론의 ‘다음에 할 일’도 메모에 모은다. */
const nextSteps = (m) =>
  (conclusionOf(m).split(/다음에 할 일\**/)[1] || "")
    .split("\n")
    .map((t) =>
      t
        .replace(/^\s*[-*•]\s*/, "")
        .replace(/\*\*/g, "")
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 3);

function Memos({ meeting: m }) {
  const memos = (m ? m.memos : room.memos) || [];
  const steps = m ? nextSteps(m) : [];
  return (
    <Panel title="회의 메모" label="메모" onAdd={(text) => addMemo(m, text)}>
      {!memos.length && !steps.length && <p className="mt-dim">+를 눌러 적어 보세요. 결론의 ‘다음에 할 일’도 여기에 모여요</p>}
      <ul>
        {memos.map((x) => (
          <li key={x.id}>
            {x.text}
            <button type="button" className="mt-del" aria-label={`메모 지우기: ${x.text}`} onClick={() => removeMemo(m, x.id)}>
              ×
            </button>
          </li>
        ))}
        {steps.map((t) => (
          <li key={t}>
            {t} <small>노바의 결론</small>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Summary({ meeting: m }) {
  const running = m && room.summing?.id === m.id;
  const text = running ? room.summing.text : m?.summary?.text;
  return (
    <Panel title="AI 요약">
      {text ? <RichText text={text} /> : <p className="mt-dim">{running ? "요약하는 중…" : "나눈 말을 짧게 정리해 드려요"}</p>}
      {!running && m?.summary && m.lines.length > m.summary.heard && <p className="mt-dim">요약한 뒤에 새로 나온 말이 있어요</p>}
      <Button kind="tiny" disabled={!m?.lines.length || room.queued > 0} onClick={() => summarize(m)}>
        {running ? "요약하는 중" : m?.summary ? "다시 요약하기" : "요약하기"}
      </Button>
    </Panel>
  );
}
