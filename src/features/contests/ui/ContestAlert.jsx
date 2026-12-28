import { ui } from "../../../core/store.js";
import { isSafeUrl } from "../../../core/text.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { openPapers } from "../../papers/service/papers.js";
import { selectAgent } from "../../talk/service/talk.js";
import { dismissAlert } from "../service/deadlines.js";
import { openMyCal } from "../service/joins.js";
import "./contests.css";

/** 대회 마감·결과와 논문 재촉을 알리는 위쪽 알림 */
export function ContestAlert() {
  if (!ui.alert) return null;
  const { text, who, url, joinId, paper } = ui.alert;
  const leave = (go) => () => {
    dismissAlert();
    go?.();
  };
  return (
    <div id="alertToast" role="alert">
      <span className="who">{who}</span>
      <p>{text}</p>
      <div className="acts">
        {isSafeUrl(url) && <OutLink href={url}>공고 열기</OutLink>}
        <Button kind="" onClick={leave(() => (paper ? openPapers() : openMyCal(joinId)))}>
          {paper ? "🌙 Lunaria" : "✦ Astra C"}
        </Button>
        <Button kind="" onClick={leave(() => selectAgent(paper ? "paper" : "manager", true))}>
          {paper ? "Scout 톡" : "Nova 톡"}
        </Button>
        <Button kind="" onClick={leave()}>
          확인
        </Button>
      </div>
    </div>
  );
}
