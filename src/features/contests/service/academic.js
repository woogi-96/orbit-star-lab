import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { isDate, ymd } from "../../../core/time.js";
import { CENTER } from "../../library/service/center.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { saveAcademicEvent } from "../repository.js";

// Nova가 학교 홈페이지에서 가져온 학사일정 (db academic). 대회와 섞이지 않게 kind "학사일정", 초록색으로 표시한다.
// 2026-12-21: 같은 날짜·같은 일정이 이름만 조금 달라 두 번 들어오면(예: "2027학년도 강의오픈"과 "2027학년도 1학기 강의오픈") 하나만 보여 준다.
const acadKey = (a) =>
  `${a.start}|${a.end}|${String(a.name || "")
    .replace(/\s+/g, "")
    .replace(/\d학기/g, "")}`;
const acadDedupe = (l) => {
  const m = new Map();
  l.forEach((a) => {
    const k = acadKey(a),
      o = m.get(k);
    if (!o || String(a.name || "").length > String(o.name || "").length) m.set(k, a);
  });
  return [...m.values()];
};
export const academicList = () => {
  const today = ymd(new Date());
  return acadDedupe([...store.academic.values()].filter((a) => isDate(a.end) && a.end >= today))
    .map((a) => ({ ...a, kind: "학사일정", host: CENTER.gradFull, url: CENTER.acadUrl, academic: true }))
    .sort((a, b) => String(a.start || a.end).localeCompare(String(b.start || b.end)));
};

export function academicText(days = 120) {
  const lim = ymd(new Date(Date.now() + days * 86400000)),
    l = academicList().filter((a) => (a.start || a.end) <= lim);
  return l.length
    ? l.map((a) => `- ${a.start === a.end || !a.start ? a.end : `${a.start} ~ ${a.end}`} ${a.name}`).join("\n")
    : "(가까운 학사일정 없음)";
}

// Nova: 매주 예약 작업이 넣은 새 학사일정(isNew)을 근무 시간에 알린다.
export function announceNewAcademic() {
  if (offDuty()) return;
  const fresh = [...store.academic.values()].filter((a) => a.isNew && !a.announced);
  if (!fresh.length) return;
  fresh.forEach((a) => {
    a.announced = true;
    const { id, ...d } = a;
    saveAcademicEvent(id, toPlain(d));
  });
  const list = fresh
    .sort((a, b) => String(a.start).localeCompare(String(b.start)))
    .map((a) => `· ${a.start === a.end ? a.start : `${a.start} ~ ${a.end}`} ${a.name}`)
    .join("\n");
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[학사일정] 학교 학사일정에 새로 추가된 ${fresh.length}건을 일정에 올렸어요(초록색).\n${list}`,
  });
  scene.say("manager", `학사일정 ${fresh.length}건 업데이트`, "ok");
}
