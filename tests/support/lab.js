// 오빗 페이지를 가짜 브라우저(jsdom)에서 켜고, 시계와 Claude·저장소·Gmail을 모두 가짜로 붙인다.
// 실제 Claude 사용, 실제 메일 발송, 실제 저장은 절대 일어나지 않는다.
import { JSDOM, VirtualConsole } from "jsdom";
import FakeTimers from "@sinonjs/fake-timers";
import { createFakeDb } from "./fake-db.js";
import { loadFakeLibraries } from "./fake-libraries.js";
import { createFakeContext } from "./fake-canvas.js";

export const USER = "tester";
export const ROOT = `data/users/${USER}`;
export const BASE = `${ROOT}/arcana`;

// 늘 거의 같은 값(0.37…)이 나오는 무작위 수. 캐릭터가 늘 같은 선택을 하고, id는 서로 다르다.
const steadyRandom = () => {
  let n = 0;
  return () => 0.37 + (n++ % 9000) * 1e-6;
};

/**
 * @param page  { html, scripts: [코드] }  화면 HTML과 실행할 스크립트
 * @param opts  { now, seed, answer(prompt, info), gmail(tool, args), signedIn, claude, reduce, frame, files }
 */
export async function openLab(page, opts = {}) {
  const {
    now = "2026-12-28T10:30:00+09:00",
    seed = {},
    answer,
    gmail,
    signedIn = true,
    claude = true,
    reduce = false,
    frame = 200,
    files = {},
    width = 1440,
    local = {},
  } = opts;
  const trace = { writes: [], prompts: [], mails: [], saves: [], errors: [], notes: [] };
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) =>
    trace.errors.push(
      String(e.detail?.stack || e.cause?.stack || e.message)
        .split("\n")
        .slice(0, 6)
        .join("\n"),
    ),
  );
  vc.on("error", (...a) => trace.errors.push(a.map(String).join(" ").slice(0, 400)));
  const dom = new JSDOM(page.html, {
    url: "https://orbit.test/index.html",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const w = dom.window;

  w.setImmediate = setImmediate; // 가짜 시계가 한 칸 갈 때마다 실제로 1ms씩 쉬지 않게 한다
  const clock = FakeTimers.withGlobal(w).install({
    now: Date.parse(now),
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
  });
  w.requestAnimationFrame = (cb) => w.setTimeout(() => cb(w.performance.now()), frame);
  w.cancelAnimationFrame = (id) => w.clearTimeout(id);
  w.Math.random = steadyRandom();
  w.matchMedia = (q) => ({
    matches: /prefers-reduced-motion/.test(q)
      ? reduce
      : /max-width:\s*(\d+)/.test(q)
        ? width <= +q.match(/max-width:\s*(\d+)/)[1]
        : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
  });
  w.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  w.Element.prototype.scrollIntoView = function () {};
  w.Element.prototype.scrollTo = function () {};
  w.HTMLElement.prototype.setPointerCapture = function () {};
  Object.defineProperty(w.HTMLCanvasElement.prototype, "clientWidth", { get: () => 1400 });
  Object.defineProperty(w.HTMLCanvasElement.prototype, "clientHeight", { get: () => 760 });
  const ctxs = new WeakMap();
  const pen = { on: false };
  w.HTMLCanvasElement.prototype.getContext = function () {
    if (!ctxs.has(this)) ctxs.set(this, createFakeContext(this, pen));
    return ctxs.get(this);
  };
  w.HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new w.Blob(["png"], { type: "image/png" }));
  };
  w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,AA==";
  Object.defineProperty(w.HTMLImageElement.prototype, "complete", { get: () => true });
  Object.defineProperty(w.HTMLImageElement.prototype, "naturalWidth", { get: () => 64 });
  Object.defineProperty(w.HTMLImageElement.prototype, "naturalHeight", { get: () => 64 });
  w.HTMLImageElement.prototype.decode = () => Promise.resolve();
  w.Path2D = class {
    constructor() {
      this.nodeName = "PATH2D";
    }
    moveTo() {}
    lineTo() {}
    arc() {}
    rect() {}
    closePath() {}
    addPath() {}
    bezierCurveTo() {}
    quadraticCurveTo() {}
    ellipse() {}
    roundRect() {}
  };
  w.Notification = class {
    constructor(t, o) {
      trace.notes.push([t, o?.body]);
    }
    static permission = "default";
    static requestPermission() {
      return Promise.resolve("default");
    }
  };
  w.fetch = async (u) => {
    const k = String(u).replace(/^\.?\//, "");
    return k in files
      ? { ok: true, json: async () => JSON.parse(JSON.stringify(files[k])), text: async () => JSON.stringify(files[k]) }
      : {
          ok: false,
          status: 404,
          json: async () => {
            throw new Error("404");
          },
          text: async () => "",
        };
  };
  Object.defineProperty(w.navigator, "clipboard", {
    value: {
      writeText: async (t) => {
        trace.saves.push({ copied: t });
      },
    },
    configurable: true,
  });
  Object.defineProperty(w.navigator, "locks", {
    value: { request: async (name, how, run) => (run || how)({ name }) },
    configurable: true,
  });
  w.confirm = () => true;
  loadFakeLibraries(w, trace);
  w.TextDecoder = TextDecoder;
  w.TextEncoder = TextEncoder;
  Object.entries(local).forEach(([k, v]) => w.localStorage.setItem(k, v));

  const later = (fn) => {
    w.setTimeout(fn, 1);
  };
  const db = createFakeDb({ seed, later, log: (e) => trace.writes.push(e) });
  if (claude) {
    const ask = async (json, input, o = {}) => {
      const prompt = typeof input === "string" ? input : input.map((m) => `[${m.role}] ${m.content}`).join("\n");
      const info = {
        json,
        opts: Object.fromEntries(Object.entries(o).filter(([k]) => !["signal", "onText", "tools"].includes(k))),
        tools: o.tools?.map((t) => t.name),
      };
      trace.prompts.push({ prompt, ...info });
      await new Promise((r) => w.setTimeout(r, 1500));
      const got = answer ? await answer(prompt, info) : null;
      if (got instanceof Error) throw got;
      if (json) return got ?? {};
      const text = typeof got === "string" ? got : JSON.stringify(got ?? {});
      o.onText?.({ text, delta: text });
      return { text, truncated: false, sources: [] };
    };
    const sample = signedIn
      ? Object.assign((i, o) => ask(false, i, o), {
          json: (i, o) => ask(true, i, o),
          limits: async () => ({ webSearch: true, images: false }),
        })
      : null;
    const uses = {
      sample,
      db: signedIn ? db.api : null,
      user: signedIn ? { id: async () => USER, me: async () => ({ id: USER }), isOwner: async () => true } : null,
      downloads: signedIn
        ? {
            save: async (f) => {
              trace.saves.push({
                filename: f.filename,
                size: f.data?.size ?? f.data?.length,
                text: typeof f.data === "string" ? f.data : undefined,
              });
            },
          }
        : null,
      mcp: gmail
        ? {
            callTool: async (server, tool, args) => {
              trace.mails.push({ tool, args: JSON.parse(JSON.stringify(args ?? {})) });
              await new Promise((r) => w.setTimeout(r, 300));
              const p = await gmail(tool, args);
              if (p instanceof Error) throw p;
              return { payload: p, result: { payload: p, content: [{ type: "text", text: JSON.stringify(p) }] } };
            },
            describeTool: async () => ({ inputSchema: { properties: {} } }),
            listTools: async () => [],
          }
        : null,
    };
    w.claude = {
      use: async (n) => {
        await new Promise((r) => w.setTimeout(r, 5));
        return uses[n] ?? null;
      },
    };
  }
  for (const code of page.scripts) w.eval(code);

  const $ = (id) => w.document.getElementById(id);
  const fire = (node, type, init = {}) =>
    node.dispatchEvent(
      new w[/^key/.test(type) ? "KeyboardEvent" : /^(click|mouse|pointer)/.test(type) ? "MouseEvent" : "Event"](type, {
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  const lab = {
    w,
    $,
    dom,
    clock,
    db,
    trace,
    q: (sel) => w.document.querySelector(sel),
    all: (sel) => [...w.document.querySelectorAll(sel)],
    async wait(ms = 1000, step = 250) {
      for (let t = 0; t < ms; t += step) await clock.tickAsync(Math.min(step, ms - t));
    },
    async click(target) {
      const n = typeof target === "string" ? w.document.querySelector(target) : target;
      if (!n) throw new Error("누를 것이 없어요: " + target);
      n.click();
      await lab.wait(600);
      return n;
    },
    async type(target, value, how = "input") {
      const n = typeof target === "string" ? w.document.querySelector(target) : target;
      if (!n) throw new Error("입력칸이 없어요: " + target);
      const proto =
        n.nodeName === "TEXTAREA" ? w.HTMLTextAreaElement : n.nodeName === "SELECT" ? w.HTMLSelectElement : w.HTMLInputElement;
      Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(n, value); // React도 알아차리게 원래 setter로 넣는다
      fire(n, how);
      if (how === "input") fire(n, "change");
      await lab.wait(300);
      return n;
    },
    async submit(sel) {
      const f = w.document.querySelector(sel);
      f.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
      await lab.wait(600);
    },
    key: async (target, key, init = {}) => {
      fire(target || w.document, "keydown", { key, ...init });
      await lab.wait(300);
    },
    fire,
    /** 캔버스 한 장면을 그리게 하고, 그린 명령을 돌려준다. */
    async drawing(id) {
      const calls = ctxs.get($(id)).__calls;
      calls.length = 0;
      pen.on = true;
      await lab.wait(frame, frame);
      pen.on = false;
      return calls.slice();
    },
    close() {
      clock.uninstall();
      dom.window.close();
    },
  };
  await lab.wait(opts.boot ?? 3000);
  return lab;
}
