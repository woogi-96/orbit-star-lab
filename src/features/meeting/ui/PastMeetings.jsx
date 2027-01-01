import { useState } from "react";
import { Button, ConfirmButton } from "../../../design-system/components/Button.jsx";
import { Empty } from "../../../design-system/components/Labels.jsx";
import { agendaOf, conclusionOf, deleteMeeting, enter, isOpen, recentMeetings, startedText } from "../service/meetings.js";
import { RichText } from "./RichText.jsx";

/** 지난 회의: 안건 진행, 결론, 요약을 보고 다시 연다. */
export function PastMeetings() {
  const [find, setFind] = useState("");
  const all = recentMeetings();
  const word = find.trim().toLowerCase();
  const list = all.filter((m) => [m.topic, ...m.lines.map((l) => l.text)].join("\n").toLowerCase().includes(word));
  return (
    <div className="mt-past" id="mtPast">
      <input
        type="search"
        aria-label="지난 회의 찾기"
        placeholder="안건이나 나눈 말로 찾기"
        value={find}
        onChange={(e) => setFind(e.target.value)}
      />
      {!list.length && (
        <Empty>{all.length ? "찾는 말이 나온 회의가 없어요." : "아직 지난 회의가 없어요. 회의를 시작하면 여기에 모여요."}</Empty>
      )}
      {list.map((m) => (
        <PastMeeting key={m.id} meeting={m} />
      ))}
    </div>
  );
}

function PastMeeting({ meeting: m }) {
  const items = agendaOf(m.topic);
  const end = conclusionOf(m);
  return (
    <article className="mt-past-item">
      <div>
        <b>{m.name}</b>
        <span className="mt-dim">
          {startedText(m)} · {isOpen(m) ? "진행 중" : "끝남"} · 안건 {items.length}개 중 {m.done?.length || 0}개 완료 · 말{" "}
          {m.lines.length}개
        </span>
      </div>
      <div className="mt-past-acts">
        <Button onClick={() => enter(m)}>회의 열기</Button>
        {!isOpen(m) && (
          <ConfirmButton ask="한 번 더 누르면 지워요" onConfirm={() => deleteMeeting(m)}>
            지우기
          </ConfirmButton>
        )}
      </div>
      {(end || m.summary || m.minutes) && (
        <details>
          <summary>결론과 요약 보기</summary>
          {m.summary && <RichText text={m.summary.text} />}
          {end && <RichText text={end} />}
          {m.minutes && <RichText text={m.minutes.text} />}
        </details>
      )}
    </article>
  );
}
