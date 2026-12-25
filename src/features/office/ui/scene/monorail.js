import { DIVISIONS } from "../../../../core/crew.js";
import { TRAIN_IMG } from "./art.js";
import { cx } from "./canvas.js";
import { CORR, DOCK_X, H, RAIL_Y } from "./map.js";
import { backHome, route } from "./movement.js";
import { PLACES } from "./places.js";
import { flow, people, rail, reduce, view } from "./state.js";
import { crewBusy } from "./workday.js";

// 우기 지시(2026-12-23): 출근·퇴근할 때 본부 문 앞 센서에 크루증을 찍으면 센서가 "실습본부 Pyro 출근"처럼 말한다.
const divName = (r) => (DIVISIONS.find((d) => d.id === r.id)?.ko || "").replace(/\s+/g, "");
export const sensorAt = (r) =>
  r.side === "left" ? { x: r.wx - 16, y: r.dy - r.rs * 30 } : { x: r.dx + r.rs * 30, y: r.y0 - 16 };

export function clockScan(sp, r, kind) {
  const n = performance.now();
  sp.flash = null;
  r.scanAt = n;
  sp.badgeAt = n;
  sp.tag = { t: n, ...sensorAt(r) };
  (r.says = (r.says || []).filter((q) => q.until > n)).push({
    text: `🔊 ${divName(r)} ${sp.a.name} ${kind}`,
    from: n + 420,
    until: n + 3200,
  });
}

export function railStep(dt) {
  if (reduce) return;
  const far = -view.ox / view.sc - 80;
  if (rail.state === "away") {
    rail.x = far;
    if (rail.wait.length || rail.inbound.length || !flow.offMode) {
      rail.state = "arriving";
      rail.riders = rail.inbound.length;
    }
    return;
  }
  if (rail.state === "arriving") {
    rail.x = Math.min(DOCK_X, rail.x + Math.max(50, (DOCK_X - rail.x) * 1.8) * dt);
    if (rail.x >= DOCK_X - 0.5) {
      rail.x = DOCK_X;
      rail.state = "docked";
      rail.hold = 1.6;
      rail.tick = 0.5;
    }
    return;
  }
  if (rail.state === "docked") {
    rail.tick -= dt;
    rail.hold -= dt;
    if (rail.tick <= 0) {
      rail.tick = 0.45;
      const out = rail.inbound.shift();
      if (out) {
        out.riding = false;
        out.gone = false;
        const r = route(out, PLACES.door(out)),
          at = r[r.length - 1];
        out.x = at.x;
        out.y = at.y;
        backHome(out);
        rail.riders = Math.max(0, rail.riders - 1);
        rail.hold = 1.6;
      } else {
        const sp = rail.wait.shift();
        if (sp) {
          sp.waitTrain = false;
          sp.say = "";
          if (crewBusy(sp)) backHome(sp);
          else {
            sp.gone = true;
            sp.x = sp.home.x;
            sp.y = sp.home.y;
            rail.riders++;
          }
          rail.hold = 1.6;
        }
      }
    }
    if (people.some((sp) => sp.leaving)) rail.hold = Math.max(rail.hold, 0.8);
    // During work hours the train waits at the exit; after hours it leaves once everyone going home is aboard.
    if (
      flow.offMode &&
      rail.hold <= 0 &&
      !rail.inbound.length &&
      !rail.wait.length &&
      people.every((p) => p.gone || crewBusy(p))
    ) {
      rail.state = "departing";
      rail.v = 20;
    }
    return;
  }
  rail.v = Math.min(420, rail.v + 260 * dt);
  rail.x -= rail.v * dt;
  if (rail.x < far) {
    rail.state = "away";
    rail.riders = 0;
  }
}

function shuttle(x, y, dir, riders, moving, t) {
  if (TRAIN_IMG.complete && TRAIN_IMG.naturalWidth) {
    // The picture faces left; flip it so the nose points the way the train moves.
    cx.save();
    cx.translate(x, y);
    if (moving) {
      const g = cx.createLinearGradient(-dir * 42, 0, -dir * (66 + (reduce ? 0 : Math.sin(t / 60) * 5)), 0);
      g.addColorStop(0, "rgba(140,230,255,.55)");
      g.addColorStop(1, "rgba(140,230,255,0)");
      cx.fillStyle = g;
      cx.fillRect(dir > 0 ? -70 : 40, -6, 30, 7);
    }
    cx.scale(-dir, 1);
    cx.drawImage(TRAIN_IMG, -42, -16, 84, 34);
    cx.restore();
    return;
  }
  cx.save();
  cx.translate(x, y);
  cx.scale(dir, 1);
  const poly = (pts, fill) => {
    cx.beginPath();
    pts.forEach(([px, py], i) => (i ? cx.lineTo(px, py) : cx.moveTo(px, py)));
    cx.closePath();
    cx.fillStyle = fill;
    cx.fill();
  };
  if (moving) {
    const f = 14 + (reduce ? 0 : Math.sin(t / 45) * 4),
      g = cx.createLinearGradient(-66 - f, 0, -62, 0);
    g.addColorStop(0, "rgba(111,214,224,0)");
    g.addColorStop(1, "rgba(170,236,255,.95)");
    cx.fillStyle = g;
    cx.beginPath();
    cx.moveTo(-62, -6);
    cx.lineTo(-64 - f, -2);
    cx.lineTo(-62, 2);
    cx.closePath();
    cx.fill();
  }
  // solar wing behind the hull
  poly(
    [
      [-46, -9],
      [-22, -9],
      [-30, -21],
      [-54, -21],
    ],
    "#2b3f86",
  );
  cx.strokeStyle = "rgba(160,190,255,.55)";
  cx.lineWidth = 0.7;
  for (let k = 1; k < 4; k++) {
    cx.beginPath();
    cx.moveTo(-46 + k * 6, -9);
    cx.lineTo(-54 + k * 6, -21);
    cx.stroke();
  }
  cx.beginPath();
  cx.moveTo(-50, -15);
  cx.lineTo(-26, -15);
  cx.stroke();
  // rear thruster pod
  const tg = cx.createLinearGradient(0, -7, 0, 3);
  tg.addColorStop(0, "#e2e8f4");
  tg.addColorStop(1, "#6d7895");
  cx.fillStyle = tg;
  cx.beginPath();
  cx.ellipse(-56, -2, 8, 5, 0, 0, Math.PI * 2);
  cx.fill();
  cx.fillStyle = "#6fd6e0";
  cx.beginPath();
  cx.ellipse(-63, -2, 1.6, 3.6, 0, 0, Math.PI * 2);
  cx.fill();
  // bogie riding the beam
  poly(
    [
      [-34, 8],
      [24, 8],
      [20, 13],
      [-30, 13],
    ],
    "#26325a",
  );
  // lower navy hull and upper silver hull, with an angled nose
  poly(
    [
      [-52, 0],
      [44, 0],
      [60, 3],
      [50, 9],
      [-50, 9],
    ],
    "#2c3a6b",
  );
  const hg = cx.createLinearGradient(0, -12, 0, 0);
  hg.addColorStop(0, "#f1f4fb");
  hg.addColorStop(1, "#aeb9d2");
  poly(
    [
      [-52, -10],
      [26, -12],
      [44, -10],
      [60, 3],
      [44, 0],
      [-52, 0],
    ],
    hg,
  );
  cx.strokeStyle = "rgba(20,28,52,.7)";
  cx.lineWidth = 0.8;
  cx.beginPath();
  cx.moveTo(-52, -10);
  cx.lineTo(26, -12);
  cx.lineTo(44, -10);
  cx.lineTo(60, 3);
  cx.lineTo(50, 9);
  cx.lineTo(-50, 9);
  cx.closePath();
  cx.stroke();
  // cockpit glass
  poly(
    [
      [28, -10],
      [43, -9],
      [56, 1],
      [30, 1],
    ],
    "#16203c",
  );
  cx.strokeStyle = "#6fd6e0";
  cx.lineWidth = 1;
  cx.beginPath();
  cx.moveTo(31, -2);
  cx.lineTo(50, -2);
  cx.stroke();
  cx.fillStyle = "rgba(255,255,255,.35)";
  poly(
    [
      [31, -8],
      [38, -8],
      [34, -3],
      [31, -3],
    ],
    "rgba(255,255,255,.28)",
  );
  // cabin doors and windows; lit ones carry crew
  for (let k = 0; k < 5; k++) {
    const wx = -42 + k * 13;
    cx.fillStyle = "#2c3a6b";
    cx.fillRect(wx - 1, -10, 12, 10);
    cx.fillStyle = k < riders ? "#ffd9a0" : "#24304f";
    cx.fillRect(wx + 1, -8, 8, 7);
    if (k < riders) {
      cx.fillStyle = "rgba(255,217,160,.35)";
      cx.fillRect(wx, -9, 10, 9);
    }
  }
  // cyan light strip and running lights
  cx.fillStyle = "#6fd6e0";
  cx.fillRect(-48, 4, 70, 1.4);
  for (let k = 0; k < 4; k++) {
    cx.fillStyle = "#8fe9ff";
    cx.fillRect(28 + k * 4, 5, 2, 1.4);
  }
  cx.restore();
}

export function railDraw(t) {
  const x0 = -view.ox / view.sc,
    yT = RAIL_Y + 13,
    end = CORR - 24;
  cx.fillStyle = "rgba(60,70,100,.55)";
  for (let x = Math.ceil(x0 / 56) * 56; x < end; x += 56) {
    cx.fillRect(x, yT + 4, 4, H - yT);
  }
  const bg = cx.createLinearGradient(0, yT, 0, yT + 5);
  bg.addColorStop(0, "#9aa6c2");
  bg.addColorStop(1, "#4a5578");
  cx.fillStyle = bg;
  cx.fillRect(x0, yT, end - x0, 5);
  cx.fillStyle = "rgba(111,214,224,.5)";
  cx.fillRect(x0, yT + 1, end - x0, 1);
  cx.fillStyle = "rgba(255,181,71,.6)";
  cx.fillRect(DOCK_X - 42, yT + 5, 84, 1.5);
  if (rail.state !== "away")
    shuttle(rail.x, RAIL_Y, rail.state === "departing" ? -1 : 1, rail.riders, rail.state !== "docked", t);
}
