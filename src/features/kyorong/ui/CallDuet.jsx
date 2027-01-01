import { OutLink } from "../../../design-system/components/Button.jsx";
import { claudeCall, duetWaiting } from "../service/claude-code.js";
import { copyDuetCall, duetCallMsg } from "../service/duet.js";

/** 클로드 듀엣에게 알리기: 누르면 부탁을 가져가라는 글이 복사되고 Claude Duet이 열린다. 보내기는 우기가 직접 한다. */
export function CallDuet() {
  const list = duetWaiting();
  const text = duetCallMsg();
  return (
    <section className="ms-call cc on" id="duetCall" hidden={!list.length}>
      <div className="ms-call-t">
        <b>{claudeCall.note || `클로드 듀엣이 맡은 부탁이 ${list.length}개 있어요. 읽어 보고 듀엣에게 알려 주세요.`}</b>
        <ul className="ms-ok">
          {list.map((q) => (
            <li key={q.id}>
              <details>
                <summary>{q.name}</summary>
                <p>{q.task}</p>
                {q.files && <p>함께 보낸 파일: {q.files.join(", ")}</p>}
              </details>
            </li>
          ))}
        </ul>
        <details>
          <summary>복사되는 글 보기</summary>
          <span id="duetCallText">{text}</span>
        </details>
      </div>
      <OutLink className="ms-call-b" id="duetCallBtn" href="https://claude.ai/duet" onClick={copyDuetCall}>
        듀엣에게 알리기
      </OutLink>
    </section>
  );
}
