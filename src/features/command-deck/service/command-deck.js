import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { examAsk } from "../../exams/service/exams.js";
import { readAttached } from "../../files/service/attach.js";
import { kyoRequest } from "../../kyorong/service/requests.js";
import { libName } from "../../library/service/library.js";
import { MAT_LIMIT, fairJoin } from "../../missions/service/context.js";
import { DECK_SEND } from "../../missions/service/after-approval.js";
import { NOVA_LINE } from "../../missions/service/formats.js";
import { releaseHeld } from "../../missions/service/queue.js";
import { sendTask } from "../../missions/service/send-task.js";
import { currentPause } from "../../shift/service/hours.js";
import { keepOriginal, originalsOf } from "../../talk/service/talk.js";

// Command Deck에서 고른 것. rows: Crew별 업무, out: 원하는 결과물, lib: 붙인 교안, to: 부탁할 크요롱("muse" 초록 · "claude" 주황)
export const commandDeck = { rows: {}, out: new Set(), lib: [], to: "", files: [] };
const KYORONG_NAME = { muse: "크요롱", claude: "클로드" };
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
const deckRow = (id) => (commandDeck.rows[id] ||= { on: false, text: "" });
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

/** 우기 지시(2026-12-27): 초록·주황 크요롱 버튼. 고른 것을 다시 누르면 취소한다. */
export function pickDeckKyorong(who) {
  commandDeck.to = commandDeck.to === who ? "" : who;
  notify();
}

/** 고른 크요롱에게 보내 달라는 말. Crew 결과물이 결재된 뒤에 Nova가 읽는다. */
function novaAsk(typed) {
  const who = { muse: "크요롱에게", claude: "클로드 코드에게" }[commandDeck.to];
  if (!who) return typed;
  return typed ? `${DECK_SEND}${who} 보내고 이렇게 부탁해 줘: ${typed}` : `${DECK_SEND}${who} 보내 줘.`;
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
      const { text } = await readAttached(file);
      keepOriginal(file);
      commandDeck.files.push({ name: file.name, text });
      onText(`[${file.name}]\n${text.slice(0, MAT_LIMIT)}`);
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
  const typed = typedNova.trim().slice(0, 1000);
  const nova = novaAsk(typed);
  const outputs = OUTS.filter((o) => commandDeck.out.has(o));
  const lectures = commandDeck.lib;
  const picked = pickedCrew();
  const own = (id) => commandDeck.rows[id].text.trim();
  const tasks = picked
    .map((a) => ({ agent: a.id, task: [own(a.id), common].filter(Boolean).join("\n공통 지시: ").slice(0, 600) }))
    .filter((t) => t.task);
  const skipped = picked.filter((a) => !tasks.some((t) => t.agent === a.id));
  if (commandDeck.to && !picked.length && !common && !lectures.length) return askKyorong(typed, material.trim(), outputs);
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
  clearDeck();
  return true;
}

function clearDeck() {
  Object.assign(commandDeck, { rows: {}, lib: [], to: "", files: [] });
  commandDeck.out.clear();
  notify();
}

/** Crew에게 줄 일이 없으면 Nova 채팅의 크요롱 버튼처럼 적은 말을 그대로 요청함에 넣는다. */
function askKyorong(text, material, outputs) {
  const who = KYORONG_NAME[commandDeck.to];
  if (!text) {
    requestFocus("cmdNova");
    note(`${who}에게 부탁할 일을 적거나, 먼저 일할 직원을 골라 주세요.`);
    return false;
  }
  const originals = originalsOf(commandDeck.files.filter((f) => material.includes(`[${f.name}]`)));
  kyoRequest(
    outputs.length ? `${text}\n[원하는 결과물] ${outputs.join(", ")}` : text,
    material,
    originals.map((x) => x.filename),
    commandDeck.to,
    originals,
  );
  note(`Nova가 ${who}에게 보낼 부탁을 요청함에 넣어요. 결과는 Nova 채팅에서 알려 드려요.`);
  clearDeck();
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
