import fs from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { setAppIcon } from "../../src/platform/app-icon.js";

const png = fs.readFileSync("src/design-system/images/app-icon.png");
afterEach(() => vi.unstubAllGlobals());

it("설치한 앱에서는 OSL 아이콘을 PNG로 알려 준다", async () => {
  vi.stubGlobal("fetch", async () => new Response(png));
  const setIcon = vi.fn(async () => ({ written: true }));
  await setAppIcon({ app: { dock: { setIcon } } }, "app-icon.png");
  const [url] = setIcon.mock.calls[0];
  expect(url.startsWith("data:image/png;base64,iVBOR")).toBe(true);
  expect(url.length).toBeLessThan(256 * 1024); // Claude 앱이 받는 크기
});

it("브라우저에서는 아이콘 파일도 부르지 않는다", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await setAppIcon(null, "app-icon.png");
  await setAppIcon({ install: {} }, "app-icon.png");
  expect(fetch).not.toHaveBeenCalled();
});
