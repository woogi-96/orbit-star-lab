import { afterEach, beforeEach, expect, test } from "vitest";
import { store } from "../../src/core/store.js";
import { boxCheck } from "../../src/features/kyorong/service/box-results.js";
import { MAC_WORK, askClaude, cancelClaude, duetWaiting, forCode } from "../../src/features/kyorong/service/claude-code.js";
import { duetCallMsg } from "../../src/features/kyorong/service/duet.js";
import { gmail } from "../../src/platform/gmail.js";
import { fakeBox } from "../support/fake-box.js";

// 우기 지시(2027-01-01): Nova의 부탁은 뮤즈용과 클로드 듀엣용 두 가지로 따로 쓴다.
let box, saved;
beforeEach(() => {
  box = fakeBox();
  gmail.gm = box.gm;
  saved = new Map();
  const doc = (path) => ({
    get: async () => ({ exists: saved.has(path), data: () => saved.get(path) }),
    set: async (data) => void saved.set(path, structuredClone(data)),
  });
  Object.assign(store, { db: { doc }, base: "arcana", loaded: true, ccreq: new Map(), muse: new Map() });
});
afterEach(() => {
  gmail.gm = null;
  Object.assign(store, { db: null, base: "", loaded: false, ccreq: new Map() });
});
const ask = async (name = "통계 찾기", task = "인구 통계를 찾아 줘", goal = "") => {
  await askClaude({ name, crew: "stats", task, format: "표" }, { goal });
  return [...store.ccreq.values()].at(-1);
};

test("듀엣에게 하는 부탁은 듀엣용 글로 우체통 서버에 들어간다", async () => {
  const q = await ask();
  expect(q).toMatchObject({ by: "duet", status: "sent", subject: "[claude] 통계 찾기" });
  const { title, body } = box.tasks.get(q.id);
  expect(title).toBe("[claude] 통계 찾기");
  for (const part of ["클로드 듀엣", "인구 통계를 찾아 줘", "결과 형식: 표", "출처 주소", q.id]) expect(body).toContain(part);
  expect(duetCallMsg()).toContain(`통계 찾기 (요청 번호: ${q.id})`);
});

test("맥의 일이나 클로드 코드를 콕 집은 일은 클로드 코드에게 남는다", async () => {
  expect(await ask("폴더", "다운로드 폴더 정리")).toMatchObject({ status: "waiting" });
  expect(await ask("자료", "자료 찾기", "클로드 코드에게 맡겨 줘")).toMatchObject({ status: "waiting" });
  expect(box.tasks.size).toBe(0);
  expect(forCode({ name: "글", task: "안내 맥락을 살펴 줘" }, null)).toBe(false);
  expect(MAC_WORK.test("내 맥에 있는 파일")).toBe(true);
});

test("서버에 넣지 못하면 잃어버리지 않고 클로드 코드의 요청함에 둔다", async () => {
  box.tool.send_task = () => {
    throw new Error("서버 오류");
  };
  expect(await ask()).toMatchObject({ status: "waiting" });
}, 15_000);

test("듀엣의 답과 파일 이름을 부탁에 적고, 허락을 기다리는 답도 구분한다", async () => {
  const q = await ask();
  box.answer(q.id, { result: "가입이 필요해요.", state: "ask" });
  expect(await boxCheck()).toBe(0); // 뮤즈의 소식으로 세지 않는다
  expect(store.ccreq.get(q.id)).toMatchObject({ status: "ask", reply: "가입이 필요해요." });
  box.answer(q.id, { result: "표를 만들었어요.", state: "done", files: { "인구.xlsx": "AAAA" } });
  await boxCheck();
  expect(store.ccreq.get(q.id)).toMatchObject({ status: "done", boxNames: ["인구.xlsx"], filesUp: "wait", told: "" });
  expect(saved.get(`arcana/ccreq/${q.id}`).reply).toBe("표를 만들었어요.");
  expect(box.tasks.get(q.id).read).toBe(true);
  expect([store.muse.size, duetWaiting().length, duetCallMsg()]).toEqual([0, 0, ""]);
});

test("듀엣이 가져가지 않은 부탁은 취소하고, 이미 가져갔으면 그대로 둔다", async () => {
  const q = await ask();
  await cancelClaude(q.id);
  expect([store.ccreq.get(q.id).status, box.tasks.size]).toEqual(["cancelled", 0]);
  const late = await ask("논문 찾기", "논문을 찾아 줘");
  box.tasks.delete(late.id);
  await cancelClaude(late.id);
  expect(store.ccreq.get(late.id).status).toBe("sent");
});
