import { CREW, STATE_LABEL } from "../../core/crew.js";
import { hasOrder } from "../../features/missions/service/missions.js";
import { crewTone } from "./tone.js";

/** 상태 알약: idle · queued · running · done · error · stopped · resv */
export const Pill = ({ state, children }) => <span className={`pill ${state}`}>{children}</span>;

/** 결재 도장: draft · pending · approved · rejected */
export const Stamp = ({ review, ...rest }) => <span className={`stamp ${review}`} {...rest} />;

/** 목록이 비었을 때의 안내 */
export const Empty = ({ children }) => <p className="listempty">{children}</p>;

/** 창 아래 작은 안내 */
export const Disclaimer = ({ children }) => <p className="disclaimer">{children}</p>;

/** 버튼 안의 개수. 0이면 비운다. */
export const Count = ({ id, n, className }) => (
  <span id={id} className={className}>
    {n || ""}
  </span>
);

/** 업무를 맡은 Crew와 상태 */
export const TaskChips = ({ mission }) => (
  <div className="tasks">
    {mission.tasks.map((t, i) => (
      <span key={i} className="task-chip" style={crewTone(t.agent)} title={t.task}>
        {t.no && hasOrder(mission) ? t.no + ". " : ""}
        {CREW[t.agent]?.name || t.agent}
        <i>{STATE_LABEL[t.status] || t.status}</i>
      </span>
    ))}
  </div>
);
