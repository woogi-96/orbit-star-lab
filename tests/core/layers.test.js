import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// 화면(ui) → 로직(service) → 저장(repository) → 바깥 세상(platform). 위에서 아래로만 부른다.
const ROOT = path.resolve("src");
const files = fs
  .readdirSync(ROOT, { recursive: true })
  .map(String)
  .filter((f) => /\.jsx?$/.test(f));
const importsOf = (file) =>
  [...fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(/from "(\.[^"]+)"/g)].map((m) =>
    path.relative(ROOT, path.resolve(ROOT, path.dirname(file), m[1])),
  );

const layerOf = (file) => {
  const [top, , layer = ""] = file.split("/");
  if (top !== "features") return top;
  return layer.replace(/\.js$/, "");
};
const MAY_IMPORT = {
  core: ["core"],
  platform: ["core", "platform"],
  repository: ["core", "platform", "repository"],
  prompts: ["core", "prompts", "service"],
  service: ["core", "platform", "repository", "prompts", "service"],
  "design-system": ["core", "design-system"],
  ui: ["core", "platform", "design-system", "service", "ui"],
};

describe("층 규칙", () => {
  it.each(Object.entries(MAY_IMPORT))("%s은(는) 정해진 층만 부른다", (layer, allowed) => {
    const broken = files
      .filter((f) => layerOf(f) === layer)
      .flatMap((f) =>
        importsOf(f)
          .filter((to) => !allowed.includes(layerOf(to)))
          .map((to) => `${f} → ${to}`),
      );
    expect(broken).toEqual([]);
  });

  it("기능 폴더는 모두 같은 모양이다", () => {
    const allowed = /^(ui|service|repository\.js|prompts\.js|[\w-]+-paper\.css)$/;
    const odd = fs.readdirSync(path.join(ROOT, "features")).flatMap((name) =>
      fs
        .readdirSync(path.join(ROOT, "features", name))
        .filter((x) => !allowed.test(x))
        .map((x) => `${name}/${x}`),
    );
    expect(odd).toEqual([]);
  });

  it("데이터베이스는 저장 층에서만 만진다(시작할 때 변경을 지켜보는 app만 예외)", () => {
    const outside = files.filter((f) => /platform\/database\.js"/.test(fs.readFileSync(path.join(ROOT, f), "utf8")));
    expect(outside.filter((f) => !["repository", "platform", "app"].includes(layerOf(f)))).toEqual([]);
  });

  it("색은 기준표(tokens.css)에만 값으로 적는다", () => {
    const styles = fs
      .readdirSync(ROOT, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith(".css") && !/tokens\.css|-paper\.css/.test(f));
    const raw = styles.flatMap((f) =>
      [...fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(/#[0-9a-f]{3,8}\b(?=[^{]*;)|font-size:\s*[\d.]+px/gi)].map(
        (m) => `${f}: ${m[0]}`,
      ),
    );
    expect(raw).toEqual([]);
  });
});
