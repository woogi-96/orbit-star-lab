import { ui } from "../../core/store.js";
import { closeDialogs } from "../../features/navigation/service/navigation.js";
import { Button } from "./Button.jsx";

/** 사무실 위에 뜨는 큰 창. 내용은 닫혀 있어도 남아 있어서 쓰던 글이 지워지지 않는다. */
export function Dialog({ id, label, title, accent, sub, actions, children }) {
  return (
    <section className="panel dialog" id={id} role="dialog" aria-label={label} hidden={ui.dialog !== id}>
      <div className="panel-head">
        <PanelTitle title={title} accent={accent} sub={sub} />
        <div className="head-right">
          {actions}
          <Button onClick={closeDialogs}>닫기</Button>
        </div>
      </div>
      {children}
    </section>
  );
}

/** 창 이름. accent는 하늘색으로 쓴다. */
export const PanelTitle = ({ title, accent, sub }) => (
  <div className="brand">
    <h2>
      {title}
      <i>{accent}</i>
    </h2>
    <span>{sub}</span>
  </div>
);

export const isDialogOpen = (id) => ui.dialog === id;
