import { expect, test } from "vitest";
import { kyoOnly } from "../../src/features/kyorong/service/requests.js";

const ask = (task, more = {}) => ({ name: "작업", task, ...more });
const goal = (text) => ({ goal: text });

test("센터가 할 수 있는 일은 크요롱에게 보내지 않는다", () => {
  expect(kyoOnly(ask("노트의 문장을 다듬고 표로 정리해 줘"), goal("회귀분석 노트 만들어 줘"))).toBe(false);
  expect(kyoOnly(ask("파일로 만들어 줘", { file_name: "노트.pdf" }), goal("노트 만들어 줘"))).toBe(false);
});

test("센터가 못 하는 일, 우기가 시킨 일, 두 번 반려된 일은 보낸다", () => {
  expect(kyoOnly(ask("표지 이미지를 그려 줘"), goal("노트 만들어 줘"))).toBe(true);
  expect(kyoOnly(ask("파일로 만들어 줘", { file_name: "노트.hwp" }), goal("노트 만들어 줘"))).toBe(true);
  expect(kyoOnly(ask("노트를 다듬어 줘"), goal("노트를 크요롱에게 보내 줘"))).toBe(true);
  expect(kyoOnly(ask("노트를 고쳐 줘", { must: true }), goal("노트 만들어 줘"))).toBe(true);
});
