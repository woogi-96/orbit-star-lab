import { CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store, ui } from "../../../core/store.js";
import { isDate, ymd } from "../../../core/time.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { removeContest, removeJoin, saveContest, saveJoin } from "../repository.js";
import { daysLeft } from "./joins.js";
import { PLANNING } from "./plan.js";

/** 오른쪽 아래에 대회 알림을 띄운다. */
export function showAlert(text, contest, join, who = "NOVA") {
  ui.alert = { text, who, url: contest.url || "", joinId: join?.id };
  notify();
}

export function dismissAlert() {
  ui.alert = null;
  notify();
}

// Nova reminds at D-7, D-2 and on the day (while the page is open: on load, when lists change, every minute).
const ALERT_STEPS = [0, 2, 7];
const ALERT_TIP = {
  7: "준비 계획에서 이번 주 할 일을 확인하세요.",
  2: "제출물을 마지막으로 점검하세요.",
  0: "오늘이 마감이에요! 제출했는지 꼭 확인하세요.",
};

export function checkDeadlines() {
  store.joins.forEach((j, id) => {
    if (PLANNING.has(id)) return;
    const c = store.contests.get(id) || j,
      end = c.end || j.end;
    if (!isDate(end)) return;
    const today = ymd(new Date());
    (j.plan?.timeline || []).forEach((x, i) => {
      const key = `todo:${x.when}:${i}`;
      if (x.when !== today || (j.alerts || []).includes(key)) return;
      j.alerts = [...(j.alerts || []), key];
      saveJoin(id, toPlain(j));
      const msg = `오늘 할 일 — 「${c.name || j.name}」: ${x.todo}${CREW[x.owner] ? ` (${CREW[x.owner].name}와 함께)` : ""}`;
      postMessage({ agent: "manager", role: "agent", text: `[준비 일정] ${msg}` });
      scene.say("manager", "오늘 대회 준비 할 일 있어요!", "ok");
      showAlert(msg, c, j);
      try {
        if (window.Notification && Notification.permission === "granted") new Notification("Nova · 오늘 할 일", { body: msg });
      } catch {}
    });
    const dd = daysLeft(end);
    if (dd < 0 || j.submittedAt) return;
    const k = ALERT_STEPS.find((x) => dd <= x);
    if (k == null) return;
    const done = new Set(j.alerts || []);
    if (j.alerted === end) {
      done.add(`${end}:2`);
      done.add(`${end}:7`);
    }
    if (done.has(`${end}:${k}`)) return;
    ALERT_STEPS.filter((x) => x >= k).forEach((x) => done.add(`${end}:${x}`));
    j.alerts = [...done];
    saveJoin(id, toPlain(j));
    const when = dd <= 0 ? "오늘" : dd === 1 ? "내일" : `${dd}일 뒤`;
    const text = `우기, 참여하기로 한 「${c.name || j.name}」 접수 마감이 ${when}(${end.replaceAll("-", ".")})예요. ${ALERT_TIP[k]}`;
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[대회 알림] ${text}${/^https:\/\//.test(c.url || "") ? `\n공고: ${c.url}` : ""}`,
    });
    scene.say("manager", `대회 마감 ${when}! 알림 보냈어요`, "err");
    showAlert(text, c, j);
    try {
      if (window.Notification && Notification.permission === "granted") new Notification("Nova · 대회 알림", { body: text });
    } catch {}
  });
}

// Finder 출근 업무: 맥북이 근무 시간에 올콘과 데이콘 DAKER에서 찾아 넣은 새 AI 공모전(isNew)을 근무 시간에 알린다.
// 마감된 공모전 정리: 마감일이 지난 대회는 일정에서 지운다.
// 참여해서 제출까지 한 대회는 결과 발표를 기다려야 하니 남기고, 참여만 하고 제출하지 않은 대회는 Astra C에서도 지운다.
export const purgeState = { contests: false, joins: false, busy: false };

export function purgeEnded() {
  if (!purgeState.contests || !purgeState.joins || purgeState.busy || !store.db) return;
  const today = ymd(new Date()),
    gone = [];
  store.contests.forEach((c, id) => {
    if (!isDate(c.end) || c.end >= today) return;
    const j = store.joins.get(id);
    if (j?.submittedAt) return;
    gone.push(c.name || id);
    store.contests.delete(id);
    removeContest(id);
    if (j) {
      store.joins.delete(id);
      removeJoin(id);
    }
  });
  store.joins.forEach((j, id) => {
    if (store.contests.has(id) || j.submittedAt || !isDate(j.end) || j.end >= today) return;
    gone.push(j.name || id);
    store.joins.delete(id);
    removeJoin(id);
  });
  if (!gone.length) return;
  purgeState.busy = true;
  setTimeout(() => {
    purgeState.busy = false;
  }, 5000);
  notify();
  scene.say("finder", `마감된 공모전 ${gone.length}개 일정에서 정리`, "ok");
  postMessage({
    agent: "finder",
    role: "agent",
    text: `[일정 정리] 마감일이 지난 공모전 ${gone.length}개를 일정에서 지웠어요.\n${gone
      .slice(0, 15)
      .map((n) => `- ${String(n).slice(0, 60)}`)
      .join(
        "\n",
      )}${gone.length > 15 ? `\n- 외 ${gone.length - 15}개` : ""}\n제출까지 마친 대회는 결과 발표를 기다리도록 Astra C에 남겨 두었어요.`,
  });
}

export function announceNewContests() {
  if (offDuty()) return;
  const fresh = [...store.contests.values()]
    .filter((c) => c.isNew && !c.announced)
    .sort((a, b) => String(a.end).localeCompare(String(b.end)));
  if (!fresh.length) return;
  fresh.forEach((c) => {
    c.announced = true;
    const { id, ...d } = c;
    saveContest(id, toPlain(d));
  });
  const list = fresh.map((c) => `· ${c.name}${isDate(c.end) ? ` (마감 ${c.end.replaceAll("-", ".")})` : ""}`).join("\n");
  const from =
    [
      ...new Set(
        fresh
          .map((c) =>
            /daker|데이콘\(/i.test(String(c.source || "")) ? "데이콘" : /올콘/.test(String(c.source || "")) ? "올콘" : "",
          )
          .filter(Boolean),
      ),
    ].join("·") || "대회 사이트";
  const text = `Finder가 ${from}에서 새 AI 공모전 ${fresh.length}건을 찾아 알려 줘서 일정에 추가했어요.`;
  postMessage({
    agent: "finder",
    role: "agent",
    text: `[새 대회] ${from}에 새로 올라온 AI 공모전 ${fresh.length}건을 Nova에게 보고했어요.\n${list}`,
  });
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[일정 추가] ${text}\n${list}\n일정 버튼에서 확인하고, 마음에 들면 '참여하기'를 눌러 주세요.`,
  });
  scene.say("finder", `새 공모전 ${fresh.length}건 Nova에게 보고!`, "ok");
  scene.say("manager", `일정에 공모전 ${fresh.length}건 추가했어요`, "ok");
  try {
    if (window.Notification && Notification.permission === "granted")
      new Notification("Finder · 새 AI 공모전", { body: `${text}\n${list}` });
  } catch {}
}
