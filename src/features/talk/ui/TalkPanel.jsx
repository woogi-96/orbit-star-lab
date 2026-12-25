import { useState } from "react";
import { CREW, CREW_LIST, STATE_LABEL } from "../../../core/crew.js";
import { notify, store, ui } from "../../../core/store.js";
import { Avatar } from "../../../design-system/components/Avatar.jsx";
import { Button } from "../../../design-system/components/Button.jsx";
import { Pill } from "../../../design-system/components/Labels.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { openDocs } from "../../activities/service/activities.js";
import { capsuleList, reviewOf } from "../../capsules/service/capsules.js";
import { useFileDrop } from "../../files/ui/useFileDrop.js";
import { agentState } from "../../missions/service/missions.js";
import { closeTalk, openTalk, requestFocus } from "../../navigation/service/navigation.js";
import { addFiles, handsUp, selectAgent } from "../service/talk.js";
import { Composer } from "./Composer.jsx";
import { Thread } from "./Thread.jsx";

/** ORBIT TALK: Crew를 누르면 뜨는 채팅 창 */
export function TalkPanel() {
  const [text, setText] = useState("");
  const [dropping, setDropping] = useState(false);
  useFileDrop("talkPanel", (files) => {
    if (!ui.talkOpen) openTalk();
    addFiles(files);
  });
  const drag = {
    onDragOver: (e) => {
      if (![...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      setDropping(true);
    },
    onDragLeave: (e) => !e.currentTarget.contains(e.relatedTarget) && setDropping(false),
    onDrop: (e) => {
      setDropping(false);
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      e.stopPropagation(); // 창 전체의 파일 받기와 두 번 겹치지 않게
      addFiles(e.dataTransfer.files);
    },
  };
  return (
    <section
      className={`panel talkpop${dropping ? " dropping" : ""}`}
      id="talkPanel"
      role="dialog"
      aria-label="Crew와 채팅"
      hidden={!ui.talkOpen}
      {...drag}
    >
      <div className="panel-head">
        <div className="brand">
          <TalkLogo />
          <span className="muted" id="saveState">
            {ui.saveState}
          </span>
        </div>
        <Button id="talkClose" onClick={closeTalk}>
          닫기 ✕
        </Button>
      </div>
      <div className="talk">
        <Contacts />
        <div className="thread-wrap">
          <ThreadHead />
          <Thread
            onStarter={(starter) => {
              setText(starter);
              requestFocus("msg");
              notify();
            }}
          />
          <Composer text={text} setText={setText} />
        </div>
      </div>
    </section>
  );
}

const TalkLogo = () => (
  <h2 aria-label="ORBIT TALK">
    <svg className="ot-o" viewBox="0 0 34 30" fill="none" aria-hidden="true">
      <circle cx="18" cy="16" r="9.6" stroke="#fff" strokeWidth="2.6" />
      <ellipse cx="17" cy="17" rx="16" ry="6.4" transform="rotate(-32 17 17)" stroke="#aebcff" strokeWidth="1.2" />
      <circle cx="18" cy="16" r="1.5" fill="#fff" />
      <path d="M29 1l1.1 3.4 3.4 1.1-3.4 1.1L29 10l-1.1-3.4-3.4-1.1 3.4-1.1z" fill="#8fc4ff" />
    </svg>
    RBIT <i>TALK</i>
  </h2>
);

function Contacts() {
  const pending = (id) => capsuleList().filter((x) => x.agent === id && reviewOf(x) === "pending").length;
  return (
    <nav className="contacts" id="contacts" aria-label="Crew 목록">
      {CREW_LIST.map((a) => {
        const { state } = agentState(a.id);
        const working = state === "running" || state === "queued";
        return (
          <button
            key={a.id}
            type="button"
            className="contact"
            style={tone(a.tone)}
            aria-pressed={ui.agent === a.id}
            title={`${a.name} · ${a.subj}`}
            onClick={() => selectAgent(a.id)}
          >
            <Avatar crew={a} state={working ? state : ""} />
            <span className="c-text">
              <span className="c-name">
                <b>{a.name}</b>
                {pending(a.id) > 0 && <span className="badge">{pending(a.id)}</span>}
                {handsUp.has(a.id) && <span className="badge">💬 답장</span>}
              </span>
              <span className="c-sub">{state === "running" ? "작업 중…" : state === "queued" ? "차례 기다리는 중" : a.subj}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

function ThreadHead() {
  const crew = CREW[ui.agent];
  const { state, planning, task } = agentState(ui.agent);
  const working = state === "running" || state === "queued";
  const now = working
    ? "지금: " + (task?.steps?.at?.(-1)?.text ?? (task?.task || ""))
    : task
      ? "최근 임무: " + task.task
      : "아직 맡긴 임무가 없습니다.";
  return (
    <div className="thread-head" id="threadHead" style={tone(crew.tone)}>
      <Avatar crew={crew} />
      <div>
        <div className="th-top">
          <span className="th-name">{crew.name}</span>
          <span className="th-sub">{crew.subj}</span>
          <Pill state={state}>{planning ? "임무 배정 중" : STATE_LABEL[state]}</Pill>
        </div>
        <div className="th-task">{now}</div>
      </div>
      {ui.agent === "finder" && (
        <Button className="th-docs" title="Finder가 정리한 이력서 대외활동 문서를 모아 둔 곳" onClick={openDocs}>
          🗂 서류함{store.docs.size ? ` ${store.docs.size}` : ""}
        </Button>
      )}
    </div>
  );
}
