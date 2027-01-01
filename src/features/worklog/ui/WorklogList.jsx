import { STATE_LABEL } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { formatDay, formatTime, ymd } from "../../../core/time.js";
import { Button, ConfirmButton } from "../../../design-system/components/Button.jsx";
import { Empty } from "../../../design-system/components/Labels.jsx";
import { tone } from "../../../design-system/components/tone.js";
import {
  comingWorklogs,
  deleteWorklog,
  editWorklog,
  hasSeenWorklog,
  reuseWorklog,
  worklogDate,
  worklogMission,
  worklogTeam,
} from "../service/worklog.js";
import "./worklog.css";

/** 적어 둔 업무일지: 다가오는 날부터, 지난 것은 최근 것부터 40개까지. 다 끝낸 것은 퇴근할 때 지워진다. */
export function WorklogList() {
  const all = [...store.wlog.values()];
  if (!all.length) return <Empty>적어 둔 업무일지가 없어요. 안 적어도 퀴즈와 평소 업무는 그대로 해요.</Empty>;
  const coming = comingWorklogs();
  const past = all
    .filter((l) => !coming.includes(l))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  return [...coming, ...past].slice(0, 40).map((l) => <Worklog key={l.id} log={l} />);
}

/** 오늘 업무일지가 어디까지 갔는지 */
function todayState(log) {
  const seen = hasSeenWorklog(log);
  if (!seen) return "오늘 · 확인 전";
  return seen < worklogTeam(log).length ? "오늘 · 확인 중" : "오늘 · 곧 전달";
}

function Worklog({ log: l }) {
  const today = ymd(new Date());
  const sent = l.status === "sent";
  const missed = !sent && l.date < today;
  const state = sent ? `전달함 · ${formatTime(l.sentAt)}` : missed ? "실행 안 됨" : l.date === today ? todayState(l) : "예정";
  const weekday = "일월화수목금토"[new Date(l.date + "T12:00:00").getDay()];
  const team = worklogTeam(l).length;
  const seen = hasSeenWorklog(l);
  return (
    <article className="nb-item">
      <div className="nb-head">
        <h3 className="nb-title">
          {worklogDate(l.date)}({weekday}) 업무일지
        </h3>
        <span className={`wl-st${sent ? " done" : missed ? " warn" : ""}`}>{state}</span>
      </div>
      <WorklogTasks log={l} sent={sent} missed={missed} />
      <div className="nb-reads">
        <span className={`nb-reads-h${seen === team ? " all" : ""}`}>
          {seen === team ? "맡은 Crew 모두 확인 ✓" : "맡은 Crew 확인"} {seen}/{team}
        </span>
      </div>
      <div className="nb-meta">
        <span>
          {l.from === "meeting" ? "회의에서 정한 일" : "우기"} · {formatDay(l.createdAt)} 작성{l.err ? " · ⚠️ " + l.err : ""}
        </span>
        {sent || missed ? (
          <Button kind="" onClick={() => reuseWorklog(l)}>
            다시 쓰기
          </Button>
        ) : (
          <Button kind="" onClick={() => editWorklog(l)}>
            고치기
          </Button>
        )}
        <ConfirmButton kind="" armedClass="warn" ask="한 번 더 누르면 삭제" onConfirm={() => deleteWorklog(l)}>
          삭제
        </ConfirmButton>
      </div>
    </article>
  );
}

function WorklogTasks({ log, sent, missed }) {
  const mission = worklogMission(log);
  const progress = (id) => {
    const task = mission?.tasks?.find((t) => t.agent === id);
    if (task) return STATE_LABEL[task.status] || "";
    return sent && !mission ? "대기열" : "";
  };
  return (
    <ul className="wl-tasks">
      {worklogTeam(log).map((a) => {
        const readAt = log.reads?.[a.id];
        return (
          <li key={a.id}>
            <b>{a.name}</b>
            <span>{log.rows[a.id]}</span>
            <div className="wl-side">
              <em className={`wl-ck${readAt ? " on" : ""}`} style={tone(a.tone)}>
                {readAt ? `✓ 확인 ${formatTime(readAt)}` : missed ? "확인 안 함" : "확인 전"}
              </em>
              {progress(a.id) && <em>{progress(a.id)}</em>}
            </div>
          </li>
        );
      })}
      {log.common && (
        <li>
          <b>공통</b>
          <span>{log.common}</span>
          <em />
        </li>
      )}
    </ul>
  );
}
