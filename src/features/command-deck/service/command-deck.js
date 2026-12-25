import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { notify, store, ui } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { examAsk } from "../../exams/service/exams.js";
import { readAny } from "../../files/service/read.js";
import { libName } from "../../library/service/library.js";
import { MAT_LIMIT, fairJoin } from "../../missions/service/context.js";
import { NOVA_LINE } from "../../missions/service/formats.js";
import { releaseHeld } from "../../missions/service/queue.js";
import { sendTask } from "../../missions/service/send-task.js";
import { requestFocus } from "../../navigation/service/navigation.js";
import { currentPause } from "../../shift/service/hours.js";
import { keepOriginal } from "../../talk/service/talk.js";

// Command Deck에서 고른 것. rows: Crew별 업무, out: 원하는 결과물, lib: 붙인 교안
export const commandDeck = { rows: {}, out: new Set(), lib: [] };
export const OUTS = [
  "요약 노트",
  "학습 퀴즈",
  "보조자료",
  "SQL 실습 파일",
  "파이썬 실습 파일",
  "학습 계획",
  "논문 정리",
  "대회 일정",
  "PDF 파일",
  "Word 파일",
  "Excel 파일",
  "PPT 파일",
  "시험지(문제지·해설지)",
];

/** 이 Crew에게 적어 둔 업무. on: 일괄 지시에 넣을지 */
export const deckRow = (id) => (commandDeck.rows[id] ||= { on: false, text: "" });
export const pickedCrew = () => SUBJECT_CREW.filter((a) => commandDeck.rows[a.id]?.on);

export function setDeckRow(id, change) {
  Object.assign(deckRow(id), change);
  notify();
}

export function pickAllCrew(on) {
  SUBJECT_CREW.forEach((a) => {
    deckRow(a.id).on = on;
  });
  notify();
}

export function toggleOutput(name) {
  if (commandDeck.out.has(name)) commandDeck.out.delete(name);
  else commandDeck.out.add(name);
  notify();
}

export function dropDeckLecture(lecture) {
  commandDeck.lib = commandDeck.lib.filter((x) => x !== lecture);
  notify();
}

/** 고른 파일들을 읽어 학습 자료 글로 만든다. */
export async function readDeckFiles(files, onText) {
  for (const file of files) {
    note(`${file.name} 읽는 중…`);
    try {
      const text = await readAny(file);
      keepOriginal(file);
      onText(`[${file.name}]\n${String(text).slice(0, MAT_LIMIT)}`);
      note("");
    } catch (error) {
      note(`${file.name}: ${error?.msg || "읽지 못했어요"}`);
    }
  }
}

export function note(text) {
  ui.commandNotice = text;
  notify();
}

/** 지시를 Nova에게 보낸다. 보냈으면 true */
export function sendOrder({ common: typedCommon, nova: typedNova, material, urgent }) {
  const common = typedCommon.trim();
  const nova = typedNova.trim().slice(0, 1000);
  const outputs = OUTS.filter((o) => commandDeck.out.has(o));
  const lectures = commandDeck.lib;
  const picked = pickedCrew();
  const own = (id) => commandDeck.rows[id].text.trim();
  const tasks = picked
    .map((a) => ({ agent: a.id, task: [own(a.id), common].filter(Boolean).join("\n공통 지시: ").slice(0, 600) }))
    .filter((t) => t.task);
  const skipped = picked.filter((a) => !tasks.some((t) => t.agent === a.id));
  if (!tasks.length && !common && !lectures.length && !nova) {
    requestFocus("cmdText");
    note("직원별 업무나 일괄 지시를 적어 주세요.");
    return false;
  }
  if (skipped.length) {
    note(`${skipped.map((a) => a.name).join(", ")}에게 줄 업무를 적거나, 일괄 지시를 적어 주세요.`);
    return false;
  }

  const text = orderText({ tasks, own, common, nova, outputs });
  const crewTasks = tasks.length && nova ? [...tasks, { agent: "manager", task: nova, after: true }] : tasks;
  const exam = lectures.length > 0 && (examAsk(text) || outputs.includes("시험지(문제지·해설지)"));
  const lectureText = exam ? [] : lectures.map((e) => ({ head: `[교안 ${libName(e)}]`, text: String(e.text) }));
  const error = sendTask(
    "manager",
    text,
    fairJoin([...lectureText, { head: "", text: material.trim() }]),
    urgent,
    lectures.map((e) => "📚 " + libName(e)),
    crewTasks.length ? crewTasks : null,
    exam ? lectures.map((e) => e.id) : null,
  );
  if (error) {
    note(error);
    return false;
  }
  note(sentNote({ tasks, common, nova, urgent }));
  commandDeck.rows = {};
  commandDeck.out.clear();
  commandDeck.lib = [];
  notify();
  return true;
}

/** Nova가 받는 지시문. 앞의 한 줄은 지시 현황의 제목이 된다. */
function orderText({ tasks, own, common, nova, outputs }) {
  const wanted = (gap) => (outputs.length ? `${gap}[원하는 결과물] ${outputs.join(", ")}` : "");
  if (!tasks.length) {
    const text = (common && nova ? `${common}\n\n[Nova에게 요청] ${nova}` : common || nova) + wanted("\n\n");
    return text.trim() ? text : "선택한 교안을 정리해 주세요.";
  }
  const names = tasks.map((t) => CREW[t.agent].name).join("·");
  const lines = tasks.map((t) => `- ${CREW[t.agent].name}(${CREW[t.agent].subj}): ${own(t.agent) || common}`);
  const shared = common && tasks.some((t) => own(t.agent)) ? `\n- 공통: ${common}` : "";
  return (
    `${names} 일괄 업무${common ? " · " + common.split("\n")[0].slice(0, 40) : ""}` +
    `\n\n[Crew별 지시]\n${lines.join("\n")}${shared}${nova ? `${NOVA_LINE}${nova}` : ""}` +
    wanted("\n")
  );
}

/** 보낸 뒤 화면에 보여 줄 말 */
function sentNote({ tasks, common, nova, urgent }) {
  const pause = urgent ? null : currentPause();
  const who = tasks.length ? `${tasks.map((t) => CREW[t.agent].name).join(", ")}에게` : "알맞은 직원에게";
  const queued = [...store.talk.values()].some(
    (m) => m.held && !m.released && m.queued && m.agent === "manager" && Date.now() - Date.parse(m.createdAt) < 3000,
  );
  if (queued) return "📋 Nova가 앞 업무를 하는 중이라 대기열에 넣었어요. 끝나는 대로 순서대로 처리해요.";
  if (pause)
    return pause.id === "off"
      ? "📌 예약했어요. 내일 10:00 출근하면 Nova가 예약 목록을 보고 순서대로 처리해요."
      : `지금은 ${pause.name}이라 휴게가 끝나면 Nova가 전달합니다.`;
  const progress = "진행 상황은 지시 현황에서 볼 수 있어요.";
  if (tasks.length && nova) return `Nova가 ${who} 업무를 전달하고, 결재한 뒤 이어서 할 일도 함께 맡았어요. ${progress}`;
  if (!tasks.length && !common && nova) return `Nova가 요청을 받았어요. ${progress}`;
  return tasks.length > 1
    ? `Nova가 순서를 정해 ${who} 하나씩 차례로 맡겨요. ${progress}`
    : `Nova가 ${who} 업무를 전달합니다. ${progress}`;
}

/** 지시 현황의 '지금 바로 처리' */
export function startHeldFromDeck(message) {
  if (releaseHeld(message, true)) note("⚡ Nova가 지금 바로 시작했어요. 앞 업무와 함께 진행해요.");
  else note(runtime.sample ? "이미 시작한 업무예요." : "이 화면에서는 Crew를 움직일 수 없습니다.");
}
