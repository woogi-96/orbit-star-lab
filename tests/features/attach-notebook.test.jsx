import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { ui } from "../../src/core/store.js";
import { FileInput } from "../../src/design-system/components/fields.jsx";
import { addFiles } from "../../src/features/talk/service/talk.js";

const book = JSON.stringify({ nbformat: 4, cells: [{ cell_type: "code", source: ["1 + 1"] }] });
const attach = async (name, text = book) => {
  addFiles([new File([text], name)]);
  await vi.waitFor(() => expect(ui.files[0].busy).toBe(false));
  return ui.files[0];
};

beforeEach(() => {
  ui.files.length = 0;
});

it("고르는 창이 .ipynb를 막지 않게 형식을 제한하지 않는다", () => {
  expect(renderToString(<FileInput id="x" onFiles={() => {}} />)).not.toContain("accept");
});

it("노트북을 붙이면 셀을 읽는다", async () => {
  const f = await attach("연습.ipynb");
  expect(f.err).toBe("");
  expect(f.text).toContain("1 + 1");
});

it.each(["연습.ipynb.txt", "연습.ipynb.json", "연습"])("이름이 달라진 %s도 노트북으로 읽는다", async (name) => {
  const f = await attach(name);
  expect(f.name).toBe("연습.ipynb");
  expect(f.text).toContain("[셀 1");
});

it("이름 끝이 없는 파일이 노트북이 아니면 읽을 수 없다고 알려 준다", async () => {
  const f = await attach("2. 메모", "그냥 글");
  expect(f.name).toBe("2. 메모");
  expect(f.err).toContain("읽을 수 없는 형식");
});

it("zip을 붙이면 압축을 풀라고 알려 준다", async () => {
  expect((await attach("연습.zip")).err).toContain("압축을 풀어서");
});
