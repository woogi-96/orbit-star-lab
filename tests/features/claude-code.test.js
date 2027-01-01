import { expect, test } from "vitest";
import { store } from "../../src/core/store.js";
import {
  askClaude,
  claudeMailKnown,
  claudeRequests,
  claudeTalk,
  forClaude,
  takeClaudeMail,
} from "../../src/features/kyorong/service/claude-code.js";
import { claudeMailName, fromNova, isClaudeMail, isMuseMail } from "../../src/features/kyorong/service/subjects.js";
import { gmail } from "../../src/platform/gmail.js";
import { fakeBox } from "../support/fake-box.js";
import { afterList } from "../../src/features/missions/service/after-approval.js";
import { kyoOnly, museReqList } from "../../src/features/kyorong/service/requests.js";

const ask = (task, more = {}) => ({ name: "작업", task, ...more });
const goal = (text) => ({ goal: text });

test("기본 부탁은 뮤즈에게 간다", () => {
  expect(forClaude(ask("인터넷에서 최신 통계 자료를 찾아 줘"), goal("자료 모아 줘"))).toBe(false);
  expect(forClaude(ask("바탕 화면 파일을 정리해 줘"), goal("파일 정리"))).toBe(false);
  expect(kyoOnly(ask("바탕 화면 파일을 정리해 줘"), goal("파일 정리"))).toBe(true);
  expect(forClaude(ask("자료를 찾아 줘"), goal("크요롱에게 자료 찾기를 부탁해 줘"))).toBe(false);
  expect(forClaude(ask("논문을 찾아 줘"), goal("클로드에 대한 논문을 찾아 줘"))).toBe(false);
  expect(forClaude(ask("논문을 찾아 줘"), goal("클로드 모델 논문을 찾아 줘"))).toBe(false);
});

test("우기가 클로드 요청이라고 쓰면 클로드에게 간다", () => {
  for (const said of [
    "클로드 요청: 표지 이미지를 그려 줘",
    "클로드 요청 노트 살펴봐 줘",
    "클로드에게 맡겨 줘",
    "클로드한테 부탁해 줘",
    "클로드에다가 요청해 줘",
    "클로드 코드에게 맡겨 줘",
    "[클로드] 자료 찾아 줘",
    "클로드야, 자료 찾아 줘",
    "Claude에게 보내 줘",
    "클로드 듀엣에게 맡겨 줘",
    "클로드듀엣한테 부탁해 줘",
    "듀엣에게 보내 줘",
  ])
    expect([said, forClaude(ask("노트를 살펴봐 줘"), goal(said))]).toEqual([said, true]);
  expect(kyoOnly(ask("노트를 살펴봐 줘"), goal("클로드 요청 노트 살펴봐 줘"))).toBe(true);
});

test("붙일 파일이 정해진 일은 클로드에게 보내기로 한 것만 클로드에게 간다", () => {
  const files = { files: [{}] };
  expect(forClaude(ask("검토해 줘", { to: "claude" }), goal("노트를 만들어 클로드에게 보내 줘"), files)).toBe(true);
  expect(forClaude(ask("고쳐 줘"), goal("클로드에게 맡겨 줘"), files)).toBe(false);
  expect(forClaude(ask("자료를 찾아 줘", { own: true }), goal("클로드에게"))).toBe(false);
  expect(forClaude(ask("자료를 찾아 줘", { own: true, to: "claude" }), goal("자료"))).toBe(true);
  const [toClaude] = afterList([{ from: ["exam"], name: "검토" }], { tasks: [{ agent: "exam" }] }, "노트를 클로드에게 보내 줘");
  const [toKyo] = afterList([{ from: ["exam"], name: "검토" }], { tasks: [{ agent: "exam" }] }, "노트를 크요롱에게 보내 줘");
  expect([toClaude.to, toKyo.to]).toEqual(["claude", undefined]);
});

test("둘 다 말하면 Nova가 나눈 대로 간다", () => {
  const both = goal("크요롱은 그림을, 클로드 코드는 자료를 맡아 줘");
  const [a, b] = museReqList([ask("자료 찾기", { to: "claude" }), ask("그림 그리기")]);
  expect(forClaude(a, both)).toBe(true);
  expect(forClaude(b, both)).toBe(false);
});

test("부탁은 메일 없이 [claude] 제목으로 요청함에 들어간다", async () => {
  store.ccreq = new Map();
  gmail.gm = null; // 우체통 서버가 없어도 글로 된 부탁은 남는다
  const file = { filename: "가.csv", blob: new Blob(["a,b"]), text: "a,b" };
  await askClaude({ name: "통계 찾기", crew: "manager", task: "가" }, null, [file]);
  await askClaude({ name: "통계 찾기", crew: "manager", task: "가" }, null, [file]); // 같은 부탁은 한 번만
  const box = fakeBox();
  gmail.gm = box.gm;
  await askClaude({ name: "논문 찾기", crew: "manager", task: "나" }, null, [file]);
  const [first, second] = [...store.ccreq.values()];
  expect(store.ccreq.size).toBe(2);
  expect(first).toMatchObject({ subject: "[claude] 통계 찾기", status: "waiting", ask: "가" });
  expect([first.task.includes("a,b"), first.links]).toEqual([true, undefined]);
  expect(second).toMatchObject({ subject: "[claude] 논문 찾기", status: "sent", by: "duet", task: "나", files: ["가.csv"] });
  expect(second.links[0].url).toContain("https://box.example.test/");
  expect(box.calls.filter((x) => x.server === "Gmail")).toEqual([]);
  gmail.gm = null;
  store.ccreq = new Map();
});

test("제목으로 뮤즈와 클로드, 부탁과 답장을 구분한다", () => {
  expect([isMuseMail("[Muse] 작업 결과: 그림"), isClaudeMail("[Muse] 작업 결과: 그림")]).toEqual([true, false]);
  expect([isClaudeMail("[Nova_Claude] 작업 결과: 그림"), fromNova("[Nova_Claude] 작업 결과: 그림")]).toEqual([true, false]);
  expect([isClaudeMail("[Nova_Claude] 그림"), fromNova("[Nova_Claude] 그림")]).toEqual([false, true]);
  expect([isClaudeMail("[Nova_Claude] 출근"), isMuseMail("[NOVA_Muse] 그림")]).toEqual([false, false]);
  expect(claudeMailName("[Nova_Claude] 작업 결과: 그림")).toBe("그림");
});

test("클로드의 답장은 그 부탁에 적고 클로드에게 고맙다고 한다", () => {
  const mail = { subject: "[Nova_Claude] 작업 결과: 자료", date: "2026-12-28T02:00:00Z", body: "두 건 찾았어요.", files: [] };
  const at = "2026-12-28T01:00:00Z";
  store.ccreq = new Map([
    ["done", { name: "자료", at, status: "done", reply: "요청함에 적은 결과" }],
    ["other", { name: "다른 일", at, status: "waiting" }],
  ]);
  takeClaudeMail({ ...mail, mailId: "m1" });
  expect(store.ccreq.get("done")).toMatchObject({ mailId: "m1", reply: "요청함에 적은 결과" });
  expect(store.ccreq.get("other").mailId).toBeUndefined();
  expect(claudeMailKnown("m1")).toBe(true);
  takeClaudeMail({ ...mail, subject: "[Nova_Claude] 작업 결과: 다른 일", mailId: "m2" });
  expect(store.ccreq.get("other")).toMatchObject({ status: "done", reply: "두 건 찾았어요." });
  takeClaudeMail({ ...mail, mailId: "m1" }); // 다른 탭이 이미 읽은 메일
  expect(store.ccreq.size).toBe(2);
  takeClaudeMail({ ...mail, subject: "[Claude] 새 소식", mailId: "m3" });
  expect(store.ccreq.get("cm-m3")).toMatchObject({ name: "새 소식", fromMail: true });
  expect(claudeRequests()).toHaveLength(2);
  const said = [];
  claudeTalk((id, t, who, text) => t && said.push(`${who}: ${text}`));
  expect(said.filter((x) => x.startsWith("nova") && x.includes("클로드야 고마워"))).toHaveLength(3);
  store.ccreq = new Map();
});

test("대화방에는 요청함에 적힌 일만 나온다", () => {
  const lines = (q) => {
    store.ccreq = new Map([["c1", { name: "자료", at: "2026-12-28T01:00:00Z", ...q }]]);
    const said = [];
    claudeTalk((id, at, who, text) => at && said.push([who, text]));
    return said;
  };
  expect(lines({ status: "waiting" }).map(([who]) => who)).toEqual(["nova"]);
  const done = lines({ status: "done", startedAt: "2026-12-28T01:10:00Z", doneAt: "2026-12-28T01:20:00Z", reply: "3건" });
  expect(done.map(([who]) => who)).toEqual(["nova", "cc", "cc"]);
  expect(done[2][1]).toContain("3건");
  store.ccreq = new Map();
});
