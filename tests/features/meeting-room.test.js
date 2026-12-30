import { beforeEach, expect, test, vi } from "vitest";
import { store, ui } from "../../src/core/store.js";
import { currentMeeting, room, takeMeetings } from "../../src/features/meeting/service/meetings.js";
import { copyCall, link } from "../../src/features/meeting/service/muse.js";
import {
  conclude,
  endMeeting,
  meetingTick,
  museState,
  resumeMeeting,
  say,
  startMeeting,
} from "../../src/features/meeting/service/talk.js";
import { gmail } from "../../src/platform/gmail.js";
import { runtime } from "../../src/platform/runtime.js";

// 우체통 서버와 똑같이 답하는 가짜 서버. 진짜 서버에는 연결하지 않는다.
let server, calls, prompts;
const reply = {
  meeting_start: (a) => {
    server = { ...server, code: a.meeting, topic: a.topic, status: "open" };
    return { open: true };
  },
  meeting_say: (a) => {
    if (server.status !== "open") throw new Error("닫힌 회의");
    if (!server.lines.some((l) => l.id === a.id)) server.lines.push({ ...a, seq: server.lines.length + 1 });
    return { added: true };
  },
  meeting_read: (a) => {
    const lines = server.lines.filter((l) => l.who === "뮤즈" && l.seq > a.after);
    return { status: server.status, muse_seen_at: server.seen, lines, last: lines.at(-1)?.seq ?? a.after };
  },
  meeting_end: () => {
    server.status = "closed";
    return { ended: true };
  },
};
const museSays = (text) => {
  server.seen = new Date().toISOString();
  server.lines.push({ id: `m${server.lines.length}`, who: "뮤즈", text, seq: server.lines.length + 1 });
};
/** 회의실 시계를 초만큼 돌린다. */
const pass = async (seconds) => {
  for (let i = 0; i < seconds; i++) {
    await vi.advanceTimersByTimeAsync(1000);
    await meetingTick();
  }
};
const said = () => currentMeeting().lines.map((l) => l.who);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-30T11:00:00+09:00") });
  server = { lines: [], seen: null };
  calls = [];
  prompts = [];
  store.meetings.clear();
  store.db = { doc: () => ({ set: async () => {}, delete: async () => {} }) };
  store.base = "data/users/tester/arcana";
  ui.dialog = "musePanel";
  Object.assign(room, { cur: null, note: "", memos: [] });
  Object.assign(link, { busy: false, checkedAt: 0, fails: 0, seenAt: 0, activeAt: 0, meeting: null });
  runtime.sample = async (prompt) => {
    prompts.push(prompt);
    return { text: `의견 ${prompts.length}` };
  };
  gmail.gm = {
    callTool: async (name, tool, args) => {
      calls.push([name, tool]);
      return { content: [{ type: "text", text: JSON.stringify(reply[tool](args)) }] };
    },
  };
});

test("회의를 시작하면 노바와 클로드가 말하고, 그 말이 메일 없이 뮤즈에게 올라간다", async () => {
  startMeeting("방학 공부 순서\n운동", true);
  await pass(3);
  expect(said()).toEqual(["nova", "cc"]);
  expect(server.topic).toBe("방학 공부 순서\n운동");
  expect(server.lines.map((l) => l.who)).toEqual(["노바", "클로드"]);
  expect([...new Set(calls.map((c) => c[0]))]).toEqual(["Orbit-star-lab MCP"]);
  expect(museState(currentMeeting())).toEqual(["door", "아직 안 왔어요"]);
});

test("뮤즈가 말하면 채팅에 뜨고 노바와 클로드가 답하지만, 끝없이 이어지지 않는다", async () => {
  startMeeting("방학 공부 순서", true);
  await pass(3);
  for (let i = 0; i < 5; i++) {
    museSays(`뮤즈 말 ${i}`);
    await pass(4);
  }
  expect(said()).toEqual(["nova", "cc", "kyo", "nova", "kyo", "cc", "kyo", "kyo", "kyo"]);
  expect(museState(currentMeeting())).toEqual(["in", "참석 중"]);
  say(currentMeeting(), "뮤즈는 어때?");
  await pass(3);
  expect(server.lines.at(-1)).toMatchObject({ who: "우기", text: "뮤즈는 어때?" });
  expect(said().at(-1)).toBe("me");
  museSays("좋아!");
  await pass(4);
  expect(said().at(-2)).toBe("kyo");
  expect(["nova", "cc"]).toContain(said().at(-1));
});

test("뮤즈가 없을 때 부르면 알려 주고, 부르는 글에는 회의 번호가 있다", async () => {
  let copied = "";
  vi.stubGlobal("navigator", { clipboard: { writeText: async (t) => (copied = t) } });
  startMeeting("방학 공부 순서", true);
  await pass(3);
  say(currentMeeting(), "뮤즈야 어때?");
  expect(room.note).toContain("뮤즈 부르기");
  await copyCall(currentMeeting());
  expect(copied).toContain(currentMeeting().code);
  vi.unstubAllGlobals();
});

test("마치면 서버의 회의도 끝나고, 이어서 하면 같은 말을 두 번 올리지 않는다", async () => {
  startMeeting("방학 공부 순서", true);
  await pass(3);
  const m = currentMeeting();
  conclude(m);
  await pass(3);
  expect(m.lines.at(-1).kind).toBe("conclusion");
  endMeeting(m);
  await vi.advanceTimersByTimeAsync(10);
  expect(server.status).toBe("closed");
  const before = server.lines.length;
  resumeMeeting(m);
  await pass(3);
  expect([server.status, server.lines.length]).toEqual(["open", before]);
});

test("뮤즈 없이 하는 회의와 닫아 둔 회의실은 서버를 부르지 않는다", async () => {
  startMeeting("혼자 회의", false);
  await pass(5);
  ui.dialog = null;
  currentMeeting().muse = true;
  await pass(5);
  expect(calls).toEqual([]);
});

test("연결이 끊기면 알려 주고 점점 드물게 다시 해 본다", async () => {
  startMeeting("방학 공부 순서", true);
  const works = gmail.gm.callTool;
  let tries = 0;
  gmail.gm.callTool = async () => {
    tries++;
    throw new Error("offline");
  };
  await pass(60);
  expect(tries).toBeLessThan(8);
  expect(room.note).toContain("연결이 끊겼어요");
  gmail.gm.callTool = works;
  await pass(40);
  expect(room.note).toBe("");
  expect(server.lines).toHaveLength(2);
});

test("다른 창에서 저장한 회의가 와도 이 화면의 말이 사라지지 않는다", async () => {
  startMeeting("방학 공부 순서", false);
  await pass(2);
  const m = currentMeeting();
  takeMeetings(new Map([[m.id, { ...m, lines: [m.lines[0], { id: "x", who: "me", text: "다른 창", at: Date.now() + 5 }] }]]));
  expect(said()).toEqual(["nova", "cc", "me"]);
});
