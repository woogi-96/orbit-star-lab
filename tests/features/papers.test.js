import { describe, expect, it } from "vitest";
import { linkSafe, normalizeTitle, paperFindAsk, paperUrl } from "../../src/features/papers/service/papers.js";
import { scoutDataAsk } from "../../src/features/papers/service/scout-search.js";

describe("Scout이 부탁을 알아듣기", () => {
  it("논문을 찾아 달라는 말", () => {
    expect(paperFindAsk("표본 추정 논문 세 편 찾아 줘")).toBe(true);
    expect(paperFindAsk("이 논문을 분석해 줘")).toBe(false);
    expect(paperFindAsk("논문 찾아 줘", "붙인 글")).toBe(false);
  });
  it("데이터를 구해 달라는 말", () => {
    expect(scoutDataAsk("공공데이터를 csv로 찾아 줘")).toBe(true);
    expect(scoutDataAsk("오늘 날씨 어때?")).toBe(false);
  });
});

describe("논문 기록", () => {
  it("https가 아닌 주소는 쓰지 않는다", () =>
    expect([linkSafe("https://a.example/x(1)"), linkSafe("http://a.example"), linkSafe("javascript:1")]).toEqual([
      "https://a.example/x%281%29",
      "",
      "",
    ]));
  it("제목이 같은지 띄어쓰기와 기호를 빼고 본다", () =>
    expect(normalizeTitle("표본에 관한  연구: A")).toBe(normalizeTitle("표본에 관한 연구 a")));
  it("주소가 없으면 검색 주소를 준다", () => expect(paperUrl({ title: "표본 연구" })).toMatch(/^https:\/\//));
});
