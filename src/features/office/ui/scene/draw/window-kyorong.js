import { SPACE_KYO } from "../art.js";
import { cx } from "../canvas.js";
import { reduce } from "../state.js";

// 우기 지시(2027-01-01): 창밖에서 초록·주황 크요롱이 너무 튀지 않게, 자연스럽게 떠다닌다.
// 우기가 준 영상에서 두 크요롱만 오려 낸 그림 60장을 이어 보여 준다(한 줄에 10장).
const CELL = { w: 192, h: 108, perRow: 10 };
const FPS = 7;
const SIZE = 44; // 그림 한 장의 높이. 크요롱은 이 중 3/4쯤이다
const SHOW = 36; // 창을 지나가는 시간(초)
const CYCLE = 54; // 지나간 뒤 잠시 쉬었다가 다시 온다

/** 처음부터 끝까지 갔다가 되돌아오며 반복한다. 어디에서도 튀지 않는다. */
const swing = (n, from, to) => {
  const len = to - from,
    k = n % (len * 2);
  return from + (k <= len ? k : len * 2 - k);
};

// 떠다니기 → 서로 손 흔들기 → 한 바퀴 구르기 → 날아가기. [끝나는 시각, 장면 고르기]
const FLOAT_END = (4 * 16) / FPS + (4 * 16) / FPS;
const WAVE_END = FLOAT_END + 33 / FPS;
const ROLL_END = WAVE_END + 20 / FPS;
function frameAt(s) {
  const n = (from) => Math.floor((s - from) * FPS);
  if (s < FLOAT_END) return swing(n(0), 0, 16);
  if (s < WAVE_END) return Math.min(32, n(FLOAT_END));
  if (s < ROLL_END) return 33 + Math.min(19, n(WAVE_END));
  return swing(n(ROLL_END), 53, 59);
}

// 가로 위치(창 너비에 대한 비율)와 빠르기. [시각, 위치, 빠르기]
const PATH = [
  [0, -0.13, 0.034],
  [FLOAT_END, 0.4, 0.02], // 앞에 있는 Nova의 의자를 지나 창 가운데에서 손을 흔든다
  [ROLL_END, 0.57, 0.034],
  [SHOW, 1.13, 0.072],
];
function along(s) {
  const i = Math.max(
    1,
    PATH.findIndex(([t]) => t >= s),
  );
  const [t0, p0, v0] = PATH[i - 1],
    [t1, p1, v1] = PATH[i],
    d = t1 - t0,
    k = (s - t0) / d;
  return (
    (2 * k ** 3 - 3 * k ** 2 + 1) * p0 +
    (k ** 3 - 2 * k ** 2 + k) * d * v0 +
    (3 * k ** 2 - 2 * k ** 3) * p1 +
    (k ** 3 - k ** 2) * d * v1
  );
}

/** 지금 크요롱이 있을 곳. 창밖으로 나가 있으면 null. x는 창 너비, y는 창 높이에 대한 비율이다. */
export function strollAt(seconds) {
  const round = Math.floor(seconds / CYCLE),
    s = seconds - round * CYCLE;
  if (s >= SHOW) return null;
  const left = round % 2 === 1, // 번갈아 반대쪽에서 온다
    x = along(s),
    far = [1, 0.82, 0.92][round % 3]; // 올 때마다 멀거나 가깝다
  return {
    frame: frameAt(s),
    left,
    x: left ? 1 - x : x,
    y: 0.46 + [0, -0.04, 0.05][round % 3] + Math.sin(seconds / 2.9) * 0.045,
    size: far * (1 - 0.1 * Math.min(1, Math.max(0, x))), // 날아가며 조금씩 멀어진다
    tilt: Math.sin(seconds / 4.3) * 0.05,
  };
}

const STILL = { frame: 20, left: false, x: 0.3, y: 0.46, size: 0.92, tilt: 0 };

export function windowKyorong(win, t, night) {
  if (!SPACE_KYO.naturalWidth) return;
  const at = reduce ? STILL : strollAt(t / 1000);
  if (!at) return;
  const h = SIZE * at.size,
    w = (h * CELL.w) / CELL.h;
  cx.save();
  cx.globalAlpha = night ? 0.82 : 0.9; // 창밖 풍경에 묻히도록 조금 옅게
  cx.imageSmoothingQuality = "high";
  cx.translate(win.x + win.w * at.x, win.y + win.h * at.y);
  cx.rotate(at.tilt);
  if (at.left) cx.scale(-1, 1);
  cx.drawImage(
    SPACE_KYO,
    (at.frame % CELL.perRow) * CELL.w,
    Math.floor(at.frame / CELL.perRow) * CELL.h,
    CELL.w,
    CELL.h,
    -w / 2,
    -h / 2,
    w,
    h,
  );
  cx.restore();
}
