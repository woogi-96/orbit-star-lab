import { useState } from "react";
import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { requestFocus } from "../../../core/navigation.js";
import { notify } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { resetWorklogForm, submitWorklog, worklogDateHint, worklogState } from "../service/worklog.js";
import "./worklog.css";

const FIRST_NOTE =
  "퀴즈와 평소 업무는 그대로 하고, 여기 적은 일을 그날 더 해요. 아침에 Crew가 읽으면 Nova가 전달해요(이 페이지가 열려 있어야 해요). 다 끝낸 업무일지는 퇴근하면 목록에서 지워져요.";
const ROWS = [...SUBJECT_CREW, CREW.manager];

/** 업무일지 쓰는 칸. 비우거나 고칠 때는 새로 만들어서(key) worklogState.draft로 채운다. */
export function WorklogForm() {
  const [draft, setDraft] = useState(worklogState.draft || { date: "", rows: {}, common: "" });
  const editing = !!worklogState.edit;
  const change = (part) => setDraft({ ...draft, ...part });
  const submit = (e) => {
    e.preventDefault();
    const { note, focus } = submitWorklog(draft);
    worklogState.note = note;
    if (focus) requestFocus(focus);
    notify();
  };
  return (
    <form className="nb-form" id="wlForm" onSubmit={submit}>
      <div className="wl-top">
        <label>
          일할 날짜{" "}
          <input
            type="date"
            id="wlDate"
            required
            min={ymd(new Date())}
            value={draft.date}
            onChange={(e) => change({ date: e.target.value })}
          />
        </label>
        <span className="muted" id="wlDateHint">
          {worklogDateHint(draft.date)}
        </span>
      </div>
      <div className="wl-rows" id="wlRows">
        {ROWS.map((a) => (
          <label key={a.id} className={`wl-row${a.id === "manager" ? " nova" : ""}`} style={tone(a.tone)}>
            <b>
              {a.name} <small>· {a.id === "manager" ? "다른 Crew 업무가 끝난 뒤 할 일" : a.subj}</small>
            </b>
            <textarea
              id={"wl-" + a.id}
              maxLength={380}
              placeholder="그날 꼭 할 일 (비워 두면 평소 일만 해요)"
              value={draft.rows[a.id] || ""}
              onChange={(e) => change({ rows: { ...draft.rows, [a.id]: e.target.value } })}
            />
          </label>
        ))}
      </div>
      <input
        type="text"
        id="wlCommon"
        maxLength={180}
        placeholder="공통 지시 (선택) · 업무를 적은 Crew 모두에게 함께 전해요"
        aria-label="공통 지시"
        value={draft.common}
        onChange={(e) => change({ common: e.target.value })}
      />
      <div className="nb-row">
        <span className="muted" id="wlNote" aria-live="polite">
          {worklogState.note || FIRST_NOTE}
        </span>
        <Button id="wlCancel" hidden={!worklogState.filled} onClick={() => resetWorklogForm()}>
          새로 쓰기
        </Button>
        <Button kind="send" type="submit" id="wlSave">
          {editing ? "고친 내용 저장" : "업무일지 저장"}
        </Button>
      </div>
    </form>
  );
}
