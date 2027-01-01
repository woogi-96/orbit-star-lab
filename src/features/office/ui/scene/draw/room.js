import { CREW, DIVISIONS } from "../../../../../core/crew.js";
import { store, ui } from "../../../../../core/store.js";
import { ymd } from "../../../../../core/time.js";
import { reviewOf } from "../../../../capsules/service/capsules.js";
import { myEvents } from "../../../../contests/service/joins.js";
import { missionList } from "../../../../missions/service/missions.js";
import { paperView } from "../../../../papers/service/papers.js";
import { quizCrew } from "../../../../practice/service/practice.js";
import { quizList, quizState } from "../../../../quizzes/service/quizzes.js";
import { CAPART, DISPLAY, FONT, wallBtn, fortunePlanet } from "../art.js";
import { cx } from "../canvas.js";
import { AISLE_MID, ARCHIVE, ASTRABTN, CMDBTN, CORR, H, LECBTN, LOUNGE, PAPERBTN, REVIEWBTN, ROOMS, W } from "../map.js";
import { flow, reduce, winStars } from "../state.js";
import { ell, fitText, rr } from "./shapes.js";
import { windowKyorong } from "./window-kyorong.js";

export function room(t) {
  // deck plating
  cx.fillStyle = "#182038";
  cx.fillRect(0, 0, W, H);
  cx.strokeStyle = "rgba(111,214,224,.06)";
  cx.lineWidth = 1;
  for (let y = 100; y < H; y += 40) {
    cx.beginPath();
    cx.moveTo(0, y);
    cx.lineTo(W, y);
    cx.stroke();
  }
  for (let x = 0; x < W; x += 40) {
    cx.beginPath();
    cx.moveTo(x, 100);
    cx.lineTo(x, H);
    cx.stroke();
  }
  cx.fillStyle = "rgba(255,255,255,.05)";
  for (let y = 100; y < H; y += 40) for (let x = 0; x < W; x += 40) cx.fillRect(x + 2, y + 2, 2, 2);
  // division zones: Knowledge Base (top row), Tech Bay and Discovery Hub (bottom row)
  const zone = (x, y, w, h, d, align) => {
    cx.fillStyle = d.tone + "12";
    rr(x, y, w, h, 14);
    cx.fill();
    const gap = ROOMS.find((r) => r.y0 === y && r.x0 === x);
    if (gap) {
      cx.save();
      cx.beginPath();
      cx.rect(0, 0, W, H);
      if (gap.side === "left") cx.rect(x - 4, gap.dy - 16, 8, 32);
      else cx.rect(gap.dx - 16, y - 4, 32, 8);
      cx.clip("evenodd");
    }
    cx.strokeStyle = d.tone + "70";
    cx.setLineDash([6, 5]);
    cx.lineWidth = 1.2;
    rr(x, y, w, h, 14);
    cx.stroke();
    cx.setLineDash([]);
    if (gap) cx.restore();
    cx.textBaseline = "top";
    cx.font = `10.5px "Orbitron", sans-serif`;
    const w1 = cx.measureText(d.en.toUpperCase()).width;
    cx.font = `11px ${FONT}`;
    const w2 = cx.measureText(d.ko).width;
    const lx = align === "right" ? x + w - 12 - w1 - 6 - w2 : align === "mid" ? x + 120 : x + 12;
    cx.fillStyle = "#0f1529";
    rr(lx - 6, y - 9, w1 + w2 + 18, 18, 9);
    cx.fill();
    cx.strokeStyle = d.tone + "90";
    cx.lineWidth = 1;
    rr(lx - 6, y - 9, w1 + w2 + 18, 18, 9);
    cx.stroke();
    cx.font = `10.5px "Orbitron", sans-serif`;
    cx.fillStyle = d.tone;
    cx.textAlign = "left";
    cx.fillText(d.en.toUpperCase(), lx, y - 5);
    cx.font = `11px ${FONT}`;
    cx.fillStyle = "#c9d2ea";
    cx.fillText(d.ko, lx + w1 + 6, y - 6);
  };
  zone(62, 212, 354, 122, DIVISIONS[0], "mid");
  zone(
    428,
    212,
    174,
    122,
    DIVISIONS.find((d) => d.id === "extra"),
    "left",
  );
  zone(70, 380, 320, 140, DIVISIONS[1], "left");
  zone(410, 380, 350, 140, DIVISIONS[2], "right");
  // 방 문(미닫이)과 크루증 센서: 평소 빨간불, 찍는 순간 노란불, 문이 열려 있는 동안 초록불
  const nowD = performance.now();
  ROOMS.forEach((r) => {
    const tone = (DIVISIONS.find((d) => d.id === r.id) || DIVISIONS[0]).tone,
      pw = 16 * (1 - r.open),
      a = nowD - r.scanAt,
      x = 0,
      y = 0;
    cx.save();
    if (r.side === "left") {
      cx.translate(r.wx, r.dy);
      cx.rotate(-Math.PI / 2);
    } else cx.translate(r.dx, r.y0);
    cx.fillStyle = tone + "26";
    cx.fillRect(x - 16, y - 5, 32, 10);
    if (pw > 0.3) {
      cx.fillStyle = "#2a3558";
      cx.fillRect(x - 16, y - 3, pw, 6);
      cx.fillRect(x + 16 - pw, y - 3, pw, 6);
      cx.fillStyle = tone + "cc";
      cx.fillRect(x - 16, y - 1, pw, 2);
      cx.fillRect(x + 16 - pw, y - 1, pw, 2);
    }
    cx.fillStyle = "#3a4670";
    rr(x - 20, y - 7, 5, 14, 1.5);
    cx.fill();
    rr(x + 15, y - 7, 5, 14, 1.5);
    cx.fill();
    cx.fillStyle = tone;
    cx.fillRect(x - 19, y - 5, 3, 2);
    cx.fillRect(x + 16, y - 5, 3, 2);
    const rx = x + r.rs * 30,
      lc = a < 400 ? "#ffd27a" : a < 2600 ? "#5fd3b0" : "#ff6b6b";
    cx.fillStyle = "#1b2238";
    rr(rx - 6, y - 21, 12, 17, 2.5);
    cx.fill();
    cx.strokeStyle = tone + "aa";
    cx.lineWidth = 1;
    rr(rx - 6, y - 21, 12, 17, 2.5);
    cx.stroke();
    if (a < 2600) {
      cx.globalAlpha = 0.35;
      cx.fillStyle = lc;
      ell(rx, y - 16, 6, 6);
      cx.fill();
      cx.globalAlpha = 1;
    }
    cx.fillStyle = lc;
    cx.globalAlpha = a < 2600 ? 1 : 0.7;
    ell(rx, y - 16, 2.4, 2.4);
    cx.fill();
    cx.globalAlpha = 1;
    cx.fillStyle = "#3a4670";
    cx.fillRect(rx - 3.5, y - 11, 7, 3);
    cx.restore();
  });
  // hull wall
  cx.fillStyle = "#0f1529";
  cx.fillRect(0, 0, W, 96);
  cx.fillStyle = "#6fd6e0";
  cx.globalAlpha = 0.3;
  cx.fillRect(0, 94, W, 2);
  cx.globalAlpha = 1;
  // panoramic viewport
  const vx = 290,
    vy = 12,
    vw = 404,
    vh = 70;
  cx.save();
  rr(vx, vy, vw, vh, 22);
  cx.clip();
  // The view outside changes with the time of day: dawn, day, sunset, night.
  const hr = new Date().getHours(),
    phase = hr >= 5 && hr < 8 ? "dawn" : hr >= 8 && hr < 17 ? "day" : hr >= 17 && hr < 20 ? "dusk" : "night";
  const sky = {
    dawn: ["#3b5fa0", "#ffc98a"],
    day: ["#2b63b5", "#86bdf0"],
    dusk: ["#170c2c", "#5c2443"],
    night: ["#02040b", "#070b1c"],
  }[phase];
  const sg = cx.createLinearGradient(0, vy, 0, vy + vh);
  sg.addColorStop(0, sky[0]);
  sg.addColorStop(1, sky[1]);
  cx.fillStyle = sg;
  cx.fillRect(vx, vy, vw, vh);
  const winGlow = (x, y, r, c, a) => {
    const g = cx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c.replace("A", a));
    g.addColorStop(1, c.replace("A", 0));
    cx.fillStyle = g;
    cx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  if (phase === "night") {
    // Milky Way band
    cx.save();
    cx.translate(vx + vw * 0.45, vy + vh / 2);
    cx.rotate(-0.18);
    const mw = cx.createLinearGradient(0, -22, 0, 22);
    mw.addColorStop(0, "rgba(160,150,255,0)");
    mw.addColorStop(0.5, "rgba(170,160,255,.16)");
    mw.addColorStop(1, "rgba(160,150,255,0)");
    cx.fillStyle = mw;
    cx.fillRect(-vw, -22, vw * 2, 44);
    cx.restore();
  }
  if (phase === "dusk") {
    winGlow(vx + vw * 0.25, vy + vh, 90, "rgba(255,120,90,A)", 0.35);
    winGlow(vx + vw * 0.55, vy + 20, 70, "rgba(190,90,200,A)", 0.25);
  }
  if (phase === "dawn") {
    winGlow(vx + 70, vy + vh + 8, 110, "rgba(255,170,110,A)", 0.5);
  }
  if (phase === "day") {
    winGlow(vx + vw * 0.5, vy + vh, 140, "rgba(120,170,255,A)", 0.22);
  }
  const starA = { dawn: 0.15, day: 0.08, dusk: 0.6, night: 1 }[phase];
  cx.fillStyle = "#ffffff";
  winStars.forEach((s) => {
    const px = vx + ((((s.x - (reduce ? 0 : (t / 1000) * s.v * 0.3)) % vw) + vw) % vw);
    cx.globalAlpha = (0.5 + 0.4 * Math.sin(t / 1300 + s.x)) * starA;
    cx.fillRect(px, vy + s.y, s.s, s.s);
  });
  cx.globalAlpha = 1;
  if (phase === "night" && !reduce) {
    // a shooting star every few seconds
    const k = (t / 4200) % 1;
    if (k < 0.18) {
      const sx = vx + vw * (0.15 + (0.6 * ((Math.floor(t / 4200) * 37) % 10)) / 10) + k * 260,
        sy = vy + 8 + k * 70;
      cx.strokeStyle = `rgba(255,255,255,${0.8 - k * 4})`;
      cx.lineWidth = 1.4;
      cx.beginPath();
      cx.moveTo(sx, sy);
      cx.lineTo(sx - 22, sy - 6);
      cx.stroke();
    }
  }
  if (phase === "dawn") {
    // sun rising at the lower left
    winGlow(vx + 64, vy + vh - 4, 34, "rgba(255,240,200,A)", 0.9);
    cx.fillStyle = "#fff1c9";
    ell(vx + 64, vy + vh - 2, 13, 13);
    cx.fill();
  }
  windowKyorong({ x: vx, y: vy, w: vw, h: vh }, t, phase === "night");
  const slow = reduce ? 0 : t / 1000,
    px = vx + vw - 82 + Math.sin(slow / 7) * 9,
    py = vy + 44 + Math.sin(slow / 5) * 2.2,
    tilt = -0.25 + Math.sin(slow / 9) * 0.05;
  const pouch = fortunePlanet(ymd(new Date()));
  if (pouch?.naturalWidth) {
    winGlow(px, py, 58, "rgba(255,150,70,A)", 0.5);
    const ring = (from, to) => {
      cx.strokeStyle = "rgba(255,214,120,.85)";
      cx.lineWidth = 2;
      cx.beginPath();
      cx.ellipse(px, py + 4, 50, 11, tilt, Math.PI * from, Math.PI * to);
      cx.stroke();
    };
    ring(0, 2);
    const h = 64,
      w = (h * pouch.naturalWidth) / pouch.naturalHeight;
    cx.save();
    cx.imageSmoothingQuality = "high";
    cx.translate(px, py - 9);
    cx.rotate(Math.sin(slow / 4) * 0.05);
    cx.drawImage(pouch, -w / 2, -h / 2, w, h);
    cx.restore();
    // 고리를 따라 도는 금빛 별
    cx.fillStyle = "#ffe08a";
    [0, 2.1, 4.2].forEach((o) => {
      const a = slow / 3 + o,
        x = Math.cos(a) * 50,
        y = Math.sin(a) * 11;
      if (y < 0 && Math.abs(x) < 28) return; // 복주머니 뒤로 지나간다
      ell(px + x * Math.cos(tilt) - y * Math.sin(tilt), py + 4 + x * Math.sin(tilt) + y * Math.cos(tilt), 1.8, 1.8);
      cx.fill();
    });
  } else planet();
  function planet() {
    const pc = {
      dawn: ["#ffd9a8", "#b86a4a"],
      day: ["#ffd08a", "#c4643a"],
      dusk: ["#ffb07a", "#8a3048"],
      night: ["#c9b8ff", "#4a3a8a"],
    }[phase];
    const pg = cx.createRadialGradient(px - 8, py - 10, 2, px, py, 30);
    pg.addColorStop(0, pc[0]);
    pg.addColorStop(1, pc[1]);
    cx.fillStyle = pg;
    ell(px, py, 28, 28);
    cx.fill();
    // 표면 무늬가 천천히 돌아간다
    cx.save();
    ell(px, py, 28, 28);
    cx.clip();
    cx.translate(px, py);
    cx.rotate(tilt);
    [
      [-15, 5, 0],
      [-3, 7, 31],
      [10, 5, 58],
    ].forEach(([by, bh, o], n) => {
      cx.fillStyle = n % 2 ? "rgba(255,255,255,.10)" : "rgba(30,10,60,.16)";
      for (let q = -1; q < 3; q++) {
        const bx = ((slow * 1.6 + o) % 74) - 74 + q * 74;
        cx.beginPath();
        cx.ellipse(bx, by, 24, bh / 2, 0, 0, 6.3);
        cx.fill();
      }
    });
    cx.restore();
    if (phase === "night") {
      cx.fillStyle = "rgba(2,4,11,.55)";
      ell(px + 10, py - 6, 26, 26);
      cx.fill();
    }
    cx.strokeStyle = phase === "night" ? "rgba(200,190,255,.55)" : "rgba(255,220,170,.7)";
    cx.lineWidth = 2.5;
    cx.beginPath();
    cx.ellipse(px, py, 48, 10, tilt, Math.PI * 0.9, Math.PI * 2.1);
    cx.stroke();
  }
  // the small moon drifts slowly across the window through the day
  const mx = vx + 30 + ((hr * 60 + new Date().getMinutes()) / 1440) * (vw - 140) + (reduce ? 0 : Math.sin(t / 11000) * 4);
  cx.fillStyle = phase === "night" ? "#e8eefc" : "#7fb2ff";
  ell(mx, vy + 22, 7, 7);
  cx.fill();
  if (phase === "night") {
    cx.fillStyle = sky[0];
    ell(mx + 4, vy + 20, 6, 6);
    cx.fill();
  }
  cx.restore();
  cx.strokeStyle = "#3a4a7a";
  cx.lineWidth = 4;
  rr(vx, vy, vw, vh, 22);
  cx.stroke();
  cx.strokeStyle = "rgba(111,214,224,.5)";
  cx.lineWidth = 1;
  rr(vx - 4, vy - 4, vw + 8, vh + 8, 25);
  cx.stroke();
  [vx + Math.round(vw / 3), vx + Math.round((vw * 2) / 3)].forEach((bx) => {
    cx.fillStyle = "#3a4a7a";
    cx.fillRect(bx - 2, vy, 4, vh);
  });
  // wall sign
  // neon sign, three stacked lines so the name reads clearly in the narrow slot
  const crest = document.querySelector(".title-logo");
  if (crest?.complete && crest.naturalWidth) {
    // 새 로고(별과 궤도)를 둥근 간판으로 건다.
    const lx = 733,
      ly = 48,
      g = cx.createRadialGradient(lx, ly - 8, 4, lx, ly, 30);
    g.addColorStop(0, "#101c5c");
    g.addColorStop(1, "#040a2a");
    cx.save();
    cx.shadowColor = "rgba(110,140,255,.5)";
    cx.shadowBlur = 8;
    cx.fillStyle = g;
    ell(lx, ly, 29, 29);
    cx.fill();
    cx.restore();
    const b = cx.createLinearGradient(lx - 29, ly - 29, lx + 29, ly + 29);
    b.addColorStop(0, "#8fbcff");
    b.addColorStop(1, "#7b62ea");
    cx.strokeStyle = b;
    cx.lineWidth = 1.8;
    ell(lx, ly, 29, 29);
    cx.stroke();
    cx.strokeStyle = "rgba(160,185,255,.35)";
    cx.lineWidth = 0.6;
    ell(lx, ly, 26, 26);
    cx.stroke();
    cx.fillStyle = "#dfe8ff";
    [
      [-13, -15, 0.6],
      [15, 14, 0.7],
      [-4, 20, 0.5],
      [5, -20, 0.5],
    ].forEach(([dx, dy, q]) => {
      ell(lx + dx, ly + dy, q, q);
      cx.fill();
    });
    const w = 47,
      h = (w * crest.naturalHeight) / crest.naturalWidth;
    cx.save();
    cx.imageSmoothingQuality = "high";
    cx.drawImage(crest, lx - w / 2, ly - h / 2, w, h);
    cx.restore();
  } else {
    cx.fillStyle = "#141b33";
    rr(702, 12, 62, 72, 9);
    cx.fill();
    cx.strokeStyle = "#ffb547";
    cx.lineWidth = 1.6;
    rr(705, 15, 56, 66, 7);
    cx.stroke();
    cx.save();
    cx.shadowColor = "rgba(255,181,71,.85)";
    cx.shadowBlur = 8;
    cx.fillStyle = "#ffd27a";
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.font = `bold 13px "Orbitron", sans-serif`;
    cx.fillText("ORBIT", 733, 31);
    cx.font = `17px ${DISPLAY}`;
    cx.fillText("STAR", 733, 50);
    cx.fillText("LAB", 733, 68);
    cx.restore();
  }
  // Command Deck button beside the wall sign
  const CB = CMDBTN;
  {
    const g = cx.createLinearGradient(0, CB.y, 0, CB.y + CB.h);
    g.addColorStop(0, "#171a42");
    g.addColorStop(1, "#060a20");
    cx.save();
    cx.shadowColor = "rgba(139,108,240,.45)";
    cx.shadowBlur = 8;
    cx.fillStyle = g;
    rr(CB.x, CB.y, CB.w, CB.h, 9);
    cx.fill();
    cx.restore();
    cx.strokeStyle = "#8b6cf0";
    cx.lineWidth = 0.9;
    rr(CB.x, CB.y, CB.w, CB.h, 9);
    cx.stroke();
    cx.strokeStyle = "rgba(150,135,240,.35)";
    cx.lineWidth = 0.6;
    rr(CB.x + 2.4, CB.y + 2.4, CB.w - 4.8, CB.h - 4.8, 7);
    cx.stroke();
    // 겹친 판 아이콘
    const ix = CB.x + 27,
      iy = CB.y + CB.h / 2 - 3.5,
      w = 11.5,
      h = 7;
    cx.strokeStyle = "#a98bff";
    cx.lineWidth = 1.15;
    cx.lineJoin = "round";
    cx.lineCap = "round";
    cx.beginPath();
    cx.moveTo(ix, iy - h);
    cx.lineTo(ix + w, iy);
    cx.lineTo(ix, iy + h);
    cx.lineTo(ix - w, iy);
    cx.closePath();
    cx.stroke();
    [3.6, 7.2].forEach((d) => {
      cx.beginPath();
      cx.moveTo(ix - w, iy + d);
      cx.lineTo(ix, iy + h + d);
      cx.lineTo(ix + w, iy + d);
      cx.stroke();
    });
    cx.lineWidth = 0.9;
    [
      [-4.6, 0.2],
      [-1.4, -1.7],
      [1.8, -3.6],
    ].forEach(([dx, dy]) => {
      cx.beginPath();
      cx.moveTo(ix + dx, iy + dy);
      cx.lineTo(ix + dx + 4.6, iy + dy + 2.8);
      cx.stroke();
    });
    cx.lineJoin = "miter";
    cx.lineCap = "butt";
    // 글자: 한 글자씩 간격을 두고 남은 칸 가운데에
    cx.fillStyle = "#eef0ff";
    cx.textAlign = "left";
    cx.textBaseline = "middle";
    cx.font = `500 11.4px Inter, "Helvetica Neue", Arial, sans-serif`;
    const T = "COMMAND DECK",
      gap = 0.85,
      tw = [...T].reduce((n, ch) => n + cx.measureText(ch).width + gap, -gap);
    let tx = CB.x + 46 + Math.max(0, (CB.w - 46 - 12 - tw) / 2);
    for (const ch of T) {
      cx.fillText(ch, tx, CB.y + CB.h / 2 + 0.8);
      tx += cx.measureText(ch).width + gap;
    }
    cx.textBaseline = "top";
  }
  const orders = missionList().filter((m) => m.chat === "manager" && store.live.has(m.id)).length;
  if (orders) {
    cx.fillStyle = "#5fd3b0";
    ell(CB.x + CB.w - 12, CB.y + 12, 8, 8);
    cx.fill();
    cx.fillStyle = "#08261d";
    cx.font = `10px "IBM Plex Mono", monospace`;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillText(String(orders), CB.x + CB.w - 12, CB.y + 12.5);
    cx.textAlign = "left";
  }
  // LUNARIA — Scout's paper library (논문과 달)
  {
    const PB = PAPERBTN,
      papers = [...store.papers.values()].filter((p) => p.kind !== "memo");
    const unread = papers.filter((p) => !p.status && !p.reading).length,
      hot = paperView.justFiled || unread;
    wallBtn(
      PB,
      "paper",
      "LUNARIA",
      hot ? `rgba(200,180,255,${reduce ? 0.85 : 0.5 + (0.4 * (Math.sin(t / 520) + 1)) / 2})` : "rgba(200,180,255,.4)",
      t,
    );
    if (unread) {
      cx.fillStyle = "#ff8ab0";
      ell(PB.x + PB.w - 3, PB.y + 3, 8, 8);
      cx.fill();
      cx.fillStyle = "#1a1430";
      cx.font = `10px "IBM Plex Mono", monospace`;
      cx.fillText(String(unread), PB.x + PB.w - 3, PB.y + 3.5);
    }
    cx.textAlign = "left";
  }
  // REVIEW DB 본부 — quiz archive next to Extra Lab: one drawer per subject
  {
    const R = REVIEWBTN,
      d = DIVISIONS.find((x) => x.id === "review");
    cx.fillStyle = d.tone + "12";
    rr(R.x - 10, R.y - 8, R.w + 20, R.h + 16, 14);
    cx.fill();
    cx.strokeStyle = d.tone + "80";
    cx.setLineDash([6, 5]);
    cx.lineWidth = 1.2;
    rr(R.x - 10, R.y - 8, R.w + 20, R.h + 16, 14);
    cx.stroke();
    cx.setLineDash([]);
    cx.textBaseline = "middle";
    cx.textAlign = "left";
    cx.font = `10.5px "Orbitron", sans-serif`;
    const w1 = cx.measureText("REVIEW DB").width;
    cx.font = `11px ${FONT}`;
    const w2 = cx.measureText("본부").width;
    const lx = R.x + 2,
      ly = R.y - 8;
    cx.fillStyle = "#0f1529";
    rr(lx - 6, ly - 9, w1 + w2 + 18, 18, 9);
    cx.fill();
    cx.strokeStyle = d.tone + "90";
    cx.lineWidth = 1;
    rr(lx - 6, ly - 9, w1 + w2 + 18, 18, 9);
    cx.stroke();
    cx.font = `10.5px "Orbitron", sans-serif`;
    cx.fillStyle = d.tone;
    cx.fillText("REVIEW DB", lx, ly + 1);
    cx.font = `11px ${FONT}`;
    cx.fillStyle = "#c9d2ea";
    cx.fillText("본부", lx + w1 + 6, ly);
    const crew = quizCrew(),
      nq = crew.length,
      rh = nq > 2 ? 30 : 38,
      gap = nq > 2 ? 32.5 : 44,
      top = nq > 2 ? 5 : 10,
      x = R.x - 4,
      w = R.w + 8;
    crew.forEach((a, i) => {
      const dy = R.y + top + i * gap,
        qs = quizList(a),
        open = qs.filter((q) => q.status === "open").length,
        busy =
          quizState.busy.has(a) ||
          quizState.busy.has("code:" + a) ||
          [...quizState.busy].some((k) => k.startsWith("grade:qz-" + a));
      cx.fillStyle = "#1a2242";
      rr(x, dy, w, rh, 7);
      cx.fill();
      cx.strokeStyle = "rgba(200,168,255,.25)";
      cx.lineWidth = 1;
      rr(x, dy, w, rh, 7);
      cx.stroke();
      cx.fillStyle = CREW[a].tone;
      rr(x, dy, 5, rh, 2);
      cx.fill();
      cx.textAlign = "left";
      cx.font = `13px ${FONT}`;
      cx.fillStyle = "#e3e9fa";
      cx.fillText(CREW[a].name, x + 11, dy + (nq > 2 ? 10 : 12));
      cx.font = `10.5px ${FONT}`;
      cx.fillStyle = "#a3aeca";
      cx.fillText(fitText(CREW[a].subj, w - 16), x + 11, dy + (nq > 2 ? 22.5 : 27));
      cx.textAlign = "right";
      cx.font = `11px ${FONT}`;
      cx.fillStyle = busy ? "#6fd6e0" : open ? "#ffb547" : "#9aa6c4";
      cx.fillText(busy ? "작업 중" : open ? `풀기 ${open}` : `${qs.length}개`, x + w - 7, dy + (nq > 2 ? 10 : 12));
      if (open && Math.floor(performance.now() / 600) % 2) {
        cx.fillStyle = "#ffb547";
        ell(x + w - 2, dy + 2, 4, 4);
        cx.fill();
      }
    });
    cx.textAlign = "left";
  }
  // LECTURE LIBRARY — shared GoodNotes lectures (책)
  {
    wallBtn(LECBTN, "lec", "", "rgba(127,178,255,.45)", t);
    cx.textAlign = "left";
  }
  // ASTRA — schedule (공모전 트로피와 별)
  {
    const AB = ASTRABTN,
      evs = myEvents(),
      today = ymd(new Date()),
      soon = ymd(new Date(Date.now() + 7 * 86400000));
    const near = evs.filter((e) => e.date >= today && e.date <= soon).length,
      urgent = evs.some((e) => e.date === today);
    wallBtn(
      AB,
      "astra",
      "ASTRA",
      urgent ? `rgba(255,214,120,${reduce ? 0.9 : 0.5 + (0.45 * (Math.sin(t / 420) + 1)) / 2})` : "rgba(255,214,120,.42)",
      t,
    );
    if (near) {
      cx.fillStyle = "#ffb547";
      ell(AB.x + AB.w - 3, AB.y + 3, 8, 8);
      cx.fill();
      cx.fillStyle = "#1a1430";
      cx.font = `10px "IBM Plex Mono", monospace`;
      cx.fillText(String(near), AB.x + AB.w - 3, AB.y + 3.5);
    }
    cx.textAlign = "left";
  }
  // wall clock on system time
  const nd = new Date(),
    ox = 44,
    oy = 48;
  cx.fillStyle = "#0f1529";
  ell(ox, oy, 30, 30);
  cx.fill();
  cx.strokeStyle = "#6fd6e0";
  cx.lineWidth = 2;
  ell(ox, oy, 30, 30);
  cx.stroke();
  for (let k = 0; k < 12; k++) {
    const an = (k * Math.PI) / 6;
    cx.strokeStyle = k % 3 ? "rgba(154,166,196,.6)" : "#ffb547";
    cx.lineWidth = k % 3 ? 1 : 2;
    cx.beginPath();
    cx.moveTo(ox + Math.sin(an) * 23, oy - Math.cos(an) * 23);
    cx.lineTo(ox + Math.sin(an) * 27, oy - Math.cos(an) * 27);
    cx.stroke();
  }
  const hand = (an, len, col, wd) => {
    cx.strokeStyle = col;
    cx.lineWidth = wd;
    cx.lineCap = "round";
    cx.beginPath();
    cx.moveTo(ox, oy);
    cx.lineTo(ox + Math.sin(an) * len, oy - Math.cos(an) * len);
    cx.stroke();
    cx.lineCap = "butt";
  };
  hand((((nd.getHours() % 12) + nd.getMinutes() / 60) * Math.PI) / 6, 14, "#e8eefc", 3);
  hand(((nd.getMinutes() + nd.getSeconds() / 60) * Math.PI) / 30, 21, "#e8eefc", 2);
  hand((nd.getSeconds() * Math.PI) / 30, 24, "#ff6b6b", 1);
  cx.fillStyle = "#ffb547";
  ell(ox, oy, 2.5, 2.5);
  cx.fill();
  cx.textAlign = "left";
  // ceiling lights
  [
    [60, 112],
    [300, 112],
    [470, 112],
    [690, 112],
  ].forEach(([fx, fy]) => {
    const g = cx.createRadialGradient(fx, fy, 0, fx, fy, 34);
    g.addColorStop(0, "rgba(111,214,224,.22)");
    g.addColorStop(1, "rgba(111,214,224,0)");
    cx.fillStyle = g;
    cx.fillRect(fx - 34, fy - 34, 68, 68);
    cx.fillStyle = "#bff3f6";
    rr(fx - 10, fy - 2, 20, 4, 2);
    cx.fill();
  });
  // guidance light strip along the middle aisle
  cx.fillStyle = "#121a30";
  rr(40, AISLE_MID - 16, 640, 32, 16);
  cx.fill();
  cx.strokeStyle = "rgba(111,214,224,.4)";
  cx.lineWidth = 1.2;
  rr(40, AISLE_MID - 16, 640, 32, 16);
  cx.stroke();
  for (let k = 0; k < 20; k++) {
    const ph = reduce ? 0 : (t / 120 - k) % 20;
    cx.fillStyle = ph > 0 && ph < 2 ? "#6fd6e0" : "rgba(111,214,224,.22)";
    ell(60 + k * 31.5, AISLE_MID, 2.4, 2.4);
    cx.fill();
  }
  // hydroponic pod
  cx.fillStyle = "#2b3658";
  rr(22, 392, 36, 16, 4);
  cx.fill();
  cx.fillStyle = "rgba(111,214,224,.12)";
  cx.beginPath();
  cx.arc(40, 392, 18, Math.PI, 0);
  cx.fill();
  cx.strokeStyle = "rgba(111,214,224,.55)";
  cx.lineWidth = 1.2;
  cx.stroke();
  cx.fillStyle = "#5fd3b0";
  [
    [-6, -5],
    [5, -8],
    [0, -13],
    [-9, -11],
    [9, -2],
  ].forEach(([dx, dy]) => {
    ell(40 + dx, 392 + dy, 5, 3);
    cx.fill();
  });
  cx.fillStyle = "#ff8ab0";
  ell(40, 378, 2.4, 2.4);
  cx.fill();
  // Galaxy Lounge: the break room
  const L = LOUNGE;
  const lg = cx.createLinearGradient(L.x, L.y, L.x, L.y + L.h);
  lg.addColorStop(0, "#0b1033");
  lg.addColorStop(1, "#070a20");
  cx.save();
  cx.shadowColor = flow.breakId ? "rgba(130,150,255,.75)" : "rgba(95,115,240,.45)";
  cx.shadowBlur = flow.breakId ? 16 : 10;
  cx.fillStyle = lg;
  rr(L.x, L.y, L.w, L.h, 12);
  cx.fill();
  cx.restore();
  cx.save();
  rr(L.x, L.y, L.w, L.h, 12);
  cx.clip();
  // 바닥과 러그
  cx.fillStyle = "#0b0e2a";
  cx.fillRect(L.x, 470, L.w, 80);
  cx.fillStyle = "#141a4a";
  ell(856, 512, 78, 27);
  cx.fill();
  cx.strokeStyle = "rgba(170,185,255,.28)";
  cx.lineWidth = 0.8;
  ell(856, 512, 70, 23);
  cx.stroke();
  cx.beginPath();
  cx.arc(822, 531, 5, 0.6, 4.6);
  cx.stroke();
  cx.restore();
  cx.strokeStyle = flow.breakId ? "rgba(165,180,255,.95)" : "rgba(125,145,245,.7)";
  cx.lineWidth = 1.3;
  rr(L.x, L.y, L.w, L.h, 12);
  cx.stroke();
  // 소파 표시와 이름
  const sx0 = L.x + 17,
    sy0 = L.y + 15;
  cx.fillStyle = "#080b26";
  ell(sx0, sy0, 9.5, 9.5);
  cx.fill();
  cx.strokeStyle = "#8ea2ff";
  cx.lineWidth = 1;
  ell(sx0, sy0, 9.5, 9.5);
  cx.stroke();
  cx.fillStyle = "#dfe5ff";
  rr(sx0 - 4.4, sy0 - 4.2, 8.8, 5, 1.6);
  cx.fill();
  rr(sx0 - 6.2, sy0 - 1.2, 2.6, 5, 1.2);
  cx.fill();
  rr(sx0 + 3.6, sy0 - 1.2, 2.6, 5, 1.2);
  cx.fill();
  cx.fillRect(sx0 - 4, sy0 + 1.4, 8, 2.4);
  cx.fillRect(sx0 - 4.4, sy0 + 3.8, 1.2, 1.6);
  cx.fillRect(sx0 + 3.2, sy0 + 3.8, 1.2, 1.6);
  cx.textAlign = "left";
  cx.textBaseline = "middle";
  cx.font = `10.5px "Orbitron", sans-serif`;
  cx.fillStyle = "#dbe3ff";
  cx.fillText("GALAXY LOUNGE", L.x + 31, L.y + 11);
  cx.font = `9.5px ${FONT}`;
  cx.fillStyle = flow.breakId ? "#ffd27a" : "#a9b4ea";
  cx.fillText(
    flow.breakId ? (flow.breakId === "lunch" ? "휴게실 · 점심 중" : "휴게실 · 저녁 중") : "휴게실",
    L.x + 31,
    L.y + 22.5,
  );
  const star = (x, y, q, c) => {
    cx.fillStyle = c;
    cx.beginPath();
    for (let k = 0; k < 8; k++) {
      const u = (k * Math.PI) / 4,
        e = k % 2 ? q * 0.3 : q;
      cx.lineTo(x + Math.cos(u) * e, y + Math.sin(u) * e);
    }
    cx.closePath();
    cx.fill();
  };
  star(L.x + L.w - 14, L.y + 14, 4.2, "#c9d4ff");
  star(L.x + L.w - 23, L.y + 21, 2, "#8ea2ff");
  // 창밖 우주
  const V = { x: L.x + 8, y: L.y + 32, w: L.w - 16, h: 52 };
  cx.save();
  rr(V.x, V.y, V.w, V.h, 9);
  cx.clip();
  const vg = cx.createLinearGradient(0, V.y, 0, V.y + V.h);
  vg.addColorStop(0, "#04061a");
  vg.addColorStop(1, "#0b1346");
  cx.fillStyle = vg;
  cx.fillRect(V.x, V.y, V.w, V.h);
  const ng = cx.createRadialGradient(V.x + 66, V.y + 18, 0, V.x + 66, V.y + 18, 34);
  ng.addColorStop(0, "rgba(190,150,255,.65)");
  ng.addColorStop(0.3, "rgba(120,85,230,.35)");
  ng.addColorStop(1, "rgba(90,60,200,0)");
  cx.save();
  cx.translate(V.x + 66, V.y + 18);
  cx.rotate(-0.35);
  cx.scale(1, 0.42);
  cx.translate(-V.x - 66, -V.y - 18);
  cx.fillStyle = ng;
  cx.fillRect(V.x + 30, V.y - 20, 72, 76);
  cx.restore();
  for (let k = 0; k < 26; k++) {
    cx.globalAlpha = reduce ? 0.6 : 0.4 + 0.4 * Math.sin(t / 1100 + k * 1.9);
    cx.fillStyle = "#e4eaff";
    const q = k % 6 ? 0.5 : 0.9;
    ell(V.x + 4 + ((k * 47.7) % (V.w - 8)), V.y + 3 + ((k * 23.3) % (V.h - 8)), q, q);
    cx.fill();
  }
  cx.globalAlpha = 1;
  const eg = cx.createRadialGradient(V.x + 10, V.y + 74, 30, V.x + 10, V.y + 74, 48);
  eg.addColorStop(0, "#143a86");
  eg.addColorStop(0.9, "#3f86e8");
  eg.addColorStop(1, "#a7d4ff");
  cx.save();
  cx.shadowColor = "#5aa2ff";
  cx.shadowBlur = 9;
  cx.fillStyle = eg;
  ell(V.x + 10, V.y + 74, 46, 46);
  cx.fill();
  cx.restore();
  cx.fillStyle = "#e9efff";
  ell(V.x + 124, V.y + 17, 6, 6);
  cx.fill();
  cx.fillStyle = "#070a26";
  ell(V.x + 121, V.y + 15.6, 5.6, 5.6);
  cx.fill();
  const sh = reduce ? 2 : (t % 9000) / 1100;
  if (sh < 1) {
    const x = V.x + 88 + sh * 44,
      y = V.y + 4 + sh * 16;
    cx.strokeStyle = `rgba(220,232,255,${1 - sh})`;
    cx.lineWidth = 1;
    cx.beginPath();
    cx.moveTo(x - 13, y - 4.8);
    cx.lineTo(x, y);
    cx.stroke();
  }
  cx.restore();
  cx.strokeStyle = "rgba(110,150,255,.85)";
  cx.lineWidth = 1.2;
  rr(V.x, V.y, V.w, V.h, 9);
  cx.stroke();
  // 소파 (등받이와 쿠션 · 앞쪽 담요는 앉은 크루 위에 덮인다)
  cx.fillStyle = "#1c2867";
  rr(782, 421, 148, 46, 10);
  cx.fill();
  cx.strokeStyle = "rgba(140,160,255,.45)";
  cx.lineWidth = 0.9;
  rr(782, 421, 148, 46, 10);
  cx.stroke();
  cx.strokeStyle = "rgba(10,14,48,.7)";
  [831, 881].forEach((x) => {
    cx.beginPath();
    cx.moveTo(x, 424);
    cx.lineTo(x, 450);
    cx.stroke();
  });
  [
    [804, "#101a52", -0.12],
    [856, "#3c4fae", 0],
    [908, "#c9c4dc", 0.12],
  ].forEach(([x, c, q], k) => {
    cx.save();
    cx.translate(x, 440);
    cx.rotate(q);
    cx.fillStyle = c;
    rr(-10, -10, 20, 20, 4);
    cx.fill();
    cx.strokeStyle = "rgba(255,255,255,.25)";
    cx.lineWidth = 0.6;
    rr(-10, -10, 20, 20, 4);
    cx.stroke();
    if (!k) {
      cx.fillStyle = "#f2dfae";
      ell(0, 0, 4.4, 4.4);
      cx.fill();
      cx.fillStyle = c;
      ell(2, -1, 4, 4);
      cx.fill();
    } else if (k === 1) {
      cx.fillStyle = "#dfe5ff";
      ell(0, 0, 3.4, 3.4);
      cx.fill();
      cx.strokeStyle = "#dfe5ff";
      cx.lineWidth = 0.8;
      cx.beginPath();
      cx.ellipse(0, 0, 7, 2, -0.35, 0, 6.3);
      cx.stroke();
    } else star(0, 0, 5.5, "#4a56b0");
    cx.restore();
  });
  // exit door at the foot of the corridor
  cx.fillStyle = "#121a30";
  rr(CORR - 24, 532, 48, 28, 6);
  cx.fill();
  cx.strokeStyle = flow.offMode ? "rgba(255,181,71,.8)" : "rgba(111,214,224,.45)";
  cx.lineWidth = 1.4;
  rr(CORR - 24, 532, 48, 28, 6);
  cx.stroke();
  cx.fillStyle = "rgba(111,214,224,.25)";
  cx.fillRect(CORR - 1, 534, 2, 24);
  cx.fillStyle = flow.offMode ? "#ffb547" : "#6fd6e0";
  cx.font = `9px "Orbitron", sans-serif`;
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.fillText("EXIT", CORR, 526);
  cx.textAlign = "left";
  // capsule bay
  const A = ARCHIVE;
  const flash = ui.capFlash > performance.now(),
    shelf = [...store.scrolls.values()],
    n = Math.min(shelf.length, 30);
  {
    const g = cx.createLinearGradient(0, A.y, 0, A.y + A.h);
    g.addColorStop(0, flash ? "#122058" : "#050d38");
    g.addColorStop(1, flash ? "#0c1648" : "#020825");
    cx.fillStyle = g;
    rr(A.x, A.y, A.w, A.h, 16);
    cx.fill();
    cx.save();
    rr(A.x, A.y, A.w, A.h, 16);
    cx.clip();
    for (let k = 0; k < 26; k++) {
      cx.globalAlpha = reduce ? 0.4 : 0.3 + 0.3 * Math.sin(performance.now() / 1300 + k * 1.9);
      cx.fillStyle = k % 4 ? "#dfe8ff" : "#8fb4ff";
      const q = k % 5 ? 0.55 : 0.95;
      ell(A.x + ((k * 61.7) % A.w), A.y + ((k * 37.3 + k * k * 5) % A.h), q, q);
      cx.fill();
    }
    cx.globalAlpha = 1;
    cx.imageSmoothingQuality = "high";
    const im = CAPART.art,
      nm = CAPART.name;
    if (im.complete && im.naturalWidth) {
      const h = 53,
        w = (h * im.naturalWidth) / im.naturalHeight;
      cx.drawImage(im, A.x + 4, A.y + 3.5, w, h);
    }
    if (nm.complete && nm.naturalWidth) {
      const w = 92,
        h = (w * nm.naturalHeight) / nm.naturalWidth;
      cx.drawImage(nm, A.x + 69, A.y + 31 - h / 2, w, h);
    }
    cx.restore();
    const b = cx.createLinearGradient(A.x, A.y, A.x + A.w, A.y + A.h);
    b.addColorStop(0, "#6ea8ff");
    b.addColorStop(0.55, "#5a6cf0");
    b.addColorStop(1, "#7b52e0");
    cx.strokeStyle = b;
    cx.lineWidth = flash ? 3.4 : 2.4;
    rr(A.x, A.y, A.w, A.h, 16);
    cx.stroke();
    // 들어 있는 캡슐: 담당 크루 색 점으로 하나씩
    for (let k = 0; k < n; k++) {
      const row = Math.floor(k / 15),
        c = Math.min(15, n - row * 15);
      cx.fillStyle = CREW[shelf[k]?.agent]?.tone || "#6fd6e0";
      ell(A.x + 114 + ((k % 15) - (c - 1) / 2) * 5.8, A.y + 46 + row * 5.6, 1.7, 1.7);
      cx.fill();
    }
    // 우기 지시(2026-12-27): 숫자는 결재를 기다리는 캡슐만 센다. 없으면 숫자를 띄우지 않는다.
    const waiting = shelf.filter((s) => reviewOf(s) === "pending").length;
    if (waiting) {
      const t = String(waiting),
        w = Math.max(15, 8 + t.length * 5.6);
      cx.fillStyle = "#6ea8ff";
      rr(A.x + A.w - w - 6, A.y + 5, w, 13, 6.5);
      cx.fill();
      cx.fillStyle = "#040a2a";
      cx.font = `9px "IBM Plex Mono", monospace`;
      cx.textAlign = "center";
      cx.textBaseline = "middle";
      cx.fillText(t, A.x + A.w - w / 2 - 6, A.y + 12);
    }
    cx.textAlign = "left";
    cx.textBaseline = "top";
  }
}
