import { ui } from "../../../../core/store.js";
import { liveMeeting, room } from "../../../meeting/service/meetings.js";
import { boardList, markRead } from "../../../notices/service/board.js";
import { atHome, flashOn, homeStep, job, leaveSeat, route } from "./movement.js";
import { PLACES } from "./places.js";
import { DESKDOC, MEET, flow, mgr, reduce, sprites } from "./state.js";
import { boardRound } from "./workday.js";

// 우기 지시(2026-12-30): 우기가 Meeting Station을 누르면
// 1. Nova가 Crew에게 "잠시 회의 다녀오겠습니다" 하고, Crew가 "네!" 한다.
//    (우기 지시 2027-01-01: 회의실에 갈 때만 그렇게 말하고, 요청함을 보러 갈 때는 "잠시 자리를 비웁니다"라고 한다.)
// 2. Nova가 문 앞에서 출입증을 찍고 들어가면 회의실 창이 열린다.
// 3. 회의가 끝나고 우기가 창을 닫으면 Nova가 나와서 자리로 돌아가 "회의 끝났습니다" 하고 알린다.
// 4. 그다음 회의기록을 공지 게시판에 올렸다고 알리고, Crew가 가서 확인한다.

const PANEL = "musePanel";
const PATIENCE = 15000; // Nova가 멀리 있거나 바쁘면 이만큼만 기다리고 창을 먼저 연다

const crewSay = (text, after) =>
  sprites
    .filter((sp) => !sp.gone && !sp.leaving)
    .forEach((sp, i) => setTimeout(() => flashOn(sp, text, "ok", 2000), after + 220 * i));

function sayHello() {
  flow.boardHold = Math.max(flow.boardHold, performance.now() + 6000);
  const toMeeting = liveMeeting() || room.tab === "room";
  flashOn(mgr, toMeeting ? "잠시 회의 다녀오겠습니다" : "잠시 자리를 비웁니다", "say", 2800);
  crewSay("네!", 1300);
}

/** 우기가 Meeting Station을 눌렀다. Nova가 들어가면 창을 연다. 가는 동안 한 번 더 누르면 바로 연다. */
export function visitRoom(open) {
  if (MEET.visit && !MEET.visit.shown) {
    show(MEET.visit);
    return;
  }
  const still = reduce || flow.offMode || mgr.gone || mgr.leaving;
  if (still) {
    open();
    return;
  }
  const v = { open, shown: false, dialog: ui.dialog, talk: ui.talkOpen };
  MEET.visit = v;
  if (mgr.inRoom) {
    show(v);
    return;
  }
  sayHello();
  setTimeout(() => show(v), PATIENCE);
}

function show(v) {
  if (v.shown || MEET.visit !== v) return;
  v.shown = true;
  v.open();
}

/** Nova가 회의실에 있어야 하나: 회의 중이거나, 우기가 회의실 창을 열어 두었거나, 열려고 눌렀다. */
const wanted = () => !!liveMeeting() || !!MEET.visit;

const come = () => {
  mgr.inRoom = true;
  MEET.open = false;
  MEET.begun = !!liveMeeting();
  if (MEET.visit) show(MEET.visit);
};
const leave = () => {
  if (mgr.inRoom) {
    MEET.open = false;
    if (!wanted()) MEET.back = true;
  }
  mgr.inRoom = false;
};

/** 우기가 창을 닫았거나, Nova가 가는 동안 다른 창을 열었으면 기다리지 않는다. */
function checkVisit() {
  const v = MEET.visit;
  if (!v) return;
  const gone = v.shown ? ui.dialog !== PANEL : ui.dialog !== v.dialog || (ui.talkOpen && !v.talk);
  if (gone) MEET.visit = null;
}

/** 회의 중이거나 회의실 창이 열려 있으면 Nova를 회의실에 있게 한다. 밖에서 할 일이 생기면 나와서 하고 다시 들어간다. */
export function meetingStep(nowT) {
  checkVisit();
  const m = liveMeeting();
  if (MEET.id !== (m?.id ?? null))
    Object.assign(MEET, { id: m?.id ?? null, begun: !!m && !!mgr.inRoom, greet: !!m && !MEET.visit && !mgr.inRoom });
  if (m) MEET.met = true;
  if (reduce || mgr.gone || flow.offMode) {
    if (m) MEET.begun = true;
    Object.assign(MEET, { met: !!m, back: false, minutes: false });
    return;
  }
  if (MEET.minutes) flow.boardHold = Math.max(flow.boardHold, nowT + 5000); // Nova가 말하기 전에 Crew가 먼저 가지 않게 한다
  const free = !mgr.inRoom && !mgr.leaving && !mgr.path.length && !(mgr.pause > 0) && !mgr.queue.length && atHome(mgr);
  if (!wanted()) {
    if (MEET.back && free) sayBack();
    return;
  }
  if (mgr.atSeat || mgr.toSeat) leaveSeat(mgr);
  else if (free && !DESKDOC.length) walkIn();
}

function walkIn() {
  const d = PLACES.room(),
    out = route(mgr, d),
    inside = out.at(-1),
    back = out.slice(0, -2).reverse();
  // 다른 화면에서 방금 시작한 회의면 여기서 인사한다. 새로고침하거나 볼일을 보고 돌아갈 때는 조용히 들어간다.
  if (MEET.greet && Date.now() - (liveMeeting()?.openedAt || 0) < 120000) sayHello();
  MEET.greet = false;
  const talking = mgr.flash?.until > performance.now();
  MEET.back = false;
  mgr.path = [
    { x: mgr.x, y: mgr.y, pause: talking ? 2.6 : 0 },
    ...out.slice(0, -2),
    {
      ...PLACES.meeting(),
      pause: 1.1,
      arrive: () => {
        MEET.scanAt = performance.now();
        MEET.open = true;
        flashOn(mgr, "🪪 출입증 삑!", "ok", 1000);
      },
    },
    { ...inside, arrive: come },
    { ...inside, turn: { d, wait: () => wanted() && !flow.offMode && !mgr.queue.length, done: leave }, arrive: leave },
    ...back,
    homeStep(mgr),
  ];
}

/** 자리로 돌아온 Nova가 Crew에게 알린다. 회의 없이 창만 보고 닫았으면 다녀왔다고만 한다. */
function sayBack() {
  const { met, minutes } = MEET;
  Object.assign(MEET, { back: false, met: false, minutes: false });
  mgr.pause = 3; // 말하는 동안 다른 볼일을 시작하지 않는다
  flashOn(mgr, met ? "회의 끝났습니다!" : "다녀왔습니다!", "say", 3000);
  if (met) crewSay("수고하셨습니다!", 1300);
  if (minutes) minutesPosted();
}

/** 회의기록이 올라왔다. Nova가 게시판에 가서 알리고, Crew가 차례로 읽으러 온다. */
export function minutesPosted() {
  if (flow.offMode || mgr.gone) return; // 다음 날 아침 조회에서 읽는다
  if (!reduce && (mgr.inRoom || MEET.back || wanted())) {
    MEET.minutes = true; // 우기가 창을 닫고 Nova가 자리로 돌아와 회의가 끝났다고 말한 다음에 알린다
    return;
  }
  flow.boardHold = performance.now() + 40000; // Nova가 말하기 전에 Crew가 먼저 가지 않게 한다
  job(mgr, "board", {
    pause: 4,
    arrive: () => {
      flashOn(mgr, "회의가 끝나서 기록을 올렸어요. 확인해 주세요!", "say", 4200);
      if (boardList().length) markRead("manager");
      crewSay("네, 확인할게요!", 1500);
      flow.boardHold = 0;
      [3600, 7200].forEach((ms) => setTimeout(boardRound, ms));
    },
  });
}
