import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { forgetBigFile } from "../../src/features/capsules/repository.js";
import { claudeFilesTick } from "../../src/features/kyorong/service/claude-files.js";
import { takeClaudeMail } from "../../src/features/kyorong/service/claude-code.js";
import { CENTER, centerSet } from "../../src/features/library/service/center.js";
import { gmail } from "../../src/platform/gmail.js";
import { createFakeDb } from "../support/fake-db.js";

vi.mock("../../src/features/files/service/read.js", () => ({ readAny: async () => "파일에서 읽은 글" }));
vi.mock("../../src/features/shift/service/hours.js", async (load) => ({ ...(await load()), offDuty: () => false }));

const BASE = "data/users/tester/arcana";
const ME = "friend@example.test";
let db, mails, contents, downloads;

const saved = (kind) =>
  Object.entries(db.dump())
    .filter(([path]) => path.startsWith(`${BASE}/${kind}/`))
    .map(([, doc]) => doc);
const settle = () => new Promise((done) => setTimeout(done, 60));
const tick = async () => {
  await claudeFilesTick();
  await settle();
};
/** 메일함에 클로드의 답장을 넣고, 센터가 그 메일을 읽은 것까지 */
const arrive = (id, files, body = "요청 번호: cc-1") => {
  mails[id] = {
    id,
    sender: ME,
    viewUrl: `https://mail.example.test/${id}`,
    attachments: files.map((filename) => ({ filename })),
  };
  takeClaudeMail({ mailId: id, subject: "[Nova_Claude] 작업 결과: 지도", date: "2026-12-28T02:00:00Z", body, files });
};

beforeEach(() => {
  mails = {};
  downloads = 0;
  contents = { "가.pdf": btoa("pdf-a"), "나.xlsx": btoa("xlsx-b") };
  db = createFakeDb({ later: (fn) => setTimeout(fn, 0) });
  Object.assign(store, { db: db.api, base: BASE, loaded: true });
  store.ccreq.set("cc-1", {
    id: "cc-1",
    name: "지도",
    crew: "stats",
    at: "2026-12-28T01:00:00Z",
    status: "doing",
    missionId: "m1",
  });
  centerSet({ museTo: ME });
  gmail.gm = {
    callTool: async (_, tool, { messageId, filename }) => {
      if (tool === "get_message") return { payload: mails[messageId] };
      downloads++;
      if (!contents[filename]) throw new Error("받지 못함");
      return { payload: { content: contents[filename] } };
    },
  };
});
afterEach(() => {
  [...store.scrolls.keys()].forEach(forgetBigFile);
  for (const kind of ["scrolls", "ccreq", "talk", "klearn"]) store[kind].clear();
  Object.assign(store, { db: null, loaded: false });
  gmail.gm = null;
  delete CENTER.museTo;
});

it("답장의 문서 파일을 원본 그대로, 부탁한 Crew의 승인 대기 캡슐로 올린다", async () => {
  arrive("m1", ["가.pdf", "나.xlsx", "그림.png"]);
  await tick();
  const caps = saved("scrolls").sort((a, b) => a.filename.localeCompare(b.filename));
  expect(caps.map((c) => [c.filename, c.b64])).toEqual([
    ["가.pdf", btoa("pdf-a")],
    ["나.xlsx", btoa("xlsx-b")],
  ]);
  expect(caps[0]).toMatchObject({ agent: "stats", kind: "클로드 결과물", review: "pending", ext: "pdf", fromClaude: "cc-1" });
  expect(store.ccreq.get("cc-1")).toMatchObject({ status: "done", filesUp: "done" });
});

it("크요롱의 결과물이나 크요롱 학습에 섞이지 않는다", async () => {
  arrive("m1", ["가.pdf"]);
  await tick();
  const [capsule] = saved("scrolls");
  expect(capsule.fromMuse).toBeUndefined();
  expect(JSON.stringify([capsule, saved("talk")])).not.toMatch(/크요롱|Muse/);
  expect([store.klearn.size, saved("kyolearn")]).toEqual([0, []]);
});

it("같은 파일을 다시 보낸 메일이 와도 캡슐은 하나다. 내용이 바뀐 파일은 새로 올린다", async () => {
  arrive("m1", ["가.pdf"]);
  await tick();
  arrive("m2", ["가.pdf"]);
  await tick();
  expect(store.ccreq.get("cm-m2")).toMatchObject({ fromMail: true, filesUp: "done" });
  expect(saved("scrolls")).toHaveLength(1);
  contents["가.pdf"] = btoa("pdf-a2");
  arrive("m3", ["가.pdf"]);
  await tick();
  expect(saved("scrolls").map((c) => [c.agent, c.fromClaude])).toEqual([
    ["stats", "cc-1"],
    ["stats", "cc-1"],
  ]);
});

it("다른 탭이 이미 올렸으면 다시 만들지 않고, 승인한 것도 되돌리지 않는다", async () => {
  arrive("m1", ["가.pdf"]);
  await tick();
  const [capsule] = saved("scrolls");
  const path = `${BASE}/scrolls/${capsule.id}`;
  db.put(path, { ...capsule, review: "approved" });
  const stale = () => {
    store.scrolls.clear();
    store.ccreq.set("cc-1", { ...store.ccreq.get("cc-1"), filesUp: "wait" });
  };
  stale(); // 요청함에는 끝났다고 적혀 있는 경우
  const before = downloads;
  await tick();
  expect(downloads).toBe(before);
  stale(); // 두 탭이 거의 동시에 시작한 경우
  db.put(`${BASE}/ccreq/cc-1`, store.ccreq.get("cc-1"));
  await tick();
  expect(downloads).toBe(before + 1);
  expect(saved("scrolls")).toEqual([{ ...capsule, review: "approved" }]);
});

it("파일이 너무 크면 메일 링크를 넣는다", async () => {
  contents["가.pdf"] = "A".repeat(2400004);
  arrive("m1", ["가.pdf"]);
  await tick();
  const [capsule] = saved("scrolls");
  expect(capsule).toMatchObject({ mailUrl: "https://mail.example.test/m1", review: "pending" });
  expect(capsule.b64 || capsule.nparts).toBeUndefined();
});

it("받지 못하면 두 번 더 해 보고, 그래도 안 되면 메일 링크를 넣는다", async () => {
  delete contents["가.pdf"];
  arrive("m1", ["가.pdf", "나.xlsx"]);
  await tick();
  await tick();
  expect(saved("scrolls").map((c) => c.filename)).toEqual(["나.xlsx"]);
  await tick();
  expect(saved("scrolls").find((c) => c.filename === "가.pdf")).toMatchObject({ mailUrl: "https://mail.example.test/m1" });
  await tick();
  expect([saved("scrolls").length, store.ccreq.get("cc-1").filesUp]).toEqual([2, "done"]);
});

it("우기의 주소에서 온 메일이 아니면 올리지 않는다", async () => {
  arrive("m1", ["가.pdf"]);
  mails.m1.sender = "stranger@example.test";
  for (let i = 0; i < 4; i++) await tick();
  expect([saved("scrolls"), downloads]).toEqual([[], 0]);
});

it("이미 읽은 답장도 올릴 차례로 표시하면 한 번 올린다", async () => {
  mails.old = { id: "old", sender: ME, attachments: [{ filename: "가.pdf" }] };
  store.ccreq.set("cc-2", {
    id: "cc-2",
    name: "옛 부탁",
    crew: "manager",
    status: "done",
    mailId: "old",
    reply: "끝",
    filesUp: "wait",
  });
  await tick();
  await tick();
  expect(saved("scrolls").map((c) => [c.agent, c.fromClaude])).toEqual([["manager", "cc-2"]]);
});
