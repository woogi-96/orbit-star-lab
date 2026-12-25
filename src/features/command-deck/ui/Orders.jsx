import { CREW, STATE_LABEL } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { goalExtra, goalHead } from "../../../core/text.js";
import { formatDay } from "../../../core/time.js";
import { ReservedIcon } from "../../../design-system/components/Avatar.jsx";
import { Button, ConfirmButton } from "../../../design-system/components/Button.jsx";
import { Empty, Pill } from "../../../design-system/components/Labels.jsx";
import { crewTone } from "../../../design-system/components/tone.js";
import { capsuleList, openCapsule } from "../../capsules/service/capsules.js";
import { afterLine } from "../../missions/service/after-approval.js";
import { hasOrder, missionList } from "../../missions/service/missions.js";
import { cancelHeld, heldMessages } from "../../missions/service/queue.js";
import { selectAgent } from "../../talk/service/talk.js";
import { startHeldFromDeck } from "../service/command-deck.js";

const MISSION_LABEL = { planning: "배정 중", running: "진행 중", done: "완료", error: "오류", stopped: "중단" };
const MISSION_PILL = { planning: "running", running: "running", done: "done", error: "error", stopped: "stopped" };

/** 지시 현황: 기다리는 예약과 최근 업무 여섯 개 */
export function Orders() {
  const held = heldMessages();
  const missions = missionList()
    .filter((m) => m.chat === "manager")
    .slice(0, 6);
  return (
    <div className="orders">
      <div className="cmd-label">지시 현황</div>
      <div className="orders-list" id="orders">
        {!held.length && !missions.length && (
          <Empty>아직 지시한 업무가 없습니다. 왼쪽에 업무를 적고 Nova에게 지시해 보세요.</Empty>
        )}
        {held.map((m) => (
          <HeldOrder key={m.id} message={m} />
        ))}
        {missions.map((m) => (
          <MissionOrder key={m.id} mission={m} />
        ))}
      </div>
    </div>
  );
}

function HeldOrder({ message: m }) {
  return (
    <div className="order">
      <div className="order-top">
        <div className="order-goal">
          {m.agent !== "manager" ? CREW[m.agent]?.name + " · " : ""}
          {goalHead(m.text)}
        </div>
        {m.reserved ? (
          <Pill state="resv">
            <ReservedIcon />
            예약
          </Pill>
        ) : (
          <Pill state="queued">{m.queued ? "대기 중" : "휴게 후 시작"}</Pill>
        )}
      </div>
      {goalExtra(m.text) && <div className="order-extra">{goalExtra(m.text)}</div>}
      <div className="starter">
        <Button kind="tiny" onClick={() => startHeldFromDeck(m)}>
          지금 바로 처리
        </Button>
        <ConfirmButton kind="tiny" ask="한 번 더 누르면 취소" onConfirm={() => cancelHeld(m)}>
          예약 취소
        </ConfirmButton>
      </div>
      <div className="order-meta">
        {formatDay(m.createdAt)} 지시 ·{" "}
        {m.queued ? "앞 업무가 끝나면 순서대로 처리" : m.reserved ? "다음 출근 10:00에 처리" : "휴게가 끝나면 처리"}
      </div>
    </div>
  );
}

function MissionOrder({ mission: m }) {
  const tasks = m.tasks || [];
  const done = tasks.filter((t) => t.status === "done").length;
  const percent = m.status === "done" ? 100 : tasks.length ? Math.round((done / tasks.length) * 100) : 6;
  const report = capsuleList().find((x) => x.missionId === m.id && x.kind === "종합 보고서");
  const live = store.live.get(m.id);
  return (
    <div className="order">
      <div className="order-top">
        <div className="order-goal">{goalHead(m.goal)}</div>
        <Pill state={MISSION_PILL[m.status] || "idle"}>{MISSION_LABEL[m.status] || m.status}</Pill>
      </div>
      {goalExtra(m.goal) && <div className="order-extra">{goalExtra(m.goal)}</div>}
      <div className="progress">
        <i style={{ width: `${percent}%` }} />
      </div>
      {tasks.length > 0 && <TaskChips mission={m} />}
      {(m.after || []).map((x, i) => (
        <div key={i} className="order-after">
          Nova 이어서 할 일: {afterLine(x)}
        </div>
      ))}
      <div className="order-meta">
        {formatDay(m.createdAt)} · Crew {tasks.filter((t) => t.agent !== "manager").length}명 · 완료 {done}/{tasks.length || "-"}
      </div>
      <div className="starter">
        <Button kind="tiny" onClick={() => selectAgent("manager", true)}>
          대화 보기
        </Button>
        {report && (
          <Button kind="tiny" onClick={() => openCapsule(report.id)}>
            종합 보고서 열기
          </Button>
        )}
        {live && (
          <Button kind="tiny" className="danger" onClick={() => live.ctl.abort()}>
            중단
          </Button>
        )}
      </div>
    </div>
  );
}

/** 업무를 맡은 Crew와 상태 */
const TaskChips = ({ mission }) => (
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
