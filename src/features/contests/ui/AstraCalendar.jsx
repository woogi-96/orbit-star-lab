import { Fragment, useRef, useState } from "react";
import { CREW } from "../../../core/crew.js";
import { openDialog } from "../../../core/navigation.js";
import { notify, store } from "../../../core/store.js";
import { isSafeUrl } from "../../../core/text.js";
import { isDate, ymd } from "../../../core/time.js";
import { Button, ConfirmButton, OutLink } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty } from "../../../design-system/components/Labels.jsx";
import { MonthGrid, MonthTabs, dotDate, monthLabel } from "../../../design-system/components/MonthCalendar.jsx";
import { tone } from "../../../design-system/components/tone.js";
import {
  EV_TONE,
  RESULT_LABEL,
  astraView,
  daysLeft,
  markSubmitted,
  myEvents,
  setResult,
  toggleJoin,
  unmarkSubmitted,
} from "../service/joins.js";
import { PLANNING } from "../service/plan.js";
import "./contests.css";

const LEGEND = [
  ["접수 시작 · ", EV_TONE.start],
  ["마감 · ", EV_TONE.end],
  ["결과 발표", EV_TONE.result],
];

/** ASTRA C: 내가 참여하는 대회의 일정과 Nova의 준비 계획 */
export function AstraCalendar() {
  return (
    <Dialog
      id="myCalPanel"
      label="Astra C 대회 일정"
      title="ASTRA "
      accent="C"
      sub="내가 참여하는 대회 일정"
      actions={
        <Button id="myCalFind" onClick={() => openDialog("calPanel")}>
          대회 찾기
        </Button>
      }
    >
      {isDialogOpen("myCalPanel") && <AstraBody />}
      <Disclaimer>
        {LEGEND.map(([name, color]) => (
          <Fragment key={name}>
            <i className="lg" style={tone(color)} />
            {name}
          </Fragment>
        ))}
        . Nova의 준비 할 일은 아래 대회 이름을 누르면 보여요. 알림은 마감 7일 전·2일 전·당일과 준비 할 일 날짜에 울려요(페이지가
        열려 있을 때).
      </Disclaimer>
    </Dialog>
  );
}

function AstraBody() {
  const events = myEvents().filter((e) => e.type !== "todo");
  const today = ymd(new Date());
  const thisMonth = today.slice(0, 7);
  const months = [...new Set([thisMonth, ...events.map((e) => e.date.slice(0, 7)).filter((m) => m >= thisMonth)])].sort();
  if (!months.includes(astraView.month)) Object.assign(astraView, { month: months[0], day: null });
  const { month, day } = astraView;
  const change = (part) => {
    Object.assign(astraView, part);
    notify();
  };
  const describe = (key) => {
    const hits = events.filter((e) => e.date === key);
    if (!hits.length) return null;
    const texts = hits.map((e) => e.text);
    return { title: texts.join("\n"), label: texts.join(", "), dots: hits.slice(0, 4).map((e) => ({ tone: EV_TONE[e.type] })) };
  };
  return (
    <>
      <MonthTabs
        id="myCalMonths"
        selected={month}
        onSelect={(key) => change({ month: key, day: null })}
        months={months.map((key) => ({
          key,
          label: monthLabel(key),
          count: events.filter((e) => e.date.startsWith(key)).length || "",
        }))}
      />
      <div className="cal-body">
        <MonthGrid id="myCalGrid" month={month} selected={day} onSelect={(key) => change({ day: key })} dayInfo={describe} />
        <div className="cal-list" id="myCalList">
          {store.joins.size ? (
            <>
              <Upcoming events={day ? events.filter((e) => e.date === day) : events.filter((e) => e.date >= today).slice(0, 8)} />
              <div className="my-sec">참여하는 대회</div>
              {joinedContests().map(({ join, contest }) => (
                <JoinedContest key={join.id} join={join} contest={contest} />
              ))}
            </>
          ) : (
            <Empty>
              참여하는 대회가 없어요. '대회 찾기'에서 참여하기를 누르면 여기에 그 대회 일정이 생기고 Nova가 준비 계획을 세워요.
            </Empty>
          )}
        </div>
      </div>
    </>
  );
}

const joinedContests = () =>
  [...store.joins.values()]
    .map((join) => ({ join, contest: store.contests.get(join.id) || join }))
    .sort((a, b) => String(a.contest.end || a.join.end).localeCompare(String(b.contest.end || b.join.end)));

function Upcoming({ events }) {
  const { day } = astraView;
  const open = (id) => {
    astraView.focus = id;
    notify();
    setTimeout(() => document.getElementById("myc-" + id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 30);
  };
  return (
    <>
      <div className="my-sec">{day ? `${+day.slice(5, 7)}월 ${+day.slice(8)}일 일정` : "다가오는 일정"}</div>
      {!events.length && <Empty>남은 일정이 없어요.</Empty>}
      {events.map((e, i) => {
        const left = daysLeft(e.date);
        return (
          <button key={i} type="button" className="my-ev" style={tone(EV_TONE[e.type])} onClick={() => open(e.id)}>
            <span className="d">{left === 0 ? "오늘" : left > 0 ? `D-${left}` : `${-left}일 전`}</span>
            <span className="t">{e.text}</span>
            <span className="w">
              {+e.date.slice(5, 7)}.{+e.date.slice(8)}
            </span>
          </button>
        );
      })}
    </>
  );
}

function JoinedContest({ join: j, contest: c }) {
  const end = c.end || j.end;
  const left = daysLeft(end);
  const [entrant, setEntrant] = useState("");
  const [open, setOpen] = useState(astraView.focus === j.id);
  const asked = useRef(astraView.focus);
  if (asked.current !== astraView.focus) {
    asked.current = astraView.focus;
    setOpen(astraView.focus === j.id);
  }
  return (
    <details className="my-contest" id={"myc-" + j.id} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <b>{c.name || j.name}</b>
        <span className="dd">{left < 0 ? "마감됨" : left === 0 ? "오늘 마감" : `D-${left}`}</span>
        <span className="muted">마감 {dotDate(end)}</span>
        {j.submittedAt && <span className="done">{RESULT_LABEL[j.resultStatus] || "참가 완료"}</span>}
      </summary>
      <div className="my-body">
        <Plan join={j} />
        {j.submittedAt && <ContestResult join={j} />}
        <div className="my-acts">
          {!j.submittedAt && (
            <>
              <input
                className="entrant"
                placeholder="응모 이름·팀명 (선택, 결과 명단 확인용)"
                maxLength={40}
                value={entrant}
                onChange={(e) => setEntrant(e.target.value)}
              />
              <button
                type="button"
                className="my-done"
                title="접수(제출)를 마쳤으면 누르세요. Finder가 결과 발표일과 결과를 확인해 알려 줘요."
                onClick={() => markSubmitted(j, c, entrant)}
              >
                참가 완료 ✓
              </button>
            </>
          )}
          {isSafeUrl(c.url) && (
            <OutLink className="ghost tiny" href={c.url}>
              공고 열기 ↗
            </OutLink>
          )}
          <ConfirmButton className="tiny" ask="한 번 더 누르면 취소" onConfirm={() => toggleJoin(c)}>
            참여 취소
          </ConfirmButton>
          {j.submittedAt && (
            <ConfirmButton className="tiny" ask="한 번 더 누르면 취소" onConfirm={() => unmarkSubmitted(j)}>
              참가 완료 취소
            </ConfirmButton>
          )}
        </div>
      </div>
    </details>
  );
}

function Plan({ join }) {
  const plan = join.plan;
  if (PLANNING.has(join.id)) return <p className="muted">Nova가 직원들에게 물어 준비 계획을 세우는 중이에요…</p>;
  if (!plan) return <p className="muted">아직 준비 계획이 없어요.</p>;
  return (
    <>
      {plan.summary && <p>{plan.summary}</p>}
      <PlanList title="필요한 역량" items={plan.skills} />
      <PlanList
        title="직원별 준비 (Nova가 물어본 내용)"
        items={plan.crew}
        render={(x) => (
          <>
            <b>{CREW[x.agent]?.name || x.agent} </b>
            {x.needs || ""}
            {x.prep?.length ? " → " + x.prep.join(" · ") : ""}
          </>
        )}
      />
      <PlanList
        title="준비 일정"
        className="my-tl"
        items={plan.timeline}
        render={(x) => (
          <>
            <span className="w">{x.when || ""}</span> {x.todo}
            {CREW[x.owner] ? ` (${CREW[x.owner].name})` : ""}
          </>
        )}
      />
      <PlanList title="공고에서 꼭 확인할 것" items={plan.check} />
    </>
  );
}

const PlanList = ({ title, className, items, render = (x) => x }) =>
  items?.length > 0 && (
    <>
      <h4>{title}</h4>
      <ul className={className}>
        {items.map((x, i) => (
          <li key={i}>{render(x)}</li>
        ))}
      </ul>
    </>
  );

/** 제출한 대회의 결과. Finder가 찾은 내용을 보여 주고, 발표가 났으면 수상 여부를 묻는다. */
function ContestResult({ join: j }) {
  const known = isDate(j.resultDate);
  const left = known ? daysLeft(j.resultDate) : null;
  const settled = j.resultStatus === "won" || j.resultStatus === "notwon";
  const announced = j.resultStatus === "announced" || j.resultStatus === "found" || (known && left <= 0);
  return (
    <div className="my-result">
      <h4>결과 (Finder 확인)</h4>
      <p>
        {known
          ? `발표일 ${dotDate(j.resultDate)}${left > 0 ? ` (D-${left})` : left === 0 ? " (오늘)" : ""}${j.resultDateText ? ` · 공고: ${j.resultDateText}` : ""}`
          : "발표일: Finder가 공고에서 찾는 중이에요 (매일 10:30 확인)."}
      </p>
      {j.resultText && <p>{j.resultText}</p>}
      {isSafeUrl(j.resultUrl) && (
        <OutLink className="ghost tiny" href={j.resultUrl}>
          결과 발표 페이지 ↗
        </OutLink>
      )}
      {!settled && announced && (
        <div className="my-acts">
          <Button className="tiny" onClick={() => setResult(j, "won")}>
            수상했어요 🎉
          </Button>
          <Button className="tiny" onClick={() => setResult(j, "notwon")}>
            아쉽게 미수상
          </Button>
        </div>
      )}
      <p className="muted">
        참가 완료 {dotDate(String(j.submittedAt).slice(0, 10))}
        {j.entrant ? ` · 응모 이름 ${j.entrant}` : ""}
        {j.resultCheckedAt ? ` · 마지막 확인 ${dotDate(String(j.resultCheckedAt).slice(0, 10))}` : ""}
      </p>
    </div>
  );
}
