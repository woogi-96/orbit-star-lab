import { toPlain } from "../../../core/files.js";
import { openDialog } from "../../../core/navigation.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { isDate, nowIso, ymd } from "../../../core/time.js";
import { postMessage } from "../../talk/service/talk.js";
import { removeJoin, saveJoin } from "../repository.js";
import { alertsOf, forgetAlerts, saveAlerts } from "./alerts.js";
import { checkDeadlines, showAlert } from "./deadlines.js";
import { contestPlan } from "./plan.js";

export const daysLeft = (end) => {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(end + "T00:00:00") - t) / 86400000);
};

export function toggleJoin(c) {
  if (store.joins.has(c.id)) {
    store.joins.delete(c.id);
    removeJoin(c.id);
    forgetAlerts(c.id);
    scene.say("manager", "참여 취소, 준비 일정도 멈출게요", null);
  } else {
    const j = { id: c.id, name: c.name, end: c.end, url: c.url || "", joinedAt: nowIso() };
    store.joins.set(c.id, j);
    saveJoin(c.id, j);
    try {
      if (window.Notification && Notification.permission === "default") Notification.requestPermission().catch(() => {});
    } catch {}
    contestPlan(c, j);
    notify();
    return; // reminders start after Nova files the plan
  }
  notify();
  checkDeadlines();
}

// 맥북의 Finder 업무(매일 10:30, _dev/contest-result-check.py)가 공고를 읽어 resultDate·resultStatus를 joins 문서에 적는다.
export const RESULT_LABEL = {
  waiting: "참가 완료 · 결과 대기",
  announced: "결과 발표됨",
  found: "명단에서 이름 발견!",
  won: "수상 🎉",
  notwon: "미수상",
};

export function markSubmitted(j, c, entrant) {
  Object.assign(j, {
    submittedAt: nowIso(),
    entrant: String(entrant || "")
      .trim()
      .slice(0, 40),
    resultStatus: "waiting",
  });
  store.joins.set(j.id, j);
  saveJoin(j.id, toPlain(j));
  postMessage({
    agent: "finder",
    role: "agent",
    text: `[참가 완료] 「${c.name || j.name}」 접수 완료 확인했어요! 이제 제가 매일 공고를 다시 읽어서 결과 발표일을 찾고, 발표일이 되면 결과가 올라왔는지 확인해서 알려 드릴게요.${j.entrant ? ` 수상자 명단에서 '${j.entrant}' 이름도 찾아볼게요.` : ""}`,
  });
  scene.say("finder", "참가 완료! 결과는 제가 챙길게요", "ok");
  notify();
}

export function unmarkSubmitted(j) {
  [
    "submittedAt",
    "entrant",
    "resultStatus",
    "resultDate",
    "resultDateText",
    "resultNote",
    "resultUrl",
    "resultText",
    "resultCheckedAt",
  ].forEach((k) => delete j[k]);
  store.joins.set(j.id, j);
  saveJoin(j.id, toPlain(j));
  notify();
}

export function setResult(j, v) {
  j.resultStatus = v;
  j.alerts = [...(j.alerts || []), `rs:${v}`];
  store.joins.set(j.id, j);
  saveJoin(j.id, toPlain(j));
  postMessage({
    agent: "finder",
    role: "agent",
    text:
      v === "won"
        ? `[대회 결과] 「${j.name}」 수상 축하해요! 🎉 Astra C에 기록했어요.`
        : `[대회 결과] 「${j.name}」 이번엔 아쉽지만 수고 많았어요. 경험은 다음 대회 준비에 반영할게요.`,
  });
  scene.say("finder", v === "won" ? "수상 축하해요!" : "다음엔 꼭!", "ok");
  notify();
}

export function checkResults() {
  const today = ymd(new Date());
  store.joins.forEach((j, id) => {
    if (!j.submittedAt) return;
    const c = store.contests.get(id) || j,
      name = c.name || j.name,
      done = alertsOf(id, j),
      say = [];
    if (isDate(j.resultDate) && !done.has(`rdate:${j.resultDate}`)) {
      done.add(`rdate:${j.resultDate}`);
      say.push(
        `「${name}」 결과 발표일을 찾았어요: ${j.resultDate.replaceAll("-", ".")}${j.resultDateText ? ` (공고: ${j.resultDateText})` : ""}. Astra C 달력에 넣었어요.`,
      );
    }
    if (j.resultDate === today && !done.has(`rday:${today}`)) {
      done.add(`rday:${today}`);
      say.push(
        `오늘은 「${name}」 결과 발표일이에요. 발표 글이 올라오면 확인해서 알려 드릴게요.${/^https:\/\//.test(j.resultUrl || "") ? `\n발표 페이지: ${j.resultUrl}` : ""}`,
      );
    }
    if ((j.resultStatus === "announced" || j.resultStatus === "found") && !done.has(`rs:${j.resultStatus}`)) {
      done.add(`rs:${j.resultStatus}`);
      say.push(
        `「${name}」 ${j.resultStatus === "found" ? "수상자 명단에서 응모 이름을 찾았어요! 🎉" : "결과가 발표된 것 같아요."} ${j.resultText || ""}${/^https:\/\//.test(j.resultUrl || c.url || "") ? `\n확인: ${j.resultUrl || c.url}` : ""}\nAstra C에서 수상 여부를 눌러 기록해 주세요.`,
      );
    }
    if (!say.length) return;
    saveAlerts(id, j, done);
    say.forEach((t) => postMessage({ agent: "finder", role: "agent", text: `[대회 결과] ${t}` }));
    scene.say("finder", "대회 결과 소식 있어요!", "ok");
    showAlert(say[say.length - 1], c, j, "FINDER");
    try {
      if (window.Notification && Notification.permission === "granted")
        new Notification("Finder · 대회 결과", { body: say[say.length - 1] });
    } catch {}
  });
}
export const astraView = { month: null, day: null, focus: null };

export function myEvents() {
  const out = [];
  store.joins.forEach((j, id) => {
    const c = store.contests.get(id) || j,
      name = c.name || j.name,
      end = c.end || j.end;
    if (isDate(c.start)) out.push({ date: c.start, type: "start", text: `접수 시작 · ${name}`, id });
    if (isDate(end)) out.push({ date: end, type: "end", text: `마감 · ${name}`, id });
    if (j.submittedAt && isDate(j.resultDate)) out.push({ date: j.resultDate, type: "result", text: `결과 발표 · ${name}`, id });
    (j.plan?.timeline || []).forEach((x, i) => {
      if (isDate(x.when)) out.push({ date: x.when, type: "todo", text: `${x.todo} · ${name}`, owner: x.owner, id, i });
    });
  });
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      ["result", "end", "todo", "start"].indexOf(a.type) - ["result", "end", "todo", "start"].indexOf(b.type),
  );
}
export const EV_TONE = { start: "#6fd6e0", todo: "#ffb547", end: "#ff6b7d", result: "#3ad29f" };

export function openMyCal(focusId) {
  astraView.focus = focusId || null;
  openDialog("myCalPanel");
  notify();
}
