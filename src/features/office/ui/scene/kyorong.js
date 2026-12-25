import { KYO_IMG } from "./art.js";
import { cx } from "./canvas.js";
import { bubble, ell } from "./draw/shapes.js";
import { MEETB } from "./map.js";
import { KYO, reduce } from "./state.js";

const kyoNote = (k) => {
  KYO.log.push({ k, t: performance.now() });
  if (KYO.log.length > 20) KYO.log.shift();
};
export const kyoIn = (text) => {
  const n = performance.now();
  if (!KYO.on || KYO.off) {
    KYO.on = true;
    KYO.t0 = n;
    KYO.off = 0;
    kyoNote("in");
  }
  KYO.say = text || "새 소식 가져왔어!";
  KYO.sayUntil = n + 2400;
};
export const kyoOut = (text) => {
  if (!KYO.on || KYO.off) return;
  const n = performance.now();
  KYO.say = text || "또 올게!";
  KYO.sayUntil = n + 1500;
  KYO.off = n + 1500;
  kyoNote("bye");
};

export function kyorong(nowT) {
  if (!KYO.on) return;
  if (KYO.off && nowT > KYO.off + 650) {
    KYO.on = false;
    KYO.off = 0;
    KYO.say = "";
    kyoNote("gone");
    return;
  }
  const inT = Math.min(1, (nowT - KYO.t0) / 520),
    outT = KYO.off && nowT > KYO.off ? Math.min(1, (nowT - KYO.off) / 650) : 0;
  // 등장: 통 튀어 오르며 커짐 / 퇴장: 빙글 작아지며 사라짐
  const pop = reduce ? 1 : inT < 1 ? 1 - Math.pow(1 - inT, 3) * Math.cos(inT * 9) : 1;
  const sc = Math.max(0, pop * (1 - outT)),
    alpha = 1 - outT;
  const hop = reduce ? 0 : Math.abs(Math.sin(nowT / 380)) * 1.6;
  const x = MEETB.x + MEETB.w / 2,
    foot = MEETB.y + 72 - hop - (reduce ? 0 : (1 - Math.min(1, inT * 1.6)) * 18);
  const h = 40,
    w = (h * 81) / 120;
  if (sc > 0.02) {
    cx.save();
    cx.globalAlpha = alpha;
    cx.fillStyle = "rgba(0,0,0,.28)";
    ell(x, MEETB.y + 73, 11 * sc, 3 * sc);
    cx.fill();
    cx.translate(x, foot);
    if (outT) cx.rotate(outT * 2.4);
    cx.scale(sc, sc);
    if (KYO_IMG.complete && KYO_IMG.naturalWidth) cx.drawImage(KYO_IMG, -w / 2, -h, w, h);
    else {
      cx.fillStyle = "#9fd88a";
      ell(0, -h / 2, w / 2, h / 2);
      cx.fill();
    }
    cx.restore();
  }
  // 반짝이: 나타날 때와 사라질 때
  const spark = inT < 1 ? 1 - inT : outT ? 1 - outT : 0;
  if (spark > 0 && !reduce) {
    cx.save();
    cx.globalAlpha = spark;
    cx.fillStyle = "#fff1a8";
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + nowT / 300,
        r = 16 + (1 - spark) * 16;
      cx.beginPath();
      cx.arc(x + Math.cos(a) * r, foot - 20 + Math.sin(a) * r, 2, 0, 7);
      cx.fill();
    }
    cx.restore();
  }
  if (KYO.say && KYO.sayUntil > nowT && sc > 0.3) bubble(x + 6, foot - h - 4, KYO.say, "ok");
}
