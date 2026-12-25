// 시나리오를 한 화면에서 돌려 글로 저장한다: node tests/support/compare.mjs <old|new> <저장할 폴더> [시나리오 이름…]
import fs from "node:fs";
import path from "node:path";
import { SCENARIOS } from "../scenarios/scenarios.js";
import { builtPage } from "./built.mjs";
import { legacyPage } from "./legacy.mjs";
import { play, stepsText } from "./play.js";
const [which, dir, ...names] = process.argv.slice(2);
const page = which === "old" ? legacyPage("/tmp/w/live/index.html") : builtPage();
for (const name of names.length ? names : Object.keys(SCENARIOS)) {
  const t = Date.now();
  let text;
  try { text = stepsText(await play(page, SCENARIOS[name])); } catch (e) { text = "실패 " + e.stack.slice(0, 1500); console.log(which, name, e.message.slice(0, 300)); }
  fs.writeFileSync(path.join(dir, name.replace(/ /g, "_") + ".txt"), text);
  console.log(which, name, Date.now() - t, "ms");
}
process.exit(0);
