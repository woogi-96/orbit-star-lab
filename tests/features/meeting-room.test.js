import { beforeEach, expect, test, vi } from "vitest";
import { store, ui } from "../../src/core/store.js";
import { currentMeeting, liveMeeting, room, takeMeetings } from "../../src/features/meeting/service/meetings.js";
import { callMuse, link } from "../../src/features/meeting/service/muse.js";
import {
  chooseTarget,
  conclude,
  endMeeting,
  meetingTick,
  museState,
  resumeMeeting,
  retryMinutes,
  say,
  targetOf,
  startMeeting,
} from "../../src/features/meeting/service/talk.js";
import { attachFiles, linksIn } from "../../src/features/meeting/service/material.js";
import { markRead, minutesList, noticeList, postCrewNotice } from "../../src/features/notices/service/board.js";
import { crewWorkOf, splitShare } from "../../src/features/meeting/prompts.js";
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
  Object.assign(room, { cur: null, note: "", memos: [], files: [], to: null });
  store.profile = { ...store.profile, board: [] };
  store.profileLoaded = true;
  Object.assign(link, { busy: false, checkedAt: 0, fails: 0, seenAt: 0, activeAt: 0, calledAt: 0, meeting: null });
  runtime.sample = async (prompt) => {
    prompts.push(prompt);
    return {
      text: `${prompt.includes("**크루 공유**") ? "**크루 공유**\n- 모두\n\n**정한 것**\n- " : ""}의견 ${prompts.length}`,
    };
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
  expect(server.lines.at(-1)).toMatchObject({ who: "우기", text: "[뮤즈에게] 뮤즈는 어때?" });
  expect(said().at(-1)).toBe("me");
  museSays("좋아!");
  await pass(4);
  expect(said().at(-1)).toBe("kyo");
});

test("뮤즈가 없을 때 말하면 알려 주고, 부르는 글에는 회의 번호가 있다", async () => {
  let copied = "";
  vi.stubGlobal("navigator", { clipboard: { writeText: async (t) => (copied = t) } });
  startMeeting("방학 공부 순서", true);
  await pass(3);
  say(currentMeeting(), "나는 아침이 좋아");
  expect(room.note).toContain("‘뮤즈야’라고 부르면");
  await callMuse(currentMeeting());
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

test("‘뮤즈야’라고 부르면 회의 번호가 든 초대가 복사된다", async () => {
  let copied = "";
  vi.stubGlobal("navigator", { clipboard: { writeText: async (t) => (copied = t) } });
  startMeeting("방학 공부 순서", false);
  await pass(3);
  say(currentMeeting(), "뮤즈야!");
  await pass(1);
  expect(copied).toMatch(/^내 회의실에서 회의가 열렸어/);
  expect(copied).toContain(`회의 번호: ${currentMeeting().code}`);
  expect(currentMeeting().muse).toBe(true);
  expect(said()).toEqual(["nova", "cc", "me"]);
  vi.unstubAllGlobals();
});

test("마치면 노바가 결과를 회의기록에 올리고, 다시 마쳐도 기록은 하나다", async () => {
  startMeeting("1월 3일 휴무 공지 정리해 줘", false);
  await pass(3);
  const m = currentMeeting();
  endMeeting(m);
  await pass(2);
  const [notice] = store.profile.board;
  expect(notice).toMatchObject({ title: `회의기록 · ${m.name}`, from: "nova", acts: [{ name: "안내" }] });
  expect([minutesList().length, noticeList().length]).toEqual([1, 0]);
  expect(prompts.at(-1)).toContain("**정한 것**");
  expect(notice.text).toContain("참석: 우기, 노바, 클로드\n");
  const rest = () => splitShare(m.minutes.text).rest.replace(/\*\*/g, "").replace(/^- /gm, "· ");
  expect(notice.text).toContain(rest());
  expect(notice.text).not.toContain("크루 공유");
  resumeMeeting(m);
  say(m, "노바, 하나만 더");
  await pass(3);
  endMeeting(m);
  await pass(2);
  expect(store.profile.board.map((n) => n.id)).toEqual([notice.id]);
  expect(store.profile.board[0].text).toContain(rest());
});

test("우기가 공유할 내용을 정하면 크루에게는 그것만 올린다", async () => {
  startMeeting("1월 계획", false);
  await pass(3);
  const m = currentMeeting();
  say(m, "크루들한테는 퀴즈 현행 유지라고만 공유해. 다른 건 공유하지 말고");
  await pass(3);
  let answer = "**정한 것**\n- 2차 미팅은 5일";
  runtime.sample = async () => ({ text: answer });
  endMeeting(m);
  await pass(2);
  expect(store.profile.board).toEqual([]);
  expect(room.note).toContain("회의기록 올리기");
  answer = `**크루 공유**\n- 1월 첫째 주는 퀴즈 현행 유지\n\n${answer}\n\n**Crew 업무**\n- 없음`;
  retryMinutes(m);
  await pass(2);
  expect(store.profile.board[0].text).toBe("· 1월 첫째 주는 퀴즈 현행 유지");
  expect(store.profile.board[0].todo).toBeUndefined();
  expect(m.minutes.text).toContain("2차 미팅은 5일");
  expect(splitShare("**크루 공유**\n- 모두\n\n**정한 것**\n- 복습")).toEqual({ only: "", rest: "**정한 것**\n- 복습" });
});

test("정리하지 못하면 기록을 올리지 않고 알려 준다", async () => {
  startMeeting("방학 공부 순서", false);
  await pass(3);
  runtime.sample = async () => {
    throw { code: "rate_limited" };
  };
  endMeeting(currentMeeting());
  await pass(2);
  expect(store.profile.board).toEqual([]);
  expect(room.note).toContain("회의기록 올리기");
});

test("첨부 파일은 노바와 클로드가 읽고 뮤즈에게도 나누어 간다", async () => {
  startMeeting("보고서 검토", true);
  await pass(3);
  attachFiles([new File(["가".repeat(7000)], "보고서.txt", { type: "text/plain" }), new File(["x"], "이상한.zip")]);
  await pass(1);
  expect(room.files.map((f) => !!f.err)).toEqual([false, true]);
  say(currentMeeting(), "");
  await pass(4);
  expect(room.files).toEqual([]);
  expect(prompts.at(-1)).toContain("보고서.txt");
  const sent = server.lines.filter((l) => l.text.startsWith("[첨부 파일: 보고서.txt"));
  expect(sent).toHaveLength(2);
  expect(Math.max(...server.lines.map((l) => l.text.length))).toBeLessThanOrEqual(6000);
});

test("링크 내용은 주소만으로 찾고, 못 찾으면 못 찾았다고 남긴다", async () => {
  const asked = [];
  runtime.sample = async (prompt, o) => {
    if (o.webSearch) asked.push(prompt);
    prompts.push(prompt);
    return { text: o.webSearch ? (prompt.includes("good") ? "좋은 글 요약" : "못 찾음") : "의견" };
  };
  runtime.sample.limits = async () => ({ webSearch: true });
  startMeeting("비밀 안건", false);
  await pass(3);
  say(currentMeeting(), "이거 봐 https://good.example/a?id=1&token=abc, 그리고 https://bad.example/b.");
  await pass(3);
  const line = currentMeeting().lines.find((l) => l.links);
  expect(line.links).toEqual([{ url: "https://good.example/a?id=1", text: "좋은 글 요약" }, { url: "https://bad.example/b" }]);
  expect(asked.join()).not.toMatch(/비밀 안건|token|abc/);
  expect(prompts.at(-1)).toContain("좋은 글 요약");
  expect(linksIn("주소 없음 javascript:alert(1)")).toEqual([]);
});

test("마치지 않고 잊은 회의는 세 시간 뒤 진행 중으로 보지 않는다", async () => {
  startMeeting("방학 공부 순서", false);
  await pass(3);
  expect(liveMeeting()).toBe(currentMeeting());
  vi.setSystemTime(Date.now() + 4 * 3600_000);
  expect(liveMeeting()).toBe(null);
});

test("새 회의기록이 올라오면 이전 기록은 지우고, 고정한 기록과 아직 확인하지 않은 일은 남긴다", () => {
  const first = postCrewNotice({ title: "회의기록 · 첫째", text: "가", work: [{ crew: "stats", task: "요약 노트" }] });
  store.profile.board.push({
    id: "pin",
    t: "2026-12-29T01:00:00Z",
    title: "회의기록 · 고정",
    text: "나",
    pinned: true,
    from: "nova",
  });
  store.profile.board.push({ id: "mine", t: "2026-12-29T01:00:00Z", title: "우기 공지", text: "다", pinned: false });
  const second = postCrewNotice({ title: "회의기록 · 둘째", text: "라", work: [] });
  expect(store.profile.board.map((n) => n.id).sort()).toEqual(["mine", "pin", second].sort());
  expect(first).not.toBe(second);
  const notice = () => store.profile.board.find((n) => n.id === second);
  expect(notice().todo.map((x) => x.task)).toEqual(["요약 노트"]);
  postCrewNotice({ id: second, title: "회의기록 · 둘째", text: "라마", work: [] });
  expect(notice()).toMatchObject({ text: "라마", todo: [{ task: "요약 노트" }] });
});

/** 노바가 건네받은 센터의 모습 */
const centerIn = (prompt) => JSON.parse(prompt.split("\n").find((l) => l.startsWith('{"오늘"')) || "null");

test("센터 운영을 물으면 노바는 공지와 휴일, 지금 푸는 주차를 보고 대답한다", async () => {
  store.loaded = true;
  const before = store.profile;
  store.profile = {
    ...before,
    leaves: ["2026-12-31"],
    board: [{ id: "n1", t: "2026-12-30T00:30:00Z", title: "특별 휴무", text: "내일은 센터가 쉬어요", pinned: false }],
  };
  ["3", "4"].forEach((week) =>
    store.lib.set(`s${week}`, { id: `s${week}`, agent: "stats", week, title: `${week}주차`, text: "가" }),
  );
  const quiz = { agent: "stats", date: "2026-12-30", kind: "week", type: "choice", questions: [{ q: "평균은?" }], results: [] };
  store.quizzes.set("q1", {
    ...quiz,
    id: "q1",
    week: "3",
    round: 1,
    status: "graded",
    gradedAt: "2026-12-30T01:30:00Z",
    score: 1,
  });
  store.quizzes.set("q2", { ...quiz, id: "q2", week: "3", round: 2, status: "open" });
  startMeeting("내일 계획", false);
  await pass(3);
  say(currentMeeting(), "내일 쉬는 날이라고 올렸는데, 지금 통계 몇 주차야?");
  await pass(3);
  const [nova, claude] = prompts.slice(-2);
  expect(centerIn(nova)).toMatchObject({
    오늘: "2026-12-30(수)",
    특별휴일: "2026-12-31(목)",
    다음_출근일: "2027-01-01(금)",
    공지_게시판: expect.stringContaining("내일은 센터가 쉬어요"),
  });
  expect(centerIn(nova).퀴즈.find((x) => x.담당 === "Quanty")).toMatchObject({
    지금_주차: "3주차",
    오늘_나온_퀴즈: ["3주차 1회차: 1/1", "3주차 2회차: 아직 안 풂"],
    남은_주차: "3, 4",
  });
  expect(claude).toContain("너는 클로드다");
  expect(claude).not.toContain("내일은 센터가 쉬어요");
  expect([nova, claude].every((p) => p.includes("1~2문장"))).toBe(true);
  store.quizzes.clear();
  store.lib.clear();
  Object.assign(store, { profile: before, loaded: false });
});

test("공부 이야기가 나오면 노바만 퀴즈 기록을 보고, 아니면 아무도 보지 않는다", async () => {
  store.loaded = true;
  const quiz = (more) => ({ agent: "stats", week: "3", date: "2026-12-29", kind: "week", type: "choice", ...more });
  store.quizzes.set(
    "q1",
    quiz({
      id: "q1",
      round: 2,
      status: "graded",
      gradedAt: "2026-12-29T03:00:00Z",
      score: 1,
      questions: [
        { kind: "choice", q: "평균은?", options: ["가", "나"], ans: 0, answer: "가" },
        { kind: "choice", q: "분산은?", options: ["다", "라"], ans: 1, answer: "라" },
      ],
      answers: ["0", "0"],
      results: [{ ok: true }, { ok: false }],
    }),
  );
  store.quizzes.set("q2", quiz({ id: "q2", round: 3, status: "open", questions: [] }));
  startMeeting("점심 메뉴 정하기", false);
  await pass(3);
  expect(prompts.join()).not.toContain("분산은?");
  prompts.length = 0;
  say(currentMeeting(), "노바야, 내가 퀴즈 푼 거 확인해서 공유해 줘");
  await pass(3);
  expect(prompts).toHaveLength(1);
  const record = centerIn(prompts[0]).학습_기록;
  expect(record.과목별.find((x) => x.담당 === "Quanty")).toMatchObject({
    최근_결과: [{ 퀴즈: "3주차 2회차", 결과: "1/2" }],
    아직_안_푼_퀴즈: ["3주차 3회차"],
    틀린_문제: [{ 문제: "분산은?", 우기_답: "① 다", 정답: "② 라" }],
  });
  say(currentMeeting(), "클로드야, 너는 어떻게 생각해?");
  await pass(3);
  expect(prompts.at(-1)).toContain("너는 클로드다");
  expect(prompts.at(-1)).not.toContain("분산은?");
  store.quizzes.clear();
  store.loaded = false;
});

test("「뮤즈는?」이라고만 물어도 뮤즈를 부른다", async () => {
  let copied = "";
  vi.stubGlobal("navigator", { clipboard: { writeText: async (t) => (copied = t) } });
  startMeeting("방학 공부 순서", true);
  await pass(3);
  say(currentMeeting(), "뮤즈는?");
  await pass(1);
  expect(copied).toContain(currentMeeting().code);
  vi.unstubAllGlobals();
});

test("고른 상대만 대답하고, 모두를 고르면 모두 대답한다", async () => {
  startMeeting("방학 공부 순서", true);
  await pass(3);
  const ask = async (to, text) => {
    const from = said().length;
    chooseTarget(to);
    say(currentMeeting(), text);
    await pass(4);
    return said().slice(from);
  };
  museSays("왔어");
  await pass(6);
  expect(await ask("nova", "클로드 말이 맞을까?")).toEqual(["me", "nova"]);
  expect(server.lines.at(-2).text).toBe("[노바에게] 클로드 말이 맞을까?\n(뮤즈는 이번에는 듣기만 해 줘)");
  expect(await ask("cc", "너는?")).toEqual(["me", "cc"]);
  museSays("나도 한마디");
  await pass(4);
  expect(said().at(-1)).toBe("kyo"); // 클로드에게만 물었으니 노바와 클로드가 더 끼어들지 않는다
  expect(await ask("kyo", "노바 말은 어때?")).toEqual(["me"]);
  museSays("좋은 생각이야");
  await pass(4);
  expect(said().at(-1)).toBe("kyo");
  expect(await ask("all", "다들 어때?")).toEqual(["me", "nova", "cc"]);
  expect(server.lines.find((l) => l.text === "[모두에게] 다들 어때?")).toBeTruthy();
  expect(prompts.at(-1)).toContain("우기가 모두에게 물었다");
  museSays("나도 좋아");
  await pass(4);
  expect(said().at(-2)).toBe("kyo");
});

test("자리에 없는 뮤즈에게 물으면 한 번만 부르고, 고르지 않았으면 부른 이름을 따른다", async () => {
  const copied = [];
  vi.stubGlobal("navigator", { clipboard: { writeText: async (t) => copied.push(t) } });
  startMeeting("방학 공부 순서", true);
  await pass(3);
  expect(["노바야, 어때?", "클로드는 어때?", "뮤즈는?", "아까 뮤즈가 한 말 좋더라", "노바야 클로드야"].map(targetOf)).toEqual([
    "nova",
    "cc",
    "kyo",
    "all",
    "all",
  ]);
  chooseTarget("kyo");
  say(currentMeeting(), "이 계획 어때?");
  await pass(2);
  say(currentMeeting(), "운동은?");
  await pass(2);
  expect(copied).toHaveLength(1);
  expect(said().slice(-2)).toEqual(["me", "me"]);
  vi.unstubAllGlobals();
});

test("회의에서 정한 Crew의 일은 그 Crew가 회의기록을 확인하면 업무일지에 한 번만 들어간다", async () => {
  const work = (text) => `**크루 공유**\n- 모두\n\n**정한 것**\n- 복습\n\n**Crew 업무**\n${text}`;
  expect(crewWorkOf(work("- 없음"))).toEqual([]);
  expect(crewWorkOf("**정한 것**\n- Orbit: 이건 업무가 아니다")).toEqual([]);
  store.wlog.clear();
  startMeeting("복습 계획", false);
  await pass(3);
  const m = currentMeeting();
  runtime.sample = async (prompt) => {
    prompts.push(prompt);
    return { text: work("- Quanty: 통계 3주차 요약 노트 만들기\n- **Pyro**: 2주차 코드 정리\n- 우기: 복습하기") };
  };
  endMeeting(m);
  await pass(2);
  const notice = () => store.profile.board[0];
  expect(notice().todo.map((x) => [x.crew, x.task])).toEqual([
    ["stats", "통계 3주차 요약 노트 만들기"],
    ["python", "2주차 코드 정리"],
  ]);
  markRead("predict");
  expect(store.wlog.size).toBe(0);
  markRead("stats");
  markRead("stats");
  expect([...store.wlog.values()].map((l) => [l.rows, l.status, l.date])).toEqual([
    [{ stats: "통계 3주차 요약 노트 만들기" }, "ready", "2026-12-30"],
  ]);
  expect(notice().todo.map((x) => !!x.addedAt)).toEqual([true, false]);
  // 이어서 회의하고 다시 마쳐도 이미 맡긴 일은 또 맡기지 않고, 아직 확인하지 않은 일은 남아 있다.
  resumeMeeting(m);
  say(m, "노바야, 하나만 더");
  await pass(3);
  endMeeting(m);
  await pass(2);
  expect(prompts.at(-1)).toContain("이미 맡긴 일이라");
  ["stats", "python"].forEach(markRead);
  expect([...store.wlog.values()].map((l) => Object.keys(l.rows)[0])).toEqual(["stats", "python"]);
  store.wlog.clear();
});
