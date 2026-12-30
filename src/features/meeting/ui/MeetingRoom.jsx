import { useState } from "react";
import { Button, ConfirmButton, OutLink } from "../../../design-system/components/Button.jsx";
import { useStickToBottom } from "../../../design-system/components/useStickToBottom.js";
import { IMAGES } from "../../../design-system/images.js";
import {
  NAMES,
  callText,
  currentMeeting,
  enter,
  hasJoined,
  isOpen,
  openMeeting,
  room,
  startedText,
} from "../service/meetings.js";
import { copyCall, museHere } from "../service/muse.js";
import { conclude, discussMore, endMeeting, museState, resumeMeeting, say, startMeeting } from "../service/talk.js";
import { Panels } from "./Panels.jsx";
import { RichText } from "./RichText.jsx";
import "./meeting.css";

const FACES = { nova: IMAGES.meetingNova, cc: IMAGES.meetingClaude, kyo: IMAGES.meetingMuse };
const clock = (t) => new Date(t).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });

/** 회의실: 왼쪽은 회의 테이블과 안건·메모·요약, 오른쪽은 대화 */
export function MeetingRoom() {
  const m = currentMeeting();
  return (
    <div className="mt-room">
      <div className="mt-left">
        <Table meeting={m} />
        <Panels meeting={m} />
      </div>
      <section className="mt-chat" aria-label="회의 대화">
        <div className="mt-chat-head">
          <b>{m ? m.name : "새 회의"}</b>
          <span>{m && `${startedText(m)} · ${isOpen(m) ? "회의 중" : "끝난 회의"}`}</span>
        </div>
        {room.note && (
          <p className="mt-note" role="status">
            {room.note}
          </p>
        )}
        {m ? <Talk key={m.id} meeting={m} /> : <Lobby />}
      </section>
    </div>
  );
}

/** 우주 창문 앞 회의 테이블과 세 자리 */
function Table({ meeting: m }) {
  const live = isOpen(m);
  const seat = (who) => {
    if (live && room.talking === who) return ["talk", "말하는 중"];
    if (who === "kyo") return museState(m);
    return ["in", live ? "참석 중" : m ? "회의 끝" : "기다리는 중"];
  };
  const here = ["cc", "nova", "kyo"].filter((who) => who !== "kyo" || seat("kyo")[0] === "in");
  return (
    <div className="mt-table">
      <img
        src={IMAGES.meetingRoom}
        width="1200"
        height="779"
        alt="우주 창문 앞 회의 테이블에 주황 용 클로드, 노바, 초록 용 뮤즈가 앉아 있어요"
      />
      <span className="mt-badge">{live ? "회의 중" : m ? "끝난 회의" : "회의실"}</span>
      <div className="mt-count">
        <div>
          {here.map((who) => (
            <img key={who} src={FACES[who]} alt="" />
          ))}
        </div>
        {here.length}명 {live ? "참여 중" : m ? "참여" : "대기 중"}
      </div>
      {seat("kyo")[0] !== "in" && <i className="mt-shade" />}
      {["cc", "nova", "kyo"].map((who) => {
        const [at, text] = seat(who);
        return (
          <div key={who} className={`mt-seat ${who} ${at}`}>
            <b>{NAMES[who]}</b>
            <span>{text}</span>
          </div>
        );
      })}
    </div>
  );
}

const draft = {
  get: () => {
    try {
      return localStorage.getItem("orbit:meeting-topic") || "";
    } catch {
      return "";
    }
  },
  set: (text) => {
    try {
      localStorage.setItem("orbit:meeting-topic", text);
    } catch {} // 저장 공간을 못 쓰는 브라우저: 쓰던 안건만 남지 않는다
  },
};

/** 회의 전: 안건을 적고 회의를 시작한다. */
function Lobby() {
  const [topic, setTopic] = useState(draft.get);
  const [withMuse, setWithMuse] = useState(true);
  const live = openMeeting();
  if (live)
    return (
      <div className="mt-lobby">
        <p>진행 중인 회의가 있어요. 마친 뒤에 새 회의를 시작할 수 있어요.</p>
        <Button kind="mt-main" onClick={() => enter(live)}>
          회의로 돌아가기
        </Button>
      </div>
    );
  const start = (e) => {
    e.preventDefault();
    if (!topic.trim()) return;
    startMeeting(topic.trim(), withMuse);
    draft.set("");
  };
  return (
    <form className="mt-lobby" id="mtStart" onSubmit={start}>
      <label htmlFor="mtTopic">오늘은 무엇을 이야기할까요?</label>
      <textarea
        id="mtTopic"
        rows="4"
        maxLength="1500"
        value={topic}
        placeholder="예: 이번 방학에 데이터 분석 공부를 어떤 순서로 할까?"
        onChange={(e) => {
          setTopic(e.target.value);
          draft.set(e.target.value);
        }}
      />
      <p className="mt-dim">안건이 여러 개면 한 줄에 하나씩 적어 주세요.</p>
      <label className="mt-check">
        <input type="checkbox" id="mtInvite" checked={withMuse} onChange={(e) => setWithMuse(e.target.checked)} />
        <span>뮤즈도 함께하기</span>
      </label>
      <button type="submit" className="mt-main" disabled={!topic.trim()}>
        회의 시작
      </button>
    </form>
  );
}

function Talk({ meeting: m }) {
  const live = isOpen(m);
  const stick = useStickToBottom(120, m.id);
  return (
    <>
      <div className="mt-lines" id="mtLines" {...stick} aria-live="polite">
        {m.lines.map((l) => (
          <Line key={l.id} line={l} />
        ))}
        {live && room.talking && <Line line={{ who: room.talking, text: room.partial || "생각하는 중…" }} />}
      </div>
      {live && m.muse && !museHere() && <CallMuse meeting={m} />}
      {live ? <SayBox meeting={m} /> : null}
      <Tools meeting={m} live={live} />
    </>
  );
}

const Line = ({ line: l }) => (
  <div className={`mt-line ${l.who}${l.kind ? " end" : ""}`}>
    {FACES[l.who] && <img src={FACES[l.who]} alt="" />}
    <b>
      {l.kind ? "노바의 결론" : NAMES[l.who]}
      {l.at && <time>{clock(l.at)}</time>}
    </b>
    <RichText text={l.text} />
  </div>
);

/** 뮤즈는 다른 회사의 AI라서 사이트가 직접 깨울 수 없다. 부르는 글을 우기가 붙여 넣으면 그때부터 실시간으로 이야기한다. */
const CallMuse = ({ meeting: m }) => (
  <div className="mt-call" id="mtCall">
    <img src={FACES.kyo} alt="" />
    <div>
      <b>{hasJoined(m) ? "뮤즈가 자리를 비웠어요" : "뮤즈를 불러 주세요"}</b>
      <span>누르면 부르는 글이 복사되고 뮤즈가 열려요. 붙여 넣고 보내면 들어와요.</span>
      <details>
        <summary>부르는 글 보기</summary>
        <p>{callText(m)}</p>
      </details>
    </div>
    <OutLink className="mt-call-b" href="https://muse.ai" onClick={() => copyCall(m)}>
      뮤즈 부르기
    </OutLink>
  </div>
);

function SayBox({ meeting: m }) {
  const [text, setText] = useState("");
  const send = (e) => {
    e?.preventDefault();
    if (!text.trim() || room.queued) return;
    say(m, text.trim());
    setText("");
  };
  const onKey = (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    send();
  };
  return (
    <form className="mt-say" id="mtSay" onSubmit={send}>
      <textarea
        id="mtText"
        rows="2"
        maxLength="2000"
        value={text}
        aria-label="내 의견"
        placeholder="의견 쓰기 (예: 뮤즈는 어때?)"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
      />
      <button type="submit" className="mt-main" disabled={!text.trim() || room.queued > 0}>
        말하기
      </button>
    </form>
  );
}

function Tools({ meeting: m, live }) {
  const busy = room.queued > 0;
  const other = openMeeting();
  return (
    <div className="mt-tools" id="mtTools">
      {live ? (
        <>
          <Button disabled={busy} onClick={() => discussMore(m)}>
            더 토론하기
          </Button>
          <Button disabled={busy || !m.lines.length} onClick={() => conclude(m)}>
            결론 정리
          </Button>
          {!m.muse && <Button onClick={() => copyCall(m)}>뮤즈 초대하기</Button>}
          <ConfirmButton className="mt-end" ask="한 번 더 누르면 마쳐요" onConfirm={() => endMeeting(m)}>
            회의 마치기
          </ConfirmButton>
        </>
      ) : (
        <>
          <Button onClick={() => enter(other)}>{other ? "진행 중인 회의로" : "새 회의"}</Button>
          {!other && <Button onClick={() => resumeMeeting(m)}>이어서 회의하기</Button>}
        </>
      )}
    </div>
  );
}
