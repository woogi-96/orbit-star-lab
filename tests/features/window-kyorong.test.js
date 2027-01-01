import { expect, test } from "vitest";
import { strollAt } from "../../src/features/office/ui/scene/draw/window-kyorong.js";

test("창밖 크요롱은 끊기지 않고 천천히 지나가고, 나타날 때와 사라질 때는 창 밖에 있다", () => {
  const STEP = 0.05;
  let before = null,
    visits = 0;
  for (let s = 0; s < 54 * 6; s += STEP) {
    const at = strollAt(s);
    if (at) {
      expect(at.frame).toBeGreaterThanOrEqual(0);
      expect(at.frame).toBeLessThan(60);
    }
    if (at && before) {
      expect(Math.abs(at.x - before.x)).toBeLessThan(0.006); // 한 번에 2.5픽셀을 넘지 않는다
      expect(Math.abs(at.y - before.y)).toBeLessThan(0.006);
      expect(Math.abs(at.frame - before.frame)).toBeLessThanOrEqual(1);
      expect(at.left ? at.x <= before.x : at.x >= before.x).toBe(true); // 뒷걸음치지 않는다
    } else if (at || before) {
      const edge = (at || before).x;
      expect(edge < -0.1 || edge > 1.1).toBe(true);
      if (at) visits++;
    }
    before = at;
  }
  expect(visits).toBe(6);
});
