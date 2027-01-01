import { CREW_LIST, SUBJECT_CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { requestFocus } from "../../../core/navigation.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { isDate, nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { NOVA_LINE } from "../../missions/service/formats.js";
import { sendTask } from "../../missions/service/send-task.js";
import { WORK_HOURS, currentPause, leaveDays, minuteOf, offDuty } from "../../shift/service/hours.js";
import { shiftState } from "../../shift/service/shift-mail.js";
import { postMessage } from "../../talk/service/talk.js";
import {
  dropSentMark,
  isWorklogSaving,
  putSentMark,
  putWorklog,
  readSentMark,
  readWorklog,
  removeSentMark,
  removeWorklog,
  saveWorklog,
} from "../repository.js";

// 우기 지시(2026-12-23): 우기가 날짜별로 미리 적어 두면, 그날 출근한 Crew가 게시판에서 읽고 각자 맡은 업무를 시작한다.
// 문서: arcana/worklog/{id} = { date, rows: { crewId: 업무 }, common, status: "ready"|"sent", reads, claim, createdAt, sentAt }
export const worklogState = {
  edit: null,
  filled: false,
  draft: null,
  formNo: 0,
  note: "",
  busy: false,
  loaded: false,
  seen: new Map(),
  retry: 0,
};
export const worklogDate = (k) => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;
export const worklogWho = (l) => CREW_LIST.filter((a) => l.rows?.[a.id]).map((a) => a.name);
const isWorklogDue = () =>
  [...store.wlog.values()]
    .filter((l) => l.status === "ready" && l.date === ymd(new Date()))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

// 전달이 먼저 된 날에도 아직 안 읽은 크루는 게시판에 와서 확인한다.
export const todaysWorklogs = () =>
  [...store.wlog.values()].filter((l) => l.date === ymd(new Date()) && (l.status === "ready" || l.status === "sent"));
export const unreadWorklogs = (id) => todaysWorklogs().filter((l) => !(l.reads || {})[id]);
export const worklogTeam = (l) => CREW_LIST.filter((a) => l.rows?.[a.id]);
export const hasSeenWorklog = (l) => worklogTeam(l).filter((a) => (l.reads || {})[a.id]).length;
const saveWorklogEntry = (l) => {
  const { id, ...d } = l;
  store.wlog.set(id, l);
  saveWorklog(id, toPlain(d));
  notify();
};

export function readWorklogs(id) {
  if (worklogState.busy) return 0;
  const ls = unreadWorklogs(id);
  ls.forEach((l) => saveWorklogEntry({ ...l, reads: { ...(l.reads || {}), [id]: nowIso() } }));
  return ls.length;
}

// 우기 지시(2027-01-01): 회의에서 정해진 할 일은, 맡은 Crew가 회의기록을 확인하면 업무일지에 저절로 들어간다.
// 번호가 정해져 있어서 여러 화면이 함께 열려 있어도 한 번만 들어가고 한 번만 전달된다.
export function addCrewWork({ id, crew, task }) {
  const at = nowIso();
  saveWorklogEntry({
    id: `mn-${id}`,
    date: offDuty() ? nextWorkday() : ymd(new Date()),
    rows: { [crew]: task },
    common: "",
    status: "ready",
    reads: Object.fromEntries(CREW_LIST.map((a) => [a.id, at])), // 회의기록에서 이미 확인했으니 게시판에 다시 오지 않는다
    createdAt: at,
    from: "meeting",
  });
}

// 게시판에서 업무일지를 읽은 Crew가 하는 말
export const worklogLine = (id, ls) =>
  !ls.length
    ? null
    : id === "manager"
      ? "📋 오늘 업무일지 확인! 곧 전달할게요"
      : ls.some((l) => l.status === "ready" && l.rows?.[id])
        ? "업무일지 확인! 바로 시작할게요 ✓"
        : "업무일지 확인했습니다! ✓";

export function nextWorkday() {
  const d = new Date();
  if (minuteOf(d) >= WORK_HOURS.s) d.setDate(d.getDate() + 1);
  for (let i = 0; i < 60 && leaveDays().includes(ymd(d)); i++) d.setDate(d.getDate() + 1);
  return ymd(d);
}

/** 고른 날짜 옆에 보이는 안내 */
export function worklogDateHint(date) {
  const today = ymd(new Date());
  if (!date) return "";
  if (date < today) return "이미 지난 날짜예요";
  if (leaveDays().includes(date)) return "센터 휴무일이라 이 날은 업무를 하지 않아요";
  if (date === today) return offDuty() ? "오늘 출근하면 확인해요" : "근무 중이라 저장하면 바로 확인하러 가요";
  return `${worklogDate(date)}(${"일월화수목금토"[new Date(date + "T12:00:00").getDay()]}) 출근하면 확인해요`;
}

/** 업무일지 쓰는 칸을 비우거나, 고칠 업무일지로 채운다. */
export function resetWorklogForm(log = null) {
  worklogState.edit = log ? log.id : null;
  worklogState.filled = !!log;
  worklogState.formNo += 1;
  worklogState.draft = { date: log ? log.date : nextWorkday(), rows: { ...log?.rows }, common: log?.common || "" };
  notify();
}

export function worklogMission(l) {
  return l.sentAt
    ? [...store.missions.values(), ...[...store.live.values()].map((x) => x.m)]
        .filter((m) => m && String(m.goal).startsWith(worklogHead(l)) && m.createdAt >= l.sentAt)
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0]
    : null;
}
const worklogHead = (l) => `[게시판 업무일지 ${worklogDate(l.date)}] ${worklogWho(l).join("·")}`;
const freshWorklog = async (id) => {
  if (!store.db) return store.wlog.get(id) || null;
  try {
    return await readWorklog(id);
  } catch {
    return undefined;
  }
};
const setWorklog = async (l) => {
  store.wlog.set(l.id, l);
  if (store.db) {
    const { id, ...d } = l;
    await putWorklog(id, toPlain(d));
  }
};

// 전 Crew가 읽었거나 출근 뒤 3분이 지나면 Nova가 업무를 전달한다. 여러 탭·기기에서 열려 있어도 한 번만 전달한다.
export async function worklogTick() {
  if (
    worklogState.busy ||
    !runtime.sample ||
    !store.loaded ||
    (store.db && (!store.profileLoaded || !worklogState.loaded)) ||
    currentPause() ||
    Date.now() < worklogState.retry
  )
    return;
  const l = isWorklogDue().find((x) => {
    if (!worklogState.seen.has(x.id)) worklogState.seen.set(x.id, Date.now());
    return CREW_LIST.every((a) => (x.reads || {})[a.id]) || Date.now() - worklogState.seen.get(x.id) > 180e3;
  });
  if (!l || isWorklogSaving(l.id)) return;
  worklogState.busy = true;
  try {
    let f = await freshWorklog(l.id);
    const sentMark = () => (store.db ? readSentMark(l.id) : null);
    // 다른 탭이 뒤늦게 '예정'으로 되돌려 써도 전달 기록이 있으면 다시 보내지 않는다.
    const done = await sentMark();
    if (done && f) {
      await setWorklog({ ...f, status: "sent", sentAt: done.at });
      return;
    }
    if (f === undefined) {
      worklogState.retry = Date.now() + 30e3;
      return;
    }
    if (!f || f.status !== "ready") {
      if (f) store.wlog.set(l.id, f);
      else store.wlog.delete(l.id);
      return;
    }
    if (f.claim && f.claim.tab !== shiftState.tab && Date.now() - Date.parse(f.claim.at) < 120e3) return;
    await setWorklog({ ...f, reads: { ...(f.reads || {}), ...(l.reads || {}) }, claim: { tab: shiftState.tab, at: nowIso() } });
    await new Promise((ok) => setTimeout(ok, 1500));
    f = await freshWorklog(l.id);
    if (
      !f ||
      f.status !== "ready" ||
      (f.claim && f.claim.tab !== shiftState.tab) ||
      f.date !== ymd(new Date()) ||
      (await sentMark())
    )
      return;
    const { claim, err: _e, ...rest } = f;
    f = { ...rest, status: "sent", sentAt: nowIso() };
    if (store.db) await putSentMark(l.id, { at: f.sentAt, date: f.date });
    await setWorklog(f);
    const err = sendWorklog(f);
    if (err) {
      if (store.db) await dropSentMark(l.id);
      await setWorklog({ ...f, status: "ready", sentAt: null, err: String(err).slice(0, 120) });
      worklogState.retry = Date.now() + 5 * 60e3;
    }
  } catch {
    worklogState.retry = Date.now() + 60e3;
  } finally {
    worklogState.busy = false;
    notify();
  }
}

function sendWorklog(l) {
  const crew = SUBJECT_CREW.filter((a) => l.rows[a.id]),
    nova = l.rows.manager || "",
    c = l.common || "";
  scene.announce(`오늘 업무일지예요! ${worklogWho(l).join(", ")} 평소 업무에 더해 꼭 해 주세요`);
  if (!crew.length) return sendTask("manager", `${worklogHead(l)}\n\n${nova}${c ? `\n공통 지시: ${c}` : ""}`, "", false);
  const tasks = crew.map((a) => ({ agent: a.id, task: [l.rows[a.id], c].filter(Boolean).join("\n공통 지시: ").slice(0, 600) }));
  if (nova) tasks.push({ agent: "manager", task: nova, after: true });
  return sendTask(
    "manager",
    `${worklogHead(l)}\n\n[Crew별 지시]\n${crew.map((a) => `- ${a.name}(${a.subj}): ${l.rows[a.id]}`).join("\n")}${c ? `\n- 공통: ${c}` : ""}${nova ? `${NOVA_LINE}${nova}` : ""}`,
    "",
    false,
    [],
    tasks,
  );
}

/** 쓴 업무일지를 저장한다. 화면에 보여 줄 말과, 고쳐야 할 칸이 있으면 그 칸을 돌려준다. */
export function submitWorklog({ date, rows: written, common }) {
  const today = ymd(new Date());
  const rows = {};
  CREW_LIST.forEach((a) => {
    const task = (written[a.id] || "").trim();
    if (task) rows[a.id] = task;
  });
  if (!isDate(date) || date < today) return { note: "오늘이나 앞으로의 날짜를 골라 주세요.", focus: "wlDate" };
  if (leaveDays().includes(date)) return { note: "그날은 센터 휴무일이에요. 다른 날짜를 골라 주세요.", focus: "wlDate" };
  if (!Object.keys(rows).length) return { note: "Crew 한 명 이상에게 업무를 적어 주세요.", focus: "wl-predict" };
  if (store.db && !worklogState.loaded) return { note: "기록을 불러오는 중이에요. 잠시 뒤에 다시 저장해 주세요." };
  const old = worklogState.edit ? store.wlog.get(worklogState.edit) : null;
  if (worklogState.edit && (old?.status !== "ready" || worklogState.busy))
    return { note: "이미 전달했거나 지운 업무일지라 고칠 수 없어요. 새로 저장하려면 [새로 쓰기]를 눌러 주세요." };
  const log = {
    id: old?.id || newId(),
    date,
    rows,
    common: common.trim(),
    status: "ready",
    reads: {},
    createdAt: old?.createdAt || nowIso(),
  };
  worklogState.seen.delete(log.id);
  saveWorklogEntry(log);
  resetWorklogForm();
  if (!store.db) return { note: "저장했어요. 로그인하지 않은 화면이라 새로고침하면 사라져요." };
  if (date === today && !offDuty()) return { note: "저장했어요. Crew가 지금 게시판으로 확인하러 가요." };
  return { note: `저장했어요. ${worklogDate(date)} 아침에 출근하면 Crew가 확인하고 업무를 시작해요.` };
}

// 우기 지시(2026-12-27): 퇴근하면 다 끝낸 업무일지를 목록에서 지운다. 못 한 일이 있거나 실행 안 된 것은 우기가 보도록 남긴다.
function isWorklogDone(l) {
  if (l.status !== "sent") return false;
  const m = worklogMission(l);
  if (m) return m.status === "done" && (m.tasks || []).every((t) => t.status === "done");
  return l.date < ymd(new Date()); // 오래되어 업무 기록이 목록에서 빠진 것
}

export function clearDoneWorklogs() {
  if (!store.db || !store.loaded || !store.profileLoaded || !worklogState.loaded || worklogState.busy || !offDuty()) return;
  const done = [...store.wlog.values()].filter(isWorklogDone);
  if (!done.length) return;
  done.forEach(deleteWorklog);
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[업무일지 정리] 퇴근하면서 다 끝낸 업무일지 ${done.length}개를 목록에서 지웠어요 (${done.map((l) => worklogDate(l.date)).join(", ")}). 결과물은 StarCapsule에 그대로 있어요.`,
  });
}

/** 아직 전달하지 않은, 오늘부터의 업무일지 */
export function comingWorklogs() {
  const today = ymd(new Date());
  return [...store.wlog.values()]
    .filter((l) => l.status === "ready" && l.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function editWorklog(log) {
  resetWorklogForm(log);
  worklogState.note = `${worklogDate(log.date)} 업무일지를 고치고 있어요.`;
  requestFocus("wlDate");
}

/** 지난 업무일지의 내용을 가져와 새로 쓴다. */
export function reuseWorklog(log) {
  resetWorklogForm({ ...log, id: null, date: nextWorkday() });
  worklogState.note = "같은 내용을 가져왔어요. 날짜를 확인하고 저장해 주세요.";
  requestFocus("wlDate");
}

export function deleteWorklog(log) {
  if (worklogState.busy) return;
  store.wlog.delete(log.id);
  if (worklogState.edit === log.id) resetWorklogForm();
  removeWorklog(log.id);
  removeSentMark(log.id);
  notify();
}
