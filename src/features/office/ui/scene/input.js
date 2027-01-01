import { openCommand } from "../../../../core/navigation.js";
import { showCapsules } from "../../../capsules/service/capsules.js";
import { openCalendar } from "../../../contests/service/contests.js";
import { openMyCal } from "../../../contests/service/joins.js";
import { openMC } from "../../../grades/service/mission-control.js";
import { openMuse } from "../../../kyorong/service/chat.js";
import { openLectures } from "../../../library/service/library.js";
import { openNotices } from "../../../notices/service/board.js";
import { openPapers } from "../../../papers/service/papers.js";
import { openReview } from "../../../quizzes/service/quizzes.js";
import { selectAgent } from "../../../talk/service/talk.js";
import { cv } from "./canvas.js";
import { ARCHIVE, ASTRABTN, BOARDS, CMDBTN, LECBTN, MEETB, MGR, NOTICEB, PAPERBTN, REVIEWBTN, SIT } from "./map.js";
import { visitRoom } from "./meeting-walk.js";
import { shiftW } from "./movement.js";
import { MONITORS, mgr, people, view } from "./state.js";

export function pick(ev) {
  const r = cv.getBoundingClientRect(),
    sx = (ev.clientX - r.left - view.ox) / view.sc,
    y = (ev.clientY - r.top - view.oy) / view.sy;
  const cutW = view.xb,
    gapW = view.slack / view.sc;
  const x = !view.slack || sx <= cutW ? sx : sx >= cutW + gapW ? sx - gapW : -999;
  const inB = (b) => b && sx >= b.x && sx <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  if (inB(BOARDS.top)) {
    openMC();
    return;
  }
  if (inB(BOARDS.low)) {
    openCalendar("academic"); // 학사일정 판
    return;
  }
  const NB = NOTICEB;
  if (x >= NB.x && x <= NB.x + NB.w && y >= NB.y && y <= NB.y + NB.h) {
    openNotices("log");
    return;
  }
  const MB = MEETB;
  if (
    x >= MB.x &&
    x <= MB.x + MB.w &&
    y >= MB.y &&
    y <= MB.y + MB.h &&
    (mgr.inRoom || Math.hypot(mgr.x - x, mgr.y + SIT(mgr) - 4 - y) >= 26)
  ) {
    visitRoom(openMuse);
    return;
  }
  // 우기 지시(2026-12-27): 모니터를 누르면 그 크루의 채팅이 열린다. 자리를 비웠거나 퇴근했어도 열린다.
  const screen = MONITORS.find((m) => x >= m.x - 12 && x <= m.x + 24 && y >= m.y - 42 && y <= m.y + 4);
  if (screen) {
    selectAgent(screen.id, true);
    return;
  }
  let best = null,
    bd = 34;
  people.forEach((s) => {
    const dd = Math.hypot(s.x + shiftW(s.x) - sx, s.y + SIT(s) - 4 - y);
    if (dd < bd) {
      bd = dd;
      best = s.id;
    }
  });
  if (best) {
    selectAgent(best, true);
    return;
  }
  // 퇴근해서 자리가 비어 있어도 Nova 책상을 누르면 채팅이 열린다.
  if (Math.abs(x - MGR.x) < 86 && y > MGR.y - 72 && y < MGR.y + 44) {
    selectAgent("manager", true);
    return;
  }
  const B = CMDBTN;
  if (x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h) {
    openCommand();
    return;
  }
  const PB = PAPERBTN;
  if (x >= PB.x && x <= PB.x + PB.w && y >= PB.y && y <= PB.y + PB.h) {
    openPapers();
    return;
  }
  const RB = REVIEWBTN;
  if (x >= RB.x - 10 && x <= RB.x + RB.w + 10 && y >= RB.y - 16 && y <= RB.y + RB.h + 8) {
    openReview(y > RB.y + 52 ? "stats" : y > RB.y + 8 ? "predict" : null);
    return;
  }
  const LB = LECBTN;
  if (x >= LB.x && x <= LB.x + LB.w && y >= LB.y && y <= LB.y + LB.h) {
    openLectures();
    return;
  }
  const AB = ASTRABTN;
  if (x >= AB.x && x <= AB.x + AB.w && y >= AB.y && y <= AB.y + AB.h) {
    openMyCal();
    return;
  }
  const A = ARCHIVE;
  if (x >= A.x && x <= A.x + A.w && y >= A.y && y <= A.y + A.h) showCapsules();
}
