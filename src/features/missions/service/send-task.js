import { CREW } from "../../../core/crew.js";
import { store } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { REPORT_ASK, reportAsk } from "../../grades/service/report-card.js";
import { QZ_AGENTS } from "../../quizzes/service/quizzes.js";
import { LEAVE_TEXT, callIn, clockIn, clockOut, isLeaveOrder, leaveNow, overtimeNotice } from "../../shift/service/clock.js";
import { currentPause, extraOn, offDuty, pauseText, regularOff } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { launch } from "./launch.js";
import { busy, novaOn } from "./missions.js";

// One place that sends work to a crew member, used by Orbit Talk and the Command Deck.
export function sendTask(agent, text, material, urgent, files = [], tasks = null, lib = null) {
  if (!runtime.sample) return "이 화면에서는 Crew를 움직일 수 없습니다. Claude 안에서 이 페이지를 열어 주세요.";
  // "다들 출근시켜" / "퇴근시켜" are shift orders, not tasks for a crew member.
  const short = !material && !tasks && String(text).trim().length <= 40 && !String(text).startsWith("[게시판");
  const asking = /[?？]|왜|했(어|니|나|지)|언제|몇\s*시/.test(text);
  const stopOT = /(야근|특근|연장\s*근무)\s*(취소|없|안\s*해|그만|끝)/.test(text);
  if (
    short &&
    !asking &&
    !stopOT &&
    (/야근|특근|연장\s*근무|특별\s*근무|남아서\s*(일|근무)/.test(text) ||
      (offDuty() && /출근\s*(시켜|해|하자|시작|좀)/.test(text)))
  ) {
    const wasOff = offDuty();
    postMessage({ agent, role: "user", text });
    const back = /야근|특근|연장\s*근무|특별\s*근무|남아서/.test(text) ? clockIn() : callIn();
    if (back) {
      postMessage({ agent: "manager", role: "agent", text: back });
      return null;
    }
    overtimeNotice();
    postMessage({
      agent: "manager",
      role: "agent",
      text: wasOff
        ? "[특근] 알겠어요! 모두 지금 출근합니다. 24:00까지 근무하고, 예약된 업무가 있으면 순서대로 처리할게요."
        : "[특별 야근] 알겠어요! 오늘은 19:00에 퇴근하지 않고 모두 24:00까지 남아서 근무합니다. 그동안 보내는 업무도 바로 처리할게요.",
    });
    return null;
  }
  if (short && extraOn() && (stopOT || (regularOff() && /퇴근\s*(시켜|해|하자|좀)/.test(text)))) {
    postMessage({ agent, role: "user", text });
    clockOut();
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[특근 종료] 알겠어요. 모두 퇴근하세요! 하던 업무가 있으면 마치고 가요. 저는 크요롱에게 퇴근 메일을 보내고 마지막에 퇴근할게요.",
    });
    return null;
  }
  // 근무 시간에 "오늘만 일찍 퇴근": Nova에게 했거나 모두에게 한 말일 때만
  const toAll = agent === "manager" || /모두|다들|전부|전원|크루/.test(text);
  if (!material && !tasks && !files.length && toAll && !offDuty() && isLeaveOrder(text)) {
    postMessage({ agent, role: "user", text });
    leaveNow();
    postMessage({ agent: "manager", role: "agent", text: LEAVE_TEXT });
    return null;
  }
  if (!material && !tasks && (agent === "manager" || QZ_AGENTS.includes(agent)) && REPORT_ASK(text)) {
    reportAsk(agent, text);
    return "";
  }
  const brk = urgent ? null : currentPause();
  // Busy or at the 3-mission limit: the request joins the line and starts when the earlier work is done.
  const ahead = [...store.talk.values()].filter((x) => x.held && !x.released && x.agent === agent).length;
  const wait =
    !brk &&
    (busy(agent) || store.live.size >= 3 || ahead > 0 || (agent === "manager" && !urgent && !(short && asking) && novaOn()));
  if (wait) {
    postMessage({
      agent,
      role: "user",
      text,
      attached: material.length || 0,
      ...(files.length ? { files } : {}),
      ...(tasks ? { tasks } : {}),
      ...(lib ? { lib } : {}),
      queued: true,
      held: true,
      released: false,
      material,
    });
    postMessage({
      agent,
      role: "system",
      text: `📋 ${CREW[agent].name}이(가) 앞 업무를 하는 중이라 대기열 ${ahead + 1}번째에 넣었어요. 앞 업무가 끝나면 순서대로 시작해요.`,
    });
    return "";
  }
  if (brk) {
    // Off duty or on a break, the request waits until the crew is back.
    postMessage({
      agent,
      role: "user",
      text,
      attached: material.length || 0,
      ...(files.length ? { files } : {}),
      ...(tasks ? { tasks } : {}),
      ...(lib ? { lib } : {}),
      ...(urgent ? { urgent: true } : {}),
      ...(brk.id === "off" ? { reserved: true } : {}),
      held: true,
      released: false,
      material,
    });
    postMessage({ agent, role: "system", text: pauseText(brk) });
  } else {
    postMessage({ agent, role: "user", text, attached: material.length || 0, ...(files.length ? { files } : {}) });
    launch({ goal: text, material, agent, tasks, lib, urgent: !!urgent });
  }
  return "";
}
