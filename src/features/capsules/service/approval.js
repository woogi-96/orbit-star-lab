import { CREW, REVIEW } from "../../../core/crew.js";
import { DOC_LABEL, isMarkdownExt } from "../../../core/files.js";
import { closeDrawers } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { runtime } from "../../../platform/runtime.js";
import { buildFile, saveFile } from "../../files/service/build.js";
import { kyoForget } from "../../kyorong/service/files.js";
import { rememberDecision, rememberFeedback } from "../../learning/service/learning.js";
import { launch } from "../../missions/service/launch.js";
import { busy } from "../../missions/service/missions.js";
import { weekQuizTick } from "../../practice/service/code-quiz.js";
import { postMessage, selectAgent } from "../../talk/service/talk.js";
import { partCount } from "../repository.js";
import { approvedAt, capsuleList, dropCapsule, isSeen, monthOf, reviewOf, setReview } from "./capsules.js";

// 캡슐 결재: 승인, 반려, 다시 시키기, 내려받기

export function approveCapsule(capsule) {
  setReview(capsule, "approved", "");
  rememberDecision(capsule, "approved", "");
  weekQuizTick();
}

/** 반려하고 지운다. */
export function rejectCapsule(capsule, reason) {
  rememberDecision(capsule, "rejected", reason.trim() || "사유 없이 반려하고 지움");
  kyoForget(capsule);
  dropCapsule(capsule);
  closeDrawers();
}

/** 반려하고 다시 시킨다. 못 시키면 화면에 보여 줄 이유를 돌려준다. */
export function redoCapsule(capsule, reason) {
  if (!runtime.sample) return "이 화면에서는 Crew에게 다시 시킬 수 없습니다. Claude 안에서 열어 주세요.";
  if (busy(capsule.agent)) return `${CREW[capsule.agent].name}이(가) 다른 임무를 하는 중입니다. 끝난 뒤 다시 눌러 주세요.`;
  const first = store.missions.get(capsule.missionId)?.goal;
  rememberFeedback(reason, capsule.agent);
  rememberDecision(capsule, "rejected", reason);
  kyoForget(capsule);
  const text = `「${capsule.title}」 반려합니다.\n사유: ${reason}\n수정해서 다시 올려 주세요.${first ? `\n원래 요청: ${String(first).replace(/\n+/g, " ").slice(0, 600)}` : ""}`;
  ui.agent = capsule.agent;
  postMessage({ agent: capsule.agent, role: "user", text });
  launch({ goal: text, agent: capsule.agent, revisionOf: capsule.src ? { ...capsule, content: capsule.src } : capsule });
  dropCapsule(capsule);
  closeDrawers();
  selectAgent(capsule.agent, true);
  return "";
}

export function deleteCapsule(capsule) {
  dropCapsule(capsule);
  closeDrawers();
}

/** 받은 그대로 보관한 파일(크요롱이 보낸 엑셀, 그림 등) */
export const isStoredFile = (capsule) => !!(capsule.raw || capsule.b64 || partCount(capsule));

/** 이 캡슐을 받을 수 있는 파일 형식. 첫 번째가 원래 형식이다. */
export function capsuleFormats(capsule) {
  const own = capsule.ext || "md";
  if (capsule.exam) return ["exam-q", "exam-a", "docx", "md"];
  if (isStoredFile(capsule)) return [own];
  if (own === "ipynb") return ["ipynb", "md", "pdf", "docx"];
  if (!isMarkdownExt(own)) return [own];
  return [own, ...["pdf", "docx", "xlsx", "pptx", "md"].filter((ext) => ext !== own)];
}

export const formatLabel = (format) =>
  ({ "exam-q": "문제지 (PDF)", "exam-a": "정답·해설지 (PDF)" })[format] || `${DOC_LABEL[format] || format} (.${format})`;

/** 승인한 캡슐을 내려받는다. 못 받으면 이유를, 받았거나 우기가 취소했으면 빈 글을 돌려준다. */
export async function downloadCapsule(capsule, format, onStep) {
  try {
    const file = await buildFile(capsule, format);
    onStep("저장 확인 중…");
    await saveFile(file);
    return "";
  } catch (error) {
    if (error?.code === "declined") return "";
    return (
      error?.msg || (error?.code === "rate_limited" ? "잠시 뒤 다시 눌러 주세요." : "파일을 만들지 못했어요. 다시 눌러 주세요.")
    );
  }
}

/** 본문 속 그림(figure)을 PNG로 저장한다. */
export async function saveFigure(figure, title) {
  const img = figure.querySelector("img");
  await img.decode().catch(() => {}); // 이미 그려진 그림이면 그대로 쓴다
  const canvas = document.createElement("canvas");
  canvas.width = (img.naturalWidth || 640) * 2;
  canvas.height = (img.naturalHeight || 400) * 2;
  const brush = canvas.getContext("2d");
  brush.fillStyle = "#fff";
  brush.fillRect(0, 0, canvas.width, canvas.height);
  brush.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = await new Promise((done) => canvas.toBlob(done, "image/png"));
  const [word = "", number = ""] = figure.querySelector("figcaption").firstChild.textContent.trim().split(" ");
  await saveFile({ filename: `${safeName(title)} ${word}${number}.png`, data });
}

/** 열어 본 캡슐을 한꺼번에 지운다. */
export function clearCapsules(ids) {
  ids.forEach((id) => {
    const capsule = store.scrolls.get(id);
    if (capsule && isSeen(capsule)) dropCapsule(capsule);
  });
  notify();
}

// 우기 지시(2027-01-01): 저장 공간을 비우려고 매월 1일에 지난달 캡슐을 지운다. 1일에 센터를 안 열었으면 그달에 처음 열었을 때 지운다.
// 화면의 월별 묶음과 똑같이 승인한 달로 센다. 아직 결재하지 않은 것과 고치는 중인 것은 결재가 끝날 때까지 남긴다.
export const isLastMonthCapsule = (capsule, now = new Date()) =>
  reviewOf(capsule) === "approved" && monthOf(approvedAt(capsule)) < monthOf(now);

export function clearLastMonthCapsules() {
  if (!store.db || !store.loaded) return;
  const old = capsuleList().filter((capsule) => isLastMonthCapsule(capsule));
  if (!old.length) return;
  old.forEach(dropCapsule);
  const more = old.length > 15 ? `\n- 그 밖에 ${old.length - 15}개` : "";
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[캡슐 정리] 달이 바뀌어 지난달까지 승인한 캡슐 ${old.length}개를 지웠어요. 아직 결재하지 않은 캡슐은 그대로 있어요.\n${old
      .slice(0, 15)
      .map((capsule) => `- ${capsule.title}`)
      .join("\n")}${more}`,
  });
  notify();
}

/** 결재 상태를 보여 주는 말. 크요롱이 확인하는 중이면 그것까지 알린다. */
export function reviewLabel(capsule) {
  const review = reviewOf(capsule);
  if (review !== "draft" || !capsule.kyo) return REVIEW[review];
  if (capsule.kyo.state !== "wait") return "수정 중";
  return capsule.kyo.ask === "fix" ? "크요롱 수정 중" : "크요롱 확인 중";
}

/** 아직 내려받을 수 없을 때의 안내 */
export function downloadHint(capsule) {
  if (reviewOf(capsule) !== "draft") return "승인하면 다운로드할 수 있어요";
  if (!capsule.kyo) return "Nova 검토가 끝나면 결재할 수 있어요";
  if (capsule.kyo.state !== "wait") return "Crew가 고치면 결재할 수 있어요";
  return capsule.kyo.ask === "fix" ? "크요롱이 고친 파일이 오면 결재할 수 있어요" : "크요롱의 확인이 끝나면 결재할 수 있어요";
}
