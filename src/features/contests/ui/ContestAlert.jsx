import { ui } from "../../../core/store.js";
import { isSafeUrl } from "../../../core/text.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { selectAgent } from "../../talk/service/talk.js";
import { dismissAlert } from "../service/deadlines.js";
import { openMyCal } from "../service/joins.js";
import "./contests.css";

/** 마감이나 결과를 알리는 위쪽 알림 */
export function ContestAlert() {
  if (!ui.alert) return null;
  const { text, who, url, joinId } = ui.alert;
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
        <Button kind="" onClick={leave(() => openMyCal(joinId))}>
          ✦ Astra C
        </Button>
        <Button kind="" onClick={leave(() => selectAgent("manager", true))}>
          Nova 톡
        </Button>
        <Button kind="" onClick={leave()}>
          확인
        </Button>
      </div>
    </div>
  );
}
