import fs from "node:fs";
// 리팩토링 전의 index.html(한 파일)을 읽어 화면과 스크립트로 나눈다.
export function legacyPage(file) {
  const html = fs.readFileSync(file, "utf8"), a = html.lastIndexOf("<script>"), b = html.lastIndexOf("</script>");
  return { html: html.slice(0, a) + html.slice(b + 9), scripts: [html.slice(a + 8, b)] };
}
