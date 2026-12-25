import { describe, expect, it } from "vitest";
import { withExt } from "../../src/core/files.js";
import { newId } from "../../src/core/ids.js";
import { escapeHtml, goalExtra, goalHead, hostOf, isSafeUrl, safeName } from "../../src/core/text.js";
import { dayPlus, isDate, mdOf, ymd } from "../../src/core/time.js";

describe("글", () => {
  it("HTML로 읽힐 글자를 막는다", () =>
    expect(escapeHtml(`<b title="x">&</b>`)).toBe("&lt;b title=&quot;x&quot;&gt;&amp;&lt;/b&gt;"));
  it("임무 글에서 첫 부분만 꺼낸다", () => {
    const goal = "표본 정리\n\n[원하는 결과물] 요약 노트";
    expect(goalHead(goal)).toBe("표본 정리");
    expect(goalExtra(goal)).toContain("요약 노트");
  });
  it("파일 이름으로 쓸 수 없는 글자를 뺀다", () => expect(safeName('가/나:다*라?"')).not.toMatch(/[/:*?"]/));
  it("https 주소만 연다", () => {
    expect(isSafeUrl("https://a.example")).toBe(true);
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(hostOf("https://www.a.example/x")).toMatch(/a\.example/);
  });
});

describe("날짜", () => {
  it("한국 시간의 날짜를 쓴다", () => expect(ymd(new Date("2026-12-27T15:30:00Z"))).toBe("2026-12-28"));
  it("달과 해를 넘겨 더한다", () => expect(dayPlus("2026-12-31", 1)).toBe("2027-01-01"));
  it("짧게 적는다", () => expect(mdOf("2026-02-03")).toBe("2/3"));
  it("날짜 모양만 받는다", () => expect([isDate("2026-12-28"), isDate("12/28"), isDate("")]).toEqual([true, false, false]));
});

describe("파일과 id", () => {
  it("확장자를 바꾼다", () => expect([withExt("노트.md", "pdf"), withExt("노트", "py")]).toEqual(["노트.pdf", "노트.py"]));
  it("id는 겹치지 않는다", () => expect(new Set(Array.from({ length: 200 }, newId)).size).toBe(200));
});
