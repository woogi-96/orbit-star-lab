import { notify, store, ui } from "../core/store.js";
import { museCheck } from "../features/kyorong/service/inbox.js";
import { centerSet, libDone, loadCenter, loadLocalFiles } from "../features/library/service/center.js";
import { processPendingNotices } from "../features/notices/service/rules.js";
import { readProfile } from "../features/profile/repository.js";
import { quizState } from "../features/quizzes/service/quizzes.js";
import { offDuty } from "../features/shift/service/hours.js";
import { restoreAgent } from "../features/talk/service/talk.js";
import { setAppIcon } from "../platform/app-icon.js";
import { gmail } from "../platform/gmail.js";
import { runtime } from "../platform/runtime.js";
import { gateSample } from "../platform/sample-gate.js";
import { restoreWake, syncWake, wake } from "../platform/wake-lock.js";
import appIcon from "../design-system/images/app-icon.png";
import { watchAll } from "./subscriptions.js";
import { startTimers } from "./timers.js";

const NOT_IN_CLAUDE = "이 화면에서는 Crew를 움직일 수 없습니다. Claude 안에서 이 페이지를 열어 주세요.";
const LOAD_WAIT = 10_000;
const FIRST_MAIL_CHECK = 40_000;

/** 페이지를 켠다: 기억해 둔 화면 상태 → 옆에 둔 파일 → Claude 기능 → 저장된 기록 */
export function boot() {
  restoreAgent();
  restoreWake();
  loadLocalFiles();
  startTimers();
  document.addEventListener("visibilitychange", syncWake);
  if (!window.claude) {
    signedOut();
    say(NOT_IN_CLAUDE);
    return;
  }
  connectClaude();
  connectRecords();
}

function say(text) {
  ui.notice = text;
  notify();
}

/** 이 화면에서 쓸 수 없는 기능이면 null이 온다. */
const use = (name) => window.claude.use(name).catch(() => null);

function connectClaude() {
  use("mcp").then((mcp) => {
    gmail.gm = mcp;
    if (mcp) setTimeout(() => !offDuty() && museCheck(false), FIRST_MAIL_CHECK);
  });
  use("downloads").then((downloads) => {
    runtime.downloads = downloads;
    notify();
  });
  use("comments").then((comments) => {
    runtime.comments = comments;
  });
  // 우기 지시(2026-12-28): 맥에 설치한 앱의 아이콘도 OSL 로고로 나오게 한다.
  use("desktop")
    .then((desktop) => {
      wake.app = !!desktop?.window; // 설치한 앱 안인지
      notify();
      return setAppIcon(desktop, appIcon);
    })
    .catch((e) => console.warn("앱 아이콘", e));
  use("sample").then((sample) => {
    runtime.sample = sample ? gateSample(sample) : null;
    if (!sample) say(NOT_IN_CLAUDE);
  });
}

async function connectRecords() {
  try {
    const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    const id = user ? await user.id() : null;
    if (!db || !id) {
      signedOut();
      store.loaded = true;
      quizState.loaded = true;
      ui.saveState = "저장 안 됨: 로그인하면 기록이 남습니다";
      notify();
      return;
    }
    store.db = db;
    store.root = `data/users/${id}`;
    store.base = `${store.root}/arcana`;
    setTimeout(giveUpLoading, LOAD_WAIT);
    readProfile()
      .then((profile) => {
        if (profile) store.profile = profile;
        store.profileLoaded = true;
        notify();
        setTimeout(processPendingNotices, 4000);
      })
      .catch(() => {}); // profileLoaded가 꺼져 있으면 공지·출근 메일처럼 기록을 덮어쓰는 일이 시작되지 않는다
    loadCenter();
    watchAll();
  } catch {
    store.loaded = true;
    ui.saveState = "기록을 불러오지 못했습니다. 페이지를 다시 열어 주세요.";
    notify();
  }
}

/** 로그인하지 않은 화면: 교안은 잠그고, 개인 설정은 기다리지 않는다. */
function signedOut() {
  libDone("locked");
  centerSet(null);
}

function giveUpLoading() {
  if (store.loaded) return;
  store.loaded = true;
  ui.saveState = "기록을 불러오지 못했습니다. 페이지를 다시 열어 주세요.";
  notify();
}
