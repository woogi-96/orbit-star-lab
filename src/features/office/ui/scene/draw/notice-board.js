import { CREW_LIST } from "../../../../../core/crew.js";
import { store } from "../../../../../core/store.js";
import { ymd } from "../../../../../core/time.js";
import { boardList, freshNotice, isMinutes, readsOf } from "../../../../notices/service/board.js";
import { noticeDates, shortDate } from "../../../../notices/service/rules.js";
import { hasSeenWorklog, worklogDate, worklogTeam, worklogWho } from "../../../../worklog/service/worklog.js";
import { FONT } from "../art.js";
import { cx } from "../canvas.js";
import { NOTICEB } from "../map.js";
import { reduce } from "../state.js";
import { ell, fitText, rr, wrapText } from "./shapes.js";

// 공지에 적힌 날짜(없으면 올린 날짜)
const nbWhenMemo = new Map(),
  NBF = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

function nbWhen(n) {
  const key = `${n.id}|${n.title}|${n.text || ""}`;
  let v = nbWhenMemo.get(key);
  if (v === undefined) {
    let ds = [];
    try {
      ds = noticeDates(`${n.title}\n${n.text || ""}`, new Date(n.t));
    } catch {}
    v = ds.length ? (ds.length > 1 ? `${shortDate(ds[0])} – ${shortDate(ds[ds.length - 1])}` : shortDate(ds[0])) : "";
    if (nbWhenMemo.size > 200) nbWhenMemo.clear();
    nbWhenMemo.set(key, v);
  }
  return v;
}

// 우기 지시(2026-12-23): 다크 네이비에 보라 조명, 메모 카드가 붙은 게시판
export function noticeBoard(t) {
  const B = NOTICEB,
    list = boardList(),
    fresh = list.filter(freshNotice).length,
    td = ymd(new Date());
  const wl = [...store.wlog.values()]
    .filter((l) => l.date === td || (l.status === "ready" && l.date > td))
    .sort((a, b) => (a.status === "sent") - (b.status === "sent") || a.date.localeCompare(b.date))[0];
  const pulse = reduce ? 0.7 : 0.5 + (0.3 * (Math.sin(t / (fresh ? 420 : 1100)) + 1)) / 2;
  const g = cx.createLinearGradient(B.x, B.y, B.x + B.w, B.y + B.h);
  g.addColorStop(0, "#0d1038");
  g.addColorStop(0.6, "#070923");
  g.addColorStop(1, "#150c3c");
  cx.save();
  cx.shadowColor = `rgba(130,95,250,${pulse})`;
  cx.shadowBlur = 14;
  cx.fillStyle = g;
  rr(B.x, B.y, B.w, B.h, 9);
  cx.fill();
  cx.restore();
  cx.save();
  rr(B.x, B.y, B.w, B.h, 9);
  cx.clip();
  // 보라 성운, 궤도, 별, 달
  const neb = cx.createRadialGradient(B.x + 206, B.y + 62, 2, B.x + 206, B.y + 62, 46);
  neb.addColorStop(0, "rgba(140,85,255,.42)");
  neb.addColorStop(1, "rgba(140,85,255,0)");
  cx.fillStyle = neb;
  cx.fillRect(B.x + 150, B.y + 14, 82, 80);
  cx.strokeStyle = "rgba(150,115,255,.4)";
  cx.lineWidth = 0.8;
  cx.beginPath();
  cx.ellipse(B.x + 168, B.y + 64, 58, 17, -0.32, 0, 6.3);
  cx.stroke();
  const oa = reduce ? 0.6 : t / 9000;
  cx.fillStyle = "#c9b5ff";
  {
    const ex = 58 * Math.cos(oa),
      ey = 17 * Math.sin(oa),
      c = Math.cos(-0.32),
      q = Math.sin(-0.32);
    ell(B.x + 168 + ex * c - ey * q, B.y + 64 + ex * q + ey * c, 1.6, 1.6);
    cx.fill();
  }
  for (let k = 0; k < 16; k++) {
    cx.globalAlpha = reduce ? 0.5 : 0.3 + 0.3 * Math.sin(t / 1200 + k * 2.3);
    cx.fillStyle = "#d9ceff";
    ell(B.x + 8 + ((k * 53.3) % (B.w - 16)), B.y + 6 + ((k * 31.7) % (B.h - 12)), 0.6, 0.6);
    cx.fill();
  }
  cx.globalAlpha = 1;
  cx.restore();
  cx.strokeStyle = `rgba(150,125,255,${0.55 + pulse * 0.4})`;
  cx.lineWidth = 1.3;
  rr(B.x, B.y, B.w, B.h, 9);
  cx.stroke();
  // 확성기
  const px = B.x + 18,
    py = B.y + 16;
  cx.fillStyle = "#080a28";
  ell(px, py, 10.5, 10.5);
  cx.fill();
  cx.strokeStyle = "#8f6cff";
  cx.lineWidth = 1.2;
  ell(px, py, 10.5, 10.5);
  cx.stroke();
  cx.save();
  cx.translate(px - 0.6, py + 0.4);
  cx.rotate(-0.22);
  cx.fillStyle = "#e9e3ff";
  cx.beginPath();
  cx.moveTo(-5.4, -1.8);
  cx.lineTo(-1.6, -2.2);
  cx.lineTo(3.4, -5);
  cx.lineTo(3.4, 4.6);
  cx.lineTo(-1.6, 2);
  cx.lineTo(-5.4, 1.7);
  cx.closePath();
  cx.fill();
  cx.fillRect(-3.8, 1.6, 2.3, 4);
  cx.strokeStyle = "#e9e3ff";
  cx.lineWidth = 1;
  [-2.6, 0, 2.6].forEach((q) => {
    cx.beginPath();
    cx.moveTo(5.2, q);
    cx.lineTo(6.9, q * 1.35);
    cx.stroke();
  });
  cx.restore();
  // 이름
  cx.textAlign = "left";
  cx.textBaseline = "middle";
  cx.font = `800 12.5px ${NBF}`;
  cx.fillStyle = "#f4f2ff";
  cx.fillText("사내 공지 게시판", B.x + 34, B.y + 12);
  cx.font = `6.6px "Orbitron", sans-serif`;
  cx.fillStyle = "#9d8df0";
  cx.fillText("ORBITAL NOTICE BOARD", B.x + 34, B.y + 23);
  // 건수
  if (list.length) {
    const tx = fresh ? `NEW ${fresh}` : `${list.length}건 ›`;
    cx.font = `800 9.5px ${NBF}`;
    const w = cx.measureText(tx).width + 14;
    cx.fillStyle = fresh ? "#7c4df0" : "rgba(20,18,60,.9)";
    rr(B.x + B.w - w - 8, B.y + 8, w, 16, 8);
    cx.fill();
    cx.strokeStyle = "rgba(160,135,255,.75)";
    cx.lineWidth = 0.9;
    rr(B.x + B.w - w - 8, B.y + 8, w, 16, 8);
    cx.stroke();
    cx.fillStyle = "#fff";
    cx.textAlign = "center";
    cx.fillText(tx, B.x + B.w - w / 2 - 8, B.y + 16.5);
  }
  const ln = cx.createLinearGradient(B.x + 8, 0, B.x + B.w - 8, 0);
  ln.addColorStop(0, "rgba(150,120,255,.75)");
  ln.addColorStop(1, "rgba(150,120,255,0)");
  cx.fillStyle = ln;
  cx.fillRect(B.x + 8, B.y + 30, B.w - 16, 1);
  // 메모 카드
  const cards = [];
  if (wl)
    cards.push({
      tag: "업무일지",
      title: `${wl.date === td ? "오늘" : worklogDate(wl.date)} 업무일지`,
      when: (() => {
        const w = worklogWho(wl);
        return w.length > 2 ? `${w.slice(0, 2).join("·")} 외 ${w.length - 2}` : w.join("·");
      })(),
      foot: wl.status === "sent" ? "전달 완료" : wl.date === td ? (hasSeenWorklog(wl) ? "확인 중" : "확인 전") : "출근하면 확인",
      right: wl.date === td ? `✓${hasSeenWorklog(wl)}/${worklogTeam(wl).length}` : "",
      ok: hasSeenWorklog(wl) === worklogTeam(wl).length,
    });
  list.slice(0, wl ? 1 : 2).forEach((n) => {
    const d0 = new Date(n.t),
      rc = CREW_LIST.filter((a) => readsOf(n)[a.id]).length,
      w = isMinutes(n) ? "" : nbWhen(n), // 회의기록에 나온 날짜는 공지 날짜가 아니다
      p = `${d0.getMonth() + 1}/${d0.getDate()}`;
    cards.push({
      title: n.title,
      when: w || p,
      foot: w ? `${p} 올림` : "올린 날",
      right: `✓${rc}/${CREW_LIST.length}`,
      ok: rc === CREW_LIST.length,
      pin: n.pinned,
    });
  });
  const top = B.y + 36,
    nh = B.h - 42;
  if (!cards.length) {
    cx.setLineDash([4, 3]);
    cx.strokeStyle = "rgba(170,145,255,.5)";
    cx.lineWidth = 1;
    rr(B.x + 10, top, B.w - 20, nh, 6);
    cx.stroke();
    cx.setLineDash([]);
    cx.textAlign = "center";
    cx.font = `10.5px ${FONT}`;
    cx.fillStyle = "#c3bbea";
    cx.fillText("눌러서 업무일지·공지 쓰기", B.x + B.w / 2, top + nh / 2);
    cx.textAlign = "left";
    return;
  }
  const nw = cards.length > 1 ? 104 : 128;
  cards.forEach((c, i) => {
    cx.save();
    cx.translate(B.x + 10 + nw / 2 + i * (nw + 5), top + nh / 2);
    cx.rotate([-0.018, 0.014][i]);
    const cg = cx.createLinearGradient(0, -nh / 2, 0, nh / 2);
    cg.addColorStop(0, "#fdf6ee");
    cg.addColorStop(1, "#ddd3fa");
    cx.save();
    cx.shadowColor = "rgba(0,0,0,.55)";
    cx.shadowBlur = 5;
    cx.shadowOffsetY = 2;
    cx.fillStyle = cg;
    rr(-nw / 2, -nh / 2, nw, nh, 4);
    cx.fill();
    cx.restore();
    cx.textBaseline = "top";
    cx.textAlign = "left";
    cx.font = `800 11px ${NBF}`;
    cx.fillStyle = "#14153a";
    const ls = wrapText(c.title, nw - 12, 2);
    if (ls.length > 1) cx.font = `800 9.6px ${NBF}`;
    ls.forEach((l, k) => cx.fillText(l, -nw / 2 + 6, -nh / 2 + 6 + k * 10.6));
    cx.font = `800 ${ls.length > 1 ? 10 : 12}px ${NBF}`;
    cx.fillStyle = "#6335dd";
    cx.fillText(fitText(c.when, nw - 12), -nw / 2 + 6, -nh / 2 + (ls.length > 1 ? 28 : 21));
    cx.font = `8px ${FONT}`;
    cx.fillStyle = "#5d5a86";
    cx.fillText(c.foot, -nw / 2 + 6, nh / 2 - 11.5);
    cx.textAlign = "right";
    cx.fillStyle = c.ok ? "#14805a" : "#5d5a86";
    cx.fillText(c.right, nw / 2 - 6, nh / 2 - 11.5);
    // 테이프와 압정
    cx.fillStyle = "rgba(160,130,245,.5)";
    cx.fillRect(-15, -nh / 2 - 3, 30, 6);
    cx.fillStyle = c.pin ? "#ffb547" : "#7c3df0";
    ell(0, -nh / 2 - 0.5, 3.2, 3.2);
    cx.fill();
    cx.fillStyle = "rgba(255,255,255,.75)";
    ell(-1, -nh / 2 - 1.6, 1, 1);
    cx.fill();
    cx.restore();
  });
  cx.textAlign = "left";
  cx.textBaseline = "middle";
}
