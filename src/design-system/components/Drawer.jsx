import { ui } from "../../core/store.js";
import { closeDrawers } from "../../features/navigation/service/navigation.js";
import { Button } from "./Button.jsx";

/** 오른쪽에서 열리는 서랍 */
export function Drawer({ id, label, className = "", head, children }) {
  return (
    <aside className={`drawer ${className}`.trim()} id={id} hidden={ui.drawer !== id} aria-label={label}>
      <div className="drawer-head">
        <div>{head}</div>
        <Button onClick={closeDrawers}>닫기</Button>
      </div>
      {children}
    </aside>
  );
}

/** 서랍 뒤를 가리는 막. 누르면 서랍이 닫힌다. */
export const Veil = () => <div className="veil" id="veil" hidden={!ui.drawer} onClick={closeDrawers} />;
