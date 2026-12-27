import { museWaiting } from "../../../../kyorong/service/chat.js";
import { claudeDoing, claudeWaiting } from "../../../../kyorong/service/claude-code.js";
import { inbox, museLit } from "../../../../kyorong/service/inbox.js";
import { kyoWaitN } from "../../../../kyorong/service/requests.js";
import { FONT } from "../art.js";
import { cx } from "../canvas.js";
import { MEETB } from "../map.js";
import { CLD, KYO, MEET, mgr, reduce } from "../state.js";
import { ell, rr } from "./shapes.js";

/** 탁자 위 홀로그램 자리 하나. 일을 맡고 있으면 밝게 빛난다. */
function seat(x, y, name, busy, [r, g, b], glow) {
  cx.save();
  if (busy) {
    cx.shadowColor = `rgba(${r},${g},${b},${0.8 * glow})`;
    cx.shadowBlur = 10;
  }
  cx.fillStyle = `rgba(${r},${g},${b},${busy ? 0.25 + 0.25 * glow : 0.12})`;
  rr(x - 18, y, 36, 18, 3);
  cx.fill();
  cx.strokeStyle = `rgba(${r},${g},${b},${busy ? 1 : 0.5})`;
  cx.lineWidth = 1;
  rr(x - 18, y, 36, 18, 3);
  cx.stroke();
  cx.restore();
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.font = `6.5px "Orbitron", sans-serif`;
  cx.fillStyle = busy ? "#ffffff" : `rgb(${r},${g},${b})`;
  cx.fillText(name, x, y + 9);
}

export function meetingStation(t) {
  const B = MEETB,
    lit = false,
    inside = !!mgr.inMeeting; // 불 대신 크요롱이 소식을 알린다
  const glow = reduce ? 1 : 0.55 + (0.45 * (Math.sin(t / 320) + 1)) / 2;
  cx.fillStyle = "rgba(0,0,0,.35)";
  rr(B.x + 3, B.y + 5, B.w, B.h, 12);
  cx.fill();
  if (lit) {
    cx.save();
    cx.shadowColor = `rgba(255,181,71,${0.75 * glow})`;
    cx.shadowBlur = 26;
    cx.fillStyle = "#1c2440";
    rr(B.x, B.y, B.w, B.h, 12);
    cx.fill();
    cx.restore();
  }
  const g = cx.createLinearGradient(B.x, B.y, B.x, B.y + B.h);
  g.addColorStop(0, lit ? "#3a3326" : "#1f2844");
  g.addColorStop(1, lit ? "#272235" : "#161d33");
  cx.fillStyle = g;
  rr(B.x, B.y, B.w, B.h, 12);
  cx.fill();
  cx.strokeStyle = lit ? `rgba(255,181,71,${0.5 + 0.4 * glow})` : "rgba(111,214,224,.35)";
  cx.lineWidth = 1.6;
  rr(B.x + 0.5, B.y + 0.5, B.w - 1, B.h - 1, 12);
  cx.stroke();
  // glass panes
  cx.strokeStyle = "rgba(255,255,255,.07)";
  cx.lineWidth = 1;
  [B.x + 58, B.x + 118].forEach((x) => {
    cx.beginPath();
    cx.moveTo(x, B.y + 26);
    cx.lineTo(x, B.y + B.h - 6);
    cx.stroke();
  });
  // ceiling lamp
  const lx = B.x + B.w / 2,
    ly = B.y + 30;
  if (lit) {
    const cone = cx.createLinearGradient(lx, ly, lx, B.y + B.h);
    cone.addColorStop(0, `rgba(255,200,110,${0.42 * glow})`);
    cone.addColorStop(1, "rgba(255,200,110,0)");
    cx.fillStyle = cone;
    cx.beginPath();
    cx.moveTo(lx - 8, ly);
    cx.lineTo(lx + 8, ly);
    cx.lineTo(lx + 46, B.y + B.h - 4);
    cx.lineTo(lx - 46, B.y + B.h - 4);
    cx.closePath();
    cx.fill();
  }
  cx.fillStyle = lit ? "#ffd27a" : "#3a4466";
  ell(lx, ly, 9, 3.5);
  cx.fill();
  if (lit) {
    cx.save();
    cx.shadowColor = "#ffb547";
    cx.shadowBlur = 14;
    cx.fillStyle = "#fff1c9";
    ell(lx, ly + 1, 4, 2);
    cx.fill();
    cx.restore();
  }
  // round table: 크요롱(Muse)과 클로드 코드의 자리가 나란히 있다(우기 지시 2026-12-27). 맡은 일이 있는 쪽에 불이 켜진다.
  cx.fillStyle = "#2b3658";
  ell(lx, B.y + 74, 42, 8);
  cx.fill();
  cx.fillStyle = "#3a4874";
  ell(lx, B.y + 71, 42, 8);
  cx.fill();
  if (!KYO.on) seat(lx - 20, B.y + 50, "MUSE", museWaiting().length > 0, [158, 214, 126], glow); // 크요롱이 오면 화면 대신 그 자리에 선다
  if (!CLD.on) seat(lx + 20, B.y + 50, "CLAUDE", claudeDoing().length + claudeWaiting().length > 0, [240, 153, 95], glow);
  cx.textBaseline = "middle";
  // title & door sign
  cx.font = `10px "Orbitron", sans-serif`;
  cx.fillStyle = lit ? "#ffd27a" : "#6fd6e0";
  cx.textAlign = "left";
  cx.fillText("MEETING STATION", B.x + 10, B.y + 13);
  cx.font = `9px ${FONT}`;
  cx.fillStyle = "#9aa6c4";
  cx.textAlign = "right";
  cx.fillText(
    inbox.busy ? "확인 중…" : museLit() ? "🦖 새 소식" : kyoWaitN() ? `진행 중 ${kyoWaitN()}` : "",
    B.x + B.w - 10,
    B.y + 13,
  );
  cx.fillStyle = "rgba(111,214,224,.25)";
  cx.fillRect(B.x + 8, B.y + 21, B.w - 16, 1);
  // door at the bottom with NOVA ONLY plate
  const dx = B.x + 116,
    dw = 30,
    nowP = performance.now(),
    scanning = nowP - MEET.scanAt < 1600,
    opened = MEET.open || inside;
  cx.fillStyle = opened ? "#0d1222" : "#26304f";
  cx.fillRect(dx, B.y + B.h - 4, dw, 4);
  if (opened) {
    cx.fillStyle = "rgba(255,210,122,.18)";
    cx.fillRect(dx + 2, B.y + B.h - 26, dw - 4, 22);
  }
  // badge reader on the wall right of the door
  const rx = dx + dw + 13,
    ry = B.y + B.h - 34;
  cx.fillStyle = "#11172b";
  rr(rx, ry, 11, 18, 2.5);
  cx.fill();
  cx.strokeStyle = "rgba(255,255,255,.25)";
  cx.lineWidth = 1;
  rr(rx + 0.5, ry + 0.5, 10, 17, 2.5);
  cx.stroke();
  cx.fillStyle = "#2b3658";
  rr(rx + 2, ry + 7, 7, 8, 1.5);
  cx.fill();
  const led = scanning ? "#5fd3b0" : opened ? "#5fd3b0" : "#ff6b6b";
  cx.save();
  cx.shadowColor = led;
  cx.shadowBlur = scanning ? 10 : 4;
  cx.fillStyle = led;
  ell(rx + 5.5, ry + 3.5, 2, 2);
  cx.fill();
  cx.restore();
  if (scanning) {
    const k = (nowP - MEET.scanAt) / 1600;
    cx.strokeStyle = `rgba(95,211,176,${1 - k})`;
    cx.lineWidth = 1.2;
    ell(rx + 5.5, ry + 11, 6 + 10 * k, 4 + 6 * k);
    cx.stroke();
  }
  cx.fillStyle = "#ffb547";
  rr(dx - 2, B.y + B.h - 16, dw + 4, 10, 3);
  cx.fill();
  cx.font = `6.5px "Orbitron", sans-serif`;
  {
    const pw = dw,
      tw = cx.measureText("NOVA ONLY").width;
    if (tw > pw) cx.font = `${((6.5 * pw) / tw).toFixed(2)}px "Orbitron", sans-serif`;
  } // 표시판 안에 글자가 다 들어오게
  cx.fillStyle = "#2a1a00";
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.fillText("NOVA ONLY", dx + dw / 2, B.y + B.h - 11);
  cx.textAlign = "left";
}
