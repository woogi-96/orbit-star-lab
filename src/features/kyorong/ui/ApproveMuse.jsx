import { OutLink } from "../../../design-system/components/Button.jsx";
import { approvals, callView, copyMuseCall, museCallMsg, pickApproval } from "../service/chat.js";

/** 뮤즈에게 허락하기: 부탁을 읽고 고르면 허락하는 글이 복사되고 Muse가 열린다. 보내기는 우기가 직접 한다. */
export function ApproveMuse() {
  const list = approvals();
  const text = museCallMsg();
  return (
    <section className={`ms-call${list.length ? " on" : ""}`} id="museCall" hidden={!list.length && !callView.note}>
      <div className="ms-call-t">
        <b id="museCallHead">
          {callView.note || "뮤즈는 우기가 허락해야 일을 시작해요. 부탁을 읽어 보고, 괜찮은 것만 골라서 허락해 주세요."}
        </b>
        <ul className="ms-ok">
          {list.map((x) => (
            <li key={x.id}>
              <label>
                <input type="checkbox" checked={x.on} onChange={(e) => pickApproval(x.id, e.target.checked)} />
                {x.name}
              </label>
              {(x.task || x.files) && (
                <details>
                  <summary>부탁 내용 보기</summary>
                  {x.task && <p>{x.task}</p>}
                  {x.files && <p>함께 보낸 파일: {x.files}</p>}
                </details>
              )}
            </li>
          ))}
        </ul>
        {text && (
          <details>
            <summary>복사되는 글 보기</summary>
            <span id="museCallText">{text}</span>
          </details>
        )}
      </div>
      {text && (
        <OutLink className="ms-call-b" id="museCallBtn" href="https://muse.ai" onClick={copyMuseCall}>
          🦖 뮤즈에게 허락하기
        </OutLink>
      )}
    </section>
  );
}
