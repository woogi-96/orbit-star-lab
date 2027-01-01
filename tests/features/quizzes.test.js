import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { dedupeQs, parsePlan, parseQuizQs } from "../../src/features/quizzes/service/parse.js";
import {
  dayCapReached,
  isSide,
  nextLecture,
  qLabel,
  quizList,
  quizId,
  scoreText,
  weekDone,
} from "../../src/features/quizzes/service/quizzes.js";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-28T10:30:00+09:00") }));
afterEach(() => {
  vi.useRealTimers();
  store.quizzes.clear();
  store.lib.clear();
});

const blank = (n) => ({ q: `${n}번 ____ 문장`, answer: `답${n}`, point: "" });
const choice = (n) => ({
  kind: "choice",
  level: "보통",
  q: `${n}번 질문`,
  options: ["가", "나", "다", "라"],
  ans: n % 4,
  point: "이유",
});

describe("Claude가 낸 문제 읽기", () => {
  it("1회차는 소주제마다의 빈칸 문제다", () => {
    const questions = parsePlan(1, {
      sections: [{ title: "표본", lead: "안내", items: Array.from({ length: 10 }, (_, i) => blank(i)) }],
    });
    expect(questions).toHaveLength(10);
    expect(questions[0]).toMatchObject({ kind: "blank", sec: "표본", answer: "답0" });
  });
  it("2회차는 객관식이다", () => {
    const questions = parsePlan(2, { questions: Array.from({ length: 10 }, (_, i) => choice(i)) });
    expect(questions.every((q) => q.kind === "choice" && q.options.length === 4)).toBe(true);
  });
  it("보기가 모자란 문제는 버린다", () => expect(parseQuizQs({ questions: [{ ...choice(1), options: ["가"] }] })).toEqual([]));
  it("같은 문제는 한 번만 남긴다", () => expect(dedupeQs([choice(1), choice(1), choice(2)])).toHaveLength(2));
  it("읽을 수 없는 답이면 빈 목록이다", () => expect(parseQuizQs(null)).toEqual([]));
});

describe("하루 세 회차", () => {
  const put = (round, more = {}) => {
    const id = quizId("predict", 1, round);
    store.quizzes.set(id, { id, agent: "predict", week: 1, round, date: "2026-12-28", status: "graded", questions: [], ...more });
  };
  it("세 회차를 마치면 그 주차가 끝난다", () => {
    put(1);
    put(2);
    expect(weekDone("predict", 1)).toBe(false);
    put(3);
    expect(weekDone("predict", 1)).toBe(true);
    expect(dayCapReached("predict")).toBe(true);
  });
  it("끝난 주차 다음 교안을 고른다", () => {
    [1, 2].forEach((week) =>
      store.lib.set(`p${week}`, { id: `p${week}`, agent: "predict", subject: "예측", week, title: `${week}강`, text: "글" }),
    );
    expect(nextLecture("predict").week).toBe(1);
    [1, 2, 3].forEach((round) => put(round));
    expect(nextLecture("predict").week).toBe(2);
  });
  it("복습과 기출은 하루 몫에 세지 않는다", () =>
    expect([isSide({ kind: "review" }), isSide({ kind: "exam" }), isSide({})]).toEqual([true, true, false]));
  it("이름과 점수를 적는다", () => {
    expect(qLabel({ week: 3, round: 2, agent: "predict" })).toContain("3주차");
    expect(scoreText({ score: 7, questions: Array(10) })).toBe("7/10");
    expect(scoreText({ type: "note" })).toBe("정리 완료");
  });
});

it("없앤 월별 오답기출은 예전 기록이 있어도 목록에 넣지 않는다", () => {
  store.quizzes = new Map([
    ["m", { id: "m", agent: "stats", kind: "exam", examType: "month" }],
    ["w", { id: "w", agent: "stats", kind: "exam", examType: "week" }],
  ]);
  expect(quizList("stats").map((q) => q.id)).toEqual(["w"]);
  store.quizzes = new Map();
});
