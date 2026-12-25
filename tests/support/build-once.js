import { build } from "vite";
import { TEST_BUILD } from "./built.js";

/** 테스트를 시작하기 전에 화면을 한 번 만든다. 실제로 올리는 것과 똑같은 묶음을 시험한다. */
export default async function buildOnce() {
  await build({ logLevel: "error", build: { outDir: TEST_BUILD, emptyOutDir: true } });
}
