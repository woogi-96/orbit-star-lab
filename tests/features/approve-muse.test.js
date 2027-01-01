import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { approvals, callView, museCallMsg, pickApproval } from "../../src/features/kyorong/service/chat.js";

const now = new Date("2026-12-28T10:30:00+09:00");
const ask = (id, more) =>
  store.museReq.set(id, { status: "sent", at: now.toISOString(), subject: `[muse] ${id}`, task: `${id} 해 줘`, ...more });

beforeEach(() => vi.useFakeTimers({ now }));
afterEach(() => {
  vi.useRealTimers();
  store.museReq.clear();
  store.grades.clear();
  callView.off.clear();
});

it("기다리는 부탁의 이름과 번호만 허락하는 글에 들어간다", () => {
  ask("표 만들기");
  ask("끝난 일", { status: "done" });
  ask("못 넣은 일", { status: "failed" });
  expect(approvals()).toEqual([{ id: "표 만들기", name: "표 만들기", task: "표 만들기 해 줘", files: "", on: true }]);
  expect(museCallMsg()).toContain("아래 1개는 해도 돼.\n1. 표 만들기 (요청 번호: 표 만들기)");
  expect(museCallMsg()).not.toMatch(/끝난 일|못 넣은 일/);
});

it("고르지 않은 부탁은 허락하는 글에 넣지 않고, 하나도 없으면 글도 없다", () => {
  ask("하나");
  ask("둘");
  pickApproval("하나", false);
  expect(museCallMsg()).toContain("1. 둘 (");
  expect(museCallMsg()).not.toContain("하나 (");
  pickApproval("둘", false);
  expect(museCallMsg()).toBe("");
  pickApproval("하나", true);
  expect(museCallMsg()).toContain("1. 하나 (");
});

it("여러 과목의 성적 분석 부탁은 한 줄로 보인다", () => {
  for (const a of ["stats", "sqld"])
    store.grades.set(`req-${a}`, {
      type: "req",
      status: "sent",
      at: now.toISOString(),
      box: "gr-1",
      subject: "[muse] 성적 분석 요청",
    });
  expect(approvals()).toMatchObject([{ id: "gr-1", name: "성적 분석 요청" }]);
  expect(museCallMsg()).toContain("(요청 번호: gr-1)");
});
