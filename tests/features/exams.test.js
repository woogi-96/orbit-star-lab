import { describe, expect, it } from "vitest";
import { examAsk } from "../../src/features/exams/service/exams.js";

describe("시험지를 만들어 달라는 말인지", () => {
  it.each(["예상 문제 10개 만들어 줘", "모의고사 만들어 줘", "3주차 문제 5개 내 줘", "[원하는 결과물] 시험지"])(
    "맞다: %s",
    (goal) => expect(examAsk(goal)).toBe(true),
  );
  it.each(["함수 정리해 줘. 기말 레포트 제외", "퀴즈에서 틀린 것 왜 틀렸어?", "문제는 빼고 요약만 해 줘"])("아니다: %s", (goal) =>
    expect(examAsk(goal)).toBe(false),
  );
  it("시험지 캡슐을 고쳐 달라면 다시 시험지다", () => expect(examAsk("더 어렵게 해 줘", { exam: true })).toBe(true));
});
