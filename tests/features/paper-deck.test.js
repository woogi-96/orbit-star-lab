import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { mdBlocks, slidesOf } from "../../src/features/files/service/blocks.js";
import { approvePaper } from "../../src/features/papers/service/analysis.js";
import { approvedFields, deckMarkdown, deckState, deckTick, makeDeck } from "../../src/features/papers/service/deck.js";
import { runtime } from "../../src/platform/runtime.js";

const SLIDES = ["한눈에 보기", "자료", "정리"].map((title) => ({ title, points: [`${title} 내용 (1쪽)`], table: [] }));
const paper = () => store.papers.get("w1");
const capsules = () => [...store.scrolls.values()];
const settle = () => vi.waitFor(() => expect(deckState(paper())).not.toBe("making"));
let prompts, answer;

beforeEach(() => {
  prompts = [];
  answer = () => ({ slides: SLIDES });
  runtime.sample = { json: async (prompt) => (prompts.push(prompt), answer()) };
  store.loaded = true;
  store.papers.set("w1", {
    id: "w1",
    kind: "paper",
    title: "표본에 관한 연구 (A Study of Samples)",
    authors: "홍길동",
    year: "2024",
    status: 2,
    review: {
      at: "2026-12-27T01:00:00Z",
      checked: "원문 (표본.pdf)",
      fields: [
        { key: "q", verdict: "ok", better: "안 쓰는 글" },
        { key: "data", verdict: "fix", better: "표본 100명", evidence: "1쪽" },
      ],
      mine: { q: "내가 쓴 질문", data: "표본 200명" },
    },
  });
});
afterEach(() => {
  runtime.sample = null;
  store.loaded = false;
  for (const kind of ["papers", "scrolls", "talk"]) store[kind].clear();
});

it("승인하면 PPT를 한 번 만들어 결재를 기다리는 캡슐로 올린다", async () => {
  approvePaper("w1");
  await settle();
  deckTick();
  deckTick();
  await settle();
  expect(prompts).toHaveLength(1);
  expect(capsules()).toHaveLength(1);
  expect(capsules()[0]).toMatchObject({ agent: "paper", ext: "pptx", review: "pending", title: "논문 정리 - 표본에 관한 연구" });
  expect(paper().deck).toMatchObject({ state: "done", capsuleId: capsules()[0].id });
});

it("맞은 칸은 우기의 글, 고친 칸은 Scout의 글로 만든다", () =>
  expect(approvedFields(paper())).toEqual([
    { label: "연구 질문", text: "내가 쓴 질문", evidence: "" },
    { label: "자료", text: "표본 100명", evidence: "1쪽" },
  ]));

it("이미 승인해 둔 논문도 만들고, 승인 전 논문은 만들지 않는다", async () => {
  deckTick();
  expect(prompts).toHaveLength(0);
  Object.assign(paper(), { status: 3, approved: true });
  deckTick();
  await settle();
  expect(capsules()).toHaveLength(1);
});

it("실패하면 스스로 되풀이하지 않고, 우기가 누르면 다시 만든다", async () => {
  answer = () => ({ slides: [] });
  approvePaper("w1");
  await settle();
  deckTick();
  expect([prompts.length, capsules().length, deckState(paper())]).toEqual([1, 0, "failed"]);
  answer = () => ({ slides: SLIDES });
  await makeDeck("w1");
  expect([capsules().length, deckState(paper())]).toEqual([1, "done"]);
});

it("다시 검토받고 승인하면 새로 만든다", async () => {
  approvePaper("w1");
  await settle();
  paper().review = { ...paper().review, at: "2026-12-28T01:00:00Z" };
  deckTick();
  await settle();
  expect(capsules()).toHaveLength(2);
});

it("만들다가 페이지가 닫혔으면 15분 뒤에 이어서 만든다", async () => {
  const making = (minutes) => ({
    for: paper().review.at,
    state: "making",
    at: new Date(Date.now() - minutes * 60000).toISOString(),
  });
  Object.assign(paper(), { status: 3, approved: true, deck: making(5) });
  deckTick();
  expect(prompts).toHaveLength(0);
  paper().deck = making(16);
  deckTick();
  await settle();
  expect(capsules()).toHaveLength(1);
});

it("표는 칸 수를 맞추고 세로줄 기호가 표를 깨지 않는다", () => {
  const md = deckMarkdown(paper(), [
    ...SLIDES,
    {
      title: "숫자",
      points: [],
      table: [["항목", "값"], ["a|b", 100], ["빈 칸"]],
    },
  ]);
  expect(mdBlocks(md).find((b) => b.t === "table").rows).toEqual([
    ["항목", "값"],
    ["a/b", "100"],
    ["빈 칸", "-"],
  ]);
});

it("장마다 기억할 한 문장을 제목 바로 아래에 둔다", () => {
  const md = deckMarkdown(paper(), [{ ...SLIDES[0], message: "# 표본이 작다" }, ...SLIDES.slice(1)]);
  expect(slidesOf({ title: "논문", content: md })[1]).toMatchObject({
    title: "한눈에 보기",
    items: [
      { t: "p", text: "표본이 작다" },
      { t: "li", text: "한눈에 보기 내용 (1쪽)" },
    ],
  });
});

it("Scout에게 심플하고 깔끔한 디자인을 지키게 한다", async () => {
  await makeDeck("w1");
  expect(prompts[0]).toContain("디자인은 심플하고 깔끔하게");
});
