import { notify, ui } from "../../../core/store.js";
import { copyText } from "../../../platform/clipboard.js";
import { callMailbox, mailboxReady } from "../../../platform/mailbox.js";
import { NAMES, TARGETS, callText } from "../prompts.js";
import { addLine, isOpen, keep, openMeeting, tell } from "./meetings.js";

// 우기 지시(2026-12-30): 메일이 아니라 우체통 서버로 뮤즈와 실시간으로 이야기한다.
// 회의에서 나온 말을 서버에 올리고 뮤즈의 말을 받아 온다. 서버만 확인하므로 Claude 사용량은 들지 않는다.
const SECOND = 1000;
const HERE = 90 * SECOND; // 뮤즈가 이 안에 듣고 갔으면 회의실에 있는 것으로 본다
const QUIET = 10 * 60 * SECOND; // 이만큼 조용하면 드물게 확인한다

export const link = { busy: false, checkedAt: 0, fails: 0, seenAt: 0, activeAt: 0, calledAt: 0, meeting: null };

export const museHere = () => Date.now() - link.seenAt < HERE;

/** 다음 확인을 앞당긴다(우기가 말했을 때, 뮤즈를 불렀을 때). */
export function wakeLink() {
  link.checkedAt = 0;
  link.activeAt = Date.now();
}

function pace() {
  const base = museHere() || Date.now() - link.activeAt < QUIET ? 2 * SECOND : 15 * SECOND;
  return base * Math.min(2 ** link.fails, 15);
}

async function openRoom(m) {
  await callMailbox("meeting_start", { meeting: m.code, topic: m.topic.slice(0, 4000) });
  m.sharedTopic = m.topic;
  keep(m);
}

const PIECE = 5500; // 서버가 한 번에 받는 글보다 조금 짧게
/** 뮤즈도 첨부 파일을 읽을 수 있게 나누어 올린다. */
const filePieces = (l) =>
  (l.files || []).flatMap((f, n) => {
    const count = Math.ceil(f.text.length / PIECE);
    return Array.from({ length: count }, (_, i) => [
      `${l.id}-f${n}-${i}`,
      `[첨부 파일: ${f.name.slice(0, 120)} (${i + 1}/${count})]\n${f.text.slice(i * PIECE, (i + 1) * PIECE)}`,
    ]);
  });

/** 뮤즈도 누구에게 한 말인지 알게, 우기의 말 앞에 상대를 적는다. */
function textFor(l) {
  if (!l.to) return l.text.slice(0, 6000);
  const others = l.to === "nova" || l.to === "cc";
  return `[${TARGETS[l.to]}에게] ${l.text.slice(0, 5900)}${others ? "\n(뮤즈는 이번에는 듣기만 해 줘)" : ""}`;
}

async function shareLines(m) {
  if (m.sharedTopic !== m.topic) await openRoom(m);
  for (const l of m.lines.filter((x) => x.who !== "kyo" && !x.shared)) {
    await callMailbox("meeting_say", { meeting: m.code, id: l.id, who: NAMES[l.who], text: textFor(l) });
    for (const [id, text] of filePieces(l)) await callMailbox("meeting_say", { meeting: m.code, id, who: NAMES[l.who], text });
    l.shared = true;
    keep(m);
  }
}

async function hearMuse(m) {
  const after = Math.max(0, ...m.lines.map((l) => l.seq || 0));
  const got = await callMailbox("meeting_read", { meeting: m.code, after });
  const seenAt = Date.parse(got.muse_seen_at) || 0;
  if (seenAt !== link.seenAt) {
    link.seenAt = seenAt;
    notify();
  }
  const heard = (got.lines || []).filter((l) => !m.lines.some((x) => x.seq === l.seq));
  if (!isOpen(m)) return 0;
  heard.forEach((l) => addLine(m, { id: `muse-${l.seq}`, seq: l.seq, who: "kyo", text: l.text, at: Date.now() }));
  if (heard.length) link.activeAt = Date.now();
  return heard.length;
}

const WHY = {
  not_granted: "뮤즈와 이야기하려면 ‘Orbit-star-lab MCP’ 커넥터 사용을 허락해 주세요.",
  server_not_connected: "Claude에 ‘Orbit-star-lab MCP’ 커넥터가 연결되어 있지 않아 뮤즈와 이야기할 수 없어요.",
};

/** 1초마다 돈다. 회의실을 열어 둔 동안에만 서버를 확인한다. 뮤즈가 새로 말했으면 onHeard(회의)를 부른다. */
export async function linkTick(onHeard) {
  const m = openMeeting();
  if (!m?.muse || !mailboxReady() || link.busy || ui.dialog !== "musePanel") return;
  if (link.meeting !== m.id) Object.assign(link, { meeting: m.id, seenAt: 0, fails: 0 });
  if (Date.now() - link.checkedAt < pace()) return;
  link.busy = true;
  link.checkedAt = Date.now();
  try {
    await shareLines(m);
    const heard = await hearMuse(m);
    if (link.fails) tell("");
    link.fails = 0;
    if (heard) onHeard(m);
  } catch (e) {
    link.fails++;
    if (link.fails === 3 || WHY[e?.code]) tell(WHY[e?.code] || "뮤즈와 연결이 끊겼어요. 다시 연결하고 있어요.");
  }
  link.busy = false;
}

/** 뮤즈를 부른다. 부르는 글을 복사하면 맥북의 ‘뮤즈 부르미’가 알아채고 뮤즈 앱에 회의 번호를 보낸다. */
export async function callMuse(m) {
  wakeLink();
  link.calledAt = Date.now();
  m.muse = true;
  m.sharedTopic = null; // 서버에 회의를 다시 열어, 뮤즈가 꼭 찾을 수 있게 한다
  keep(m);
  const copied = await copyText(callText(m));
  tell(
    copied
      ? "뮤즈를 부르는 글을 복사했어요. 맥북의 ‘뮤즈 부르미’가 뮤즈 앱에 보내 줘요. 1분이 지나도 안 오면 뮤즈 채팅에 직접 붙여 넣어 주세요."
      : "부르는 글을 복사하지 못했어요. 아래 ‘부르는 글 보기’에서 직접 복사해 주세요.",
  );
}

const COMING = 60 * SECOND;
/** 자리에 없는 뮤즈에게 물었을 때 부른다. 방금 불렀으면 또 부르지 않는다. */
export function askMuseIn(m) {
  if (Date.now() - link.calledAt < COMING) tell("뮤즈를 부르고 있어요. 들어오면 이 말도 듣고 대답해요.");
  else callMuse(m);
}

/** 회의를 마쳤다고 알린다. 뮤즈는 다음에 들을 때 회의가 끝난 것을 안다. */
export async function closeRoom(m) {
  if (!m.muse || !m.sharedTopic || !mailboxReady()) return;
  try {
    await shareLines(m);
    await callMailbox("meeting_end", { meeting: m.code });
  } catch {
    tell("뮤즈에게 회의가 끝났다고 알리지 못했어요. 다음 회의를 열면 자동으로 닫혀요.");
  }
}
