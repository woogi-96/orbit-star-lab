import { useState } from "react";
import { CREW, CREW_LIST } from "../../../core/crew.js";
import { requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { formatDay } from "../../../core/time.js";
import { Button, ConfirmButton } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Count, Empty } from "../../../design-system/components/Labels.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { comingWorklogs, worklogState } from "../../worklog/service/worklog.js";
import { WorklogForm } from "../../worklog/ui/WorklogForm.jsx";
import { WorklogList } from "../../worklog/ui/WorklogList.jsx";
import {
  boardTab,
  deleteNotice,
  freshNotice,
  minutesList,
  noticeList,
  postNotice,
  readsOf,
  togglePin,
} from "../service/board.js";
import { NOTICE_INFO, NOTICE_RULES } from "../service/rules.js";
import "./notices.css";

const TABS = [
  { tab: "log", id: "nbTabLog", pane: "wlPane", name: "📋 업무일지", count: "wlCount", list: comingWorklogs },
  { tab: "note", id: "nbTabNote", pane: "nbPane", name: "📢 공지", count: "nbCount", list: noticeList },
  { tab: "minutes", id: "nbTabMinutes", pane: "mnPane", name: "📝 회의기록", count: "mnCount", list: minutesList },
];

/** NOTICE BOARD: 업무일지, 사내 공지, 회의기록 */
export function NoticeBoard() {
  const open = isDialogOpen("noticePanel");
  const isLog = ui.boardTab === "log";
  const isNote = ui.boardTab === "note";
  const isMinutesTab = ui.boardTab === "minutes";
  return (
    <Dialog
      id="noticePanel"
      label="Orbit 사내 공지 게시판"
      title="NOTICE "
      accent="BOARD"
      sub="사내 공지 게시판 · 공지와 업무일지를 모든 Crew가 매일 아침 확인하고 업무에 반영해요"
    >
      <div className="nb-tabs" role="tablist" aria-label="게시판 종류">
        {TABS.map((t) => (
          <button
            key={t.tab}
            type="button"
            role="tab"
            id={t.id}
            aria-controls={t.pane}
            aria-selected={ui.boardTab === t.tab}
            onClick={() => boardTab(t.tab)}
          >
            {t.name}
            <Count id={t.count} n={t.list().length} />
          </button>
        ))}
      </div>
      <div className="nb-pane" id="wlPane" role="tabpanel" aria-labelledby="nbTabLog" hidden={!isLog}>
        <WorklogForm key={worklogState.formNo} />
        <div className="pl-list" id="wlList">
          {open && isLog && <WorklogList />}
        </div>
      </div>
      <div className="nb-pane" id="nbPane" role="tabpanel" aria-labelledby="nbTabNote" hidden={!isNote}>
        <NoticeForm />
        <NoticeRules />
        <div className="pl-list" id="nbList">
          {open && isNote && <NoticeList />}
        </div>
      </div>
      <div className="nb-pane" id="mnPane" role="tabpanel" aria-labelledby="nbTabMinutes" hidden={!isMinutesTab}>
        <div className="pl-list" id="mnList">
          {open && isMinutesTab && <MinutesList />}
        </div>
      </div>
    </Dialog>
  );
}

const FIRST_NOTE =
  "올린 공지는 Nova와 모든 Crew가 그달 동안(상단 고정하면 계속) 업무·퀴즈를 할 때 함께 읽어요. Crew가 게시판에 와서 읽으면 공지마다 자기 칸에 체크해요. 전 Crew가 확인하면 공지 내용(야근·휴무·퀴즈 쉼·업무 지시)이 자동으로 반영돼요. 달이 바뀌면 지난달 공지는 지워지고, 상단 고정한 공지는 남아요.";
const BLANK = { title: "", text: "", pinned: false };

function NoticeForm() {
  const [form, setForm] = useState(BLANK);
  const [note, setNote] = useState(FIRST_NOTE);
  const change = (part) => setForm({ ...form, ...part });
  const submit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setNote("공지 제목을 적어 주세요.");
      requestFocus("nbTitle");
      notify();
      return;
    }
    if (store.db && !store.profileLoaded) {
      setNote("기록을 불러오는 중이에요. 잠시 뒤에 다시 올려 주세요.");
      return;
    }
    setNote(postNotice({ ...form, title: form.title.trim(), text: form.text.trim() }));
    setForm(BLANK);
  };
  return (
    <form className="nb-form" id="nbForm" onSubmit={submit}>
      <input
        type="text"
        id="nbTitle"
        maxLength={80}
        placeholder="공지 제목 (예: 이번 주는 중간고사 대비 위주로)"
        aria-label="공지 제목"
        value={form.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <textarea
        id="nbText"
        maxLength={1500}
        placeholder="내용 (선택) · 모든 Crew에게 전할 자세한 내용"
        aria-label="공지 내용"
        value={form.text}
        onChange={(e) => change({ text: e.target.value })}
      />
      <div className="nb-row">
        <span className="muted" id="nbNote" aria-live="polite">
          {note}
        </span>
        <label>
          <input type="checkbox" id="nbPin" checked={form.pinned} onChange={(e) => change({ pinned: e.target.checked })} /> 상단
          고정
        </label>
        <Button kind="send" type="submit">
          공지 올리기
        </Button>
      </div>
    </form>
  );
}

const NoticeRules = () => (
  <details className="nb-rules" id="nbRules">
    <summary>공지 처리 규칙 보기 · 공지를 올리면 Nova가 종류별로 바로 반영해요</summary>
    <ul id="nbRuleList">
      {[...NOTICE_RULES, NOTICE_INFO].map((r) => (
        <li key={r.name}>
          {r.icon} {r.name}: {r.desc}
        </li>
      ))}
      <li>
        날짜 쓰는 법: 12월 16일, 12/16, 16일, 12/24~12/26, 오늘·내일·모레, 토요일. 한 공지에 여러 줄로 여러 지시를 함께 써도 돼요.
      </li>
    </ul>
  </details>
);

function MinutesList() {
  const list = minutesList();
  if (!list.length)
    return (
      <Empty>
        아직 회의기록이 없어요. 회의실에서 회의를 마치면 Nova가 결과를 정리해 여기에 올리고, Crew가 와서 읽고 체크해요. 달이
        바뀌면 지난달 기록은 지워지고, 상단 고정한 기록은 남아요.
      </Empty>
    );
  return list.map((n) => <Notice key={n.id} notice={n} />);
}

function NoticeList() {
  const list = noticeList();
  if (!list.length)
    return (
      <Empty>아직 올라온 공지가 없어요. 위에 공지를 적어 올리면 내일 아침부터 Nova와 모든 Crew가 출근하자마자 확인해요.</Empty>
    );
  return list.map((n) => <Notice key={n.id} notice={n} />);
}

function Notice({ notice: n }) {
  return (
    <article className={`nb-item${n.pinned ? " pinned" : ""}${n.fromCC ? " from-cc" : ""}`}>
      <div className="nb-head">
        <h3 className="nb-title">{n.title}</h3>
        {freshNotice(n) && <span className="nb-new">NEW</span>}
      </div>
      {n.text && <p className="nb-body">{n.text}</p>}
      <ReadChecks notice={n} />
      {n.todo?.length > 0 && (
        <NoticeActs
          title="Crew 업무"
          acts={n.todo.map((x) => ({
            icon: x.addedAt ? "✅" : "⏳",
            name: CREW[x.crew].name,
            detail: `${x.task} (${x.addedAt ? "업무일지에 추가함" : "확인하면 추가돼요"})`,
          }))}
        />
      )}
      {!n.acts && n.plan?.length > 0 && <NoticeActs className=" plan" title="전원 확인 후 반영" acts={n.plan} />}
      {n.acts?.length > 0 && <NoticeActs title="공지 처리" acts={n.acts} />}
      <ClaudeCodeReply notice={n} />
      <div className="nb-meta">
        <span>
          {n.pinned ? "📌 상단 고정 · " : ""}
          {n.fromCC ? "Claude Code" : n.from === "nova" ? "노바" : "우기"} · {formatDay(n.t)}
        </span>
        <Button kind="" onClick={() => togglePin(n)}>
          {n.pinned ? "고정 해제" : "상단 고정"}
        </Button>
        <ConfirmButton kind="" armedClass="warn" ask="한 번 더 누르면 삭제" onConfirm={() => deleteNotice(n)}>
          삭제
        </ConfirmButton>
      </div>
    </article>
  );
}

/** Crew마다 읽었는지 */
function ReadChecks({ notice }) {
  const reads = readsOf(notice);
  const seen = CREW_LIST.filter((a) => reads[a.id]).length;
  const all = seen === CREW_LIST.length;
  return (
    <div className="nb-reads">
      <span className={`nb-reads-h${all ? " all" : ""}`}>
        {all ? "전원 확인 ✓" : "Crew 확인"} {seen}/{CREW_LIST.length}
      </span>
      {CREW_LIST.map((a) => {
        const on = !!reads[a.id];
        return (
          <span
            key={a.id}
            className={`nb-chk${on ? " on" : ""}`}
            style={tone(a.tone)}
            title={on ? `${a.name} · ${formatDay(reads[a.id])} 확인` : `${a.name} · 아직 확인 전`}
          >
            <span
              className="box"
              role="checkbox"
              aria-checked={on}
              aria-disabled="true"
              aria-label={`${a.name} ${on ? "확인함" : "아직 확인 전"}`}
            >
              {on ? "✓" : ""}
            </span>
            {a.short}
          </span>
        );
      })}
    </div>
  );
}

const NoticeActs = ({ title, acts, className = "" }) => (
  <div className={`nb-acts${className}`}>
    <b>{title}</b>
    {acts.map((a, i) => (
      <span key={i} className={`nb-act${a.icon === "⚠️" ? " warn" : ""}`}>
        {a.icon} {a.name} · {a.detail}
      </span>
    ))}
  </div>
);

const REPLY_STATE = { doing: "처리 중", done: "완료", seen: "확인함 · Mac에서 할 일 없음", failed: "처리 못 함" };

/** 맥북의 Claude Code가 이 공지를 보고 남긴 답 */
function ClaudeCodeReply({ notice }) {
  const reply = !notice.fromCC && store.cc.get(notice.id);
  if (!reply || reply.status === "waiting") return null;
  return (
    <div className="nb-cc">
      <b>🤖 Claude Code · {REPLY_STATE[reply.status] || reply.status}</b>
      {reply.reply ? "\n" + reply.reply : ""}
      {reply.doneAt ? `\n(${formatDay(reply.doneAt)})` : ""}
    </div>
  );
}
