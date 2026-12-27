import { expect, it } from "vitest";
import { pagesOf, pointOf } from "../../src/features/files/service/paper-pptx.js";

it("이름과 쪽 번호를 글에서 나눈다", () => {
  expect(pointOf("표본: 대학생 6명(남 3, 여 3) (3~4쪽)")).toEqual({
    label: "표본",
    text: "대학생 6명(남 3, 여 3)",
    page: "3~4쪽",
  });
  expect(pointOf("일반화가 어렵다")).toEqual({ label: "", text: "일반화가 어렵다", page: "" });
  expect(pointOf("https://example.com/a")).toMatchObject({ label: "", text: "https://example.com/a" });
});

it("글이 적으면 크게, 많으면 작게 쓰고, 넘치면 빠짐없이 다음 장으로 넘긴다", () => {
  const points = (n, text) => Array.from({ length: n }, () => pointOf(text));
  expect(pagesOf(points(3, "짧은 글"), 5, 10)).toMatchObject({ size: 22, pages: [{ length: 3 }] });
  const { size, pages } = pagesOf(points(12, "아주 긴 글이다 ".repeat(14)), 5, 10);
  expect(size).toBe(16);
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.flat()).toHaveLength(12);
  pages.forEach((page) => expect(page.reduce((sum, p) => sum + p.h, 0)).toBeLessThanOrEqual(5));
});
