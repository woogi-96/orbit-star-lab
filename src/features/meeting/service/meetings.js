import { newId } from "../../../core/ids.js";
import { notify, store } from "../../../core/store.js";
import { NAMES, agendaOf } from "../prompts.js";
import { isSaving, removeMeeting, saveMeeting } from "../repository.js";

// 우기 지시(2026-12-30): 센터에서 Meeting Station을 누르면 회의실이 뜨고, 회의를 시작하면 노바·클로드·뮤즈와 실시간으로 이야기한다.

export { NAMES, TARGETS, agendaOf, callText } from "../prompts.js";

/** 회의실 화면의 상태(저장하지 않는다) */
export const room = {
  tab: "room", // room 회의실 · past 지난 회의 · requests 요청함
  cur: null, // 보고 있는 회의
  note: "",
  talking: null, // 지금 말하는 AI
  partial: "", // 말하는 중인 글
  queued: 0,
  memos: [], // 회의 전에 적은 메모
  files: [], // 입력칸에 붙인 파일
  to: null, // 우기가 고른 질문 상대. 아직 고르지 않았으면 null
  summing: null, // { id, text } 요약하는 중
};

export const startedText = (m) =>
  new Date(m.at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
export const isOpen = (m) => m?.status === "open";
export const recentMeetings = () => [...store.meetings.values()].sort((a, b) => b.at - a.at);
export const openMeeting = () => recentMeetings().find(isOpen) || null;
const LIVE = 3 * 60 * 60 * 1000;
/** 지금 하고 있는 회의. 마치지 않고 잊은 회의에 Nova가 계속 묶여 있지 않게, 세 시간 동안 조용하면 뺀다. */
export function liveMeeting() {
  const m = openMeeting();
  return m && Date.now() - Math.max(m.openedAt || m.at, m.lines.at(-1)?.at || 0) < LIVE ? m : null;
}
export const currentMeeting = () => store.meetings.get(room.cur) || null;
export const hasJoined = (m) => m.lines.some((l) => l.who === "kyo");
export const conclusionOf = (m) => m.lines.findLast((l) => l.kind === "conclusion")?.text || "";

export function tell(text) {
  room.note = text;
  notify();
}

/** 고친 회의를 저장하고 화면에 알린다. */
export function keep(m) {
  saveMeeting(m);
  notify();
}

export function addLine(m, line) {
  if (m.lines.some((l) => l.id === line.id)) return null;
  const added = { id: newId(), at: Date.now(), ...line };
  m.lines.push(added);
  keep(m);
  return added;
}

let first = true;
/** 저장소에서 온 회의를 옮긴다. 이 화면에서 아직 저장 중인 말은 잃지 않는다. */
export function takeMeetings(docs) {
  docs.forEach((doc, id) => {
    if (!doc.topic || !Array.isArray(doc.lines)) return;
    const mine = store.meetings.get(id);
    if (!mine) return store.meetings.set(id, doc);
    const lines = new Map([...doc.lines, ...mine.lines].filter((l) => NAMES[l.who]).map((l) => [l.id, l]));
    if (!isSaving(id)) Object.assign(mine, doc);
    mine.lines = [...lines.values()].sort((a, b) => a.at - b.at);
  });
  [...store.meetings.keys()].filter((id) => !docs.has(id) && !isSaving(id)).forEach((id) => store.meetings.delete(id));
  if (first) room.cur ??= openMeeting()?.id ?? null;
  first = false;
}

const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function createMeeting(topic, withMuse) {
  const items = agendaOf(topic);
  const one = (items[0] || topic).replace(/\s+/g, " ");
  const m = {
    id: newId(),
    code: "MS" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => CODE[n % 32]).join(""),
    topic,
    name: (one.length > 24 ? one.slice(0, 24) + "…" : one) + (items.length > 1 ? ` 외 ${items.length - 1}개` : ""),
    at: Date.now(),
    openedAt: Date.now(),
    status: "open",
    muse: withMuse,
    lines: [],
    done: [],
    memos: room.memos,
  };
  room.memos = [];
  store.meetings.set(m.id, m);
  enter(m);
  keep(m);
  return m;
}

export function enter(m) {
  room.cur = m?.id ?? null;
  room.tab = "room";
  tell("");
}

export function showTab(tab) {
  room.tab = tab;
  notify();
}

export function deleteMeeting(m) {
  store.meetings.delete(m.id);
  if (room.cur === m.id) room.cur = null;
  removeMeeting(m.id);
  notify();
}

export function toggleItem(m, i) {
  m.done = m.done?.includes(i) ? m.done.filter((x) => x !== i) : [...(m.done || []), i];
  keep(m);
}

export function addMemo(m, text) {
  const memo = { id: newId(), text };
  if (!m) room.memos = [...room.memos, memo];
  else m.memos = [...(m.memos || []), memo];
  m ? keep(m) : notify();
}

export function removeMemo(m, id) {
  const left = (m ? m.memos : room.memos).filter((x) => x.id !== id);
  if (!m) room.memos = left;
  else m.memos = left;
  m ? keep(m) : notify();
}
