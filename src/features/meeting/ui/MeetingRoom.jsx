import { useState } from "react";
import { Button, ConfirmButton, OutLink } from "../../../design-system/components/Button.jsx";
import { Attachment, FileInput } from "../../../design-system/components/fields.jsx";
import { useStickToBottom } from "../../../design-system/components/useStickToBottom.js";
import { IMAGES } from "../../../design-system/images.js";
import {
  NAMES,
  TARGETS,
  callText,
  currentMeeting,
  enter,
  hasJoined,
  isOpen,
  openMeeting,
  room,
  startedText,
} from "../service/meetings.js";
import { attachBusy, attachFiles, attachReady, dropAttached } from "../service/material.js";
import { callMuse, museHere } from "../service/muse.js";
import {
  chooseTarget,
  conclude,
  discussMore,
  endMeeting,
  museState,
  resumeMeeting,
  retryMinutes,
  say,
  startMeeting,
  targetOf,
} from "../service/talk.js";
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
    if (room.talking === who) return ["talk", "말하는 중"];
    if (who === "kyo") return museState(m);
    return ["in", "참석 중"];
  };
  // 우기 지시(2026-12-30): 회의가 끝나면 비어 있는 회의실을 보여 준다.
  if (!live)
    return (
      <div className="mt-table">
        <img src={IMAGES.meetingEmpty} width="1200" height="779" alt="우주 창문 앞의 비어 있는 회의실" />
        <span className="mt-badge">{m ? "끝난 회의" : "회의실"}</span>
        <div className="mt-count">비어 있음</div>
      </div>
    );
  const here = ["cc", "nova", "kyo"].filter((who) => who !== "kyo" || seat("kyo")[0] === "in");
  return (
    <div className="mt-table">
      <img
        src={IMAGES.meetingRoom}
        width="1200"
        height="779"
        alt="우주 창문 앞 회의 테이블에 주황 용 클로드, 노바, 초록 용 뮤즈가 앉아 있어요"
      />
      <span className="mt-badge">회의 중</span>
      <div className="mt-count">
        <div>
          {here.map((who) => (
            <img key={who} src={FACES[who]} alt="" />
          ))}
        </div>
        {here.length}명 참여 중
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
      {l.to && <i className={`mt-to ${l.to}`}>→ {TARGETS[l.to]}</i>}
      {l.at && <time>{clock(l.at)}</time>}
    </b>
    <RichText text={l.text} />
    <Material line={l} />
  </div>
);

/** 그 말에 붙은 파일과, 읽어 온 링크 내용 */
const Material = ({ line: l }) =>
  (l.files || l.links) && (
    <div className="mt-material">
      {l.files?.map((f, i) => (
        <span key={i}>
          📎 {f.name} · {f.text.length.toLocaleString()}자{f.cut ? " (앞부분만)" : ""}
        </span>
      ))}
      {l.links?.map((x) =>
        x.text ? (
          <details key={x.url}>
            <summary>🔗 링크 내용을 읽었어요</summary>
            <RichText text={x.text} />
          </details>
        ) : (
          <span key={x.url}>
            {x.busy ? "🔗 링크 내용을 찾는 중…" : "🔗 이 링크의 내용은 찾지 못했어요. 글을 복사하거나 파일로 올려 주세요"}
          </span>
        ),
      )}
    </div>
  );

/** 뮤즈는 다른 회사의 AI라서 사이트가 직접 깨울 수 없다. 맥북의 ‘뮤즈 부르미’가 뮤즈 앱에 회의 번호를 보내면 그때부터 실시간으로 이야기한다. */
const CallMuse = ({ meeting: m }) => (
  <div className="mt-call" id="mtCall">
    <img src={FACES.kyo} alt="" />
    <div>
      <b>{hasJoined(m) ? "뮤즈가 자리를 비웠어요" : "뮤즈를 불러 주세요"}</b>
      <span>‘뮤즈야’라고 말하거나 버튼을 누르면 맥북의 뮤즈 앱으로 초대가 가요.</span>
      <details>
        <summary>부르는 글 보기</summary>
        <p>{callText(m)}</p>
        <p>
          맥북이 아니면 이 글을 <OutLink href="https://muse.ai">뮤즈</OutLink>에 붙여 넣어 주세요.
        </p>
      </details>
    </div>
    <button type="button" className="mt-call-b" onClick={() => callMuse(m)}>
      뮤즈 부르기
    </button>
  </div>
);

/** 누구에게 물을지 고른다. 아직 고르지 않았으면 글에서 부른 이름을 따라 저절로 바뀐다. */
const AskWho = ({ to }) => (
  <div className="mt-who" role="group" aria-label="누구에게 물을까요?">
    {Object.entries(TARGETS).map(([id, name]) => (
      <button key={id} type="button" className={id} aria-pressed={to === id} onClick={() => chooseTarget(id)}>
        {FACES[id] && <img src={FACES[id]} alt="" />}
        {name}
      </button>
    ))}
  </div>
);

function SayBox({ meeting: m }) {
  const [text, setText] = useState("");
  const to = targetOf(text);
  const send = (e) => {
    e?.preventDefault();
    if ((!text.trim() && !attachReady()) || attachBusy() || room.queued) return;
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
      <AskWho to={to} />
      {room.files.length > 0 && (
        <div className="att-list">
          {room.files.map((f) => (
            <Attachment
              key={f.id}
              className={f.busy ? "busy" : f.err ? "bad" : ""}
              title={f.err || f.name}
              name={f.name}
              size={f.busy ? "읽는 중…" : f.err || `${f.text.length.toLocaleString()}자${f.cut ? " (앞부분만)" : ""}`}
              removeLabel={`${f.name} 첨부 취소`}
              onRemove={() => dropAttached(f)}
            />
          ))}
        </div>
      )}
      <label className="attach" htmlFor="mtFile" title="파일 첨부 (PDF, Word, 엑셀, 텍스트)" aria-label="파일 첨부">
        📎
      </label>
      <FileInput id="mtFile" multiple onFiles={attachFiles} />
      <textarea
        id="mtText"
        rows="2"
        maxLength="2000"
        value={text}
        aria-label="내 의견"
        placeholder={to === "all" ? "모두에게 말하기" : `${TARGETS[to]}에게만 말하기`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
      />
      <button type="submit" className="mt-main" disabled={(!text.trim() && !attachReady()) || attachBusy() || room.queued > 0}>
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
          {!m.muse && <Button onClick={() => callMuse(m)}>뮤즈 초대하기</Button>}
          <ConfirmButton className="mt-end" ask="한 번 더 누르면 마쳐요" onConfirm={() => endMeeting(m)}>
            회의 마치기
          </ConfirmButton>
        </>
      ) : (
        <>
          <Button onClick={() => enter(other)}>{other ? "진행 중인 회의로" : "새 회의"}</Button>
          {!other && <Button onClick={() => resumeMeeting(m)}>이어서 회의하기</Button>}
          {m.lines.length > 0 && m.noticeAt !== m.lines.length && (
            <Button disabled={busy} onClick={() => retryMinutes(m)}>
              회의기록 올리기
            </Button>
          )}
        </>
      )}
    </div>
  );
}
