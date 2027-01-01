import { bootAt, notify, store, ui } from "../core/store.js";
import { activityState } from "../features/activities/service/activities.js";
import { loadBigFile, partCount, removeCapsule } from "../features/capsules/repository.js";
import { announceNewAcademic } from "../features/contests/service/academic.js";
import { announceNewContests, checkDeadlines, purgeEnded, purgeState } from "../features/contests/service/deadlines.js";
import { checkResults } from "../features/contests/service/joins.js";
import { pumpMuseTalk } from "../features/kyorong/service/chat.js";
import { claudeTick } from "../features/kyorong/service/claude-code.js";
import { museNovaGo } from "../features/kyorong/service/news.js";
import { takeMeetings } from "../features/meeting/service/meetings.js";
import { cutCollect } from "../features/missions/service/resume.js";
import { dropStaleQuizzes } from "../features/quizzes/service/make.js";
import { quizState } from "../features/quizzes/service/quizzes.js";
import { worklogState } from "../features/worklog/service/worklog.js";
import { watchDocs } from "../platform/database.js";

// 저장소의 기록이 바뀌면(이 페이지, 다른 탭, 맥북의 예약 작업) store에 옮기고 화면에 알린다.
// 모음 이름과 읽는 개수는 맥북의 예약 작업과 약속된 것이라 바꾸지 않는다.

const renderAfter = (save) => (docs) => {
  save(docs);
  notify();
};

/** 모음을 그대로 store에 옮기기만 하면 되는 것들: [모음, 읽는 방법, store 칸, 옮긴 뒤 할 일] */
const PLAIN = [
  ["academic", { limit: 500 }, "academic", announceNewAcademic],
  ["ccboard", { limit: 200 }, "cc"],
  ["contests", { limit: 300 }, "contests", () => contestsChanged("contests")],
  ["joins", { limit: 300 }, "joins", () => contestsChanged("joins")],
  ["papers", { limit: 500 }, "papers"],
  ["practice", { limit: 60 }, "practice"],
  ["activities", { limit: 200 }, "acts", () => (activityState.loaded = true)],
  ["docs", { limit: 200 }, "docs", () => (activityState.docsLoaded = true)],
  ["kyolearn", { limit: 100 }, "klearn"],
  ["museReq", { limit: 200 }, "museReq", pumpMuseTalk],
  ["ccreq", { limit: 200 }, "ccreq", claudeChanged],
  ["crewreqs", { limit: 300 }, "creqs"],
  ["grades", { limit: 500 }, "grades", pumpMuseTalk],
  ["muse", { limit: 300 }, "muse", newsChanged],
];

function contestsChanged(which) {
  purgeState[which] = true;
  purgeEnded();
  checkDeadlines();
  checkResults();
  announceNewContests();
}

function claudeChanged() {
  pumpMuseTalk();
  claudeTick();
}

function newsChanged() {
  pumpMuseTalk();
  museNovaGo();
}

export function watchAll() {
  PLAIN.forEach(([kind, how, slot, then]) =>
    watchDocs(
      kind,
      how,
      renderAfter((docs) => {
        store[slot] = docs;
        then?.();
      }),
    ),
  );
  watchDocs("missions", { order: "createdAt", limit: 40 }, renderAfter(onMissions), onMissionsFailed);
  watchDocs("scrolls", { order: "createdAt", limit: 150 }, renderAfter(onCapsules));
  watchDocs("quizzes", { limit: 1000 }, renderAfter(onQuizzes), () => (quizState.loaded = true));
  watchDocs("meetings", { order: "at", limit: 200 }, renderAfter(takeMeetings));
  watchDocs("imgreq", { limit: 300 }, renderAfter(onPictures));
  watchDocs("worklog", { order: "date", limit: 200 }, renderAfter(onWorklogs));
  watchDocs("shift", { limit: 5 }, renderAfter(onShift));
  watchDocs("talk", { order: "createdAt", limit: 400 }, renderAfter(onTalk));
}

function onMissions(docs) {
  store.loaded = true;
  store.missions = docs;
  cutCollect();
  // 닫힌 탭이 '진행 중'으로 남겨 둔 업무는 더 이상 진행 중이 아니다.
  const cut = (x) => x.status === "running" || x.status === "queued" || x.status === "planning";
  docs.forEach((m) => {
    if (store.live.has(m.id)) return;
    if (cut(m)) m.status = "stopped";
    (m.tasks || []).forEach((t) => {
      if (cut(t)) t.status = "stopped";
    });
  });
}

function onMissionsFailed() {
  store.loaded = true;
  ui.saveState = "기록을 불러오지 못했습니다";
  notify();
}

function onCapsules(docs) {
  store.scrolls.forEach((v, k) => {
    if (!docs.has(k) && store.live.has(v.missionId)) docs.set(k, v);
  });
  [...docs.values()]
    .filter((v) => v.review === "rejected")
    .forEach((v) => {
      docs.delete(v.id);
      removeCapsule(v.id);
    });
  docs.forEach((v) => {
    if (!partCount(v) || v.b64) return;
    loadBigFile(v)
      .then(notify)
      .catch(() => {}); // 내려받을 때 다시 읽고, 그때도 안 되면 화면에 알려 준다
  });
  store.scrolls = docs;
}

function onQuizzes(docs) {
  // 방금 채점한 것이 저장소에 늦게 닿아도 화면에서 되돌아가지 않게 한다.
  const graded = [...store.quizzes].filter(([, q]) => q.status === "graded");
  store.quizzes = docs;
  graded.forEach(([id, q]) => {
    if (docs.get(id)?.status !== "graded") docs.set(id, q);
  });
  quizState.loaded = true;
  dropStaleQuizzes();
}

function onPictures(docs) {
  store.imgs.forEach((v, k) => {
    if (!docs.has(k)) docs.set(k, v);
  });
  store.imgs = docs;
}

function onWorklogs(docs) {
  if (!worklogState.busy) store.wlog = docs;
  worklogState.loaded = true;
}

function onShift(docs) {
  const state = docs.get("state");
  if (state) delete state.id;
  store.shift = state || store.shift || null;
  pumpMuseTalk();
}

let firstTalk = true;
function onTalk(docs) {
  // 방금 이 화면에서 쓴 말은 저장소에 닿기 전이라도 남겨 둔다.
  store.talk.forEach((v, k) => {
    if (!docs.has(k) && Date.parse(v.createdAt) > bootAt) docs.set(k, v);
  });
  store.talk = docs;
  if (firstTalk) ui.threadToBottom = true;
  firstTalk = false;
}
