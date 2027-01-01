import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { mailAttDownload } from "../../src/features/kyorong/service/inbox.js";
import { readAny } from "../../src/features/files/service/read.js";
import { museAttNote } from "../../src/features/kyorong/service/news.js";
import { boxCheck } from "../../src/features/kyorong/service/box-results.js";
import { claudeFilesTick } from "../../src/features/kyorong/service/claude-files.js";
import { claudeTick, saveClaude } from "../../src/features/kyorong/service/claude-code.js";
import { museAsk, museReqOf } from "../../src/features/kyorong/service/requests.js";
import { CENTER, centerSet } from "../../src/features/library/service/center.js";
import { gmail } from "../../src/platform/gmail.js";
import { fakeBox } from "../support/fake-box.js";
import { createFakeDb } from "../support/fake-db.js";

vi.mock("../../src/features/files/service/read.js", () => ({ readAny: vi.fn(async (f) => `읽은 글: ${f.name}`) }));
vi.mock("../../src/features/shift/service/hours.js", async (load) => ({ ...(await load()), offDuty: () => false }));

const ask = { name: "표 만들기", crew: "stats", task: "연도별 표를 만들어 줘", format: "엑셀" };
let box;
const news = () => [...store.muse.values()];
const said = () => [...store.talk.values()].map((x) => x.text).join("\n");
const use = (options) => (gmail.gm = (box = fakeBox(options)).gm);

beforeEach(() => {
  Object.assign(store, {
    db: createFakeDb({ later: (fn) => setTimeout(fn, 0) }).api,
    base: "data/users/tester/arcana",
    loaded: true,
  });
  centerSet({ museTo: "friend@example.test" });
  use();
});
afterEach(() => {
  for (const kind of ["scrolls", "ccreq", "museReq", "muse", "talk", "grades"]) store[kind].clear();
  Object.assign(store, { db: null, loaded: false });
  gmail.gm = null;
  delete CENTER.museTo;
});

it("뮤즈에게 부탁하면 메일 없이 [muse] 제목으로 요청함에 들어간다", async () => {
  const blob = new Blob(["가".repeat(300_000)]); // 두 조각으로 나뉘는 크기
  await museAsk([ask], null, { files: [{ filename: "자료.txt", blob, text: "가" }] });
  const [task] = box.tasks.values();
  expect(task).toMatchObject({ title: "[muse] 표 만들기", crew: "Quanty" });
  expect(task.body).toBe(`담당 Crew: Quanty\n할 일: ${ask.task}\n결과 형식: 엑셀\n요청 번호: ${task.request_id}`);
  expect(box.given[task.request_id]["자료.txt"]).toBe(Buffer.from(await blob.arrayBuffer()).toString("base64"));
  expect(store.museReq.get(task.request_id)).toMatchObject({ status: "sent", files: "자료.txt" });
  expect(box.calls.some((x) => x.server === "Gmail")).toBe(false);
});

it("파일을 올릴 수 없으면 글로 넣고, 그렇다고 알린다", async () => {
  delete box.tool.add_file;
  box.tool.add_file = () => {
    throw new Error("없는 도구");
  };
  await museAsk([ask], null, { files: [{ filename: "자료.txt", blob: new Blob(["표본 100명"]), text: "표본 100명" }] });
  expect([...box.tasks.values()][0].body).toContain("「자료.txt」\n표본 100명");
  expect(said()).toContain("파일 대신 글로 넣은 것: 자료.txt");
});

it("요청함에 넣지 못하면 보냈다고 하지 않는다", async () => {
  vi.useFakeTimers();
  box.tool.send_task = () => {
    throw new Error("연결 없음");
  };
  const done = museAsk([ask], null);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(await done).toEqual(["failed"]);
  vi.useRealTimers();
  expect(box.calls.filter((x) => x.tool === "send_task")).toHaveLength(3);
  expect([...store.museReq.values()][0].status).toBe("failed");
  expect(said()).toContain("요청함에 넣지 못했어요 (연결 없음)");
});

it("뮤즈의 답과 파일을 한 번만 받아 Nova의 소식함에 넣는다", async () => {
  const b64 = Buffer.from("엑셀 파일이라고 치자").toString("base64");
  use({ muse: () => ({ result: "표를 다 만들었어.", files: { "표.xlsx": b64 } }) });
  await museAsk([ask], null);
  expect([await boxCheck(), await boxCheck()]).toEqual([1, 0]);
  const [m] = news();
  const [id] = box.tasks.keys();
  expect(m).toMatchObject({ subject: "작업 결과: 표 만들기", status: "new", box: id, filed: true, trashed: true });
  expect(m.files).toEqual([{ name: "표.xlsx", ok: true, chars: 12 }]);
  expect(museReqOf(m).id).toBe(id);
  expect((await mailAttDownload(m.id, "표.xlsx")).content).toBe(b64);
  box.answer(id, { result: "고쳐서 다시 보내." }); // 고친 답은 새 소식이다
  expect([await boxCheck(), news().length]).toEqual([1, 2]);
});

it("저장하지 못한 답은 확인했다고 하지 않아서 다음에 다시 온다", async () => {
  use({ muse: () => ({ result: "다 했어." }) });
  await museAsk([ask], null);
  const { api } = createFakeDb({ later: (fn) => setTimeout(fn, 0) });
  const works = store.db;
  store.db = {
    ...api,
    doc: (path) => ({
      ...api.doc(path),
      set: async () => {
        throw new Error("저장 안 됨");
      },
    }),
  };
  expect([await boxCheck(), news().length]).toEqual([0, 0]);
  store.db = works;
  expect([await boxCheck(), news().length]).toEqual([1, 1]);
});

it("성적 분석의 답은 과목별로 읽을 수 있는 제목이 된다", async () => {
  store.grades.set("r", { type: "req", box: "gr-1", day: "2026-12-28", gcount: 3, group: "2026-12-28 (Orbit 5주차) 3과목" });
  box.tasks.set("gr-1", { request_id: "gr-1", title: "[muse] 성적 분석 요청" });
  box.answer("gr-1", { result: "■ 과목명: …" });
  await boxCheck();
  expect(news()[0].subject).toBe("성적 분석 결과: 2026-12-28 3과목");
});

it("클로드가 답과 함께 올린 파일은 StarCapsule에 올라간다", async () => {
  const b64 = Buffer.from("pdf").toString("base64");
  saveClaude("cc-1", {
    name: "지도",
    crew: "stats",
    at: "2026-12-28T01:00:00Z",
    status: "done",
    reply: "끝",
    uploadUrl: "https://box.example.test/",
  });
  box.answer("cc-1", { files: { "지도.pdf": b64 } });
  claudeTick();
  await claudeFilesTick();
  expect([...store.scrolls.values()]).toMatchObject([
    { filename: "지도.pdf", b64, agent: "stats", fromClaude: "cc-1", review: "pending" },
  ]);
  expect(store.ccreq.get("cc-1").filesUp).toBe("done");
});

it("클로드 듀엣이 보낸 파일은 확인 표시를 한 뒤에도 StarCapsule에 올라간다", async () => {
  await museAsk([{ ...ask, own: true, to: "claude" }], { goal: "표를 만들어 줘" }, { files: [] });
  const id = [...box.tasks.keys()][0];
  box.answer(id, { result: "표를 만들었어요.", state: "done", files: { "인구.pdf": "JVBERi0xLjQK" } });
  await boxCheck();
  expect(box.tasks.get(id).read).toBe(true);
  claudeTick();
  await claudeFilesTick();
  expect(said()).toContain("[클로드 듀엣 결과]");
  expect([...store.scrolls.values()].map((c) => [c.filename, c.fromClaude])).toEqual([["인구.pdf", id]]);
});

it("센터가 부탁하지 않은 답은 꺼내지도, 확인했다고 하지도 않는다", async () => {
  box.tasks.set("other-1", { request_id: "other-1", title: "다른 곳의 그림" });
  box.answer("other-1", { result: "그림을 그렸어." });
  expect([await boxCheck(), news().length]).toEqual([0, 0]);
  expect(box.tasks.get("other-1").read).toBeFalsy();
});

it("남의 답이 자리를 다 차지하면 가장 오래된 것 하나만 치운다", async () => {
  for (let i = 0; i < 10; i++) {
    box.tasks.set(`other-${i}`, { request_id: `other-${i}`, title: "다른 곳의 그림" });
    box.answer(`other-${i}`, { result: "그림을 그렸어." });
  }
  await boxCheck();
  expect([...box.tasks.values()].filter((t) => t.read).map((t) => t.request_id)).toEqual(["other-0"]);
  expect(news()).toEqual([]);
});

it("그림과 영상은 못 읽은 파일이 아니라 받은 파일이라고 적는다", async () => {
  readAny.mockRejectedValueOnce({ msg: "사진은 아직 못 읽어요", picture: true });
  use({ muse: () => ({ result: "그렸어.", files: { "그림.png": "iVBORw0KGgo=" } }) });
  await museAsk([ask], null);
  await boxCheck();
  expect(museAttNote(news()[0])).toBe("\n(첨부 파일: 그림.png 받음 — 글자가 없는 그림·영상)");
});
