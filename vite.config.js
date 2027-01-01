import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 아티팩트는 여러 파일을 상대 주소로 읽는다. 스크립트는 하나로 묶어, 파일을 더블클릭해 열어도(file://) 돌아가게 한다.
export default defineConfig({
  base: "./",
  plugins: [react(), classicScript()],
  build: {
    outDir: "dist",
    assetsDir: "assets",
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: {
      output: { format: "iife", entryFileNames: "assets/app.js", assetFileNames: "assets/[name][extname]" },
    },
  },
  test: {
    include: ["tests/**/*.test.{js,jsx}"],
    environment: "jsdom",
    globalSetup: "tests/support/build-once.js",
    env: { TZ: "Asia/Seoul" },
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});

/** 묶은 스크립트는 모듈이 아니므로 type="module" 대신 defer로 부른다. */
function classicScript() {
  return {
    name: "classic-script",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html
          .replace(/<script type="module" crossorigin/g, "<script defer")
          .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
    },
  };
}
