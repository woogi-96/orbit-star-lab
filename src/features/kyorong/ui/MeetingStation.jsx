import { CREW } from "../../../core/crew.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty, Pill } from "../../../design-system/components/Labels.jsx";
import { callView, copyMuseCall, museCallMsg, museWaiting, sendTestMail } from "../service/chat.js";
import { allowSender, ignoreNews, inbox, museCheck, museList, museLit } from "../service/inbox.js";
import { KyorongChat } from "./KyorongChat.jsx";
import { RequestBoard } from "./RequestBoard.jsx";
import "./kyorong.css";

/** MEETING STATION: 크요롱에게 부탁한 일의 진행 상황과 Nova·크요롱의 대화 */
export function MeetingStation() {
  const open = isDialogOpen("musePanel");
  return (
    <Dialog
      id="musePanel"
      label="Meeting Station · Muse 소식함"
      title="MEETING "
      accent="STATION"
      sub="크요롱에게 부탁한 일의 진행 상황과 Nova·크요롱의 대화예요"
      actions={
        <>
          <span className="muted" id="museState">
            {open && inboxLine()}
          </span>
          <Button id="museAskTest" title="크요롱에게 [Nova] 연결 테스트 메일을 보내요" onClick={sendTestMail}>
            🦖 크요롱에게 테스트 요청
          </Button>
          <Button id="museCheck" onClick={() => museCheck(true)}>
            메일 확인
          </Button>
        </>
      }
    >
      <div className="ms-main">
        <RequestBoard open={open} />
        <KyorongChat open={open} />
      </div>
      <CallKyorong />
      <details className="ms-more">
        <summary>크요롱이 보낸 메일 자세히 보기</summary>
        <div className="pl-list" id="museList">
          {open && <NewsList />}
        </div>
      </details>
      <details className="ms-more">
        <summary>메일은 언제 확인하나요?</summary>
        <Disclaimer>
          대화는 실제로 주고받은 메일을 따라 자동으로 올라와요. Nova가 메일을 보내면 근무 중 30분 동안 1분마다 답장을 확인하고, 그
          밖에는 10분마다 확인해요(Claude 사용량은 메일을 읽고 정리할 때만 들어요). Nova는 출근·퇴근할 때와 특별 휴일 전날에
          크요롱에게 메일로 한 번씩 알려요. 처리를 마친 크요롱 메일은 Gmail에서 읽음 처리하고 받은편지함에서 숨겨요.
          크요롱(Muse)이 메일을 여는 때는 Muse 쪽 설정을 따라요.
        </Disclaimer>
      </details>
    </Dialog>
  );
}

const inboxLine = () =>
  inbox.busy ? "확인 중…" : museLit() ? "🦖 크요롱이 새 소식을 가져왔어요 · Nova가 확인해요" : "새 소식 없음";

/** 답장이 늦을 때 크요롱을 직접 부르는 칸 */
function CallKyorong() {
  const waiting = museWaiting().length > 0;
  return (
    <div className={`ms-call${waiting ? " on" : ""}`} id="museCall" hidden={!waiting && !callView.note}>
      <div className="ms-call-t">
        <b id="museCallHead">
          {callView.note ||
            (waiting
              ? "답장이 늦으면 크요롱을 직접 불러 보세요. 누르면 이 글이 복사되고 Muse가 열려요."
              : "누르면 이 글이 복사되고 Muse가 열려요. 붙여넣고 보내면 돼요.")}
        </b>
        <span id="museCallText">{museCallMsg()}</span>
      </div>
      <OutLink className="ms-call-b" id="museCallBtn" href="https://muse.ai" onClick={copyMuseCall}>
        🦖 크요롱 바로 부르기
      </OutLink>
    </div>
  );
}

/** 크요롱이 보낸 메일 목록 */
function NewsList() {
  const mails = museList();
  if (!mails.length)
    return <Empty>아직 Muse가 보낸 소식이 없어요. Muse에게 제목을 [Muse]로 시작해서 학교 메일로 보내 달라고 해 주세요.</Empty>;
  return mails.slice(0, 40).map((m) => <NewsItem key={m.id} mail={m} />);
}

function NewsItem({ mail: m }) {
  const read = m.status === "read";
  const held = m.status === "held";
  const [pill, label] = read
    ? m.failed
      ? ["error", "처리 못 함 · 메일 확인"]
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
