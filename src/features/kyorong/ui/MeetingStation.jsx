import { CREW } from "../../../core/crew.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty, Pill } from "../../../design-system/components/Labels.jsx";
import { IMAGES } from "../../../design-system/images.js";
import { museWaiting, sendTest } from "../service/chat.js";
import { CLAUDE_CALL, callClaude, claudeCall, claudeDoing, claudeWaiting, duetWaiting } from "../service/claude-code.js";
import { MeetingRoom } from "../../meeting/ui/MeetingRoom.jsx";
import { PastMeetings } from "../../meeting/ui/PastMeetings.jsx";
import { room, showTab } from "../../meeting/service/meetings.js";
import { allowSender, ignoreNews, inbox, museCheck, museList, museLit } from "../service/inbox.js";
import { ApproveMuse } from "./ApproveMuse.jsx";
import { CallDuet } from "./CallDuet.jsx";
import { KyorongChat } from "./KyorongChat.jsx";
import { RequestBoard } from "./RequestBoard.jsx";
import "./kyorong.css";

const TABS = [
  ["room", "회의실"],
  ["past", "지난 회의"],
  ["requests", "요청함"],
];

/** MEETING STATION: 노바·클로드·뮤즈와 실시간으로 이야기하는 회의실, 지난 회의, 크요롱과 클로드에게 부탁한 일 */
export function MeetingStation() {
  const open = isDialogOpen("musePanel");
  return (
    <Dialog
      id="musePanel"
      label="Meeting Station · Muse 소식함"
      title="MEETING "
      accent="STATION"
      sub="노바, 클로드, 뮤즈와 실시간으로 회의해요"
      actions={
        <div className="head-right" hidden={room.tab !== "requests"}>
          <span className="muted" id="museState">
            {open && inboxLine()}
          </span>
          <Button id="museAskTest" title="요청함에 [muse] 연결 테스트 부탁을 넣어요" onClick={sendTest}>
            🦖 크요롱에게 테스트 요청
          </Button>
          <Button id="museCheck" onClick={() => museCheck(true)}>
            답 확인
          </Button>
        </div>
      }
    >
      <div className="mt-tabs" role="tablist" id="msTabs">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={room.tab === id} onClick={() => showTab(id)}>
            {name}
            {id === "requests" && museLit() && " · 새 소식"}
          </button>
        ))}
      </div>
      {open && room.tab === "room" && (
        <div className="mt-page">
          <MeetingRoom />
        </div>
      )}
      {open && room.tab === "past" && (
        <div className="mt-page">
          <PastMeetings />
        </div>
      )}
      <Requests open={open} />
    </Dialog>
  );
}

/** 요청함: 크요롱과 클로드에게 부탁한 일의 진행 상황과 Nova와의 대화 */
function Requests({ open }) {
  return (
    <div className="mt-page" role="tabpanel" hidden={room.tab !== "requests"}>
      {open && <Seats />}
      <div className="ms-main">
        <RequestBoard open={open} />
        <KyorongChat open={open} />
      </div>
      <ApproveMuse />
      <CallDuet />
      <CallClaude />
      <details className="ms-more">
        <summary>크요롱이 보낸 답과 소식 자세히 보기</summary>
        <div className="pl-list" id="museList">
          {open && <NewsList />}
        </div>
      </details>
      <details className="ms-more">
        <summary>요청함은 언제 확인하나요?</summary>
        <Disclaimer>
          Nova는 부탁을 메일 대신 이 요청함에 바로 넣고, 누구에게 하는지에 따라 글을 따로 써요. 크요롱(뮤즈)의 일에는 [muse],
          클로드의 일에는 [claude]가 붙어요. 기본 부탁은 크요롱에게 가고, "클로드 요청"이나 "클로드에게"라고 쓴 일만 클로드
          듀엣에게 가요. 우기의 맥에 있는 파일을 다루는 일이나 "클로드 코드에게"라고 쓴 일은 클로드 코드가 맡아요.
          <br />
          크요롱과 클로드가 요청함을 여는 때는 각각 Muse 앱과 Claude 앱에 정해 둔 확인 시간을 따라요. 부탁을 읽어 보고 크요롱은
          "뮤즈에게 허락하기", 클로드 듀엣은 "듀엣에게 알리기"를 누르면 바로 시작하게 할 수 있어요. 메일 보내기, 파일 삭제,
          게시처럼 되돌리기 어려운 일은 먼저 우기에게 물어봐요.
          <br />
          답이 오기를 기다리는 동안 Nova는 근무 중에 1분마다 요청함을 확인하고, 답이 오면 읽고 담당 Crew에게 전달해요(Claude
          사용량은 답을 읽고 정리할 때만 들어요). 파일은 하나에 4MB까지 보내고 1.8MB까지 받을 수 있어요. Nova는 출근·퇴근과 특별
          휴일도 요청함에 적어서, 크요롱과 클로드가 요청함을 열면 알 수 있어요. 크요롱이 스스로 보내는 새 소식은 전처럼 메일로
          와요.
        </Disclaimer>
      </details>
    </div>
  );
}

const inboxLine = () =>
  inbox.busy ? "확인 중…" : museLit() ? "🦖 크요롱이 새 소식을 가져왔어요 · Nova가 확인해요" : "새 소식 없음";

/** 지금 회의실에 누가 와 있고 무엇을 하는지 */
function Seats() {
  const mails = museWaiting().length;
  const doing = claudeDoing().length;
  const waiting = claudeWaiting().length + duetWaiting().length;
  return (
    <div className="ms-seats" id="msSeats">
      <Seat who="nova" face="N" name="Nova" state="회의 진행" on />
      <Seat
        who="kyo"
        face={<img src={IMAGES.kyorong} alt="" />}
        name="크요롱"
        state={museLit() ? "새 소식 가져옴" : mails ? `답 기다리는 중 ${mails}` : "맡은 일 없음"}
        on={museLit() || mails > 0}
      />
      <Seat
        who="cc"
        face={<img src={IMAGES.kyorongClaude} alt="" />}
        name="클로드"
        state={[doing && `진행 중 ${doing}`, waiting && `대기 중 ${waiting}`].filter(Boolean).join(" · ") || "맡은 일 없음"}
        on={doing + waiting > 0}
      />
    </div>
  );
}

const Seat = ({ who, face, name, state, on }) => (
  <div className={`ms-seat ${who}${on ? " on" : ""}`}>
    <span className="ms-av">{face}</span>
    <div>
      <b>{name}</b>
      <span>{state}</span>
    </div>
  </div>
);

/** 급할 때 클로드 코드를 바로 부르는 칸 */
function CallClaude() {
  const waiting = claudeWaiting().length;
  return (
    <div className="ms-call cc on" id="claudeCall" hidden={!waiting && (!claudeCall.note || duetWaiting().length > 0)}>
      <div className="ms-call-t">
        <b>{claudeCall.note || `클로드 코드가 가져갈 부탁이 ${waiting}개 있어요. 급하면 바로 불러 주세요.`}</b>
        <span>{CLAUDE_CALL}</span>
      </div>
      <button
        type="button"
        className="ms-call-b"
        id="claudeCallBtn"
        disabled={claudeCall.busy}
        onClick={(e) => callClaude(e.currentTarget)}
      >
        {claudeCall.busy ? "부르는 중…" : "클로드 코드 바로 부르기"}
      </button>
    </div>
  );
}

/** 크요롱이 보낸 답과 소식 목록 */
function NewsList() {
  const mails = museList();
  if (!mails.length) return <Empty>아직 크요롱이 보낸 답이나 소식이 없어요.</Empty>;
  return mails.slice(0, 40).map((m) => <NewsItem key={m.id} mail={m} />);
}

function NewsItem({ mail: m }) {
  const read = m.status === "read";
  const held = m.status === "held";
  const [pill, label] = read
    ? m.failed
      ? ["error", "처리 못 함 · 확인 필요"]
      : ["done", "확인 완료"]
    : held
      ? ["error", "보류"]
      : [m.failed ? "error" : "running", "새 소식"];
  const subject = m.subject || "(제목 없음)";
  const body = String(m.body);
  return (
    <div className={`pl-item${read ? " done" : ""}`}>
      <div className="pl-head">
        {m.url ? (
          <OutLink className="pl-title" href={m.url}>
            {subject}
          </OutLink>
        ) : (
          <span className="pl-title">{subject}</span>
        )}
        <Pill state={pill}>{label}</Pill>
      </div>
      <div className="pl-meta">
        {String(m.date).slice(0, 16).replace("T", " ")} · {m.from}
      </div>
      {held && (
        <div className="pl-acts">
          <span className="muted">처음 보는 주소라 열지 않았어요. Muse가 보낸 게 맞나요?</span>
          <Button onClick={() => allowSender(m.from)}>이 주소 허용</Button>
          <Button onClick={() => ignoreNews(m)}>무시</Button>
        </div>
      )}
      {!held && m.status !== "ignored" && (
        <>
          <div className="pl-body">
            <p>
              {body.slice(0, 400)}
              {body.length > 400 ? "…" : ""}
            </p>
          </div>
          {m.tasks?.length > 0 && (
            <div className="pl-kw">
              {m.tasks.map((x, i) => (
                <span key={i}>→ {CREW[x.agent]?.name || x.agent}</span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
