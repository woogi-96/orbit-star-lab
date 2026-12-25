import fs from "node:fs";
import path from "node:path";

export const TEST_BUILD = path.resolve("node_modules/.cache/orbit-test-build");

/** npm run build로 만든 화면을 읽어 화면 글과 스크립트로 나눈다. */
export function builtPage(dir = TEST_BUILD) {
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  return {
    html: html.replace(/<script defer[^>]*><\/script>/, ""),
    scripts: [fs.readFileSync(path.join(dir, "assets/app.js"), "utf8")],
  };
}
