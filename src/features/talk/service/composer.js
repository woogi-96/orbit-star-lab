import { CREW } from "../../../core/crew.js";
import { requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { examAsk } from "../../exams/service/exams.js";
import { kyoRequest } from "../../kyorong/service/requests.js";
import { fairJoin } from "../../missions/service/context.js";
import { releaseHeld } from "../../missions/service/queue.js";
import { sendTask } from "../../missions/service/send-task.js";
import { originalsOf, postMessage } from "./talk.js";

// 채팅 입력칸에 쓴 것을 업무로 보낸다.
export const liveIn = (agent) => [...store.live.values()].find((run) => run.m.chat === agent);

/** 이 채팅에서 시작한 업무를 멈춘다. */
export const stopTalkMission = (agent) => liveIn(agent)?.ctl.abort();

/** 메시지와 첨부를 보낸다. 보냈으면 true, 못 보냈으면 이유를 ui.notice에 남기고 false. */
export function sendFromTalk({ text: typed, material: pasted }) {
  if (ui.files.some((f) => f.busy)) return refuse("파일을 읽는 중이에요. 잠시 뒤 보내 주세요.");
  const files = ui.files.filter((f) => !f.err && f.text);
  const text = typed.trim() || (files.length ? "첨부한 파일을 확인해 주세요." : "");
  if (!text) return false;
  const lectures = files.filter((f) => f.lib).map((f) => f.libId);
  const exam = lectures.length > 0 && examAsk(text);
  const materialOf = (list) =>
    fairJoin([
      ...list.map((f) => ({ head: `[${f.name}]${f.cut ? " (앞부분만)" : ""}`, text: f.text })),
      { head: "", text: pasted.trim() },
    ]);
  const material = materialOf(exam ? files.filter((f) => !f.lib) : files);
  const names = files.map((f) => f.name);
  if (ui.kyoMode && ui.agent === "manager") {
    // 우기가 올린 파일은 원본 그대로 메일에 붙인다. 원본이 없는 자료(교안 서재, 붙여 넣은 글)만 글로 보낸다.
    const originals = originalsOf(files),
      attached = new Set(originals.map((x) => x.filename));
    kyoRequest(text, materialOf(files.filter((f) => !attached.has(f.name))), names, ui.kyoMode, originals);
    ui.kyoMode = "";
    ui.kyoMenu = false;
  } else {
    const error = sendTask(ui.agent, text, material, false, names, null, exam ? lectures : null);
    if (error) return refuse(error);
  }
  ui.notice = "";
  ui.files = [];
  ui.threadToBottom = true;
  notify();
  return true;
}

function refuse(why) {
  ui.notice = why;
  notify();
  return false;
}

/** 휴게·예약으로 기다리는 업무를 지금 시작한다. */
export function startHeldFromTalk(message) {
  const crew = CREW[message.agent].name;
  if (releaseHeld(message, true))
    postMessage({ agent: message.agent, role: "system", text: `⚡ 지금 바로 처리: ${crew}이(가) 앞 업무와 함께 바로 시작해요.` });
  else
    refuse(
      runtime.sample
        ? `${crew}이(가) 다른 임무를 하는 중입니다. 끝난 뒤 다시 눌러 주세요.`
        : "이 화면에서는 Crew를 움직일 수 없습니다.",
    );
}

/** 회색 크요롱을 누르면 초록·주황을 고르는 칸을 열고 닫는다. */
export function openKyoMenu(open) {
  if (ui.kyoMenu === open) return;
  ui.kyoMenu = open;
  notify();
}

/** 부탁할 크요롱을 고른다. 고른 것을 다시 누르면 취소한다. */
export function pickKyorong(who) {
  ui.kyoMode = ui.kyoMode === who ? "" : who;
  ui.kyoMenu = false;
  requestFocus("msg");
  notify();
}

export function dropFile(file) {
  ui.files = ui.files.filter((x) => x !== file);
  notify();
}
