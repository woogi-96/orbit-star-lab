import { CREW_LIST } from "../../../../core/crew.js";
import { connectScene } from "../../../../core/scene.js";
import { subscribe, ui } from "../../../../core/store.js";
import { selectAgent } from "../../../talk/service/talk.js";
import { announce, askVisit, atDesk, greet, meeting, novaTo, readNote, reviewEnd, say, visitCrew, visitNova } from "./actions.js";
import { attachCanvas } from "./canvas.js";
import { loop, walkUnseen } from "./draw/frame.js";
import { pick } from "./input.js";
import { claudeIn, claudeOut, kyoIn, kyoOut } from "./kyorong.js";
import { minutesPosted } from "./meeting-walk.js";
import { MEET, mgr } from "./state.js";
import { boardRound, syncCrew } from "./workday.js";

/** 사무실 그림을 켠다. 캔버스는 React가 만들고, 그 안의 움직임과 그림은 이 폴더가 맡는다. */
export function startOffice(canvas) {
  attachCanvas(canvas);
  canvas.addEventListener("click", pick);
  canvas.addEventListener("keydown", chooseByKey);
  subscribe(syncCrew); // 업무 상태가 바뀌면 캐릭터도 따라 움직인다
  setInterval(boardRound, 15000);
  setInterval(walkUnseen, 500);
  requestAnimationFrame(loop);
  connectScene({
    sync: syncCrew,
    say,
    announce,
    meeting,
    minutesPosted,
    greet,
    visitNova,
    askVisit,
    reviewEnd,
    kyoIn,
    kyoOut,
    claudeIn,
    claudeOut,
    atDesk,
    visitCrew,
    novaTo,
    readNote,
    whenHome,
    novaHere: () => !mgr.gone,
    checkBoard: () => setTimeout(boardRound, 7000),
  });
}

// 화살표로 Crew를 고르고 Enter로 채팅을 연다.
function chooseByKey(e) {
  if (e.key === "Enter") {
    selectAgent(ui.agent, true);
    return;
  }
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  e.preventDefault();
  const ids = CREW_LIST.map((a) => a.id),
    i = ids.indexOf(ui.agent);
  selectAgent(ids[(i + (e.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length]);
}

/** Nova가 자리에 돌아오면 알려 준다(기다리는 시간은 최대 max). */
function whenHome(max = 90000) {
  return new Promise((done) => {
    MEET.leave = true;
    const start = Date.now();
    const check = () =>
      (!MEET.away && (mgr.inRoom || !mgr.path.length)) || Date.now() - start > max ? done() : setTimeout(check, 400);
    check();
  });
}
