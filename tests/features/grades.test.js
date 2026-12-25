import { describe, expect, it } from "vitest";
import { dayKey, dayLabel, subjOfText } from "../../src/features/grades/service/daily-mail.js";
import { periodFromText, periodKey, periodLabel } from "../../src/features/grades/service/periods.js";

describe("성적 기간", () => {
  it("한 주는 월요일부터 일요일까지다", () => {
    expect(periodKey("2026-12-31T12:00:00")).toBe("2026-12-28");
    expect(periodKey("2027-01-03T12:00:00")).toBe("2026-12-28");
    expect(periodLabel("2026-12-28")).toBe("2026-12-28~01-03");
  });
  it("메일 제목에서 기간을 찾는다", () => {
    expect(periodFromText("성적 분석 결과 2026-12-21~12-27")).toBe("2026-12-21");
    expect(periodFromText("날짜 없는 제목")).toBeFalsy();
  });
});

describe("성적 메일", () => {
  it("저장하는 id의 모양은 바꾸지 않는다(맥북 작업이 같은 id를 읽는다)", () =>
    expect(dayKey("predict", "2026-12-28", 5)).toBe("d-2026-12-28-predict-w5"));
  it("제목에서 과목을 하나만 고른다", () => {
    expect(subjOfText("통계와 데이터분석 5주차")).toBe("stats");
    expect(subjOfText("데이터기반 예측과 통계와 데이터분석")).toBe(null);
    expect(dayLabel("stats", "2026-12-28", 5)).toMatch(/5주차 · 2026-12-28$/);
  });
});
