import { CREW, SUBJECT_CREW } from "../../../../../core/crew.js";
import { MINI } from "../../../../../design-system/images.js";
import { DISPLAY, FONT, MINI_IMG } from "../art.js";
import { cx } from "../canvas.js";
import { LAMP, MGR, SEATS, SPOTS } from "../map.js";
import { atHome } from "../movement.js";
import { flow, mgr, people, reduce, states } from "../state.js";
import { lamp, lampTop, monitor } from "./desk.js";
import { blanket, mouth, restNow, sleepMask, snack, snackBits, snackNow, zzz } from "./lounge.js";
import { ell, rr } from "./shapes.js";

// 크루 미니미: 얼굴은 우기가 준 그림, 몸·팔·다리는 사람처럼 관절이 움직이게 그린다. 손에는 아무것도 들지 않는다.
const WEAR = {
  manager: { kind: "blazer", top: "#7a4fc4", dark: "#4a2c86", in: "#ffffff", pants: "#efe1cd", pd: "#bda588", shoe: "#5b3f9e" },
  predict: { kind: "hood", top: "#2a3c8c", dark: "#141f57", pants: "#ead9c2", pd: "#b59d80", shoe: "#4a5db5" },
  stats: { kind: "zip", top: "#2faea6", dark: "#16706b", in: "#ffffff", pants: "#ead9c2", pd: "#b59d80", shoe: "#f4f6ff" },
  sqld: { kind: "cardigan", top: "#2f6fdc", dark: "#1b448f", in: "#6fb0ff", pants: "#2c3763", pd: "#161d3b", shoe: "#dfe7ff" },
  python: { kind: "hood", top: "#33874a", dark: "#1a4f2a", pants: "#ead9c2", pd: "#b59d80", shoe: "#5fb573" },
  paper: { kind: "hood", top: "#96592f", dark: "#573017", pants: "#ead9c2", pd: "#b59d80", shoe: "#c98a55" },
  finder: { kind: "hood", top: "#df4522", dark: "#8c2410", pants: "#ead9c2", pd: "#b59d80", shoe: "#ffd9cc" },
};
const FACE = {},
  SKIN = "#fbdcc4",
  SKIN_D = "#b9785c";

// 두 마디 팔다리: 테두리를 먼저, 색을 그 위에
function limb(p, w, color, edge) {
  cx.lineCap = "round";
  cx.lineJoin = "round";
  [
    [edge, w + 1.5],
    [color, w],
  ].forEach(([c, lw]) => {
    cx.strokeStyle = c;
    cx.lineWidth = lw;
    cx.beginPath();
    cx.moveTo(p[0], p[1]);
    cx.lineTo(p[2], p[3]);
    cx.lineTo(p[4], p[5]);
    cx.stroke();
  });
  cx.lineCap = "butt";
  cx.lineJoin = "miter";
}

// 얼굴 그림에서 입과 두 눈 사이가 있는 자리(가로)
const MOUTH = { manager: 2, predict: 6, stats: 6, sqld: 0.4, python: 6, paper: 6, finder: 6 },
  EYES = { manager: 2, predict: 6, stats: 5, sqld: 1.6, python: 6, paper: 6, finder: 6 };

function hand(x, y) {
  cx.fillStyle = SKIN_D;
  ell(x, y, 2.9, 2.9);
  cx.fill();
  cx.fillStyle = SKIN;
  ell(x, y, 2.3, 2.3);
  cx.fill();
}

export function alien(x, y, a, opts = {}) {
  const t = performance.now(),
    id = MINI[a.id] ? a.id : "manager",
    m = MINI[id],
    im = MINI_IMG[id],
    w = WEAR[id];
  const go = !!opts.walking,
    ph = t / 115,
    sn = go ? Math.sin(ph) : 0,
    cs = go ? Math.cos(ph) : 0;
  const Y = y + (go ? -Math.abs(cs) * 1.3 : Math.sin(t / 800 + x) * 0.4),
    side = go && !!opts.look;
  if (opts.look) FACE[a.id] = opts.look;
  else if (!go) FACE[a.id] = 1;
  const eat = opts.eat,
    tag = opts.tag,
    flip = tag ? (tag.x < x ? -1 : 1) : FACE[a.id] === -1 ? -1 : 1,
    foot = y + 22,
    hipY = Y + 9;
  if (!opts.lying) {
    cx.fillStyle = "rgba(0,0,0,.35)";
    ell(x, y + 24, 13, 4);
    cx.fill();
  }
  if (opts.selected && !opts.lying) {
    cx.strokeStyle = a.tone;
    cx.lineWidth = 2;
    ell(x, y + 24, 20, 7);
    cx.stroke();
  }
  cx.save();
  cx.translate(x, 0);
  cx.scale(flip, 1); // 그림은 오른쪽을 본다. 왼쪽으로 걸으면 뒤집는다
  const k = 30 / m.h,
    hx = -m.cx * k + (side ? 1 : 0),
    hy = Y - 34;
  if (im.back?.naturalWidth) {
    const b = m.back,
      sway = go ? sn * 0.02 : Math.sin(t / 900) * 0.008;
    cx.save();
    cx.translate(0, hy + 12);
    cx.rotate(sway);
    cx.drawImage(im.back, hx + b.x * k, b.y * k - 12, b.w * k, b.h * k);
    cx.restore();
  }
  // 다리: 옆으로 걸으면 앞뒤로 내딛고, 위아래로 걸으면 번갈아 든다
  const leg = (s, q, c) => {
    const up = Math.max(0, c) * (side ? 3 : 3.6),
      hx0 = s * (side ? 1.8 : 3.4),
      fx = side ? hx0 + q * 5.2 : hx0,
      fy = foot - up;
    const kx = (hx0 + fx) / 2 + (side ? 1.1 + Math.max(0, c) * 1.6 : 0),
      ky = (hipY + fy) / 2 - (side ? 0 : up * 0.3);
    limb([hx0, hipY, kx, ky, fx, fy - 2.4], 5, w.pants, w.pd);
    cx.fillStyle = "#1a1f3a";
    rr(fx - 3.4, fy - 3.4, 8, 5, 2.4);
    cx.fill();
    cx.fillStyle = w.shoe;
    rr(fx - 2.8, fy - 2.9, 6.8, 3.2, 1.6);
    cx.fill();
  };
  const breathe = Math.sin(t / 900 + x) * 0.3,
    sit = !go && (opts.sit || 0) > 0.5;
  // 팔: 어깨-팔꿈치-손. 걸을 때 다리와 반대로 흔든다
  const arm = (s, q) => {
    const sx = s * (side ? 4.6 : 7),
      sy = Y - 1.4;
    if (opts.hand && s === -1) {
      const wv = Math.sin(t / 170) * 3;
      limb([sx, sy, sx - 7, sy - 3, sx - 10 + wv * 0.5, sy - 11], 4.4, w.top, w.dark);
      hand(sx - 10.6 + wv, sy - 15);
      return;
    }
    if (opts.carrying && s === 1) {
      limb([sx, sy, sx + 2.5, sy + 5, sx + 6, sy + 6], 4.4, w.top, w.dark);
      hand(sx + 8.2, sy + 6.4);
      return;
    }
    const ex = sx + s * 1.8 + (side ? q * 2 : 0),
      ey = sy + 5.4,
      hx1 = sx + s * 1.9 + (side ? q * 5.4 + 1 : 0),
      hy1 = sy + 9.6 - (side ? Math.abs(q) * 1.2 : Math.max(0, q) * 3) + breathe;
    limb([sx, sy, ex, ey, hx1, hy1], 4.4, w.top, w.dark);
    hand(hx1 + (side ? q * 0.8 : 0), hy1 + 2.6);
  };
  const typeArm = (s) => {
    const j = Math.sin(t / 130 + s * 2 + x) * 0.7,
      sx = s * 5;
    limb([sx, Y - 1.4, sx + 3.4 + (s > 0 ? 1 : 0), Y + 4.6, 14.4 + s, Y + 3 + j], 4.4, w.top, w.dark);
    hand(16.6 + s, Y + 2.8 + j);
  };
  if (sit) {
    // 의자, 앞으로 굽힌 다리, 자판에 올린 뒤쪽 손
    cx.fillStyle = "#141b36";
    rr(-12.5, Y - 7, 5, 20, 2.5);
    cx.fill();
    rr(-11, Y + 10, 17, 4.4, 2.2);
    cx.fill();
    cx.fillRect(-3.6, Y + 13, 2.4, 7);
    rr(-9, Y + 19.4, 13, 2.6, 1.3);
    cx.fill();
    cx.fillStyle = "#33406a";
    rr(-12.5, Y - 7, 1.6, 20, 0.8);
    cx.fill();
    [2.6, 0].forEach((o) => {
      limb([1 + o, Y + 9, 7.6 + o, Y + 10, 7.4 + o, Y + 18], 5, w.pants, w.pd);
      cx.fillStyle = "#1a1f3a";
      rr(4.6 + o, Y + 17.4, 8, 5, 2.4);
      cx.fill();
      cx.fillStyle = w.shoe;
      rr(5.2 + o, Y + 17.9, 6.8, 3.2, 1.6);
      cx.fill();
    });
    typeArm(1);
  } else {
    if (side) arm(1, sn);
    leg(1, -sn, -cs);
    leg(-1, sn, cs);
  }
  // 몸통
  const tw = side ? 7 : 8.2;
  cx.beginPath();
  cx.moveTo(-tw + 1.6, Y - 5);
  cx.quadraticCurveTo(0, Y - 7, tw - 1.6, Y - 5);
  cx.quadraticCurveTo(tw + 0.6, Y - 2, tw + 0.2, Y + 9);
  cx.quadraticCurveTo(0, Y + 12, -tw - 0.2, Y + 9);
  cx.quadraticCurveTo(-tw - 0.6, Y - 2, -tw + 1.6, Y - 5);
  cx.closePath();
  cx.fillStyle = w.top;
  cx.fill();
  cx.save();
  cx.clip();
  if (w.in) {
    cx.fillStyle = w.in;
    cx.beginPath();
    if (w.kind === "blazer") {
      cx.moveTo(-4, Y - 7);
      cx.lineTo(4, Y - 7);
      cx.lineTo(0, Y + 7);
    } else {
      cx.moveTo(-3.4, Y - 7);
      cx.lineTo(3.4, Y - 7);
      cx.lineTo(2.6, Y + 13);
      cx.lineTo(-2.6, Y + 13);
    }
    cx.closePath();
    cx.fill();
    cx.strokeStyle = w.dark;
    cx.lineWidth = 0.8;
    cx.stroke();
  }
  if (w.kind === "blazer") {
    cx.fillStyle = "#f08fc0";
    cx.beginPath();
    cx.moveTo(-1.6, Y - 4.4);
    cx.lineTo(1.6, Y - 4.4);
    cx.lineTo(0.9, Y + 2.4);
    cx.lineTo(-0.9, Y + 2.4);
    cx.fill();
    cx.fillStyle = w.dark;
    ell(0, Y + 8, 0.8, 0.8);
    cx.fill();
  }
  if (w.kind === "hood" || w.kind === "zip") {
    cx.fillStyle = w.dark;
    cx.fillRect(-10, Y + 8, 20, 0.9);
    if (w.kind === "hood") {
      cx.strokeStyle = w.dark;
      cx.lineWidth = 0.8;
      cx.beginPath();
      cx.moveTo(-4.6, Y + 8);
      cx.lineTo(-3.4, Y + 4.6);
      cx.lineTo(3.4, Y + 4.6);
      cx.lineTo(4.6, Y + 8);
      cx.stroke();
    }
  }
  cx.restore();
  cx.strokeStyle = w.dark;
  cx.lineWidth = 0.9;
  cx.stroke();
  if (w.kind === "hood" || w.kind === "zip") {
    cx.fillStyle = w.top;
    cx.strokeStyle = w.dark;
    ell(0, Y - 4.6, 8.4, 3);
    cx.fill();
    cx.stroke();
  }
  // 크루증 목걸이. 찍을 때는 카드를 손에 들고 센서에 댄다
  const card = (bx, by) => {
    cx.fillStyle = "#ffffff";
    cx.strokeStyle = "#3a4670";
    cx.lineWidth = 0.6;
    rr(bx - 2.6, by, 5.2, 6.4, 1);
    cx.fill();
    cx.stroke();
    cx.fillStyle = a.tone;
    cx.fillRect(bx - 2.6, by + 0.7, 5.2, 1.3);
    cx.fillStyle = "#f3c6a5";
    ell(bx, by + 3.4, 1, 1);
    cx.fill();
    cx.fillStyle = w.top;
    cx.fillRect(bx - 1.4, by + 4.4, 2.8, 1.1);
  };
  const strap = (bx, by) => {
    cx.strokeStyle = "#1b2140";
    cx.lineWidth = 1.7;
    cx.beginPath();
    cx.moveTo(-4, Y - 4.4);
    cx.lineTo(bx, by);
    cx.lineTo(4.2, Y - 4.4);
    cx.stroke();
    cx.strokeStyle = "#e9e2ff";
    cx.lineWidth = 1;
    cx.stroke();
  };
  let reach = 0,
    tx = 0,
    ty = 0;
  if (tag) {
    const e = (t - tag.t) / 1000;
    reach = Math.max(0, Math.min(1, e < 0.35 ? e / 0.35 : e > 1.1 ? (1.5 - e) / 0.4 : 1));
    const dx = Math.abs(tag.x - x),
      dy = tag.y - (Y - 1.4),
      l = Math.hypot(dx, dy) || 1,
      far = Math.min(15, l - 6);
    tx = 0.6 + (5 + (dx / l) * far - 0.6) * reach;
    ty = Y + 1.8 + ((dy / l) * far - 5) * reach;
  }
  if (!tag) {
    strap(0.4, Y + 1.6);
    card(0.4, Y + 1.4);
  }
  if (tag) {
    strap(tx, ty);
    limb([6.6, Y - 1.4, (6.6 + tx) / 2 + 1.2, (Y + ty) / 2 + 3.4, tx, ty + 5], 4.4, w.top, w.dark);
    card(tx, ty - 1.6);
    hand(tx - 0.6, ty + 5.4);
    arm(-1, 0);
  } else if (sit) {
    if (opts.hand) arm(-1, 0);
    else typeArm(-1);
  } else {
    if (!side && (!eat || eat.full)) arm(1, sn);
    arm(-1, -sn);
  }
  cx.imageSmoothingQuality = "high";
  if (im.head.naturalWidth) {
    cx.save();
    cx.translate(sit ? 1 : 0, Y - 5);
    cx.rotate(go ? sn * 0.02 : sit ? 0.05 + Math.sin(t / 1500 + x) * 0.015 : 0);
    if (eat?.chew && !reduce) cx.scale(1 + Math.sin(t / 75) * 0.012, 1 - Math.sin(t / 75) * 0.022);
    if (eat && !eat.full) cx.rotate(eat.food === "boba" ? -0.1 * eat.lift : 0.07 * eat.lift);
    cx.drawImage(im.head, hx, -29, m.w * k, 30);
    if (eat) mouth(MOUTH[id], -2.6, eat, t);
    if (opts.asleep) sleepMask(EYES[id], -7.6, w.top);
    cx.restore();
  }
  if (eat) {
    // 간식을 쥔 손: 가슴 앞에서 입까지 올렸다 내린다
    const mx = MOUTH[id],
      fx = 9 + (mx + 5.4 - 9) * eat.lift,
      fy = Y + 3 + (-10.4 + (eat.food === "boba" ? 7 : 0)) * eat.lift;
    if (!eat.full) {
      limb([7, Y - 1.4, 10.6, Y + 4.4 - eat.lift * 2, fx + 2, fy + 4], 4.4, w.top, w.dark);
      cx.save();
      cx.translate(fx, fy);
      cx.scale(eat.fresh, eat.fresh);
      snack(eat.food, eat.bites, 1.25);
      cx.restore();
      hand(fx + 2.6, fy + 5);
    }
    snackBits(mx, Y - 7.6, eat);
  }
  if (opts.carrying) {
    cx.fillStyle = "#eef3ff";
    rr(11, Y + 0.4, 15, 8.4, 4.2);
    cx.fill();
    cx.fillStyle = a.tone;
    rr(11, Y + 0.4, 7.5, 8.4, 4.2);
    cx.fill();
  }
  cx.restore();
}

/** 휴게실에 있는 크루: 간식을 먹거나, 눕거나, 누워서 마신다. 휴게실에 있지 않으면 false */
export function resting(sp, a, opts, t) {
  const act = restNow(sp, t),
    k = sp.lie * sp.lie * (3 - 2 * sp.lie);
  if (!act && !k) return false;
  const eat = act === "eat" || act === "sip" ? snackNow(sp, t) : null;
  if (eat && act === "sip") eat.food = "boba";
  if (!k) {
    const spot = SPOTS[sp.atSeat ? sp.seat : sp.act];
    alien(sp.x, sp.y, a, { ...opts, eat, look: spot.use === "eat" ? spot.dir : 1 });
    return true;
  }
  const { use, dir, y } = SPOTS[sp.bed],
    look = -dir, // 누우면 얼굴이 위(하늘)를 본다
    asleep = act === "sleep" && k === 1,
    turn = dir * (use === "bed" ? Math.PI / 2 : 1.12) * k;
  cx.save();
  cx.translate(SEATS[sp.bed][0], sp.y - 5 + (y - sp.y + 5) * k);
  cx.rotate(turn);
  cx.scale(1 - 0.08 * k, 1 - 0.08 * k);
  if (use === "bed") {
    cx.save();
    cx.globalAlpha = k;
    cx.fillStyle = "#eef1ff";
    rr(look > 0 ? -16 : 7, -30, 9, 27, 4);
    cx.fill();
    cx.restore();
  }
  alien(0, 5, a, { eat, look, lying: true, asleep });
  if (act === "sleep") blanket(a.tone, look, t, k);
  cx.restore();
  if (asleep) zzz(SEATS[sp.bed][0] + dir * 14, y - 18, t, sp.seat);
  return true;
}

export function holo(id, ix, iy, tone, lit) {
  const t = performance.now();
  cx.save();
  cx.globalAlpha = lit ? 0.95 : 0.45;
  cx.fillStyle = "rgba(111,214,224,.12)";
  rr(ix - 13, iy - 14, 26, 22, 3);
  cx.fill();
  cx.strokeStyle = tone;
  cx.lineWidth = 1.3;
  rr(ix - 13, iy - 14, 26, 22, 3);
  cx.stroke();
  cx.strokeStyle = tone;
  cx.fillStyle = tone;
  cx.lineWidth = 1.4;
  if (id === "predict") {
    cx.beginPath();
    cx.moveTo(ix - 9, iy + 3);
    cx.lineTo(ix - 3, iy - 2);
    cx.lineTo(ix + 1, iy + 1);
    cx.lineTo(ix + 9, iy - 9);
    cx.stroke();
    if (lit) {
      cx.setLineDash([2, 2]);
      cx.beginPath();
      cx.moveTo(ix + 9, iy - 9);
      cx.lineTo(ix + 12, iy - 12 + Math.sin(t / 300) * 2);
      cx.stroke();
      cx.setLineDash([]);
    }
  } else if (id === "stats") {
    cx.beginPath();
    for (let k = 0; k <= 20; k++) {
      const px = ix - 10 + k,
        py = iy + 4 - 12 * Math.exp(-((k - 10) ** 2) / 18);
      k ? cx.lineTo(px, py) : cx.moveTo(px, py);
    }
    cx.stroke();
  } else if (id === "sqld") {
    cx.strokeRect(ix - 9, iy - 10, 18, 14);
    cx.beginPath();
    cx.moveTo(ix - 9, iy - 5.5);
    cx.lineTo(ix + 9, iy - 5.5);
    cx.moveTo(ix - 9, iy - 1);
    cx.lineTo(ix + 9, iy - 1);
    cx.moveTo(ix - 2, iy - 10);
    cx.lineTo(ix - 2, iy + 4);
    cx.stroke();
  } else if (id === "paper") {
    cx.strokeRect(ix - 9, iy - 11, 12, 15);
    cx.beginPath();
    cx.moveTo(ix - 7, iy - 7);
    cx.lineTo(ix + 1, iy - 7);
    cx.moveTo(ix - 7, iy - 3);
    cx.lineTo(ix + 1, iy - 3);
    cx.stroke();
    const mx = ix + 5 + (lit ? Math.sin(t / 400) * 2 : 0);
    cx.beginPath();
    cx.arc(mx, iy + 1, 4, 0, 6.28);
    cx.stroke();
    cx.beginPath();
    cx.moveTo(mx + 3, iy + 4);
    cx.lineTo(mx + 6, iy + 7);
    cx.stroke();
  } else if (id === "finder") {
    cx.strokeRect(ix - 9, iy - 10, 18, 15);
    cx.fillRect(ix - 9, iy - 10, 18, 3.5);
    const hot = lit ? Math.floor(t / 400) % 8 : 5;
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 4; k++) {
        cx.globalAlpha = r * 4 + k === hot ? 1 : 0.35;
        cx.fillRect(ix - 7 + k * 4.2, iy - 4 + r * 4.4, 2.6, 2.6);
      }
  } else {
    cx.font = `10px "IBM Plex Mono", monospace`;
    cx.textBaseline = "top";
    cx.textAlign = "left";
    cx.fillText(">_", ix - 10, iy - 12);
    [
      [-10, -1, 14],
      [-6, 3, 12],
    ].forEach(([dx, dy, w]) => cx.fillRect(ix + dx, iy + dy, w * (lit ? 0.6 + 0.4 * Math.abs(Math.sin(t / 500 + dy)) : 1), 1.6));
  }
  cx.restore();
}

// 책상 위 소품(손에는 들지 않는다)
export function prop(id, x, y) {
  cx.save();
  cx.translate(x, y);
  cx.lineCap = "round";
  cx.lineJoin = "round";
  cx.lineWidth = 1;
  const box = (a, b, w, h, r, f, st) => {
    cx.fillStyle = f;
    rr(a, b, w, h, r);
    cx.fill();
    if (st) {
      cx.strokeStyle = st;
      cx.stroke();
    }
  };
  if (id === "manager") {
    cx.rotate(0.08);
    box(-6, -17, 12, 17, 1.6, "#6d49b8", "#38236b");
    box(-4.6, -14.6, 9.2, 13, 0.8, "#fff");
    box(-2.6, -18.4, 5.2, 3, 1, "#c9d2ea");
    cx.strokeStyle = "#8a5fe0";
    [-11.4, -7.8, -4.2].forEach((q) => {
      cx.beginPath();
      cx.moveTo(-3.6, q);
      cx.lineTo(-2.8, q + 1);
      cx.lineTo(-1.4, q - 1);
      cx.moveTo(0.2, q);
      cx.lineTo(3.4, q);
      cx.stroke();
    });
  } else if (id === "predict") {
    cx.strokeStyle = "#8b96c9";
    cx.lineWidth = 1.4;
    cx.beginPath();
    cx.moveTo(0, -7);
    cx.lineTo(-5, 0);
    cx.moveTo(0, -7);
    cx.lineTo(5, 0);
    cx.moveTo(0, -7);
    cx.lineTo(0, 0);
    cx.stroke();
    cx.lineWidth = 1;
    cx.translate(0, -9.4);
    cx.rotate(-0.55);
    box(-9, -2.2, 9, 4.4, 1.2, "#7f8be0", "#2a3470");
    box(-1, -3, 9.5, 6, 1.2, "#a3aef5", "#2a3470");
    box(7.4, -3.7, 2.6, 7.4, 1, "#4a58b8", "#2a3470");
  } else if (id === "stats") {
    box(-9, -12, 8, 12, 1.4, "#d8f5f0", "#16706b");
    box(-7.6, -10.6, 5.2, 2.8, 0.6, "#7fd6cb");
    cx.fillStyle = "#2faea6";
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) cx.fillRect(-7.5 + q * 1.9, -6.6 + r * 2, 1.2, 1.2);
    box(1, -15, 13, 15, 1, "#f5f8ff", "#5b8f97");
    [
      ["#7fb2ff", 4],
      ["#2faea6", 6.4],
      ["#ffb547", 8.6],
      ["#ff7a59", 11],
    ].forEach(([c, h], k) => {
      cx.fillStyle = c;
      cx.fillRect(2.6 + k * 2.6, -1.6 - h, 1.8, h);
    });
  } else if (id === "sqld") {
    [0, 1, 2].forEach((k) => {
      cx.fillStyle = ["#2a62c8", "#3a7be8", "#5a9bff"][k];
      cx.strokeStyle = "#173a80";
      cx.beginPath();
      cx.ellipse(-4, -2 - k * 4.4, 6.4, 2, 0, 0, 6.3);
      cx.fill();
      cx.stroke();
      cx.fillRect(-10.4, -5.6 - k * 4.4, 12.8, 3.6);
      cx.beginPath();
      cx.ellipse(-4, -5.6 - k * 4.4, 6.4, 2, 0, 0, 6.3);
      cx.fill();
      cx.stroke();
    });
    cx.strokeStyle = "#dfe7ff";
    cx.lineWidth = 1.6;
    cx.fillStyle = "rgba(160,205,255,.45)";
    ell(8.4, -7, 3.8, 3.8);
    cx.fill();
    cx.stroke();
    cx.beginPath();
    cx.moveTo(10.8, -4);
    cx.lineTo(13.4, -0.6);
    cx.stroke();
  } else if (id === "python") {
    box(-8.5, -11.5, 17, 10.5, 1.2, "#1b2a22", "#9aa6c4");
    cx.strokeStyle = "#6fe08a";
    cx.beginPath();
    cx.moveTo(-5.6, -8.4);
    cx.lineTo(-3.8, -6.6);
    cx.lineTo(-5.6, -4.8);
    cx.moveTo(-1.8, -4.8);
    cx.lineTo(3.4, -4.8);
    cx.stroke();
    box(-10, -1.4, 20, 2, 1, "#c2cbe0", "#5b678c");
  } else if (id === "paper") {
    cx.save();
    cx.rotate(0.1);
    box(-3, -14.6, 11, 14, 0.8, "#e4d3c2", "#7a4a2a");
    cx.restore();
    box(-6, -15, 11, 15, 0.8, "#fffaf3", "#7a4a2a");
    cx.fillStyle = "#e08a4a";
    ell(-2.4, -11, 2, 2);
    cx.fill();
    cx.strokeStyle = "#b9a48f";
    cx.lineWidth = 0.8;
    [
      [1, -12.4],
      [1, -10],
      [-4, -6.8],
      [-4, -4.6],
      [-4, -2.4],
    ].forEach(([q, z]) => {
      cx.beginPath();
      cx.moveTo(q, z);
      cx.lineTo(3.4, z);
      cx.stroke();
    });
  } else if (id === "finder") {
    box(-8, -14, 16, 14, 1.4, "#fffaf6", "#8c2410");
    cx.fillStyle = "#e8452a";
    rr(-8, -14, 16, 4.6, 1.4);
    cx.fill();
    cx.strokeStyle = "#dfe7ff";
    cx.beginPath();
    cx.moveTo(-4, -15.4);
    cx.lineTo(-4, -12.6);
    cx.moveTo(4, -15.4);
    cx.lineTo(4, -12.6);
    cx.stroke();
    for (let r = 0; r < 3; r++)
      for (let q = 0; q < 5; q++) {
        cx.fillStyle = r === 1 && q === 3 ? "#e8452a" : "#d3c6be";
        cx.fillRect(-6.4 + q * 2.7, -8 + r * 2.6, 1.7, 1.5);
      }
  }
  cx.restore();
}

export function captainBack() {
  cx.fillStyle = "#2b3658";
  rr(MGR.x - 30, MGR.y - 84, 60, 50, 14);
  cx.fill();
  cx.fillStyle = "#ffb547";
  cx.globalAlpha = 0.6;
  rr(MGR.x - 30, MGR.y - 84, 60, 4, 2);
  cx.fill();
  cx.globalAlpha = 1;
}

export function captainFront(active) {
  const x = MGR.x,
    y = MGR.y,
    t = performance.now();
  lamp("manager", x, y, 200, active);
  prop("manager", x + 36, y - 15);
  cx.fillStyle = "rgba(0,0,0,.32)";
  rr(x - 98, y + 12, 196, 30, 6);
  cx.fill();
  cx.fillStyle = "#33406a";
  rr(x - 96, y - 16, 192, 34, 10);
  cx.fill();
  lampTop("manager", x - 96, y - 16, 192, 34, 10);
  cx.fillStyle = "#262f50";
  rr(x - 96, y + 12, 192, 18, 6);
  cx.fill();
  cx.save();
  cx.shadowColor = LAMP.manager;
  cx.shadowBlur = 10;
  cx.fillStyle = LAMP.manager;
  cx.fillRect(x - 86, y + 14, 172, 2);
  cx.restore();
  // radar
  const rx = x + 64,
    ry = y - 1;
  cx.fillStyle = "#0c1226";
  ell(rx, ry, 13, 13);
  cx.fill();
  cx.strokeStyle = "rgba(95,211,176,.6)";
  cx.lineWidth = 1;
  ell(rx, ry, 13, 13);
  cx.stroke();
  ell(rx, ry, 7, 7);
  cx.stroke();
  const ang = reduce ? 0 : t / (active ? 400 : 1600);
  cx.strokeStyle = "#5fd3b0";
  cx.lineWidth = 1.6;
  cx.beginPath();
  cx.moveTo(rx, ry);
  cx.lineTo(rx + Math.cos(ang) * 12, ry + Math.sin(ang) * 12);
  cx.stroke();
  SUBJECT_CREW.forEach((a, i) => {
    cx.fillStyle = states[a.id]?.state === "running" ? a.tone : "rgba(154,166,196,.5)";
    ell(rx + Math.cos(i * 1.6 + 1) * 8, ry + Math.sin(i * 1.6 + 1) * 8, 1.6, 1.6);
    cx.fill();
  });
  // calendar screen
  cx.fillStyle = "#0c1226";
  rr(x - 82, y - 12, 34, 24, 4);
  cx.fill();
  cx.fillStyle = "#ffb547";
  cx.fillRect(x - 82, y - 12, 34, 4);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 5; c++) {
      cx.fillStyle = r * 5 + c === 7 ? "#ffb547" : "rgba(154,166,196,.5)";
      cx.fillRect(x - 79 + c * 6.2, y - 5 + r * 5, 3.4, 2.6);
    }
  // keyboard
  cx.fillStyle = "#1a2240";
  rr(x - 30, y - 9, 60, 16, 4);
  cx.fill();
  for (let k = 0; k < 9; k++) {
    cx.fillStyle = active && (k + Math.floor(t / 200)) % 4 === 0 ? "#ffb547" : "#3a4670";
    cx.fillRect(x - 26 + k * 6.2, y - 5, 4.4, 3);
    cx.fillRect(x - 26 + k * 6.2, y + 0, 4.4, 3);
  }
  monitor(x - 47, y + 1, "manager", active);
  cx.textAlign = "center";
  cx.textBaseline = "top";
  cx.font = `14px ${DISPLAY}`;
  cx.fillStyle = "#ffb547";
  cx.fillText("학습 총괄 매니저", x, y + 38);
  cx.font = `11.5px ${FONT}`;
  cx.fillStyle = "#9aa6c4";
  cx.fillText(CREW.manager.name, x, y + 57);
  cx.textAlign = "left";
}

export function plates() {}
export function bubbleFor(sp, nowT) {
  const s = states[sp.id] || { state: "idle" };
  if (sp.flash && sp.flash.until > nowT) return [sp.flash.text, sp.flash.kind];
  if (sp.say) return [sp.say];
  if (sp === mgr) return sp.status && atHome(sp) ? [sp.status] : [];
  if (s.state === "running" && atHome(sp)) {
    const stp = s.task?.steps,
      txt = stp && stp.length ? stp[stp.length - 1].text : "작업 중";
    return [flow.offMode ? `야근 · ${txt}` : txt];
  }
  if (s.state === "queued" && atHome(sp)) return [s.task?.no > 1 ? `${s.task.no}번째 차례 기다리는 중` : "차례를 기다리는 중"];
  return [];
}
