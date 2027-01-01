import { store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { callMailbox } from "../../../platform/mailbox.js";
import { copyText } from "../../../platform/clipboard.js";
import { duetCallPrompt } from "../prompts.js";
import { boxFiles } from "./box.js";
import { callNote, duetWaiting, saveClaude } from "./claude-code.js";
import { claimClaude, readClaudeRequest } from "../repository.js";
import { plainSubject } from "./subjects.js";

// 우기 지시(2027-01-01): [claude] 부탁은 클로드 듀엣(클라우드에서 일하는 Claude)이 우체통 서버에서 가져가고, 답도 거기에 넣는다.
// 여기서는 그 답을 꺼내 부탁(ccreq)에 적는다. 우기에게 알리는 일은 claudeTick, 파일을 캡슐에 올리는 일은 claudeFilesTick이 한다.
const STATES = ["done", "failed", "ask"];

async function takeAnswer(r) {
  const id = String(r.request_id);
  const saved = (await readClaudeRequest(id)) || store.ccreq.get(id);
  if (saved?.doneAt !== r.done_at) {
    const { names } = await boxFiles(id); // 확인했다고 하기 전에 물어야 새 파일이 보인다
    const doc = {
      // 센터가 아니라 맥의 Claude Code가 넣은 부탁이면 센터에 적힌 것이 없다
      ...(saved || {
        name: plainSubject(r.title) || "클로드의 답",
        crew: "manager",
        task: "",
        at: String(r.done_at),
        by: "duet",
      }),
      status: STATES.includes(r.state) ? r.state : "done",
      doneAt: String(r.done_at),
      reply: String(r.result || "").slice(0, 40000),
      told: "", // 허락을 받고 다시 보낸 답도 우기에게 알린다
      ...(names.length ? { boxNames: names, filesUp: "wait", fileTry: 0 } : {}),
    };
    delete doc.id;
    await claimClaude(id, doc); // 저장이 끝난 다음에만 서버에 확인했다고 알린다
    store.ccreq.set(id, { ...doc, id });
  }
  await callMailbox("confirm_result", { request_id: id, done_at: r.done_at });
}

/** 클로드 듀엣이 넣은 답을 모두 꺼낸다(Claude 사용량 없음). */
export async function duetCheck() {
  const { results } = await callMailbox("check_results", { who: "claude" });
  for (const r of Array.isArray(results) ? results : []) {
    // 예전 서버는 who를 몰라서 뮤즈의 답을 줄 수 있다
    if (String(r?.request_id).startsWith("cc-")) await takeAnswer(r).catch(() => {}); // 못 받은 답은 다음에 다시 온다
  }
}

/** 우기가 듀엣에게 보낼 글. 보내기는 꼭 우기가 직접 한다. */
export const duetCallMsg = () => (duetWaiting().length ? duetCallPrompt(duetWaiting()) : "");

/** 글을 복사한다. Claude Duet은 링크가 연다. */
export function copyDuetCall() {
  const asked = duetWaiting();
  copyText(duetCallMsg()).then((ok) => {
    if (ok) asked.forEach((q) => saveClaude(q.id, { calledAt: nowIso() }));
    callNote(
      ok ? "복사했어요 ✓ 열린 Claude Duet에 붙여넣고 보내 주세요." : "복사가 안 됐어요. 아래 글을 직접 선택해서 복사해 주세요.",
    );
  });
}
