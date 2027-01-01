import { CREW, GREET, REVIEW, STARTERS } from "../../../core/crew.js";
import { store, ui } from "../../../core/store.js";
import { formatTime } from "../../../core/time.js";
import { Avatar, ReservedIcon } from "../../../design-system/components/Avatar.jsx";
import { Button } from "../../../design-system/components/Button.jsx";
import { Markdown } from "../../../design-system/components/Html.jsx";
import { Stamp } from "../../../design-system/components/Labels.jsx";
import { crewTone, tone } from "../../../design-system/components/tone.js";
import { useStickToBottom } from "../../../design-system/components/useStickToBottom.js";
import { PracticeCard } from "../../practice/ui/PracticeCard.jsx";
import { openCapsule, reviewOf } from "../../capsules/service/capsules.js";
import { liveIn, startHeldFromTalk } from "../service/composer.js";

const NEAR_BOTTOM = 80;

/** 대화 내용. 맨 아래를 보고 있으면 새 말이 올 때 따라 내려가고, 위를 읽는 중이면 그대로 둔다. */
export function Thread({ onStarter }) {
  const crew = CREW[ui.agent];
  const messages = [...store.talk.values()]
    .filter((m) => m.agent === crew.id)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const live = liveIn(crew.id);
  const { ref, onScroll } = useStickToBottom(NEAR_BOTTOM, `${crew.id}|${ui.talkOpen}`, () => {
    const asked = ui.threadToBottom;
    ui.threadToBottom = false;
    return asked;
  });
  return (
    <div className="thread" id="thread" aria-live="polite" ref={ref} onScroll={onScroll}>
      <CrewBubble crew={crew}>
        <div className="b">{GREET[crew.id]}</div>
      </CrewBubble>
      {!messages.length && (
        <div className="starter">
          {STARTERS[crew.id].map((text) => (
            <Button key={text} kind="chip" onClick={() => onStarter(text)}>
              {text}
            </Button>
          ))}
        </div>
      )}
      {messages.map((m) => (
        <Message key={m.id} message={m} crew={crew} />
      ))}
      {crew.id === "python" && <PracticeCard />}
      {live && (
        <CrewBubble crew={crew}>
          <div className="b">
            <span className="typing">
              <i />
              <i />
              <i /> {progressOf(live.m, crew)}
            </span>
          </div>
        </CrewBubble>
      )}
    </div>
  );
}

/** 지금 하는 일 한 줄 */
function progressOf(mission, crew) {
  if (mission.status === "planning") return "Crew들에게 일을 나누는 중";
  const isNova = crew.id === "manager";
  const task = isNova ? mission.tasks.find((t) => t.status === "running") : mission.tasks[0];
  const last = task?.steps?.at?.(-1)?.text;
  return isNova && task ? `${CREW[task.agent].name}: ${last || "작업 중"}` : last || "생각하는 중";
}

const CrewBubble = ({ crew, children }) => (
  <div className="msg agent" style={tone(crew.tone)}>
    <Avatar crew={crew} />
    <div className="msg-col">{children}</div>
  </div>
);

function Message({ message: m, crew }) {
  if (m.role === "user") return <MyMessage message={m} />;
  if (m.role === "system")
    return (
      <div className="msg sys">
        <div className="b">{m.text}</div>
      </div>
    );
  return (
    <CrewBubble crew={crew}>
      <Markdown className="b" text={m.text} />
      {m.capsuleIds?.length > 0 && (
        <div className="caps">
          {m.capsuleIds.map((id) => (
            <CapsuleChip key={id} id={id} />
          ))}
        </div>
      )}
      <div className="meta">{formatTime(m.createdAt)}</div>
    </CrewBubble>
  );
}

function MyMessage({ message: m }) {
  return (
    <div className="msg me">
      <div className="msg-col">
        <div className="b">{m.text}</div>
        {m.files?.length > 0 && (
          <div className="msg-files">
            {m.files.map((name, i) => (
              <span key={i}>📎 {name}</span>
            ))}
          </div>
        )}
        <div className="meta">
          {formatTime(m.createdAt)}
          {m.attached ? ` · 자료 ${m.attached.toLocaleString()}자 첨부` : ""}
        </div>
        {m.held && !m.released && (
          <div className="held">
            {m.reserved && <ReservedIcon />}
            {m.queued ? "대기열 · 앞 업무가 끝나면 시작" : m.reserved ? "예약 · 다음 출근 10:00에 처리" : "휴게 후 시작 대기"}
            <Button kind="tiny" onClick={() => startHeldFromTalk(m)}>
              지금 바로 처리
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function CapsuleChip({ id }) {
  const capsule = store.scrolls.get(id);
  if (!capsule) return null;
  return (
    <button type="button" className="cap-chip" style={crewTone(capsule.agent)} onClick={() => openCapsule(id)}>
      <span>「{capsule.title}」</span>
      <Stamp review={reviewOf(capsule)}>{REVIEW[reviewOf(capsule)]}</Stamp>
    </button>
  );
}
