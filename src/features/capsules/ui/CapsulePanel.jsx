import { Fragment, useEffect, useState } from "react";
import { CREW, CREW_LIST } from "../../../core/crew.js";
import { notify, ui } from "../../../core/store.js";
import { formatDay, ymd } from "../../../core/time.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { PanelTitle } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty, Stamp } from "../../../design-system/components/Labels.jsx";
import { monthLabel } from "../../../design-system/components/MonthCalendar.jsx";
import { crewTone } from "../../../design-system/components/tone.js";
import { clearCapsules, reviewLabel } from "../service/approval.js";
import { capsuleList, clearableCapsules, openCapsule, reviewOf, setCapsulePanel } from "../service/capsules.js";
import "./capsules.css";

/** STARCAPSULE: 업무 결과 결재함. 오른쪽에서 밀려 나온다. */
export function CapsulePanel() {
  const [armed, setArmed] = useState(null); // 지우려고 고른 캡슐들
  const kept = capsuleList().filter((x) => reviewOf(x) !== "rejected");
  const mine = ui.capAgent === "all" ? kept : kept.filter((x) => x.agent === ui.capAgent);
  const waiting = mine.filter((x) => reviewOf(x) !== "approved");
  const approved = mine.filter((x) => reviewOf(x) === "approved").sort(byApproval);
  const change = (part) => {
    Object.assign(ui, part);
    setArmed(null);
    notify();
  };
  const tabs = [
    ["pending", "결재 대기", waiting.length],
    ["approved", "승인 내역", approved.length],
  ];
  return (
    <section
      className={`panel slide${ui.capsulesOpen ? " open" : ""}`}
      id="capPanel"
      aria-label="StarCapsule 결재 파일함"
      aria-hidden={!ui.capsulesOpen}
    >
      <div className="panel-head">
        <PanelTitle title="STAR" accent="CAPSULE" sub="업무 결과 결재함" />
        <Button id="capClose" onClick={() => setCapsulePanel(false)}>
          닫기
        </Button>
      </div>
      <div className="filters">
        <div className="counts" id="counts" role="group" aria-label="결재 상태">
          {tabs.map(([key, name, n]) => (
            <Button key={key} kind="count" aria-pressed={ui.capFilter === key} onClick={() => change({ capFilter: key })}>
              {name}
              <b>{n}</b>
            </Button>
          ))}
        </div>
        <select id="capAgent" aria-label="Crew별 보기" value={ui.capAgent} onChange={(e) => change({ capAgent: e.target.value })}>
          <option value="all">모든 Crew</option>
          {CREW_LIST.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <ClearSeen armed={armed} setArmed={setArmed} />
      </div>
      <div className="cap-list" id="capList">
        {ui.capFilter === "approved" ? (
          <ApprovedList capsules={approved} armed={armed} />
        ) : (
          <WaitingList capsules={waiting} armed={armed} hasApproved={approved.length > 0} />
        )}
      </div>
      <Disclaimer>
        Crew들의 결과물은 AI가 만든 것이니 시험이나 과제에 쓰기 전에 교재와 강의로 확인하세요. Crew가 일할 때마다 이 페이지를 연
        사람의 Claude 사용량이 쓰입니다. 대화, 임무, 캡슐은 본인만 볼 수 있게 저장됩니다.
      </Disclaimer>
    </section>
  );
}

const approvedAt = (x) => String(x.reviewedAt || x.createdAt);
const byApproval = (a, b) => approvedAt(b).localeCompare(approvedAt(a));

/** 열어 본 캡슐 지우기. 한 번 누르면 지울 것을 흐리게 보여 주고, 6초 안에 다시 누르면 지운다. */
function ClearSeen({ armed, setArmed }) {
  const seen = clearableCapsules();
  useEffect(() => {
    if (!armed) return undefined;
    const timer = setTimeout(() => setArmed(null), 6000);
    return () => clearTimeout(timer);
  }, [armed, setArmed]);
  const press = () => {
    if (armed) clearCapsules(armed);
    setArmed(armed ? null : seen.map((x) => x.id));
  };
  return (
    <Button className={armed ? "arm" : ""} id="capClear" hidden={!seen.length && !armed} onClick={press}>
      {armed ? `한 번 더 누르면 ${armed.length}개 삭제 (되돌릴 수 없어요)` : `열어 본 캡슐 지우기 (${seen.length})`}
    </Button>
  );
}

function WaitingList({ capsules, armed, hasApproved }) {
  if (!capsules.length)
    return (
      <Empty>
        {hasApproved
          ? "결재할 캡슐이 없어요. 지난 결과물은 '승인 내역'에서 월별로 볼 수 있어요."
          : "아직 올라온 캡슐이 없어요. Crew에게 임무를 주면 결과물이 여기로 결재 요청돼요."}
      </Empty>
    );
  return capsules.map((x) => <CapsuleRow key={x.id} capsule={x} gone={armed?.includes(x.id)} />);
}

const monthOf = (x) => ymd(new Date(approvedAt(x))).slice(0, 7);

/** 승인한 것은 월별로 접어 둔다. 처음에는 가장 최근 달만 열려 있다. */
function ApprovedList({ capsules, armed }) {
  if (!capsules.length) return <Empty>아직 승인한 캡슐이 없어요.</Empty>;
  const months = [...new Set(capsules.map(monthOf))];
  ui.capMonths ||= new Set([months[0]]);
  return months.map((month) => {
    const open = ui.capMonths.has(month);
    const list = capsules.filter((x) => monthOf(x) === month);
    const toggle = () => {
      if (open) ui.capMonths.delete(month);
      else ui.capMonths.add(month);
      notify();
    };
    return (
      <Fragment key={month}>
        <button type="button" className="cap-month" aria-expanded={open} onClick={toggle}>
          <b>
            {open ? "▾" : "▸"} {monthLabel(month)}
          </b>
          <span>{list.length}건</span>
        </button>
        {open && list.map((x) => <CapsuleRow key={x.id} capsule={x} gone={armed?.includes(x.id)} />)}
      </Fragment>
    );
  });
}

function CapsuleRow({ capsule: x, gone }) {
  const review = reviewOf(x);
  const when = review === "approved" && x.reviewedAt ? `승인 ${formatDay(x.reviewedAt)}` : formatDay(x.createdAt);
  return (
    <button type="button" className={`cap-row${gone ? " gone" : ""}`} style={crewTone(x.agent)} onClick={() => openCapsule(x.id)}>
      <span className="bar-tone" />
      <div>
        <div className="t">{x.title}</div>
        <div className="s">
          {x.isFile ? "파일 · " + (x.filename || "") : x.kind || "캡슐"} · {CREW[x.agent]?.name || ""} ·{" "}
          <em>
            {when}
            {x.version > 1 ? ` · v${x.version}` : ""}
          </em>
          {review === "pending" && x.seenAt && <span className="seen"> · 열어 봄</span>}
        </div>
      </div>
      <Stamp review={review}>{reviewLabel(x)}</Stamp>
    </button>
  );
}
