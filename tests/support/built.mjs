import fs from "node:fs";
import path from "node:path";

/** npm run build로 만든 화면(dist)을 읽는다. */
export function builtPage(dir = "dist") {
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  return { html: html.replace(/<script defer[^>]*><\/script>/, ""), scripts: [fs.readFileSync(path.join(dir, "assets/app.js"), "utf8")] };
}
