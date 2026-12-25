import { describe, expect, it } from "vitest";
import { builtPage } from "./built.js";
import { changesText, play } from "./play.js";

/**
 * 시나리오마다 화면과 기록이 지난번과 같은지 본다. 기준은 tests/app/expected/에 있다.
 * 일부러 바꿨으면 `npm test -- -u`로 기준을 새로 쓰고, 바뀐 줄을 눈으로 확인한 뒤 커밋한다.
 */
export function checkScenarios(title, scenarios) {
  describe(title, () => {
    it.each(Object.entries(scenarios))("%s", async (name, scenario) => {
      const steps = await play(builtPage(), scenario);
      expect(steps.find(([step]) => step === "실패")).toBe(undefined);
      await expect(changesText(steps)).toMatchFileSnapshot(`../app/expected/${name}.txt`);
    });
  });
}
