import { museWaiting } from "../../../../kyorong/service/chat.js";
import { claudeDoing, claudeWaiting, duetWaiting } from "../../../../kyorong/service/claude-code.js";
import { inbox, museLit } from "../../../../kyorong/service/inbox.js";
import { kyoWaitN } from "../../../../kyorong/service/requests.js";
import { liveMeeting } from "../../../../meeting/service/meetings.js";
import { museHere } from "../../../../meeting/service/muse.js";
import { EMPTY_IMG, FONT, ROOM_IMG } from "../art.js";
import { cx } from "../canvas.js";
import { MEETB } from "../map.js";
import { CLD, KYO, MEET, mgr, reduce } from "../state.js";
import { ell, rr } from "./shapes.js";

const GREEN = [158, 214, 126],
  ORANGE = [240, 153, 95],
  PURPLE = [180, 140, 255];

// 우기 지시(2026-12-30): 회의 중에는 우기가 준 회의실 그림을, 회의가 끝나면 비어 있는 회의실을 보여 준다.
const CUT = { x: 0, y: 188, w: 1200, h: 470 }; // 그림에서 창문과 탁자만 쓴다(위쪽 글자 칸은 뺀다)
function roomPicture(live, t) {
  const x = MEETB.x + 6,
    y = MEETB.y + 24,
    w = MEETB.w - 12,
    h = MEETB.h - 30,
    k = w / CUT.w,
    img = live ? ROOM_IMG : EMPTY_IMG;
  cx.save();
  rr(x, y, w, h, 6);
  cx.clip();
  cx.fillStyle = "#0b0d2a";
  cx.fillRect(x, y, w, h);
  if (img.complete && img.naturalWidth) {
    cx.imageSmoothingQuality = "high";
    cx.drawImage(img, CUT.x, CUT.y, CUT.w, CUT.h, x, y, w, CUT.h * k);
  }
  if (live) {
    const at = (px, py) => [x + px * k, y + (py - CUT.y) * k];
    const here = !!live.muse && museHere();
    if (!here) {
      const [mx, my] = at(1015, 540),
        shade = cx.createRadialGradient(mx, my, 6, mx, my, 27);
      shade.addColorStop(0, "rgba(7,10,34,.86)");
      shade.addColorStop(1, "rgba(7,10,34,0)");
      cx.fillStyle = shade;
      cx.fillRect(mx - 28, my - 28, 56, 56);
    }
    const pulse = reduce ? 1 : 0.6 + 0.4 * Math.sin(t / 420);
    plate(...at(240, 397), 30, "CLAUDE", ORANGE, pulse);
    plate(...at(630, 376), 25, "NOVA", PURPLE, pulse);
    plate(...at(1001, 399), 29, "MUSE", here ? GREEN : [120, 130, 160], here ? pulse : 0.3);
  }
  cx.restore();
}

/** 그림 속 이름표 자리에 덮는 작은 이름표 */
function plate(x, y, w, name, [r, g, b], light) {
  cx.fillStyle = "#0c0d36";
  rr(x - w / 2, y - 7.5, w, 15, 3);
  cx.fill();
  cx.strokeStyle = `rgba(${r},${g},${b},${0.35 + 0.65 * light})`;
  cx.lineWidth = 0.9;
  rr(x - w / 2, y - 7.5, w, 15, 3);
  cx.stroke();
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.font = `5.4px "Orbitron", sans-serif`;
  cx.fillStyle = `rgb(${r},${g},${b})`;
  cx.fillText(name, x, y + 0.4);
}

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
    inside = !!mgr.inMeeting;
  const glow = reduce ? 1 : 0.55 + (0.45 * (Math.sin(t / 320) + 1)) / 2;
  const live = MEET.begun ? liveMeeting() : null;
  cx.fillStyle = "rgba(0,0,0,.35)";
  rr(B.x + 3, B.y + 5, B.w, B.h, 12);
  cx.fill();
  const g = cx.createLinearGradient(B.x, B.y, B.x, B.y + B.h);
  g.addColorStop(0, "#1f2844");
  g.addColorStop(1, "#161d33");
  cx.fillStyle = g;
  rr(B.x, B.y, B.w, B.h, 12);
  cx.fill();
  cx.strokeStyle = live ? `rgba(180,140,255,${0.45 + 0.45 * glow})` : "rgba(111,214,224,.35)";
  cx.lineWidth = 1.6;
  rr(B.x + 0.5, B.y + 0.5, B.w - 1, B.h - 1, 12);
  cx.stroke();
  roomPicture(live, t);
  // 맡은 일이 있는 쪽의 이름에 불이 켜진다. 회의 중에는 그림 속 이름표가 대신한다.
  const lx = B.x + B.w / 2;
  if (!live) {
    if (!KYO.on && museWaiting().length) seat(lx - 20, B.y + 50, "MUSE", true, GREEN, glow); // 크요롱이 오면 화면 대신 그 자리에 선다
    if (!CLD.on && claudeDoing().length + claudeWaiting().length + duetWaiting().length)
      seat(lx + 20, B.y + 50, "CLAUDE", true, ORANGE, glow);
  }
  cx.textBaseline = "middle";
  // title & door sign
  cx.font = `10px "Orbitron", sans-serif`;
  cx.fillStyle = "#6fd6e0";
  cx.textAlign = "left";
  cx.fillText("MEETING STATION", B.x + 10, B.y + 13);
  cx.font = `9px ${FONT}`;
  cx.fillStyle = live ? "#d3bcff" : "#9aa6c4";
  cx.textAlign = "right";
  cx.fillText(
    live ? "● 회의 중" : inbox.busy ? "확인 중…" : museLit() ? "🦖 새 소식" : kyoWaitN() ? `진행 중 ${kyoWaitN()}` : "",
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
