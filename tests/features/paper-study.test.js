import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { CENTER, centerSet } from "../../src/features/library/service/center.js";
import { submitAnalysis } from "../../src/features/papers/service/analysis.js";
import { setPaperStatus } from "../../src/features/papers/service/papers.js";
import { addOriginal, isStudying, paperMails, studyView } from "../../src/features/papers/service/study.js";
import { gmail } from "../../src/platform/gmail.js";
import { runtime } from "../../src/platform/runtime.js";

const TEXT = `--- 1쪽 ---\n표본에 관한 연구\n${"표본 100명을 조사했다. ".repeat(40)}`;
const SEARCH = /웹 검색으로 이 논문의 상세 페이지/;
const ORIGINAL = /처음부터 끝까지 읽고/;
const REVIEW = /"overall":"총평/;
let prompts, sent, answers;
const asked = (shape) => prompts.filter((p) => shape.test(p));
const paper = () => store.papers.get("w1");
const settle = () => vi.waitFor(() => expect(isStudying("w1")).toBe(false));
const reply = (files, more) => ({
  id: "mail1",
  subject: "[Muse] 작업 결과: 논문 원문: 표본에 관한 연구",
  receivedAt: new Date(Date.now() + 1000).toISOString(),
  body: "보낼게",
  files,
  ...more,
});

beforeEach(() => {
  prompts = [];
  sent = [];
  answers = [
    [
      SEARCH,
      {
        found: true,
        facts: { data: { text: "대학원생 설문", from: "KCI 초록" } },
        sources: [
          { title: "KCI", url: "https://paper.example/1" },
          { title: "나쁜 주소", url: "javascript:1" },
        ],
      },
    ],
    [
      ORIGINAL,
      {
        same: true,
        facts: { data: { text: "표본 100명", from: "1쪽" } },
        numbers: [{ what: "표본 수", value: "100명", from: "1쪽" }],
      },
    ],
    [REVIEW, { overall: "좋아요", checked: "지어낸 근거", fields: [{ key: "data", verdict: "fix", evidence: "1쪽, 100명" }] }],
  ];
  runtime.sample = {
    limits: async () => ({ webSearch: true }),
    json: async (prompt) => {
      prompts.push(prompt);
      return structuredClone(answers.find(([shape]) => shape.test(prompt))?.[1] || {});
    },
  };
  gmail.gm = {
    listTools: async () => ({}),
    describeTool: async () => ({ inputSchema: { properties: { attachments: {} } } }),
    callTool: async (_, tool, args) => {
      if (tool === "send_message") sent.push(args);
      return { payload: tool === "download_gmail_attachment" ? { content: btoa(unescape(encodeURIComponent(TEXT))) } : {} };
    },
  };
  centerSet({ museTo: "friend@example.test" });
  store.papers.set("w1", { id: "w1", kind: "paper", title: "표본에 관한 연구", link: "https://paper.example/1", status: 0 });
});
afterEach(() => {
  runtime.sample = null;
  gmail.gm = null;
  delete CENTER.museTo;
  for (const kind of ["papers", "museReq", "talk", "muse"]) store[kind].clear();
  studyView.err = {};
});

it("읽음 완료를 누르면 초록을 정리하고 원문을 한 번만 부탁한다", async () => {
  setPaperStatus(paper(), 1);
  await settle();
  expect(paper().study).toMatchObject({ level: "abstract", facts: { data: { text: "대학원생 설문" } } });
  expect(paper().study.sources).toEqual([{ title: "KCI", url: "https://paper.example/1" }]);
  expect(sent).toHaveLength(1);
  expect([...store.museReq.values()][0]).toMatchObject({ paper: "w1", crew: "paper", status: "sent" });
  setPaperStatus(paper(), 1);
  setPaperStatus(paper(), 1);
  await settle();
  expect(asked(SEARCH)).toHaveLength(1);
  expect(sent).toHaveLength(1);
});

it("크요롱이 보낸 원문을 읽고, 분석을 원문과 대조한다", async () => {
  setPaperStatus(paper(), 1);
  await settle();
  const mail = reply([{ name: "논문.txt" }]);
  await paperMails([mail], []);
  expect(mail.capped).toBe(true);
  expect(paper().study).toMatchObject({ level: "full", from: "논문.txt", numbers: [{ value: "100명" }] });
  paper().analysis = { data: "표본 200명" };
  submitAnalysis(paper());
  await vi.waitFor(() => expect(paper().review).toBeTruthy());
  expect(asked(REVIEW)[0]).toContain("표본 100명 (1쪽)");
  expect(paper().review.checked).toBe("원문 (논문.txt)");
  expect(paper().review.fields[1].evidence).toBe("1쪽, 100명");
});

it("원문이 없으면 초록까지만 봤다고 적는다", async () => {
  paper().analysis = { data: "표본 200명" };
  submitAnalysis(paper());
  await vi.waitFor(() => expect(paper().review).toBeTruthy());
  expect(paper().review.checked).toContain("원문은 아직 못 봄");
  expect(asked(REVIEW)[0]).toContain("틀렸다고 하지 않고");
});

it("답장에 원문이 없으면 우기에게 PDF를 부탁하고, 찾는 중이라는 답은 기다린다", async () => {
  setPaperStatus(paper(), 1);
  await settle();
  const [reqId] = store.museReq.keys();
  const wait = reply([]);
  await paperMails([wait], [{ id: reqId, state: "doing" }]);
  expect(wait.capped).toBeUndefined();
  await paperMails([reply([], { body: "유료 논문이야" })], [{ id: reqId, state: "done" }]);
  expect(paper().study.level).toBe("abstract");
  expect([...store.talk.values()].at(-1).text).toContain("유료 논문이야");
});

it("다른 논문 파일은 쌓지 않는다", async () => {
  answers[1][1] = { same: false, why: "제목이 다르다" };
  await addOriginal("w1", new File([TEXT], "다른 논문.txt"));
  expect(paper().study).toBeUndefined();
  expect(studyView.err.w1).toContain("이 논문이 아닌 것 같아요");
});
