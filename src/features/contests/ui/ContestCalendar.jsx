import { Fragment } from "react";
import { store } from "../../../core/store.js";
import { hostOf, isSafeUrl } from "../../../core/text.js";
import { isDate, ymd } from "../../../core/time.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty } from "../../../design-system/components/Labels.jsx";
import { MonthGrid, MonthTabs, dotDate, monthLabel } from "../../../design-system/components/MonthCalendar.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { CENTER } from "../../library/service/center.js";
import { selectAgent } from "../../talk/service/talk.js";
import { academicList } from "../service/academic.js";
import { KIND_TONE, activeContests, calendarView, monthsOf, showCalendar } from "../service/contests.js";
import { daysLeft, toggleJoin } from "../service/joins.js";
import "./contests.css";

const SCOPES = [
  ["all", "통합 일정"],
  ["academic", "학사일정"],
  ["contest", "공모전 일정"],
];
/** 이 보기에 이 일정이 들어가는가 */
const inScope = (scope, isAcademic) => scope === "all" || (scope === "academic") === isAcademic;
/** 목록에서 놓일 날: 대회는 마감일, 학사일정은 시작일(이미 시작했으면 오늘) */
const listDay = (event) => {
  if (!event.academic) return event.end;
  const today = ymd(new Date());
  return isDate(event.start) && event.start > today ? event.start : isDate(event.start) ? today : event.end;
};

/** ORBIT CALENDAR: 학교 학사일정과 Finder가 찾아온 대회. 함께 보거나 따로 본다. */
export function ContestCalendar() {
  return (
    <Dialog
      id="calPanel"
      label="학사일정과 공모전 일정"
      title="ORBIT "
      accent="CALENDAR"
      sub="학교 학사일정과 Finder가 찾아온 대회 · 참여하기를 누르면 ASTRA C로"
      actions={
        <Button id="calAsk" onClick={() => selectAgent("finder", true)}>
          Finder에게 묻기
        </Button>
      }
    >
      {isDialogOpen("calPanel") && <CalendarBody />}
      <Disclaimer>
        일정은 Finder가 공개된 공고에서 모은 것입니다. 대회를 누르면 공고 사이트가 새 탭으로 열려요. 지원 전에 공식 페이지에서
        날짜와 참가 자격을 꼭 확인하세요.
      </Disclaimer>
    </Dialog>
  );
}

function CalendarBody() {
  const { scope } = calendarView;
  const everything = [...activeContests(), ...academicList()].sort((a, b) => listDay(a).localeCompare(listDay(b)));
  const events = everything.filter((e) => inScope(scope, !!e.academic));
  const thisMonth = ymd(new Date()).slice(0, 7);
  const byMonth = groupByMonth(events, thisMonth);
  if (calendarView.month !== "all" && !byMonth.has(calendarView.month)) Object.assign(calendarView, { month: "all", day: null });
  const { month, day } = calendarView;
  const isAll = month === "all";
  const shownMonth = isAll ? thisMonth : month;
  const inMonth = byMonth.get(shownMonth) || [];
  const onDay = (key) => inMonth.filter((c) => c.end === key || c.start === key);
  const months = [...byMonth.keys()].sort();
  return (
    <>
      <div className="cal-top">
        <div className="cal-scopes" id="calScope" role="group" aria-label="일정 종류">
          {SCOPES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => showCalendar({ scope: key, month: "all", day: null })}
            >
              {label}
              <b>{everything.filter((e) => inScope(key, !!e.academic)).length}</b>
            </button>
          ))}
        </div>
        <div className="cal-legend">
          {Object.entries(KIND_TONE)
            .filter(([kind]) => inScope(scope, kind === "학사일정"))
            .map(([kind, color]) => (
              <span key={kind} style={tone(color)}>
                {kind}
              </span>
            ))}
        </div>
      </div>
      <MonthTabs
        id="calMonths"
        selected={month}
        onSelect={(key) => showCalendar({ month: key, day: null })}
        months={[
          { key: "all", label: "전체", count: events.length },
          ...(months.length ? months : [thisMonth]).map((key) => ({
            key,
            label: monthLabel(key),
            count: (byMonth.get(key) || []).length,
          })),
        ]}
      />
      <div className="cal-body">
        <MonthGrid
          id="calGrid"
          month={shownMonth}
          caption={isAll && monthLabel(shownMonth)}
          selected={day}
          onSelect={(key) => showCalendar({ day: key })}
          dayInfo={(key) => describeDay(onDay(key), key)}
        />
        <div className="cal-list" id="calList">
          <EventList events={day ? onDay(day) : isAll ? events : inMonth} grouped={isAll && !day} scope={scope} />
        </div>
      </div>
    </>
  );
}

function groupByMonth(events, from) {
  const months = new Map();
  events.forEach((event) =>
    monthsOf(event)
      .filter((key) => key >= from)
      .forEach((key) => months.set(key, [...(months.get(key) || []), event])),
  );
  return months;
}

function describeDay(events, key) {
  if (!events.length) return null;
  const title = events
    .map((c) => (c.academic ? `학사 · ${c.name}` : `${c.end === key ? "마감" : "시작"} · ${c.name}`))
    .join("\n");
  return {
    title,
    label: title.replace(/\n/g, ", "),
    dots: events.slice(0, 3).map((c) => ({
      tone: KIND_TONE[c.kind] || "#6fd6e0",
      className: store.joins.get(c.id)?.submittedAt ? "join done" : store.joins.has(c.id) ? "join" : "",
    })),
  };
}

const EMPTY = {
  all: "이 달에 등록된 일정이 없습니다. Finder에게 대회 공고를 붙여 주면 일정에 올려요.",
  academic: "다가오는 학사일정이 없습니다. Nova가 매주 학교 홈페이지에서 새 일정을 확인해요.",
  contest:
    "이 달에 등록된 대회가 없습니다. Finder에게 대회 공고를 붙여 주거나, Claude Code에 'Finder 일정 업데이트'를 요청하세요.",
};

function EventList({ events, grouped, scope }) {
  if (!events.length) return <Empty>{!store.loaded && store.db ? "일정을 불러오는 중입니다." : EMPTY[scope]}</Empty>;
  return events.map((event, i) => {
    const month = listDay(event).slice(0, 7);
    const isFirst = grouped && (!i || !listDay(events[i - 1]).startsWith(month));
    return (
      <Fragment key={event.id}>
        {isFirst && (
          <div className="my-sec">
            {monthLabel(month)}
            {scope === "contest" ? " 마감" : ""} · {events.filter((x) => listDay(x).startsWith(month)).length}개
          </div>
        )}
        {event.academic ? <AcademicEvent event={event} /> : <ContestRow contest={event} />}
      </Fragment>
    );
  });
}

/** 카드. 주소가 https면 누르면 공고가 새 탭으로 열린다. */
function EventCard({ event, className = "", children }) {
  const props = { className: `event ${className}`.trim(), style: tone(KIND_TONE[event.kind] || "#6fd6e0") };
  return isSafeUrl(event.url) ? (
    <OutLink {...props} href={event.url}>
      {children}
    </OutLink>
  ) : (
    <div {...props}>{children}</div>
  );
}

const EventDate = ({ label, day, left }) => (
  <div className="ev-date">
    <span>{label}</span>
    <b>{+day.slice(8, 10)}</b>
    <em>{left}</em>
  </div>
);

function AcademicEvent({ event: c }) {
  const first = isDate(c.start) ? c.start : c.end;
  const left = daysLeft(first);
  return (
    <EventCard event={c} className="acad">
      <EventDate label={`${+first.slice(5, 7)}월`} day={first} left={left > 0 ? `D-${left}` : "진행 중"} />
      <div className="ev-body">
        <div className="ev-top">
          <span className="ev-kind">학사일정</span>
          <span className="ev-name">{c.name}</span>
        </div>
        <div className="ev-meta">
          {CENTER.gradFull} · {c.start && c.start !== c.end ? `${dotDate(c.start)} ~ ` : ""}
          {dotDate(c.end)}
        </div>
        <div className="ev-link">학교 학사일정 열기 ↗</div>
      </div>
    </EventCard>
  );
}

function ContestRow({ contest: c }) {
  const left = daysLeft(c.end);
  const join = store.joins.get(c.id);
  const facts = [
    c.host,
    isDate(c.start) ? `${dotDate(c.start)} ~ ${dotDate(c.end)}` : `마감 ${dotDate(c.end)}`,
    c.online,
    c.individual && `개인 참가 ${c.individual}`,
    c.prize,
  ];
  return (
    <div className="ev-row">
      <EventCard event={c}>
        <EventDate label={`${+c.end.slice(5, 7)}월 마감`} day={c.end} left={left <= 0 ? "D-day" : `D-${left}`} />
        <div className="ev-body">
          <div className="ev-top">
            <span className="ev-kind">{c.kind || "대회"}</span>
            <span className="ev-name">{c.name}</span>
            {join && (
              <span className={`ev-joined${join.submittedAt ? " done" : ""}`}>{join.submittedAt ? "제출 완료" : "참여 중"}</span>
            )}
          </div>
          <div className="ev-meta">{facts.filter(Boolean).join(" · ")}</div>
          {c.note && <div className="ev-meta">{c.note}</div>}
          {c.verified === false && (
            <div className="ev-warn">공고마다 일정이 다르게 나와 있어요. 공식 페이지에서 꼭 확인하세요.</div>
          )}
          <div className="ev-link">{isSafeUrl(c.url) ? `${hostOf(c.url)} 공고 열기 ↗` : "공고 주소 없음"}</div>
        </div>
      </EventCard>
      <JoinButton contest={c} join={join} />
    </div>
  );
}

function JoinButton({ contest, join }) {
  const submitted = !!join?.submittedAt;
  const [label, hint, title] = submitted
    ? [
        "제출 완료 ✓",
        "결과는 Finder가 확인",
        "접수(제출)를 마친 대회예요. 참가 완료를 취소하려면 Astra C에서 '참가 완료 취소'를 누르세요.",
      ]
    : join
      ? ["참여 중 ✓", "누르면 취소", "참여를 취소합니다"]
      : [
          "참여하기",
          "Astra C에 추가",
          "✦ Astra C(벽의 별자리 책)에 추가돼요. Nova가 직원들에게 물어 준비 일정을 세우고 마감 7일·2일 전·당일에 알려 줘요 (Claude 사용량 1회)",
        ];
  return (
    <button
      type="button"
      className={`ev-join${submitted ? " done" : ""}`}
      aria-pressed={!!join}
      aria-disabled={submitted || undefined}
      title={title}
      onClick={submitted ? undefined : () => toggleJoin(contest)}
    >
      {label}
      <small>{hint}</small>
    </button>
  );
}
