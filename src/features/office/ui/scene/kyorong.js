import { CLD_IMG, KYO_IMG } from "./art.js";
import { cx } from "./canvas.js";
import { bubble, ell } from "./draw/shapes.js";
import { MEETB } from "./map.js";
import { CLD, KYO, reduce } from "./state.js";

// 우기 지시(2026-12-27): 초록 크요롱은 뮤즈, 주황 크요롱은 클로드다. 둘은 Meeting Station 탁자 앞에 나란히, 같은 크기와 같은 방식으로 나타난다.
// 크기는 고정한다. 나타나고 사라질 때도 커지거나 줄지 않고 서서히 보였다가 사라진다.
const note = (v, k) => {
  v.log.push({ k, t: performance.now() });
  if (v.log.length > 20) v.log.shift();
};

function comeIn(v, text) {
  const n = performance.now();
  if (!v.on || v.off) {
    v.on = true;
    v.t0 = n;
    v.off = 0;
    note(v, "in");
  }
  v.say = text || "새 소식 가져왔어!";
  v.sayUntil = n + 2400;
}

function goOut(v, text) {
  if (!v.on || v.off) return;
  const n = performance.now();
  v.say = text || "또 올게!";
  v.sayUntil = n + 1500;
  v.off = n + 1500;
  note(v, "bye");
}

export const kyoIn = (text) => comeIn(KYO, text);
export const kyoOut = (text) => goOut(KYO, text);
export const claudeIn = (text) => comeIn(CLD, text);
export const claudeOut = (text) => goOut(CLD, text);

const H = 40,
  W = (H * 81) / 120;

function visitor(v, img, x, color, nowT, bubbleUp = 0) {
  if (!v.on) return;
  if (v.off && nowT > v.off + 650) {
    v.on = false;
    v.off = 0;
    v.say = "";
    note(v, "gone");
    return;
  }
  const inT = Math.min(1, (nowT - v.t0) / 520),
    outT = v.off && nowT > v.off ? Math.min(1, (nowT - v.off) / 650) : 0;
  const alpha = Math.max(0, (reduce ? 1 : inT) * (1 - outT));
  const hop = reduce ? 0 : Math.abs(Math.sin(nowT / 380)) * 1.6;
  const foot = MEETB.y + 72 - hop;
  cx.save();
  cx.globalAlpha = alpha;
  cx.fillStyle = "rgba(0,0,0,.28)";
  ell(x, MEETB.y + 73, 11, 3);
  cx.fill();
  if (img.complete && img.naturalWidth) cx.drawImage(img, x - W / 2, foot - H, W, H);
  else {
    cx.fillStyle = color;
    ell(x, foot - H / 2, W / 2, H / 2);
    cx.fill();
  }
  cx.restore();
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
  if (v.say && v.sayUntil > nowT && alpha > 0.3) bubble(x + 6, foot - H - 4 - bubbleUp, v.say, "ok");
}

/** Meeting Station에 온 두 크요롱을 그린다. 뮤즈는 탁자 왼쪽, 클로드는 오른쪽이다. */
export function kyorong(nowT) {
  const mid = MEETB.x + MEETB.w / 2,
    bothTalk = KYO.on && KYO.sayUntil > nowT ? 24 : 0; // 둘이 함께 말하면 말풍선이 겹치지 않게
  visitor(KYO, KYO_IMG, mid - 20, "#9fd88a", nowT);
  visitor(CLD, CLD_IMG, mid + 20, "#f0995f", nowT, bothTalk);
}
