import { liveMeeting } from "../../../meeting/service/meetings.js";
import { boardList, markRead } from "../../../notices/service/board.js";
import { atHome, flashOn, homeStep, job, leaveSeat, route } from "./movement.js";
import { PLACES } from "./places.js";
import { DESKDOC, MEET, flow, mgr, reduce, sprites } from "./state.js";
import { boardRound } from "./workday.js";

// 우기 지시(2026-12-30): 우기가 회의를 시작하면 Nova가 Crew에게 "잠시 회의 다녀오겠습니다" 하고, Crew가 "네" 하면 회의실로 들어간다.
// 회의가 끝나면 나와서 회의 요약을 공지 게시판에 올리고, Crew가 가서 확인한다.

const crewSay = (text, after) =>
  sprites
    .filter((sp) => !sp.gone && !sp.leaving)
    .forEach((sp, i) => setTimeout(() => flashOn(sp, text, "ok", 2000), after + 220 * i));

const come = () => {
  mgr.inRoom = true;
  MEET.open = false;
  MEET.begun = true;
};
const leave = () => {
  if (mgr.inRoom) MEET.open = false;
  mgr.inRoom = false;
};

/** 회의가 열려 있으면 Nova를 회의실에 있게 한다. 밖에서 할 일이 생기면 나와서 하고 다시 들어간다. */
export function meetingStep(nowT) {
  const m = liveMeeting();
  if (MEET.id !== (m?.id ?? null)) {
    Object.assign(MEET, { id: m?.id ?? null, begun: false, greet: !!m });
  }
  if (!m) return;
  if (reduce || mgr.gone || flow.offMode) {
    MEET.begun = true;
    return;
  }
  if (mgr.atSeat || mgr.toSeat) {
    leaveSeat(mgr);
    return;
  }
  if (mgr.inRoom || mgr.leaving || mgr.path.length || mgr.pause > 0 || mgr.queue.length || !atHome(mgr) || DESKDOC.length) return;
  walkIn(nowT);
}

function walkIn(nowT) {
  const d = PLACES.room(),
    out = route(mgr, d),
    inside = out.at(-1),
    back = out.slice(0, -2).reverse();
  // 우기가 방금 시작한 회의에서만 인사한다. 새로고침하거나 볼일을 보고 돌아갈 때는 조용히 들어간다.
  const hello = MEET.greet && Date.now() - (liveMeeting().openedAt || 0) < 120000;
  MEET.greet = false;
  if (hello) {
    flow.boardHold = Math.max(flow.boardHold, nowT + 6000);
    flashOn(mgr, "잠시 회의 다녀오겠습니다", "say", 2800);
    crewSay("네!", 1300);
  }
  mgr.path = [
    { x: mgr.x, y: mgr.y, pause: hello ? 3 : 0 },
    ...out.slice(0, -2),
    {
      ...PLACES.meeting(),
      pause: 1.1,
      arrive: () => {
        MEET.scanAt = performance.now();
        MEET.open = true;
      },
    },
    { ...inside, arrive: come },
    { ...inside, turn: { d, wait: () => !!liveMeeting() && !flow.offMode && !mgr.queue.length, done: leave }, arrive: leave },
    ...back,
    homeStep(mgr),
  ];
}

/** 회의 요약 공지가 올라왔다. Nova가 게시판에 가서 알리고, Crew가 차례로 읽으러 온다. */
export function minutesPosted() {
  if (flow.offMode || mgr.gone) return; // 다음 날 아침 조회에서 읽는다
  flow.boardHold = performance.now() + 40000; // Nova가 말하기 전에 Crew가 먼저 가지 않게 한다
  job(mgr, "board", {
    pause: 4,
    arrive: () => {
      flashOn(mgr, "회의 내용 올렸습니다. 확인해 보세요!", "say", 4200);
      if (boardList().length) markRead("manager");
      crewSay("네, 확인할게요!", 1500);
      flow.boardHold = 0;
      [3600, 7200].forEach((ms) => setTimeout(boardRound, ms));
    },
  });
}
