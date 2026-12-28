import { cx } from "../canvas.js";
import { SEATS, SPOTS } from "../map.js";
import { people, reduce } from "../state.js";
import { ell, rr } from "./shapes.js";

// 우기 지시(2026-12-28): 휴게실에서 간식을 충전하고 누워서 쉰다. 간식은 한 입씩 베어 물고 오물오물 씹는다.
const BITES = 4,
  BITE_T = 2500, // 한 입에 걸리는 시간
  SNACK_T = BITE_T * (BITES + 1); // 네 입 먹고, 한 번 만족하고, 새 간식
const MENU = ["donut", "onigiri", "boba", "skewer", "burger", "icecream", "cookie"];
const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => v * v * (3 - 2 * v);

/** 간식을 먹는 지금 순간: 무엇을, 몇 입째, 손이 얼마나 올라갔는지(lift), 입을 벌렸는지(open), 씹는 중인지(chew) */
export function snackNow(sp, now) {
  const e = reduce ? BITE_T * 0.8 : Math.max(0, now - sp.actAt) + sp.seat * 700,
    turn = Math.floor(e / SNACK_T),
    n = Math.floor((e % SNACK_T) / BITE_T),
    f = (e % BITE_T) / BITE_T,
    food = MENU[(turn + sp.seat * 2) % MENU.length];
  if (n === BITES) return { food, bites: BITES, full: true, f, lift: 0, open: 0, chew: 0, fresh: 0 };
  return {
    food,
    f,
    bites: n + (f > 0.34 ? 1 : 0),
    lift: f < 0.3 ? ease(f / 0.3) : f < 0.42 ? 1 : ease(clamp(1 - (f - 0.42) / 0.2)),
    open: f > 0.18 && f < 0.34 ? 1 : 0,
    chew: f > 0.42 && f < 0.94 ? 1 : 0,
    fresh: n === 0 ? clamp(f / 0.14) : 1,
  };
}

/** 지금 휴게실에서 무엇을 하는지. 걷는 중이거나 휴게실 밖이면 null */
export function restNow(sp, now) {
  const spot = sp.atSeat ? sp.seat : sp.act;
  if (spot == null || sp.moving) return null;
  const { use } = SPOTS[spot],
    e = now - sp.actAt;
  if (use === "eat") return "eat";
  // 침대에서는 간식을 하나 먹고 눕는다. 산책 중에 들른 크루는 바로 눕는다.
  if (use === "bed") return sp.atSeat && e < SNACK_T ? "eat" : "sleep";
  return e % 46000 < SNACK_T * 2 ? "sip" : "sleep";
}
export const isLying = (sp, now) => {
  const r = restNow(sp, now);
  return r === "sleep" || r === "sip";
};

const outline = (c, w = 0.8) => {
  cx.strokeStyle = c;
  cx.lineWidth = w;
  cx.stroke();
};

const DRAW = {
  donut() {
    cx.fillStyle = "#e0a45c";
    ell(0, 0, 6.2, 6);
    cx.fill();
    outline("#8f5a26");
    cx.fillStyle = "#ff9cc4";
    ell(0, -0.6, 5.2, 4.8);
    cx.fill();
    ["#fff3a8", "#8fe0ff", "#ffffff", "#b9ff9e", "#fff3a8"].forEach((c, k) => {
      cx.fillStyle = c;
      cx.fillRect(Math.cos(k * 1.26) * 3.7 - 0.7, Math.sin(k * 1.26) * 3.4 - 1, 1.5, 0.9);
    });
    cx.fillStyle = "#4a2f3e";
    ell(0, -0.2, 1.7, 1.5);
    cx.fill();
  },
  onigiri() {
    cx.beginPath();
    cx.moveTo(-1.2, -6);
    cx.quadraticCurveTo(0, -7, 1.2, -6);
    cx.lineTo(6.2, 3.4);
    cx.quadraticCurveTo(6.6, 5.4, 4.6, 5.4);
    cx.lineTo(-4.6, 5.4);
    cx.quadraticCurveTo(-6.6, 5.4, -6.2, 3.4);
    cx.closePath();
    cx.fillStyle = "#ffffff";
    cx.fill();
    outline("#9aa3b8");
    cx.fillStyle = "#1d3a2c";
    cx.fillRect(-2.6, 0.2, 5.2, 5);
    cx.fillStyle = "#ff8a5c";
    ell(0, -2.6, 1.2, 1);
    cx.fill();
  },
  burger() {
    cx.fillStyle = "#c98236";
    rr(-6.2, 2.2, 12.4, 3.4, 1.6);
    cx.fill();
    cx.fillStyle = "#6a3a20";
    rr(-6.4, 0.2, 12.8, 2.6, 1.2);
    cx.fill();
    cx.fillStyle = "#ffd24a";
    cx.fillRect(-6, -0.6, 12, 1.2);
    cx.fillStyle = "#6fce5a";
    rr(-6.8, -1.8, 13.6, 1.8, 0.9);
    cx.fill();
    cx.fillStyle = "#e09a48";
    cx.beginPath();
    cx.moveTo(-6.2, -1.6);
    cx.quadraticCurveTo(-5.6, -6.6, 0, -6.6);
    cx.quadraticCurveTo(5.6, -6.6, 6.2, -1.6);
    cx.closePath();
    cx.fill();
    cx.fillStyle = "#fff0cc";
    [-3, 0, 2.8].forEach((x, k) => cx.fillRect(x, k % 2 ? -5.4 : -4.2, 1.2, 0.8));
  },
  skewer() {
    cx.strokeStyle = "#d9b98a";
    cx.lineWidth = 1.1;
    cx.beginPath();
    cx.moveTo(0, -7);
    cx.lineTo(0, 9);
    cx.stroke();
    [-5, -1.4, 2.2].forEach((y) => {
      cx.fillStyle = "#e8482c";
      rr(-3.6, y - 1.6, 7.2, 3.2, 1.5);
      cx.fill();
      cx.fillStyle = "rgba(255,225,190,.75)";
      cx.fillRect(-2, y - 1, 3, 0.8);
    });
  },
  icecream() {
    cx.fillStyle = "#e0a45c";
    cx.beginPath();
    cx.moveTo(-3.6, 0.6);
    cx.lineTo(3.6, 0.6);
    cx.lineTo(0, 8.6);
    cx.closePath();
    cx.fill();
    outline("#a86f30", 0.6);
    cx.fillStyle = "#b8f0d8";
    ell(0, -1.4, 4.4, 3.4);
    cx.fill();
    cx.fillStyle = "#fff0f6";
    ell(0, -4.8, 3.4, 2.9);
    cx.fill();
    cx.fillStyle = "#ff5c7c";
    ell(0.4, -7.6, 1.2, 1.2);
    cx.fill();
  },
  cookie() {
    cx.fillStyle = "#d79a55";
    ell(0, 0, 6, 5.8);
    cx.fill();
    outline("#94612c");
    cx.fillStyle = "#4b2a18";
    [
      [-2.6, -2.4],
      [1.8, -3],
      [3, 1.2],
      [-0.6, 0.6],
      [-3, 2.4],
      [1.2, 3.8],
    ].forEach(([x, y]) => {
      ell(x, y, 1, 0.9);
      cx.fill();
    });
  },
};

function boba(left) {
  cx.strokeStyle = "#ff8ab0";
  cx.lineWidth = 1.5;
  cx.beginPath();
  cx.moveTo(1, 2);
  cx.lineTo(-1.6, -8);
  cx.stroke();
  cx.save();
  cx.beginPath();
  cx.moveTo(-4.4, -4);
  cx.lineTo(4.4, -4);
  cx.lineTo(3.4, 7.4);
  cx.lineTo(-3.4, 7.4);
  cx.closePath();
  cx.fillStyle = "rgba(235,242,255,.45)";
  cx.fill();
  outline("#dfe7ff", 0.7);
  cx.clip();
  cx.fillStyle = "#d9a878";
  cx.fillRect(-5, 7.4 - 10 * left, 10, 10 * left);
  cx.fillStyle = "#3b2320";
  for (let k = 0; k < 7; k++) {
    ell(-2.6 + (k % 4) * 1.8, 6.2 - Math.floor(k / 4) * 1.9, 0.85, 0.85);
    cx.fill();
  }
  cx.restore();
  cx.fillStyle = "#f4f7ff";
  rr(-5, -5, 10, 1.7, 0.8);
  cx.fill();
}

/** 간식 하나. 베어 문 만큼 잇자국이 남는다. */
export function snack(food, bites, size = 1) {
  cx.save();
  cx.scale(size, size);
  if (food === "boba") boba(1 - bites / BITES);
  else {
    if (bites) {
      // 막대 간식과 아이스크림은 위에서부터, 나머지는 입 쪽(왼쪽)에서부터 물결 모양으로 베어 낸다
      const down = food === "skewer" || food === "icecream",
        e = down ? -9 + bites * (food === "skewer" ? 3.4 : 4.2) : -6.8 + bites * 3.1;
      if (down) cx.rotate(Math.PI / 2);
      cx.beginPath();
      cx.moveTo(20, -10);
      cx.lineTo(e, -10);
      for (let q = -8; q <= 8; q += 4) cx.arc(e, q, 2, -Math.PI / 2, Math.PI / 2);
      cx.lineTo(20, 10);
      cx.closePath();
      cx.clip();
      if (down) cx.rotate(-Math.PI / 2);
    }
    DRAW[food]();
  }
  cx.restore();
}

/** 입: 베어 물기 직전에 벌리고, 씹는 동안 볼이 볼록해진다. (얼굴 그림의 입 자리 기준) */
export function mouth(mx, my, s, t) {
  if (s.open) {
    cx.fillStyle = "#7c2b34";
    ell(mx, my, 2.7, 2.9);
    cx.fill();
    cx.fillStyle = "#ff8f97";
    ell(mx, my + 1.3, 1.7, 1.1);
    cx.fill();
  }
  if (s.chew) {
    const q = reduce ? 0.5 : (Math.sin(t / 75) + 1) / 2;
    cx.fillStyle = "#ffcfb8";
    ell(mx - 5.4, my - 0.4, 3 + q * 0.9, 2.6 + q * 0.6);
    cx.fill();
    cx.fillStyle = "rgba(255,120,120,.45)";
    ell(mx - 5.6, my - 0.7, 2, 1.3);
    cx.fill();
    cx.fillStyle = "#fbdcc4";
    ell(mx, my, 2.8, 2);
    cx.fill();
    cx.strokeStyle = "#9c4a44";
    cx.lineWidth = 1;
    cx.beginPath();
    cx.moveTo(mx - 1.6 + q * 0.5, my + 0.2);
    cx.quadraticCurveTo(mx, my + (q - 0.5) * 2.4, mx + 1.6 - q * 0.5, my + 0.2);
    cx.stroke();
  }
}

/** 베어 물 때 떨어지는 부스러기, 다 먹었을 때 반짝임 */
export function snackBits(mx, my, s) {
  if (reduce) return;
  if (s.full) {
    const a = Math.sin(Math.min(1, s.f * 1.25) * Math.PI);
    if (a <= 0) return;
    cx.save();
    cx.globalAlpha = a;
    [
      [-15, -14, 2.6, "#ffe27a"],
      [14, -18, 3.2, "#ffe27a"],
      [17, -6, 2, "#ffffff"],
    ].forEach(([x, y, q, c], k) => {
      const z = q * (0.8 + 0.3 * Math.sin(s.f * 20 + k * 2));
      cx.fillStyle = c;
      cx.beginPath();
      for (let i = 0; i < 8; i++) {
        const u = (i * Math.PI) / 4,
          r = i % 2 ? z * 0.3 : z;
        cx.lineTo(mx + x + Math.cos(u) * r, my + y - s.f * 4 + Math.sin(u) * r);
      }
      cx.closePath();
      cx.fill();
    });
    cx.restore();
    return;
  }
  const u = (s.f - 0.34) / 0.34;
  if (u <= 0 || u >= 1 || s.food === "boba") return;
  cx.save();
  cx.globalAlpha = 1 - u * u;
  for (let k = 0; k < 6; k++) {
    cx.fillStyle = k % 2 ? "#ffe2ad" : "#d79a55";
    const x = mx + 2 + (k - 2.5) * (0.8 + u * 2.6),
      y = my + 1 - Math.sin(u * 2.4) * (3 + (k % 3) * 1.6) + u * u * 15;
    cx.fillRect(x, y, 1.3, 1.3);
  }
  cx.restore();
}

/** 수면 안대 */
export function sleepMask(x, y, tone) {
  cx.fillStyle = tone;
  rr(x - 8.6, y - 3.4, 17.2, 7, 3.4);
  cx.fill();
  outline("rgba(10,14,40,.55)", 0.7);
  cx.strokeStyle = "#ffffff";
  cx.lineWidth = 0.9;
  [-4, 4].forEach((q) => {
    cx.beginPath();
    cx.arc(x + q, y - 0.8, 2, 0.35, Math.PI - 0.35);
    cx.stroke();
  });
}

/** 담요: 숨 쉴 때마다 조금씩 오르내린다. 누운 크루와 같은 방향으로 그린다. */
export function blanket(tone, look, t, k) {
  const b = reduce ? 0 : Math.sin(t / 900) * 0.7;
  cx.save();
  cx.globalAlpha = k;
  cx.beginPath();
  cx.moveTo(-9 * look, 2);
  cx.quadraticCurveTo(2 * look, 0.4, (10.5 + b) * look, 2.4);
  cx.quadraticCurveTo((12.4 + b) * look, 14, 8.6 * look, 30);
  cx.lineTo(-8.6 * look, 30);
  cx.closePath();
  cx.fillStyle = "#e9ecff";
  cx.fill();
  cx.clip();
  cx.fillStyle = tone;
  cx.globalAlpha = k * 0.85;
  cx.fillRect(-16, 5.4, 32, 30);
  cx.globalAlpha = k * 0.5;
  cx.fillStyle = "#ffffff";
  [10, 16, 22].forEach((y) => cx.fillRect(-16, y, 32, 1.1));
  cx.restore();
}

export function zzz(x, y, t, seed) {
  cx.save();
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  for (let k = 0; k < 3; k++) {
    const u = reduce ? 0.3 + k * 0.25 : (t / 2800 + k / 3 + seed * 0.17) % 1;
    cx.globalAlpha = Math.sin(u * Math.PI) * 0.95;
    cx.fillStyle = "#dfe7ff";
    cx.font = `${7 + u * 6}px "Orbitron", sans-serif`;
    cx.fillText("z", x + u * 11 + Math.sin(u * 7 + seed) * 2, y - u * 24);
  }
  cx.restore();
}

// 자리에 크루가 있으면 그 크루
const userOf = (spot) => people.find((sp) => !sp.moving && !sp.gone && (sp.atSeat ? sp.seat === spot : sp.act === spot));

/** 왼쪽 음료 기계와 오른쪽 간식 충전기. 크루가 먹는 만큼 충전 칸이 찬다. */
export function machine(spot, t) {
  const left = spot === 3,
    x = left ? 775 : 919,
    y = 466,
    c = left ? "#6fd6e0" : "#ffb547",
    sp = userOf(spot),
    s = sp && snackNow(sp, t),
    glow = reduce ? 0.8 : 0.65 + 0.35 * Math.sin(t / (sp ? 260 : 1100));
  cx.fillStyle = "rgba(0,0,0,.35)";
  ell(x + 9, y + 47, 12, 3);
  cx.fill();
  cx.save();
  cx.shadowColor = c;
  cx.shadowBlur = sp ? 12 : 5;
  cx.fillStyle = left ? "#1c3a5e" : "#4a2a63";
  rr(x, y, 18, 46, 4);
  cx.fill();
  cx.restore();
  rr(x, y, 18, 46, 4);
  outline(c, 1);
  cx.fillStyle = "#070b22";
  rr(x + 2.4, y + 8, 13.2, 21, 2);
  cx.fill();
  // 위쪽 표시: 번개(충전)
  cx.globalAlpha = glow;
  cx.fillStyle = c;
  cx.beginPath();
  [
    [10, 1.2],
    [6.4, 4.8],
    [8.8, 4.8],
    [8, 7.4],
    [11.6, 3.6],
    [9.2, 3.6],
  ].forEach(([a, b]) => cx.lineTo(x + a, y + b));
  cx.closePath();
  cx.fill();
  cx.globalAlpha = 1;
  if (left) {
    // 음료 기계: 컵에 음료가 떨어진다
    cx.save();
    cx.translate(x + 9, y + 21);
    snack("boba", 0, 0.78);
    cx.restore();
    if (!reduce && sp) {
      cx.fillStyle = "#e8bd92";
      for (let k = 0; k < 2; k++) cx.fillRect(x + 8.4, y + 9 + ((t / 60 + k * 4) % 8), 1.3, 2.4);
    }
  } else {
    ["donut", "onigiri", "cookie", "burger", "icecream", "donut"].forEach((f, k) => {
      cx.save();
      cx.translate(x + 5.6 + (k % 2) * 6.8, y + 11.6 + Math.floor(k / 2) * 6.8);
      snack(f, 0, 0.42);
      cx.restore();
    });
  }
  // 충전 칸 넷
  const n = !sp ? 0 : s.full ? BITES : s.bites;
  for (let k = 0; k < BITES; k++) {
    cx.fillStyle = k < n ? "#7dffb0" : "rgba(160,175,220,.25)";
    rr(x + 2.6 + k * 3.3, y + 32, 2.5, 4, 0.7);
    cx.fill();
  }
  cx.fillStyle = "#050818";
  rr(x + 3, y + 38.4, 12, 4.6, 1.4);
  cx.fill();
}

/** 앞쪽 누워 쉬는 의자(머리 쪽이 높다) */
export function lounger(spot) {
  const [x] = SEATS[spot],
    { dir } = SPOTS[spot];
  cx.save();
  cx.translate(x, 531);
  cx.scale(-dir, 1); // 머리가 왼쪽인 모양으로 그린다
  cx.fillStyle = "rgba(0,0,0,.35)";
  ell(0, 14, 27, 3);
  cx.fill();
  cx.strokeStyle = "#8ea2ff";
  cx.lineWidth = 1.4;
  cx.beginPath();
  cx.moveTo(-16, 3);
  cx.lineTo(-19, 14);
  cx.moveTo(14, 11);
  cx.lineTo(17, 14);
  cx.stroke();
  cx.beginPath();
  cx.moveTo(-29, -14);
  cx.quadraticCurveTo(-30, -19, -25, -17);
  cx.lineTo(27, 7);
  cx.quadraticCurveTo(31, 10, 26, 12);
  cx.lineTo(6, 11);
  cx.quadraticCurveTo(-18, 9, -29, -14);
  cx.closePath();
  cx.fillStyle = "#33409a";
  cx.fill();
  outline("rgba(160,178,255,.75)", 1);
  cx.strokeStyle = "rgba(200,212,255,.35)";
  cx.lineWidth = 0.8;
  [-14, -2, 10].forEach((q) => {
    cx.beginPath();
    cx.moveTo(q, -11 + (q + 14) * 0.46);
    cx.lineTo(q - 2.4, 0 + (q + 14) * 0.34);
    cx.stroke();
  });
  cx.restore();
}
