import { beforeEach, expect, test, vi } from "vitest";
import { store, ui } from "../../src/core/store.js";
import { currentMeeting, room } from "../../src/features/meeting/service/meetings.js";
import { endMeeting, startMeeting } from "../../src/features/meeting/service/talk.js";
import { minutesPosted, visitRoom } from "../../src/features/office/ui/scene/meeting-walk.js";
import { askVisit, meeting } from "../../src/features/office/ui/scene/actions.js";
import { atHome, job } from "../../src/features/office/ui/scene/movement.js";
import { MEET, flow, mgr, sprites } from "../../src/features/office/ui/scene/state.js";
import { step } from "../../src/features/office/ui/scene/step.js";
import { runtime } from "../../src/platform/runtime.js";

/** 사무실을 초만큼 움직인다. */
const walk = (seconds) => {
  for (let i = 0; i < seconds * 20; i++) {
    vi.advanceTimersByTime(50);
    step(0.05);
  }
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-30T14:00:00+09:00") });
  store.meetings.clear();
  store.db = null;
  store.loaded = true;
  store.profile = { ...store.profile, board: [] };
  ui.dialog = null;
  sprites.forEach((sp) => (sp.boardGo = 0));
  Object.assign(room, { cur: null, files: [], tab: "room" });
  runtime.sample = async () => ({ text: "의견" });
  walk(1);
});

test("회의를 시작하면 인사하고 회의실에 들어가고, 마치면 나와서 알린다", () => {
  startMeeting("방학 공부 순서", false);
  walk(0.1);
  expect(mgr.flash.text).toBe("잠시 회의 다녀오겠습니다");
  walk(2.5);
  expect(sprites.every((sp) => sp.flash?.text === "네!")).toBe(true);
  expect(MEET.begun).toBe(false);
  walk(16);
  expect([mgr.inRoom, MEET.begun]).toEqual([true, true]);
  // 밖에서 할 일이 생기면 나와서 하고 다시 들어간다.
  const done = vi.fn();
  job(mgr, "archive", { arrive: done });
  walk(8);
  expect(done).toHaveBeenCalled();
  walk(30);
  expect(mgr.inRoom).toBe(true);
  endMeeting(currentMeeting());
  walk(12);
  expect([mgr.inRoom, atHome(mgr)]).toEqual([false, true]);
  expect(mgr.flash.text).toBe("회의 끝났습니다!");
  walk(4);
  store.profile = {
    ...store.profile,
    board: [{ id: "n", t: new Date().toISOString(), title: "회의기록", from: "nova", acts: [] }],
  };
  minutesPosted();
  walk(6);
  expect(mgr.flash.text).toBe("회의가 끝나서 기록을 올렸어요. 확인해 주세요!");
  walk(60);
  expect(Object.keys(store.profile.board[0].reads)).toHaveLength(7);
});

test("Meeting Station을 누르면 Nova가 출입증을 찍고 들어간 다음 창이 열리고, 회의 뒤 창을 닫으면 돌아와 알린다", () => {
  walk(5);
  const open = vi.fn(() => (ui.dialog = "musePanel"));
  visitRoom(open);
  expect(mgr.flash.text).toBe("잠시 회의 다녀오겠습니다");
  let scanned = false;
  for (let i = 0; i < 30 && !open.mock.calls.length; i++) {
    walk(0.5);
    scanned ||= mgr.flash?.text === "🪪 출입증 삑!";
  }
  expect([scanned, mgr.inRoom, open.mock.calls.length]).toEqual([true, true, 1]);
  startMeeting("방학 공부 순서", false);
  walk(3);
  expect([mgr.inRoom, MEET.begun]).toEqual([true, true]);
  endMeeting(currentMeeting());
  store.profile = {
    ...store.profile,
    board: [{ id: "n", t: new Date().toISOString(), title: "회의기록", from: "nova", acts: [] }],
  };
  minutesPosted();
  walk(40);
  expect([mgr.inRoom, MEET.begun && !!MEET.id]).toEqual([true, false]); // 창을 닫을 때까지 회의실에 있는다
  expect(store.profile.board[0].reads).toBeUndefined();
  ui.dialog = null;
  const said = new Set();
  for (let i = 0; i < 60; i++) {
    walk(0.5);
    if (mgr.flash) said.add(mgr.flash.text);
  }
  const order = [...said].filter((t) => /^회의/.test(t));
  expect(order).toEqual(["회의 끝났습니다!", "회의가 끝나서 기록을 올렸어요. 확인해 주세요!"]);
  walk(60);
  expect(Object.keys(store.profile.board[0].reads)).toHaveLength(7);
  expect(open).toHaveBeenCalledTimes(1);
});

test("가는 동안 다시 누르면 바로 열리고, 다른 창을 열면 끼어들지 않는다", () => {
  walk(20);
  const open = vi.fn(() => (ui.dialog = "musePanel"));
  visitRoom(open);
  walk(1);
  visitRoom(open);
  expect(open).toHaveBeenCalledTimes(1);
  walk(2);
  ui.dialog = null;
  walk(30);
  expect(mgr.flash.text).toBe("다녀왔습니다!");
  visitRoom(open);
  walk(1);
  ui.dialog = "cmdPanel";
  walk(30);
  expect(open).toHaveBeenCalledTimes(1);
  expect([ui.dialog, mgr.inRoom, atHome(mgr)]).toEqual(["cmdPanel", false, true]);
});

test("퇴근 시간이 되면 회의 중이어도 회의실에서 나온다", () => {
  vi.setSystemTime(new Date("2026-12-30T18:55:00+09:00"));
  walk(1);
  startMeeting("늦은 회의", false);
  walk(18);
  expect(mgr.inRoom).toBe(true);
  vi.setSystemTime(new Date("2026-12-30T19:00:01+09:00"));
  walk(3);
  expect(flow.offMode).toBe(true);
  expect(mgr.inRoom).toBe(false);
  expect(MEET.id).toBe(currentMeeting().id);
});

test("요청함을 보러 가거나 부탁하러 갈 때는 자리를 비운다고 말하고, Crew가 대답한다", async () => {
  // 앞 테스트에서 퇴근하던 Crew가 모두 돌아올 때까지 기다린다.
  for (let i = 0; i < 120 && sprites.some((sp) => sp.gone || sp.leaving); i++) walk(0.5);
  walk(5);
  room.tab = "requests";
  const open = vi.fn(() => (ui.dialog = "musePanel"));
  visitRoom(open);
  expect(mgr.flash.text).toBe("잠시 자리를 비웁니다");
  // 대답한 뒤 바로 아침 인사를 하는 Crew도 있어서, 그사이에 한 번이라도 대답했는지 본다.
  const answered = new Set();
  for (let i = 0; i < 50; i++) {
    walk(0.05);
    sprites.filter((sp) => sp.flash?.text === "네!").forEach((sp) => answered.add(sp));
  }
  expect(answered.size).toBe(sprites.length);
  walk(20);
  expect(open).toHaveBeenCalledTimes(1);
  ui.dialog = null;
  walk(30);
  expect([mgr.inRoom, atHome(mgr)]).toEqual([false, true]);

  const heard = async (go) => {
    const said = new Set();
    go();
    for (let i = 0; i < 80; i++) {
      walk(0.5);
      if (mgr.flash) said.add(mgr.flash.text);
      if (sprites[0].flash) said.add(sprites[0].flash.text);
      await vi.advanceTimersByTimeAsync(0);
    }
    return said;
  };
  const met = vi.fn();
  const asked = await heard(() => {
    askVisit(met);
    askVisit(met); // 잇달아 부탁해도 한 번만 다녀온다
  });
  expect(met).toHaveBeenCalledTimes(1);
  expect(asked).toContain("잠시 자리를 비웁니다");
  expect(asked).toContain("네!");
  expect(asked).toContain("뮤즈야, 부탁할게!");
  const read = await heard(() => meeting(() => {}, "claude"));
  expect(read).toContain("잠시 자리를 비웁니다");
  expect(read).toContain("클로드야 고마워! 바로 읽어 볼게");
  for (const said of [asked, read]) expect([...said].join()).not.toContain("회의");
  expect(atHome(mgr)).toBe(true);
});
