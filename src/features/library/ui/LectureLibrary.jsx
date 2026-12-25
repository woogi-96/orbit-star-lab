import { useState } from "react";
import { CREW_LIST, SUBJECT_OF } from "../../../core/crew.js";
import { notify, store } from "../../../core/store.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Disclaimer, Empty } from "../../../design-system/components/Labels.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { LIB_LOCK, isLab, lectureView, libList, libName, libText, sendLectures } from "../service/library.js";
import { lectureArt } from "./lecture-art.js";
import "./library.css";

const LECTURE_TONE = { predict: "#7fb2ff", stats: "#5fd3b0", sqld: "#a585ff", python: "#ffa940" };
const PRACTICE = { xlsx: "엑셀 실습", sql: "SQL 실습", ipynb: "실습" };

/** LECTURE LIBRARY: 모든 Crew가 함께 보는 교안 서재 */
export function LectureLibrary() {
  return (
    <Dialog id="lecPanel" label="교안 서재" title="LECTURE " accent="LIBRARY" sub="굿노트 교안 · 모든 Crew가 함께 보는 공용 서재">
      <div className="pl-tools">
        <div className="chips" id="lecFilters">
          <SubjectFilters />
        </div>
        <div className="pl-row">
          <input
            id="lecSearch"
            type="search"
            placeholder="주차·제목·내용 검색"
            aria-label="교안 검색"
            defaultValue={lectureView.q}
            onChange={(e) => {
              lectureView.q = e.target.value;
              notify();
            }}
          />
        </div>
      </div>
      <div className="pl-list" id="lecList">
        {isDialogOpen("lecPanel") && <LectureList />}
      </div>
      <SendBar />
      <Disclaimer>
        메시지에 "통계 3주차 교안 참고해", "데이터기반 예측 교안 보고"처럼 과목·주차를 적으면 이 서재에서 맞는 교안을 찾아
        Crew에게 자동으로 붙여 줘요.
      </Disclaimer>
    </Dialog>
  );
}

function SubjectFilters() {
  const pick = (subject) => {
    lectureView.subj = subject;
    if (subject !== "all" && !lectureView.to) lectureView.to = subject;
    notify();
  };
  const filters = [
    ["all", "전체", store.lib.size],
    ...Object.entries(SUBJECT_OF)
      .map(([id, name]) => [id, name, libList(id).length])
      .filter(([, , n]) => n),
  ];
  return filters.map(([id, name, n]) => (
    <Button
      key={id}
      kind="chip"
      className={id === "all" ? "all" : ""}
      style={id === "all" ? undefined : tone(LECTURE_TONE[id])}
      aria-pressed={lectureView.subj === id}
      onClick={() => pick(id)}
    >
      {name} <b>{n}</b>
    </Button>
  ));
}

function LectureList() {
  if (!store.lib.size) return LIB_LOCK[store.libState] ? <Locked /> : <Empty>교안을 불러오는 중이에요.</Empty>;
  const query = lectureView.q.trim().toLowerCase();
  const matches = (e) =>
    !query ||
    `${e.week}주차 ${e.title} ${e.subject}`.toLowerCase().includes(query) ||
    String(e.text).toLowerCase().includes(query);
  const lectures = libList(lectureView.subj === "all" ? null : lectureView.subj).filter(matches);
  if (!lectures.length) return <Empty>맞는 교안이 없어요.</Empty>;
  return lectures.map((e) => <LectureCard key={e.id} lecture={e} />);
}

function Locked() {
  const [title, text] = LIB_LOCK[store.libState];
  return (
    <div className="lec-lock" role="status">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 21v-6a9 9 0 0 1 18 0v6" />
        <rect x="10" y="21" width="28" height="20" rx="5" />
        <path d="M24 29v5" />
      </svg>
      <b>{title}</b>
      <p>{text}</p>
    </div>
  );
}

/** 카드 위 짧은 이름: 과목 첫 단어와 주차 */
function shortName(e) {
  const subject =
    e.agent === "python"
      ? /파이썬/.test(e.subject)
        ? "파이썬"
        : "통계"
      : e.agent === "stats"
        ? "통계"
        : SUBJECT_OF[e.agent]?.split(" ")[0] || e.subject;
  return `${subject} ${isLab(e) && +e.week === 15 ? "기말" : e.week + "주차"}`;
}

function LectureCard({ lecture: e }) {
  const [open, setOpen] = useState(false);
  const toggle = (event) => {
    if (event.target.checked) lectureView.picked.add(e.id);
    else lectureView.picked.delete(e.id);
    notify();
  };
  return (
    <details
      className="lec-item"
      style={tone(LECTURE_TONE[e.agent] || "#7fb2ff")}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <div className="lec-top">
          <b>{shortName(e)}</b>
          {PRACTICE[e.source] && <i>{PRACTICE[e.source]}</i>}
          <input
            type="checkbox"
            checked={lectureView.picked.has(e.id)}
            aria-label={`${libName(e)} 선택`}
            onClick={(event) => event.stopPropagation()}
            onChange={toggle}
          />
        </div>
        <div className="lec-art" aria-hidden="true">
          <svg
            viewBox="0 0 216 94"
            fill="none"
            preserveAspectRatio="xMidYMid meet"
            dangerouslySetInnerHTML={{ __html: lectureArt(e) }}
          />
        </div>
        <span className="lec-t">{e.title}</span>
        <div className="lec-foot">
          <em>{String(e.text).length.toLocaleString()}자</em>
          <u>{open ? "접기 ↑" : "교안 보기 →"}</u>
        </div>
      </summary>
      {open && <pre>{libText(e)}</pre>}
    </details>
  );
}

/** 고른 교안을 보낼 곳 */
function SendBar() {
  const picked = lectureView.picked.size;
  const to = lectureView.to || "manager";
  return (
    <div className="lec-send">
      <span id="lecPicked" className="muted">
        {picked ? `${picked}개 선택됨` : "교안을 체크하면 Crew에게 보낼 수 있어요"}
      </span>
      <select
        id="lecTo"
        aria-label="보낼 곳"
        value={to}
        onChange={(e) => {
          lectureView.to = e.target.value;
          notify();
        }}
      >
        <option value="cmd">Command Deck (일괄 지시)</option>
        {CREW_LIST.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} 채팅
          </option>
        ))}
      </select>
      <Button id="lecSendBtn" disabled={!picked} onClick={() => sendLectures(to)}>
        선택한 교안 보내기
      </Button>
    </div>
  );
}
