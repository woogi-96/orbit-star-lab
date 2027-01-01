import { Fragment } from "react";
import { useStickToBottom } from "../../../design-system/components/useStickToBottom.js";
import { IMAGES } from "../../../design-system/images.js";
import { offDuty } from "../../shift/service/hours.js";
import { chatView, museTalk, museWaiting } from "../service/chat.js";
import { claudeDoing, claudeWaiting, duetWaiting } from "../service/claude-code.js";
import { inbox, museLit } from "../service/inbox.js";

/** Nova·크요롱·클로드의 대화. 실제로 주고받은 요청함과 메일 기록에서만 만든다. */
export function KyorongChat({ open }) {
  const all = open ? museTalk() : [];
  const shown = all.filter((e) => chatView.shown.has(e.id));
  const next = all.find((e) => !chatView.shown.has(e.id));
  const { ref, onScroll } = useStickToBottom(140, open, () => {
    const asked = chatView.toBottom || !!next;
    chatView.toBottom = false;
    return asked;
  });
  const tail = open && !next ? waitingLine() : "";
  return (
    <div
      className="ms-chat"
      id="museChat"
      role="log"
      aria-label="Nova, 크요롱, 클로드의 대화"
      tabIndex={0}
      ref={ref}
      onScroll={onScroll}
    >
      {open && !all.length && <Line who="sys">아직 나눈 이야기가 없어요</Line>}
      {shown.map((e, i) => (
        <Fragment key={e.id}>
          {dayOf(e) !== (shown[i - 1] && dayOf(shown[i - 1])) && <div className="ms-day">{dayOf(e)}</div>}
          <Line who={e.who} time={e.who === "sys" ? "" : clockOf(e)}>
            {e.text}
          </Line>
        </Fragment>
      ))}
      {next && next.who !== "sys" && <Line who={next.who}>…</Line>}
      {tail && <Line who="sys">{tail}</Line>}
    </div>
  );
}

const dayOf = (e) => {
  const d = new Date(e.t);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};
const clockOf = (e) => {
  const d = new Date(e.t);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 대화 맨 아래에 지금 상황을 적는다. */
const waitingLine = () => [mailLine(), claudeLine()].filter(Boolean).join(" · ");

function claudeLine() {
  if (claudeDoing().length) return "클로드 코드가 일하고 있어요";
  if (duetWaiting().length) return "클로드 듀엣의 답을 기다리는 중";
  return claudeWaiting().length ? "클로드 코드가 요청함을 확인하기를 기다리는 중" : "";
}

function mailLine() {
  if (inbox.busy) return "Nova가 요청함과 메일함을 확인하고 있어요…";
  if (museLit()) return offDuty() ? "받은 소식은 Nova가 출근하면 읽어요" : "Nova가 크요롱의 답을 읽고 있어요…";
  const last = museWaiting().at(-1);
  if (!last) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(last.at)) / 60000));
  const since = minutes < 1 ? "방금 보냄" : minutes < 60 ? `${minutes}분째` : `${Math.floor(minutes / 60)}시간째`;
  return `크요롱의 답장을 기다리는 중 · ${since}`;
}

const NAMES = { nova: "Nova", kyo: "크요롱", cc: "클로드" };
const faceOf = (who) =>
  who === "kyo" ? (
    <img src={IMAGES.kyorong} alt="크요롱" />
  ) : who === "cc" ? (
    <img src={IMAGES.kyorongClaude} alt="클로드" />
  ) : (
    "N"
  );

/** 말 한 줄. who: nova · kyo · cc(클로드) · sys(안내) */
const Line = ({ who, time, children }) => (
  <div className={`ms-row ${who}`}>
    {who !== "sys" && <span className="ms-av">{faceOf(who)}</span>}
    <div>
      <div className="ms-b">{children}</div>
      {time && (
        <div className="ms-t">
          {NAMES[who]} · {time}
        </div>
      )}
    </div>
  </div>
);
