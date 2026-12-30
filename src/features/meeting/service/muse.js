import { notify, ui } from "../../../core/store.js";
import { copyText } from "../../../platform/clipboard.js";
import { callMailbox, mailboxReady } from "../../../platform/mailbox.js";
import { NAMES, callText } from "../prompts.js";
import { addLine, isOpen, keep, openMeeting, tell } from "./meetings.js";

// 우기 지시(2026-12-30): 메일이 아니라 우체통 서버로 뮤즈와 실시간으로 이야기한다.
// 회의에서 나온 말을 서버에 올리고 뮤즈의 말을 받아 온다. 서버만 확인하므로 Claude 사용량은 들지 않는다.
const SECOND = 1000;
const HERE = 90 * SECOND; // 뮤즈가 이 안에 듣고 갔으면 회의실에 있는 것으로 본다
const QUIET = 10 * 60 * SECOND; // 이만큼 조용하면 드물게 확인한다

export const link = { busy: false, checkedAt: 0, fails: 0, seenAt: 0, activeAt: 0, meeting: null };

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

async function shareLines(m) {
  if (m.sharedTopic !== m.topic) await openRoom(m);
  for (const l of m.lines.filter((x) => x.who !== "kyo" && !x.shared)) {
    await callMailbox("meeting_say", { meeting: m.code, id: l.id, who: NAMES[l.who], text: l.text.slice(0, 6000) });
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

/** 부르는 글을 복사한다. muse.ai는 링크가 연다. */
export async function copyCall(m) {
  wakeLink();
  m.muse = true;
  m.sharedTopic = null; // 서버에 회의를 다시 열어, 뮤즈가 꼭 찾을 수 있게 한다
  keep(m);
  const copied = await copyText(callText(m));
  tell(
    copied
      ? "복사했어요. 열린 뮤즈 채팅에 붙여 넣고 보내면 뮤즈가 들어와요."
      : "복사하지 못했어요. 아래 글을 직접 복사해 주세요.",
  );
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
