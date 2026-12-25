import { describe, expect, it } from "vitest";
import { markdownToHtml } from "../../src/core/markdown.js";
import { csvLine, mdBlocks, plainText } from "../../src/features/files/service/blocks.js";

describe("Markdown을 화면으로", () => {
  it("제목, 목록, 표, 코드를 그린다", () => {
    const html = markdownToHtml("### 제목\n- 하나\n- 둘\n\n| 가 | 나 |\n|---|---|\n| 1 | 2 |\n\n```python\nprint(1)\n```");
    ["<h", "<li>", "<table>", "<pre>"].forEach((tag) => expect(html).toContain(tag));
  });
  it("글에 섞인 HTML은 글자로만 보인다", () => {
    const html = markdownToHtml('<img src=x onerror="alert(1)"> <script>alert(1)</script>');
    expect(html).not.toMatch(/<img|<script/);
  });
  it("그림 코드에서 스크립트를 뺀다", () =>
    expect(markdownToHtml('```svg\n<svg onload="alert(1)"><script>1</script><circle r="1"/></svg>\n```')).not.toMatch(
      /onload|<script/,
    ));
  it("위험한 주소는 잇지 않는다", () => expect(markdownToHtml("[누르기](javascript:alert(1))")).not.toContain("<a"));
});

describe("파일로 만들 때", () => {
  it("글을 덩이로 나눈다", () => expect(mdBlocks("# 제목\n\n글\n\n- 하나").length).toBeGreaterThanOrEqual(3));
  it("꾸밈 기호를 뺀다", () => expect(plainText("**굵게** `코드`")).toBe("굵게 코드"));
  it("따옴표가 있는 CSV 줄을 읽는다", () => expect(csvLine('가,"나,다",라')).toEqual(["가", "나,다", "라"]));
});
