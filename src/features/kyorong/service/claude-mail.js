import { scene } from "../../../core/scene.js";
import { notify } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { gmail, mailPayload } from "../../../platform/gmail.js";
import { CENTER } from "../../library/service/center.js";
import { offDuty } from "../../shift/service/hours.js";
import { claudeMailKnown, takeClaudeMail } from "./claude-code.js";
import { claudeFilesTick } from "./claude-files.js";
import { inbox, mailAttNames, novaTidyTick } from "./inbox.js";
import { museNovaGo } from "./news.js";

// 우기 지시(2026-12-27): 뮤즈와 클로드가 같이 오면 Nova는 뮤즈의 메일을 먼저, 클로드의 메일을 그다음에 확인한다.
// 아직 읽지 않은 클로드 메일은 여기서 차례를 기다린다. 읽기 전에는 Gmail에 그대로 있으므로 페이지를 닫아도 잃지 않는다.
const waiting = [];
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

export const claudeMailWaiting = () => waiting.length > 0;

/** 새로 온 클로드 메일을 차례 줄에 세운다. 새로 세운 통수를 돌려준다. */
export function lineUpClaude(mails) {
  const fresh = mails.filter((m) => !claudeMailKnown(m.id) && !waiting.some((w) => w.id === m.id));
  waiting.push(...fresh);
  return fresh.length;
}

// 클로드의 답장을 읽는다. 우기의 주소에서 온 것만 믿는다.
// 우기 지시(2026-12-27): 읽은 클로드 메일은 바로 받은편지함에서 치운다(전체보관함에는 남는다). 못 치우면 novaTidy가 다시 치운다.
async function readClaudeMails() {
  for (const m of waiting.splice(0)) {
    if (claudeMailKnown(m.id)) continue;
    try {
      const r = mailPayload(await gmail.gm.callTool("Gmail", "get_message", { messageId: m.id, messageFormat: "PLAIN_TEXT" }));
      if (String(r.sender || m.sender || "").toLowerCase() !== CENTER.museTo) continue;
      takeClaudeMail({
        mailId: m.id,
        subject: r.subject || m.subject,
        date: String(r.date || m.date || nowIso()),
        body: String(r.plaintextBody || r.snippet || m.snippet || "").slice(0, 6000),
        files: mailAttNames(r).map((f) => f.filename),
      });
      await gmail.gm.callTool("Gmail", "update_message_labels", { messageId: m.id, removeLabelIds: ["INBOX", "UNREAD"] });
    } catch {} // 다음 확인 때 다시 읽는다
  }
  claudeFilesTick(); // 붙어 온 파일은 StarCapsule로
  novaTidyTick(); // 답을 받은 부탁 메일도 10분을 기다리지 않고 바로 치운다
}

const leave = () =>
  setTimeout(() => {
    if (inbox.walking !== "claude" && !waiting.length) scene.claudeOut();
  }, 2200);

/** 뮤즈의 메일을 다 읽은 Nova가 문 앞에 선 채로 이어서 클로드의 메일을 읽는다. */
export async function claudeTurn() {
  if (!waiting.length) return;
  inbox.walking = "claude";
  scene.kyoOut("다음은 클로드야!");
  await pause(1800);
  scene.greet("claude");
  await pause(3200);
  await readClaudeMails();
  leave();
}

/** 클로드의 메일이 있으면 주황 크요롱이 나타난다. 뮤즈가 와 있으면 기다리고, 아니면 Nova가 바로 가서 읽는다. */
export function claudeNovaGo() {
  if (!waiting.length || offDuty()) return;
  if (inbox.walking) {
    if (inbox.walking === "muse") scene.claudeIn("뮤즈 먼저! 기다릴게");
    return;
  }
  inbox.walking = "claude";
  scene.claudeIn("답장 가져왔어!");
  setTimeout(
    () =>
      scene.meeting(
        () =>
          readClaudeMails().finally(() => {
            inbox.walking = false;
            notify();
            leave();
            museNovaGo(); // 그사이에 뮤즈가 왔으면 이어서 간다
          }),
        "claude",
      ),
    4200,
  );
}
