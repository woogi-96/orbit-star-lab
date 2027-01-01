import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { saveFile } from "../../files/service/build.js";
import { QZ_AGENTS, quizList, restDay } from "../../quizzes/service/quizzes.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { readPracticeData, savePractice } from "../repository.js";
import { starterNotebook } from "./starter.js";

// 우기 지시(2027-01-01): Pyro는 퀴즈 대신, 실습파일을 하루에 한 주차씩 가상 데이터로 연습하게 한다.
// 우기가 Colab 노트북을 올리면 Pyro가 실습파일의 코드를 연습했는지, 데이터를 정확하게 분석했는지 확인하고 부족한 곳을 고쳐 캡슐에 올린다.
// 할 일·정답 값·가상 데이터는 모두 우기의 저장소에만 있다. 이 코드에는 교안 내용을 적지 않는다.
export const practicePlan = () => store.practice.get("plan") || null;
export const practiceWeeks = () => practicePlan()?.weeks || [];
export const logOf = (week) => store.practice.get(week.lib);
export const isDone = (week) => logOf(week)?.status === "done";
export const openWeek = () => practiceWeeks().find((w) => logOf(w)?.status === "open") || null;
export const nextWeek = () => practiceWeeks().find((w) => !logOf(w)) || null;
export const doneCount = () => practiceWeeks().filter(isDone).length;

/** 퀴즈를 내는 Crew. Pyro는 연습이 준비되어 있거나 낸 코드 퀴즈가 있을 때만 보인다. */
export const quizCrew = () => (practicePlan() || quizList("python").length ? [...QZ_AGENTS, "python"] : QZ_AGENTS);

const today = () => ymd(new Date());
const logs = () => practiceWeeks().map(logOf).filter(Boolean);

function saveLog(week, doc) {
  const next = { ...logOf(week), ...doc };
  store.practice.set(week.lib, { ...next, id: week.lib });
  const { id: _id, ...plain } = next;
  savePractice(week.lib, toPlain(plain));
  notify();
}

function tell(text, body) {
  postMessage({ agent: "python", role: "agent", text });
  setHandUp("python", true);
  scene.say("python", body, "ok");
  try {
    if (window.Notification && Notification.permission === "granted") new Notification("Pyro · 오늘의 연습", { body });
  } catch {}
}

const HOW =
  "실습파일을 보면서 가상 데이터로 Colab 노트북을 직접 만들어 보세요. 열은 마음대로 골라도 돼요. 다 하면 **파일 → 다운로드 → .ipynb 다운로드**로 받은 파일을 이 채팅에 붙여 주세요. 실습파일 코드와 비교해서 고치고 채운 노트북을 캡슐에 올려 드릴게요.";

/** 근무 시간에 하루 한 주차씩 낸다. 못 끝낸 주차가 있으면 새로 내지 않고 하루에 한 번만 알려 준다. 일요일은 쉰다. */
export function practiceTick() {
  if (!store.loaded || !practicePlan() || offDuty() || restDay()) return;
  if ((store.profile.noQuizDays || []).includes(today())) return; // 게시판 공지: 퀴즈 쉬는 날
  const open = openWeek();
  if (open) {
    const log = logOf(open);
    if (log.givenOn === today() || log.remindedOn === today()) return;
    saveLog(open, { remindedOn: today() });
    return tell(
      `[오늘의 연습] ${open.label} 「${open.title}」 연습이 아직 남아 있어서 오늘도 이어서 해요. ${HOW}`,
      `${open.label} 연습 이어서 해요!`,
    );
  }
  const week = nextWeek();
  if (!week || logs().some((x) => x.givenOn === today() || x.doneOn === today())) return;
  saveLog(week, { lib: week.lib, label: week.label, title: week.title, status: "open", givenOn: today(), givenAt: nowIso() });
  tell(
    `[오늘의 연습] **${week.label} 「${week.title}」**\n${week.goal}\n\n${week.tasks.map((t, i) => `${i + 1}. ${t.do}`).join("\n")}\n\n${HOW}`,
    `오늘의 연습: ${week.label}`,
  );
}

const plain = (x) =>
  String(x || "")
    .normalize("NFC")
    .replace(/\s+/g, "");

/** 이 노트북이 어느 주차의 연습인지. 이름이나 제목에 적힌 주차를 먼저 보고, 없으면 가상 데이터를 쓴 노트북인지 본다. */
export function practiceOf(name, text) {
  const plan = practicePlan();
  if (!plan) return null;
  const all = plain(text);
  const named = (where) => plan.weeks.find((w) => where.includes(plain(`${w.label} 연습`)));
  const usesData = plan.cols.filter((c) => c.name.length > 2 && all.includes(plain(c.name))).length >= 3;
  // 우기가 직접 만든 노트북은 이름이 "2주차 실습"처럼 짧기도 하다. 가상 데이터를 쓴 노트북일 때만 주차 숫자로 찾는다.
  const weekNo = (x) => /(\d+)주차/.exec(plain(x))?.[1];
  const numbered = weekNo(name) && plan.weeks.find((w) => weekNo(w.label) === weekNo(name));
  const week = named(plain(name)) || named(all.slice(0, 1500)) || (usesData && (numbered || openWeek() || lastDone()));
  return week ? { week, plan, lab: store.lib.get(week.lib) } : null;
}
const lastDone = () =>
  practiceWeeks()
    .filter(isDone)
    .sort((a, b) => String(logOf(a).doneAt).localeCompare(String(logOf(b).doneAt)))
    .at(-1);

/** 이 캡슐이 어느 주차의 노트북을 확인한 것인지 */
export const practiceOfCapsule = (c) =>
  practiceWeeks().find((w) => c.practice === w.lib || String(c.content || "").includes(`실습파일 코드 연습 (${w.label})`));
/** 확인이 끝나 복습 퀴즈를 낼 주차로 적어 둔다. 캡슐을 지워도 남는다. 시작하지 않은 주차는 건너뛰지 않게 적지 않는다. */
export function readyForQuiz(week) {
  const log = logOf(week);
  if (log && !log.quizReadyAt) saveLog(week, { quizReadyAt: nowIso() });
}

/** 확인을 마친 뒤 기록한다. 할 일의 절반 이상을 해 보았으면 그 주차를 끝낸 것으로 본다. 우기에게 할 말을 돌려준다. */
export function recordPractice({ week }, codes) {
  const tried = codes.filter((c) => c.state !== "missing").length;
  const weak = codes.filter((c) => c.state !== "did").map((c) => c.use);
  if (isDone(week)) return "";
  if (codes.length && tried * 2 < codes.length) {
    return `오늘 할 일 ${codes.length}개 중 ${tried}개를 연습했어요. 나머지도 해 보고 다시 올려 주세요. 절반 이상 하면 다음 주차로 넘어가요.`;
  }
  const log = logOf(week);
  saveLog(week, {
    lib: week.lib,
    label: week.label,
    title: week.title,
    givenOn: log?.givenOn || today(),
    status: "done",
    doneOn: today(),
    doneAt: nowIso(),
    weak,
  });
  const next = nextWeek();
  return next
    ? `${week.label} 연습을 마쳤어요! 다음 연습은 「${next.label} ${next.title}」이고, 다음 근무일에 낼게요.`
    : `${week.label} 연습을 마쳤어요! 준비한 연습을 모두 끝냈어요.`;
}

export const downloadStarter = (week) =>
  saveFile({
    filename: `${week.label} 연습.ipynb`,
    data: JSON.stringify(starterNotebook(week, practicePlan()), null, 1),
  }).catch(failed);

export async function downloadData() {
  try {
    const d = await readPracticeData();
    if (!d) throw new Error("없음");
    await saveFile({ filename: d.name, data: "\ufeff" + d.text });
  } catch (e) {
    failed(e);
  }
}

export const practiceState = { err: "" };
function failed(e) {
  if (e?.code === "declined") return;
  practiceState.err = "파일을 내려받지 못했어요. 잠시 뒤 다시 눌러 주세요.";
  notify();
}
