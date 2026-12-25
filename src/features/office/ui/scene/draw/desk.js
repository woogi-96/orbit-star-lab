import { handsUp } from "../../../../talk/service/talk.js";
import { DISPLAY, FONT } from "../art.js";
import { cx } from "../canvas.js";
import { DESKS, LAMP, LTABLE, MGR, SEATS } from "../map.js";
import { reduce, sprites } from "../state.js";
import { eaters, holo, plate, prop } from "./people.js";
import { ell, rr } from "./shapes.js";

export function lamp(id, x, y, w, lit) {
  const c = LAMP[id],
    a = (lit ? 0.62 : 0.46) + (reduce ? 0 : 0.05 * Math.sin(performance.now() / 1700 + x)),
    hex = (v) =>
      c +
      Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, "0");
  cx.save();
  cx.translate(x, y + 12);
  cx.scale(1, 0.5);
  const R = w * 0.74,
    g = cx.createRadialGradient(0, 0, w * 0.12, 0, 0, R);
  g.addColorStop(0, hex(a));
  g.addColorStop(0.55, hex(a * 0.42));
  g.addColorStop(1, hex(0));
  cx.fillStyle = g;
  cx.fillRect(-R, -R, R * 2, R * 2);
  cx.restore();
}

export function lampTop(id, x, y, w, h, r) {
  const c = LAMP[id],
    g = cx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, c + "59");
  g.addColorStop(0.6, c + "1f");
  g.addColorStop(1, c + "0d");
  cx.fillStyle = g;
  rr(x, y, w, h, r);
  cx.fill();
}

// 옆에서 본 모니터: 화면은 크루 쪽(왼쪽)을 향한다
export function monitor(x, y, id, lit) {
  const c = LAMP[id];
  cx.fillStyle = "#0d1329";
  rr(x - 1, y - 6, 12, 3.4, 1.6);
  cx.fill();
  cx.fillRect(x + 3.6, y - 12, 2.6, 8);
  cx.fillStyle = "#10172f";
  cx.strokeStyle = "#46558a";
  cx.lineWidth = 1;
  cx.beginPath();
  cx.moveTo(x, y - 27);
  cx.lineTo(x + 11, y - 31);
  cx.lineTo(x + 11, y - 9);
  cx.lineTo(x, y - 8);
  cx.closePath();
  cx.fill();
  cx.stroke();
  cx.strokeStyle = lit ? "#8ff5da" : c;
  cx.lineWidth = 1.8;
  cx.beginPath();
  cx.moveTo(x - 0.4, y - 26.4);
  cx.lineTo(x - 0.4, y - 8.6);
  cx.stroke();
  const g = cx.createLinearGradient(x, 0, x - 20, 0);
  g.addColorStop(0, c + "55");
  g.addColorStop(1, c + "00");
  cx.fillStyle = g;
  cx.beginPath();
  cx.moveTo(x, y - 27);
  cx.lineTo(x - 20, y - 32);
  cx.lineTo(x - 20, y - 2);
  cx.lineTo(x, y - 8);
  cx.closePath();
  cx.fill();
}

// 새 답장이 온 크루의 모니터: 화면이 깜빡이고 둘레에 별빛이 돈다. 퇴근 뒤 어두운 화면에서도 보이게 맨 위에 그린다.
function monitorCall(x, y, id, t) {
  const c = LAMP[id],
    b = reduce ? 0.85 : 0.5 + 0.5 * Math.sin(t / 190),
    mx = x + 5,
    my = y - 19;
  cx.save();
  cx.globalCompositeOperation = "lighter";
  const g = cx.createRadialGradient(mx, my, 2, mx, my, 40);
  g.addColorStop(0, c);
  g.addColorStop(1, c + "00");
  cx.globalAlpha = 0.2 + 0.45 * b;
  cx.fillStyle = g;
  cx.fillRect(mx - 40, my - 40, 80, 80);
  cx.restore();
  cx.save();
  cx.shadowColor = c;
  cx.shadowBlur = 8 + 14 * b;
  cx.beginPath();
  cx.moveTo(x, y - 27);
  cx.lineTo(x + 11, y - 31);
  cx.lineTo(x + 11, y - 9);
  cx.lineTo(x, y - 8);
  cx.closePath();
  cx.fillStyle = c;
  cx.globalAlpha = 0.35 + 0.65 * b;
  cx.fill();
  cx.fillStyle = "#ffffff";
  cx.globalAlpha = 0.1 + 0.6 * b;
  cx.fill();
  cx.globalAlpha = 1;
  cx.strokeStyle = "#ffffff";
  cx.lineWidth = 1.3;
  cx.stroke();
  cx.restore();
  [
    [-9, -33, 0],
    [17, -36, 1.7],
    [22, -19, 3.3],
    [3, -43, 4.6],
  ].forEach(([dx, dy, p]) => {
    const k = reduce ? 0.8 : Math.max(0, Math.sin(t / 260 + p)),
      q = 1.4 + 4 * k;
    if (k < 0.05) return;
    cx.globalAlpha = k;
    cx.fillStyle = "#fffbe6";
    cx.beginPath();
    for (let i = 0; i < 8; i++) {
      const u = (i * Math.PI) / 4,
        e = i % 2 ? q * 0.26 : q;
      cx.lineTo(x + dx + Math.cos(u) * e, y + dy + Math.sin(u) * e);
    }
    cx.closePath();
    cx.fill();
  });
  cx.globalAlpha = 1;
}

export function monitorCalls(t) {
  handsUp.forEach((id) => {
    if (id === "manager") {
      monitorCall(MGR.x - 47, MGR.y + 1, id, t);
      return;
    }
    const i = sprites.findIndex((sp) => sp.id === id);
    if (i >= 0) monitorCall(DESKS[i][0] - 32, DESKS[i][1] + 1, id, t);
  });
}

export function console_(x, y, a, lit) {
  lamp(a.id, x, y, 150, lit);
  prop(a.id, x + 12, y - 17);
  cx.fillStyle = "rgba(0,0,0,.32)";
  rr(x - 72, y + 10, 144, 30, 6);
  cx.fill();
  cx.fillStyle = "#2b3658";
  rr(x - 70, y - 18, 140, 34, 8);
  cx.fill();
  lampTop(a.id, x - 70, y - 18, 140, 34, 8);
  cx.fillStyle = "#212b48";
  rr(x - 70, y + 10, 140, 20, 6);
  cx.fill();
  cx.save();
  cx.shadowColor = LAMP[a.id];
  cx.shadowBlur = 10;
  cx.fillStyle = LAMP[a.id];
  cx.globalAlpha = lit ? 1 : 0.8;
  cx.fillRect(x - 60, y + 14, 120, 2);
  cx.restore();
  // keyboard panel
  cx.fillStyle = "#1a2240";
  rr(x - 26, y - 10, 52, 18, 4);
  cx.fill();
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 7; k++) {
      const on = lit && (k + r + Math.floor(performance.now() / 180)) % 5 === 0;
      cx.fillStyle = on ? a.tone : "#3a4670";
      cx.fillRect(x - 22 + k * 6.6, y - 7 + r * 5, 4.4, 3);
    }
  holo(a.id, x + 48, y - 4, a.tone, lit);
  monitor(x - 32, y + 1, a.id, lit);
  // status light (왼쪽에 크루가 앉으므로 책상 앞면 오른쪽에 둔다)
  const lx = x + 60,
    ly = y + 22;
  if (lit) {
    const g = cx.createRadialGradient(lx, ly, 0, lx, ly, 26);
    g.addColorStop(0, "rgba(95,211,176,.45)");
    g.addColorStop(1, "rgba(95,211,176,0)");
    cx.fillStyle = g;
    cx.fillRect(lx - 26, ly - 26, 52, 52);
  }
  cx.fillStyle = lit ? (Math.floor(performance.now() / 500) % 2 ? "#5fd3b0" : "#9ff0d6") : "#3a4670";
  ell(lx, ly, 3, 3);
  cx.fill();
  cx.textAlign = "center";
  cx.textBaseline = "top";
  cx.font = `14px ${DISPLAY}`;
  cx.fillStyle = a.tone;
  cx.fillText(a.subj, x, y + 40);
  cx.font = `11.5px ${FONT}`;
  cx.fillStyle = "#9aa6c4";
  cx.fillText(a.name, x, y + 59);
  cx.textAlign = "left";
}

export function loungeSofa() {
  cx.fillStyle = "#24317c";
  rr(784, 459, 144, 22, 6);
  cx.fill();
  cx.fillStyle = "#151e56";
  rr(784, 473, 144, 9, 4);
  cx.fill();
  cx.fillStyle = "#121a52";
  cx.beginPath();
  cx.moveTo(795, 457);
  cx.quadraticCurveTo(856, 453, 918, 457);
  cx.quadraticCurveTo(923, 470, 917, 480);
  cx.quadraticCurveTo(888, 476, 862, 482);
  cx.quadraticCurveTo(830, 477, 798, 481);
  cx.quadraticCurveTo(790, 470, 795, 457);
  cx.fill();
  cx.strokeStyle = "rgba(160,175,255,.5)";
  cx.lineWidth = 0.8;
  cx.stroke();
  cx.fillStyle = "#f0dcae";
  [
    [806, 473, 2.2],
    [832, 471, 1.4],
    [846, 477, 2],
    [872, 472, 2.2],
    [893, 476, 1.4],
    [909, 470, 2],
  ].forEach(([x, y, q]) => {
    cx.beginPath();
    for (let k = 0; k < 10; k++) {
      const u = (k * Math.PI) / 5 - Math.PI / 2,
        e = k % 2 ? q * 0.45 : q;
      cx.lineTo(x + Math.cos(u) * e, y + Math.sin(u) * e);
    }
    cx.closePath();
    cx.fill();
  });
  [780, 920].forEach((x) => {
    cx.fillStyle = "#263488";
    rr(x, 442, 12, 41, 5.5);
    cx.fill();
    cx.strokeStyle = "rgba(150,168,255,.5)";
    cx.lineWidth = 0.8;
    rr(x, 442, 12, 41, 5.5);
    cx.stroke();
  });
  eaters(true).forEach((sp) => plate(SEATS[sp.seat][0], 460));
}

export function loungeTable(t) {
  const { x, y, rx, ry } = LTABLE,
    on = reduce ? 1 : 0.9 + 0.1 * Math.sin(t / 1700);
  const g = cx.createRadialGradient(x, y - 12, 1, x, y - 12, 46);
  g.addColorStop(0, `rgba(255,214,150,${0.42 * on})`);
  g.addColorStop(1, "rgba(255,200,130,0)");
  cx.fillStyle = g;
  cx.fillRect(x - 46, y - 58, 92, 92);
  cx.fillStyle = "rgba(0,0,0,.35)";
  ell(x, y + 14, rx * 0.8, 5);
  cx.fill();
  cx.fillStyle = "#1a1f45";
  cx.fillRect(x - 3, y + 4, 6, 10);
  cx.fillStyle = "#2a3064";
  ell(x, y + 2, rx, ry);
  cx.fill();
  cx.fillStyle = "#3a4283";
  ell(x, y, rx, ry);
  cx.fill();
  cx.strokeStyle = "rgba(255,220,165,.55)";
  cx.lineWidth = 0.8;
  ell(x, y, rx, ry);
  cx.stroke();
  // 토성 등과 찻잔
  cx.fillStyle = "#11152f";
  rr(x - 4, y - 5, 8, 4, 1.5);
  cx.fill();
  cx.save();
  cx.shadowColor = "#ffd9a0";
  cx.shadowBlur = 12;
  cx.fillStyle = "#fff0d2";
  ell(x, y - 11, 6.4, 6.4);
  cx.fill();
  cx.restore();
  cx.strokeStyle = "#f3c98a";
  cx.lineWidth = 1;
  cx.beginPath();
  cx.ellipse(x, y - 11, 10, 2.6, -0.2, 0, 6.3);
  cx.stroke();
  const e = eaters(false),
    L0 = e.some((sp) => SEATS[sp.seat][0] < x),
    R0 = e.some((sp) => SEATS[sp.seat][0] > x);
  if (L0) plate(x - 17, y - 2);
  else {
    cx.fillStyle = "#e9e6f4";
    rr(x - 20, y - 4, 6, 5.4, 1.6);
    cx.fill();
    cx.fillStyle = "#6b4a3a";
    ell(x - 17, y - 3.8, 2.4, 0.9);
    cx.fill();
  }
  if (R0) plate(x + 17, y - 2);
  else {
    cx.fillStyle = "#cbbfe8";
    rr(x + 13, y - 3, 8, 2.6, 1);
    cx.fill();
    cx.fillStyle = "#5a6bd0";
    rr(x + 12, y - 0.6, 9.6, 2.6, 1);
    cx.fill();
  }
}
