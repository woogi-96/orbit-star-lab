import { CREW } from "../../../../../core/crew.js";
import { ui } from "../../../../../core/store.js";
import { crewNoteCount } from "../../../../missions/service/crew-requests.js";
import { leaveDay } from "../../../../shift/service/hours.js";
import { docDraw } from "../actions.js";
import { FONT } from "../art.js";
import { cv, cx } from "../canvas.js";
import { kyorong } from "../kyorong.js";
import { BOARDS, DESKS, H, LOUNGE, LTABLE, MEETB, MGR, NOTICEB, ROOMS, SIT, SOFA_Y, W } from "../map.js";
import { railDraw, sensorAt } from "../monorail.js";
import { atHome, shiftW, waving } from "../movement.js";
import { flow, mgr, people, reduce, sparks, sprites, states, view } from "../state.js";
import { step } from "../step.js";
import { crewBusy, overtimeNow } from "../workday.js";
import { boards } from "./boards.js";
import { console_, loungeSofa, loungeTable, monitorCalls } from "./desk.js";
import { lounger, machine } from "./lounge.js";
import { meetingStation } from "./meeting-station.js";
import { noticeBoard } from "./notice-board.js";
import { alien, bubbleFor, captainBack, captainFront, plates, resting } from "./people.js";
import { room } from "./room.js";
import { bubble, rr } from "./shapes.js";

// 우기 지시(2026-12-26): 가운데 두 판(MISSION CONTROL·D-DAY)이 쪼그라들지 않게, 복도가 좁으면 사무실을 조금 줄여(최대 15%) 판 자리를 만든다.
const BOARD_ROOM = 222;
function sceneScale(w, h) {
  const full = Math.min(w / W, h / H),
    roomy = w / (W + BOARD_ROOM);
  return roomy < full && roomy >= full * 0.85 ? roomy : full;
}

function draw(t) {
  const w = cv.clientWidth,
    h = cv.clientHeight;
  if (!w || !h) return;
  const d = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  // Same scale on both axes (nothing stretched). Extra width goes into the corridor in front of the right block.
  const sc = sceneScale(w, h),
    sy = sc,
    slack = Math.max(0, w - W * sc - 1),
    ox = slack ? 0 : (w - W * sc) / 2,
    oy = (h - H * sc) / 2,
    XB = view.xb;
  view.sc = sc;
  view.sy = sy;
  view.ox = ox;
  view.oy = oy;
  view.slack = slack;
  // Margins around the lab: the hull wall and deck plating continue to the edges.
  cx.setTransform(d, 0, 0, d, 0, 0);
  const wallY = oy + 96 * sy;
  cx.fillStyle = "#182038";
  cx.fillRect(0, 0, w, h);
  cx.fillStyle = "#0f1529";
  cx.fillRect(0, 0, w, wallY);
  cx.fillStyle = "rgba(111,214,224,.3)";
  cx.fillRect(0, wallY - 2 * sc, w, 2 * sc);
  cx.strokeStyle = "rgba(111,214,224,.06)";
  cx.lineWidth = 1;
  const step = 40 * sc;
  for (let x = ox % step; x < w; x += step) {
    cx.beginPath();
    cx.moveTo(x, wallY);
    cx.lineTo(x, h);
    cx.stroke();
  }
  for (let y = wallY + step; y < h; y += step) {
    cx.beginPath();
    cx.moveTo(0, y);
    cx.lineTo(w, y);
    cx.stroke();
  }
  cx.fillStyle = "#e8eefc";
  for (let k = 0; k < 40; k++) {
    const sx = (k * 97.3) % w,
      sy = (k * 31.7) % Math.max(1, wallY - 8);
    if (slack ? !(sx > XB * sc && sx < XB * sc + slack) : sx > ox && sx < ox + W * sc) continue;
    cx.globalAlpha = 0.25 + 0.25 * Math.sin(t / 900 + k);
    cx.fillRect(sx, sy + 4, 1.6, 1.6);
  }
  cx.globalAlpha = 1;
  const pass = (off, x0, x1) => {
    cx.save();
    cx.beginPath();
    cx.rect(x0, 0, x1 - x0, h);
    cx.clip();
    cx.setTransform(sc * d, 0, 0, sc * d, (ox + off) * d, oy * d);
    room(t);
    plates();
    cx.restore();
  };
  const cut = ox + XB * sc;
  pass(0, 0, slack ? cut : w);
  if (slack) pass(slack, cut + slack, w);
  cx.setTransform(sc * d, 0, 0, sc * d, ox * d, oy * d);
  boards(slack / sc);
  noticeBoard(t);
  meetingStation(t);
  captainBack();
  const novaHome = atHome(mgr);
  captainFront(states.manager?.state === "running" || !!mgr.status);
  if (novaHome && !mgr.gone)
    alien(mgr.x, mgr.y + SIT(mgr), CREW.manager, { selected: ui.agent === "manager", sit: mgr.sit, hand: waving(mgr) });
  // collected capsules waiting on Nova's desk
  for (let k = 0; k < Math.min(mgr.stack, 8); k++) {
    cx.fillStyle = "#eef3ff";
    rr(MGR.x - 40 + (k % 4) * 9, MGR.y - 4 - Math.floor(k / 4) * 8, 7, 12, 3.5);
    cx.fill();
    cx.fillStyle = "#ffb547";
    rr(MGR.x - 40 + (k % 4) * 9, MGR.y + 2 - Math.floor(k / 4) * 8, 7, 6, 3);
    cx.fill();
  }
  docDraw(performance.now());
  railDraw(t);
  const items = [];
  sprites.forEach((sp, i) => {
    const st = states[sp.id]?.state || "idle";
    items.push({ y: DESKS[i][1], draw: () => console_(DESKS[i][0], DESKS[i][1], sp.a, st === "running" && atHome(sp)) });
    const nn = crewNoteCount(sp.id);
    if (nn)
      items.push({
        y: DESKS[i][1] + 0.5,
        draw: () => {
          // 책상 위 메모지
          for (let k = 0; k < Math.min(nn, 3); k++) {
            const x = DESKS[i][0] + 46 + k * 5,
              y = DESKS[i][1] - 16 - k * 3;
            cx.save();
            cx.translate(x, y);
            cx.rotate(-0.12 + k * 0.1);
            cx.fillStyle = "rgba(0,0,0,.25)";
            cx.fillRect(-6, -5, 14, 14);
            cx.fillStyle = "#ffe36e";
            cx.fillRect(-7, -7, 14, 14);
            cx.fillStyle = "#e0a800";
            cx.fillRect(-7, -7, 14, 3);
            cx.strokeStyle = "#8a6d00";
            cx.lineWidth = 1;
            cx.beginPath();
            cx.moveTo(-4, -1);
            cx.lineTo(4, -1);
            cx.moveTo(-4, 2.5);
            cx.lineTo(3, 2.5);
            cx.stroke();
            cx.restore();
          }
        },
      });
    if (!sp.gone)
      items.push({
        y: atHome(sp) ? DESKS[i][1] + 0.4 : sp.y + 30,
        draw: () => {
          const k = shiftW(sp.x);
          cx.translate(k, 0);
          if (!resting(sp, sp.a, { selected: ui.agent === sp.id }, performance.now()))
            alien(sp.x, sp.y + SIT(sp), sp.a, {
              sit: sp.sit,
              hand: waving(sp),
              tag: sp.tag && performance.now() - sp.tag.t < 1500 ? sp.tag : null,
              walking: sp.moving,
              carrying: sp.carrying,
              selected: ui.agent === sp.id,
              look: sp.dir,
            });
          cx.translate(-k, 0);
        },
      });
  });
  if (!novaHome && !mgr.gone && !mgr.inRoom)
    items.push({
      y: mgr.y + 30,
      draw: () => {
        const k = shiftW(mgr.x);
        cx.translate(k, 0);
        alienMgr();
        cx.translate(-k, 0);
      },
    });
  function alienMgr() {
    if (resting(mgr, CREW.manager, { selected: ui.agent === "manager" }, performance.now())) return;
    alien(mgr.x, mgr.y, CREW.manager, {
      hand: waving(mgr),
      walking: mgr.moving,
      carrying: mgr.carrying,
      selected: ui.agent === "manager",
      look: mgr.dir,
    });
  }
  [
    [SOFA_Y + 30.5, loungeSofa],
    [LTABLE.y + 14, () => loungeTable(t)],
    [512, () => machine(3, performance.now())],
    [512.1, () => machine(4, performance.now())],
    [551, () => lounger(5)],
    [551.1, () => lounger(6)],
  ].forEach(([y, f]) =>
    items.push({
      y,
      draw: () => {
        const k = shiftW(856);
        cx.translate(k, 0);
        f();
        cx.translate(-k, 0);
      },
    }),
  );
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());
  cx.font = `9px "IBM Plex Mono", monospace`;
  cx.textBaseline = "middle";
  cx.textAlign = "center";
  for (const s of sparks) {
    cx.globalAlpha = Math.max(0, s.life / 1.4);
    cx.fillStyle = s.tone;
    cx.fillText(s.bit, s.x, s.y);
  }
  cx.globalAlpha = 1;
  cx.textAlign = "left";
  const nowT = performance.now();
  // Daylight through the viewport: morning sun beams, bright midday, golden afternoon, warm sunset.
  let L = null;
  {
    const dn = new Date(),
      hrL = dn.getHours() + dn.getMinutes() / 60;
    L =
      hrL >= 6 && hrL < 11
        ? { c: "255,200,120", a: 0.16, beam: 0.3, tilt: -0.5 }
        : hrL >= 11 && hrL < 15
          ? { c: "236,244,255", a: 0.13, beam: 0.1, tilt: 0 }
          : hrL >= 15 && hrL < 17.5
            ? { c: "255,198,120", a: 0.12, beam: 0.15, tilt: 0.5 }
            : hrL >= 17.5 && hrL < 19.5
              ? { c: "255,140,90", a: 0.09, beam: 0.08, tilt: 0.8 }
              : null;
  }
  const sun = () => {
    if (!L) return;
    cx.save();
    cx.beginPath();
    cx.rect(-ox / sc, 0, w / sc, H + 200);
    cx.roundRect(NOTICEB.x - 0.8, NOTICEB.y - 0.8, NOTICEB.w + 1.6, NOTICEB.h + 1.6, 9.8);
    cx.roundRect(MEETB.x - 0.8, MEETB.y - 0.8, MEETB.w + 1.6, MEETB.h + 1.6, 12.8);
    if (BOARDS.top) cx.roundRect(BOARDS.top.x - 0.8, BOARDS.top.y - 0.8, BOARDS.top.w + 1.6, BOARDS.top.h + 1.6, 12.8);
    cx.roundRect(LOUNGE.x + shiftW(856) - 0.8, LOUNGE.y - 0.8, LOUNGE.w + 1.6, LOUNGE.h + 1.6, 12.8);
    cx.clip("evenodd");
    cx.globalCompositeOperation = "screen";
    const fill = cx.createLinearGradient(0, 96, 0, H);
    fill.addColorStop(0, `rgba(${L.c},${L.a})`);
    fill.addColorStop(1, `rgba(${L.c},${L.a * 0.35})`);
    cx.fillStyle = fill;
    cx.fillRect(-ox / sc, 96, w / sc, H - 96);
    const sh = reduce ? 1 : 0.85 + 0.15 * Math.sin(t / 2400),
      dx = L.tilt * (H - 84);
    for (let k = 0; k < 4; k++) {
      const x0 = 306 + k * 100,
        x1 = x0 + 58;
      const g = cx.createLinearGradient(0, 84, 0, H);
      g.addColorStop(0, `rgba(${L.c},${L.beam * sh})`);
      g.addColorStop(1, `rgba(${L.c},0)`);
      cx.fillStyle = g;
      cx.beginPath();
      cx.moveTo(x0, 84);
      cx.lineTo(x1, 84);
      cx.lineTo(x1 + dx + 40, H);
      cx.lineTo(x0 + dx - 10, H);
      cx.closePath();
      cx.fill();
    }
    const gl = cx.createRadialGradient(492, 90, 0, 492, 90, 300);
    gl.addColorStop(0, `rgba(${L.c},${L.a * 1.6})`);
    gl.addColorStop(1, `rgba(${L.c},0)`);
    cx.fillStyle = gl;
    cx.fillRect(192, 90, 600, 300);
    cx.restore();
  };
  if (!flow.offMode) sun();
  if (flow.offMode) {
    // Lights down after hours, with a sign saying when work starts again.
    const ot = overtimeNow(),
      staying = people.filter((sp) => !sp.gone && sp !== mgr && crewBusy(sp)).length;
    cx.fillStyle = `rgba(5, 8, 18, ${(ot ? 0.26 : 0.42) * (L ? 0.45 : 1)})`;
    cx.fillRect(-ox / sc, 96, w / sc, H - 96);
    sun();
    cx.fillStyle = "#121a30";
    rr(230, 318, 300, 46, 23);
    cx.fill();
    cx.strokeStyle = ot
      ? `rgba(255,107,125,${reduce ? 0.8 : 0.5 + (0.35 * (Math.sin(nowT / 500) + 1)) / 2})`
      : "rgba(255,181,71,.6)";
    cx.lineWidth = 1.2;
    rr(230, 318, 300, 46, 23);
    cx.stroke();
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.font = `15px "Black Han Sans", sans-serif`;
    cx.fillStyle = ot ? "#ff8a9a" : "#ffb547";
    cx.fillText(
      ot
        ? `야근 중 · ${staying ? staying + "명이 " : ""}남은 업무 처리 중`
        : leaveDay()
          ? "오늘은 특별휴가 · 다음 출근일 10:00 업무 시작"
          : "퇴근 시간 · 내일 10:00 업무 시작",
      380,
      342,
    );
    cx.textAlign = "left";
  }
  monitorCalls(t);
  people.forEach((sp) => {
    if (sp.gone) return;
    const [text, kind] = bubbleFor(sp, nowT);
    if (text) {
      const k = shiftW(sp.x);
      cx.translate(k, 0);
      bubble(sp.x, sp.y + SIT(sp) - 40, text, kind);
      cx.translate(-k, 0);
    }
  });
  // 센서가 하는 말
  ROOMS.forEach((r) => {
    const q = (r.says || []).filter((m) => nowT >= m.from && nowT < m.until).slice(-2),
      at = sensorAt(r);
    const m = q.pop();
    if (!m) return;
    // 센서 위 작은 한 줄 전광판. 문 앞에 선 크루를 가리지 않게 문 반대쪽으로 펼친다
    cx.save();
    cx.font = `11.5px ${FONT}`;
    const out = / 퇴근$/.test(m.text),
      c = out ? "#ffb547" : "#5fd3b0",
      w = cx.measureText(m.text).width + 16,
      x = r.side === "left" || r.rs > 0 ? at.x - 9 : at.x + 9 - w,
      y = at.y - 34;
    cx.globalAlpha = Math.min(1, (nowT - m.from) / 160, (m.until - nowT) / 260);
    cx.fillStyle = "#07101f";
    cx.strokeStyle = c;
    cx.lineWidth = 1.4;
    rr(x, y, w, 19, 6);
    cx.fill();
    cx.stroke();
    cx.fillStyle = c;
    cx.beginPath();
    cx.moveTo(at.x - 4, y + 19);
    cx.lineTo(at.x + 4, y + 19);
    cx.lineTo(at.x, y + 24);
    cx.fill();
    cx.textAlign = "left";
    cx.textBaseline = "middle";
    cx.fillText(m.text, x + 8, y + 10);
    cx.restore();
  });
  kyorong(nowT);
}

/** 가려져 있을 때는 그리지 않고 움직임만 이어 간다. 그래야 결재하러 가는 일이 중간에 멈추지 않는다. */
export function walkUnseen() {
  if (!document.hidden) return;
  const now = performance.now();
  for (let left = Math.min(2, (now - flow.lastFrame) / 1000); left > 0; left -= 0.05) step(Math.min(0.05, left));
  flow.lastFrame = now;
}

export function loop(t) {
  const dt = Math.max(0, Math.min(0.05, (t - flow.lastFrame) / 1000));
  flow.lastFrame = t;
  if (!document.hidden) {
    step(dt);
    draw(t);
  }
  requestAnimationFrame(loop);
}
