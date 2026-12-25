import { FONT } from "../art.js";
import { cx } from "../canvas.js";
import { W } from "../map.js";

export const rr = (x, y, w, h, r) => {
  cx.beginPath();
  cx.roundRect ? cx.roundRect(x, y, w, h, r) : cx.rect(x, y, w, h);
};
export const ell = (x, y, rx, ry) => {
  cx.beginPath();
  cx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
};
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
  return `rgb(${c.join(",")})`;
};

function wrap(text, max, lines) {
  const out = [];
  let cur = "";
  const chars = [...String(text)];
  let cut = false;
  for (let i = 0; i < chars.length; i++) {
    if (cx.measureText(cur + chars[i]).width > max) {
      out.push(cur);
      cur = chars[i];
      if (out.length === lines) {
        cut = true;
        break;
      }
    } else cur += chars[i];
  }
  if (!cut && cur) out.push(cur);
  if (cut) out[lines - 1] = out[lines - 1].slice(0, -1) + "…";
  return out.slice(0, lines);
}

export function bubble(x, y, text, kind) {
  cx.font = `12.5px ${FONT}`;
  const lines =
      kind === "say"
        ? text.split(" ").reduce(
            (o, q) => {
              const v = o[o.length - 1];
              if (v && cx.measureText(v + " " + q).width > 215) o.push(q);
              else o[o.length - 1] = v ? v + " " + q : q;
              return o;
            },
            [""],
          )
        : wrap(text, 150, 2),
    w = Math.max(...lines.map((l) => cx.measureText(l).width)) + 20,
    h = lines.length * 17 + 10;
  const bx = Math.max(6, Math.min(W - w - 6, x - w / 2)),
    by = Math.max(4, y - h - 10);
  cx.fillStyle = "#eef3ff";
  cx.strokeStyle = kind === "err" ? "#ff6b6b" : kind === "ok" || kind === "say" ? "#5fd3b0" : "rgba(111,214,224,.8)";
  cx.lineWidth = kind ? 2 : 1.2;
  rr(bx, by, w, h, 10);
  cx.fill();
  cx.stroke();
  cx.beginPath();
  cx.moveTo(x - 6, by + h - 0.5);
  cx.lineTo(x, by + h + 8);
  cx.lineTo(x + 6, by + h - 0.5);
  cx.fill();
  cx.fillStyle = kind === "err" ? "#b02a2a" : kind === "ok" || kind === "say" ? "#1f7a60" : "#18203a";
  cx.textBaseline = "top";
  cx.textAlign = "left";
  lines.forEach((l, i) => cx.fillText(l, bx + 10, by + 6 + i * 17));
}

function eye(x, y, r, look = 0) {
  cx.fillStyle = "#ffffff";
  ell(x, y, r, r * 1.08);
  cx.fill();
  cx.fillStyle = "#141a33";
  ell(x + look * r * 0.3, y + r * 0.12, r * 0.58, r * 0.62);
  cx.fill();
  cx.fillStyle = "#ffffff";
  ell(x + look * r * 0.3 - r * 0.22, y - r * 0.2, r * 0.2, r * 0.2);
  cx.fill();
}

function blush(x, y) {
  cx.fillStyle = "rgba(255,140,170,.45)";
  ell(x, y, 3.2, 1.8);
  cx.fill();
}

// 사내 공지 게시판: brushed-metal frame, dark panel with a glowing blue edge, notes pinned with magnets.
export function wrapText(t, maxW, lines) {
  const out = [];
  let cur = "";
  for (const ch of String(t)) {
    if (cx.measureText(cur + ch).width > maxW) {
      out.push(cur);
      cur = ch.trim();
      if (out.length === lines) break;
    } else cur += ch;
  }
  if (out.length < lines && cur) out.push(cur);
  if (out.length === lines && cx.measureText(out.join("")).width < cx.measureText(String(t)).width - 1)
    out[lines - 1] = fitText(out[lines - 1] + "…", maxW);
  return out.slice(0, lines);
}

export function fitText(t, maxW) {
  t = String(t);
  if (cx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && cx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}
