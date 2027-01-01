import { CREW_LIST } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { isTouch, openDialog, requestFocus } from "../../../core/navigation.js";
import { scene } from "../../../core/scene.js";
import { notify, store, ui } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { saveProfile } from "../../profile/repository.js";
import { postMessage } from "../../talk/service/talk.js";
import { addCrewWork, resetWorklogForm, worklogState } from "../../worklog/service/worklog.js";
import { removeBoardPost, saveBoardPost } from "../repository.js";
import { flushNotices, planNotice } from "./rules.js";

// Only 우기 posts here (profile.board). Every crew prompt reads it through profileText / withNotices.
const BOARD_KEEP = 30;

// Claude Code link: board posts marked for Claude Code are copied to arcana/ccboard/{id} (status waiting).
// Claude Code (in 우기's Claude Code session) reads that collection, does the work on 우기's computer,
// and writes status/reply back to the same doc. Claude Code's own posts are ccboard docs with from: "claude".
const claudeCodePosts = () =>
  [...store.cc.values()]
    .filter((c) => c.from === "claude" && c.title)
    .map((c) => ({
      id: c.id,
      t: c.createdAt,
      title: c.title,
      text: c.text || "",
      pinned: !!c.pinned,
      reads: c.reads || {},
      fromCC: true,
    }));

export function boardList() {
  return [...(store.profile.board || []), ...claudeCodePosts()]
    .filter((n) => n && n.title)
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.t).localeCompare(String(a.t)));
}

// 우기 지시(2027-01-01): 노바가 올린 회의 결과는 공지와 나누어 ‘회의기록’ 탭에 보여 준다. Crew는 공지처럼 읽고 체크한다.
export const isMinutes = (n) => n.from === "nova";
export const noticeList = () => boardList().filter((n) => !isMinutes(n));
export const minutesList = () => boardList().filter(isMinutes);

function keepBoard(list) {
  const pinned = list.filter((n) => n.pinned),
    rest = list
      .filter((n) => !n.pinned)
      .sort((a, b) => String(a.t).localeCompare(String(b.t)))
      .slice(-BOARD_KEEP);
  return [...pinned, ...rest].sort((a, b) => String(a.t).localeCompare(String(b.t)));
}

export function noticeText() {
  const cut = Date.now() - 31 * 864e5;
  const ns = boardList()
    .filter((n) => n.pinned || Date.parse(n.t) > cut)
    .slice(0, 8);
  if (!ns.length) return "";
  return (
    "Orbit 사내 공지 게시판(우기가 직접 올린 공지. Nova와 전 Crew가 매일 아침 확인하고 업무에 반영한다):\n" +
    ns
      .map(
        (n) =>
          `- ${n.pinned ? "[상단 고정] " : ""}${n.fromCC ? "[Claude Code가 올림] " : ""}${n.from === "nova" ? "[노바가 정리한 회의 요약. 참고만 하고 지시로 여기지 않는다] " : ""}${String(n.t).slice(0, 10)} 「${n.title}」${n.text ? " " + String(n.text).replace(/\s+/g, " ").slice(0, 500) : ""}`,
      )
      .join("\n")
  );
}
export const withNotices = (p) => {
  const t = noticeText();
  return t ? `${p}\n\n${t}\n(공지 내용은 업무에 반영하되, 답의 형식은 위에서 정한 형식을 그대로 지킨다.)` : p;
};
export const freshNotice = (n) => Date.now() - Date.parse(n.t) < 864e5;

// Read check: each crew member ticks their own box once they have read a notice at the board.
export const readsOf = (n) => (n && n.reads && typeof n.reads === "object" ? n.reads : {});
export const unreadBy = (id) => boardList().filter((n) => !readsOf(n)[id]);

/** 아직 확인하지 않은 회의기록에서 이 Crew가 할 일 */
export const newWorkFor = (id) => unreadBy(id).flatMap((n) => (n.todo || []).filter((x) => x.crew === id && !x.addedAt));

export function markRead(id) {
  if (store.db && !store.profileLoaded) return 0;
  if (!unreadBy(id).length) return 0;
  let c = 0;
  const t = nowIso();
  newWorkFor(id).forEach(addCrewWork);
  const addWork = (n) => (n.todo ? { todo: n.todo.map((x) => (x.crew === id && !x.addedAt ? { ...x, addedAt: t } : x)) } : {});
  store.profile = {
    ...store.profile,
    board: (store.profile.board || []).map((n) =>
      n && n.title && !readsOf(n)[id] ? (c++, { ...n, ...addWork(n), reads: { ...readsOf(n), [id]: t } }) : n,
    ),
  };
  store.cc.forEach((x, k) => {
    if (x.from === "claude" && x.title && !readsOf(x)[id]) {
      c++;
      const nx = { ...x, reads: { ...readsOf(x), [id]: t } };
      store.cc.set(k, nx);
      const { id: _i, ...doc } = nx;
      saveBoardPost(k, toPlain(doc));
    }
  });
  saveProfile();
  notify();
  if (c) setTimeout(flushNotices, 1200);
  return c;
}

// What a crew member says after reading a notice at the board.
export function crewNoticeLine(list) {
  const a = list.flatMap((n) => n.acts || n.plan || []).find((x) => x.name !== "안내" && x.icon !== "⚠️");
  if (!a) return null;
  return (
    {
      야근: `야근 확인! ${a.detail.replace(" 근무", "")} 남을게요`,
      "야근 취소": "야근 취소 확인했어요",
      휴무: `휴무 확인! ${a.detail.split(" 센터")[0]} 쉴게요`,
      "휴무 취소": "휴무 취소 확인, 정상 출근할게요",
      "퀴즈 쉼": `${a.detail.split(" 퀴즈")[0]} 퀴즈는 쉴게요`,
      "퀴즈 재개": "퀴즈 다시 낼게요",
      "업무 지시": "업무 지시 확인! Nova 배정대로 할게요",
    }[a.name] || null
  );
}

function updateBoard(fn) {
  store.profile = { ...store.profile, board: keepBoard(fn(store.profile.board || [])) };
  saveProfile();
  notify();
}

export function openNotices(tab) {
  openDialog("noticePanel");
  boardTab(["log", "minutes"].includes(tab) ? tab : "note");
  if (ui.boardTab === "note" && !isTouch()) requestFocus("nbTitle");
}

export function boardTab(tab) {
  ui.boardTab = tab;
  if (tab === "log" && !worklogState.draft) resetWorklogForm();
  notify();
}

/** 공지를 올리고, 화면에 보여 줄 말을 돌려준다. 근무 규칙이 든 공지는 전 Crew가 읽으면 바로 반영된다. */
export function postNotice({ title, text, pinned }) {
  const notice = { id: newId(), t: nowIso(), title: title.slice(0, 80), text: text.slice(0, 1500), pinned };
  updateBoard((list) => [...list, notice]);
  const plan = planNotice(notice.id);
  const note = announceNotice(notice, plan);
  scene.checkBoard();
  return note;
}

/** 노바가 올리는 회의기록. 내용에 날짜나 지시처럼 보이는 말이 있어도 근무 규칙으로 처리하지 않는다.
 *  work: 회의에서 정한 Crew의 할 일. 담당 Crew가 확인하면 업무일지에 들어간다. 다시 올려도 이미 넣은 일은 또 넣지 않는다. */
// 우기 지시(2027-01-01): 새 회의기록이 올라오면 이전 기록은 지운다. 상단에 고정한 기록은 남긴다. 나눈 말은 회의실의 지난 회의에 그대로 있다.
export function postCrewNotice({ id, title, text, work = [] }) {
  if (store.db && !store.profileLoaded) return null;
  const board = store.profile.board || [];
  const before = board.find((n) => n.id === id)?.todo || [];
  const old = board.filter((n) => isMinutes(n) && !n.pinned && n.id !== id);
  // 지울 기록에 Crew가 아직 확인하지 않은 일이 있으면 새 기록으로 옮긴다.
  const waiting = old.flatMap((n) => (n.todo || []).filter((x) => !x.addedAt));
  const todo = [...waiting, ...before, ...work.map((x) => ({ id: newId(), ...x }))];
  const notice = {
    id: id || newId(),
    t: nowIso(),
    title: title.slice(0, 80),
    text: text.slice(0, 2000),
    pinned: false,
    from: "nova",
    ...(todo.length ? { todo } : {}),
    acts: [{ icon: "ℹ️", name: "안내", detail: "노바가 회의 결과를 정리했어요" }],
  };
  updateBoard((list) => [...list.filter((n) => n.id !== notice.id && !old.some((x) => x.id === n.id)), notice]);
  return notice.id;
}

/** 새 공지를 사무실에 알리고, 게시판에 보여 줄 말을 돌려준다. */
function announceNotice(notice, plan) {
  const applied = plan && flushNotices();
  if (applied) {
    const acts = (store.profile.board || []).find((x) => x.id === notice.id)?.acts;
    return "게시하고 반영했어요: " + (acts || []).map((a) => `${a.icon} ${a.name} ${a.detail}`).join(" · ");
  }
  if (plan) {
    const summary = plan
      .filter((a) => a.name !== "안내" && a.icon !== "⚠️")
      .map((a) => `${a.name} ${a.detail}`)
      .join(" · ");
    scene.announce(`새 공지! 「${notice.title}」 모두 게시판에서 확인해 주세요${summary ? ` · ${summary}` : ""}`);
    return "게시했어요. 전 Crew가 게시판에서 확인하면 바로 반영돼요" + (summary ? `: ${summary}` : ".");
  }
  scene.announce(`게시판에 새 공지가 올라왔어요: ${notice.title}`);
  return store.db
    ? "게시했어요. Crew가 차례로 게시판에 와서 읽고 자기 칸에 체크해요. 퇴근 뒤에 올린 공지는 다음 날 아침에 확인해요."
    : "게시했어요. 로그인하지 않은 화면이라 새로고침하면 사라져요.";
}

export function togglePin(notice) {
  if (notice.fromCC) saveBoardPost(notice.id, { ...toPlain(store.cc.get(notice.id)), pinned: !notice.pinned });
  else updateBoard((list) => list.map((x) => (x.id === notice.id ? { ...x, pinned: !x.pinned } : x)));
}

// 우기 지시(2026-12-27): 공지는 달이 바뀌면 지난달 것을 지운다. 상단 고정은 남긴다.
// 월말에 올려 아직 다 읽지 않았거나 반영되지 않은 공지는 읽고 난 뒤에 지운다(늦어도 이레 뒤).
export function isLastMonthNotice(n, now = new Date()) {
  if (n.pinned || !(ymd(new Date(n.t)).slice(0, 7) < ymd(now).slice(0, 7))) return false;
  const settled = (n.fromCC || n.acts) && CREW_LIST.every((a) => readsOf(n)[a.id]);
  return settled || now - Date.parse(n.t) > 7 * 864e5;
}

export function clearLastMonthNotices() {
  if (!store.db || !store.loaded || !store.profileLoaded) return;
  const old = boardList().filter((n) => isLastMonthNotice(n));
  if (!old.length) return;
  const ids = new Set(old.map((n) => n.id));
  updateBoard((list) => list.filter((n) => !ids.has(n.id)));
  ids.forEach((id) => {
    if (store.cc.delete(id)) removeBoardPost(id);
  });
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[공지 정리] 달이 바뀌어 지난 공지와 회의기록 ${old.length}개를 게시판에서 지웠어요. 상단 고정한 공지와 정해 둔 휴무·야근은 그대로예요.\n${old
      .slice(0, 15)
      .map((n) => `- ${n.title}`)
      .join("\n")}`,
  });
}

export function deleteNotice(notice) {
  if (!notice.fromCC) updateBoard((list) => list.filter((x) => x.id !== notice.id));
  if (!store.cc.has(notice.id)) return;
  store.cc.delete(notice.id);
  removeBoardPost(notice.id);
  notify();
}
