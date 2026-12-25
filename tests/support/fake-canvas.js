// 캔버스에 그린 명령을 pen.on일 때만 차례로 적어 두는 가짜 붓. 사무실 그림이 전과 같은지 비교할 때 쓴다.
const num = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v);

export function createFakeContext(canvas, pen) {
  const idle = () => {};
  const calls = [];
  const state = {
    canvas,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "10px sans-serif",
    globalAlpha: 1,
    textAlign: "start",
    textBaseline: "alphabetic",
  };
  const gradient = (kind, args) => {
    const g = { __g: [kind, ...args.map(num)], addColorStop: (o, c) => g.__g.push([num(o), c]) };
    return g;
  };
  const show = (v) =>
    v && v.__g
      ? v.__g
      : v && v.nodeName === "IMG"
        ? "img"
        : v && v.nodeName === "CANVAS"
          ? { canvas: [v.width, v.height] }
          : v && v.nodeName === "PATH2D"
            ? "path"
            : num(v);
  const known = {
    createLinearGradient: (...a) => gradient("lin", a),
    createRadialGradient: (...a) => gradient("rad", a),
    createConicGradient: (...a) => gradient("con", a),
    createPattern: () => ({ __g: ["pattern"] }),
    measureText: (t) => ({ width: [...String(t)].reduce((w, c) => w + (c.codePointAt(0) > 255 ? 10 : 6), 0) }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    isPointInPath: () => false,
    getLineDash: () => [],
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k === "__calls") return calls;
      if (k in known) return known[k];
      if (k in t || typeof k === "symbol") return t[k];
      if (!pen.on) return idle;
      return (...a) => {
        calls.push([k, ...a.map(show)]);
      };
    },
    set(t, k, v) {
      t[k] = v;
      if (pen.on) calls.push(["=" + String(k), show(v)]);
      return true;
    },
  });
  return ctx;
}
