import { CREW } from "../../../../../core/crew.js";
import { isDate } from "../../../../../core/time.js";
import { academicList } from "../../../../contests/service/academic.js";
import { daysLeft } from "../../../../contests/service/joins.js";
import { mcNew } from "../../../../grades/service/mission-control.js";
import { doneCount, practiceWeeks, quizCrew } from "../../../../practice/service/practice.js";
import { quizLecs, quizList, scoreText, weekDone } from "../../../../quizzes/service/quizzes.js";
import { FONT } from "../art.js";
import { cx } from "../canvas.js";
import { BOARDS } from "../map.js";
import { view } from "../state.js";
import { ell, fitText, rr } from "./shapes.js";

export function boards(gapW) {
  BOARDS.top = BOARDS.low = null;
  if (gapW < 130) return;
  const bw = Math.min(gapW - 20, 280),
    bx = view.xb + (gapW - bw) / 2;
  // study status: weeks finished per subject, latest score
  const ty = 208,
    th = 166,
    wide = bw >= 230,
    side = wide ? 50 : 0,
    rw = bw - 16 - side,
    MF = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  const C2 = { predict: ["#6a35e8", "#c08bff"], stats: ["#2f4fd8", "#6cc3ff"] };
  const info = quizCrew().map((a) => {
    const pyro = a === "python", // Pyro는 실습파일 연습을 마친 주차로 센다
      lecs = quizLecs(a),
      qs = quizList(a);
    return {
      a,
      total: pyro ? practiceWeeks().length : lecs.length,
      done: pyro ? doneCount() : lecs.filter((e) => weekDone(a, e.week)).length,
      last: qs.filter((q) => q.status === "graded").sort((x, z) => String(z.gradedAt).localeCompare(String(x.gradedAt)))[0],
      open: qs.filter((q) => q.status === "open").length,
    };
  });
  const pct = (d, n) => (n ? Math.round((d / n) * 100) : 0),
    allP = pct(
      info.reduce((n, x) => n + x.done, 0),
      info.reduce((n, x) => n + x.total, 0),
    ),
    openN = info.reduce((n, x) => n + x.open, 0);
  cx.save();
  cx.textBaseline = "middle";
  cx.textAlign = "left";
  const bg = cx.createLinearGradient(bx, ty, bx + bw, ty + th);
  bg.addColorStop(0, "#0a1230");
  bg.addColorStop(0.6, "#080b22");
  bg.addColorStop(1, "#130d33");
  const ed = cx.createLinearGradient(bx, ty, bx + bw, ty + th);
  ed.addColorStop(0, "#4fb9d8");
  ed.addColorStop(0.5, "#5a62c8");
  ed.addColorStop(1, "#9a63f0");
  cx.save();
  cx.shadowColor = "rgba(110,110,255,.5)";
  cx.shadowBlur = 12;
  cx.fillStyle = bg;
  rr(bx, ty, bw, th, 12);
  cx.fill();
  cx.restore();
  cx.strokeStyle = ed;
  cx.lineWidth = 1.3;
  rr(bx, ty, bw, th, 12);
  cx.stroke();
  // 궤도 표시와 이름
  const ix = bx + 17,
    iy = ty + 16;
  cx.lineWidth = 1.2;
  cx.strokeStyle = "#78cbe8";
  ell(ix, iy, 7.5, 7.5);
  cx.stroke();
  cx.strokeStyle = "#b07bff";
  cx.beginPath();
  cx.ellipse(ix, iy, 11, 3.4, -0.7, 0, 6.3);
  cx.stroke();
  cx.fillStyle = "#dfe8ff";
  ell(ix, iy, 2, 2);
  cx.fill();
  // 결과판 버튼
  const nn = mcNew(),
    btx = nn ? `결과 NEW ${nn}` : "결과판 ›";
  cx.font = `9.5px ${FONT}`;
  const btw = cx.measureText(btx).width + 14,
    bbx = bx + bw - 9 - btw;
  cx.fillStyle = nn ? "#ffb547" : "rgba(20,24,62,.9)";
  rr(bbx, ty + 8, btw, 16, 8);
  cx.fill();
  if (!nn) {
    cx.strokeStyle = "rgba(150,165,235,.6)";
    cx.lineWidth = 0.9;
    rr(bbx, ty + 8, btw, 16, 8);
    cx.stroke();
  }
  cx.fillStyle = nn ? "#2a1a00" : "#e8ecff";
  cx.textAlign = "center";
  cx.fillText(btx, bbx + btw / 2, ty + 16.5);
  cx.textAlign = "left";
  const tx = bx + 32,
    tw = bbx - tx - 6,
    tg = cx.createLinearGradient(tx, 0, tx + tw, 0);
  tg.addColorStop(0, "#9fd0ff");
  tg.addColorStop(1, "#c6b3ff");
  cx.fillStyle = tg;
  const fit = (str, max) => {
    cx.font = `10px "Orbitron", sans-serif`;
    const k = Math.min(max, (10 * tw) / cx.measureText(str).width);
    cx.font = `${k.toFixed(2)}px "Orbitron", sans-serif`;
  };
  if (wide) {
    fit("ORBIT MISSION CONTROL", 11);
    cx.fillText("ORBIT MISSION CONTROL", tx, ty + 16.5);
  } else {
    fit("MISSION CONTROL", 9.5);
    cx.fillText("ORBIT", tx, ty + 11.5);
    cx.fillText("MISSION CONTROL", tx, ty + 21.5);
  }
  const ln = cx.createLinearGradient(bx + 10, 0, bx + bw - 10, 0);
  ln.addColorStop(0, "rgba(130,150,235,.15)");
  ln.addColorStop(0.25, "rgba(110,225,245,.95)");
  ln.addColorStop(0.5, "rgba(130,150,235,.3)");
  ln.addColorStop(1, "rgba(130,150,235,.1)");
  cx.fillStyle = ln;
  cx.fillRect(bx + 10, ty + 30, bw - 20, 1);
  // 크루별 진행
  info.forEach((v, i) => {
    const x = bx + 8,
      y = ty + 36 + i * 35,
      h = 32,
      [c1, c2] = C2[v.a] || [CREW[v.a].tone, CREW[v.a].tone],
      p = pct(v.done, v.total),
      cy = y + h / 2,
      cxi = x + 15;
    const cg = cx.createLinearGradient(x, 0, x + rw, 0);
    cg.addColorStop(0, c1 + "66");
    cg.addColorStop(0.7, c1 + "18");
    cg.addColorStop(1, c1 + "10");
    cx.fillStyle = cg;
    rr(x, y, rw, h, 7);
    cx.fill();
    cx.strokeStyle = c2 + "55";
    cx.lineWidth = 0.8;
    rr(x, y, rw, h, 7);
    cx.stroke();
    cx.fillStyle = "rgba(8,10,32,.75)";
    ell(cxi, cy, 10.5, 10.5);
    cx.fill();
    cx.strokeStyle = c2;
    cx.lineWidth = 1;
    ell(cxi, cy, 10.5, 10.5);
    cx.stroke();
    cx.fillStyle = c2;
    if (v.a === "predict") {
      cx.lineWidth = 0.8;
      [0, 1.05, 2.1].forEach((q) => {
        cx.beginPath();
        cx.ellipse(cxi, cy, 6.6, 2.5, q, 0, 6.3);
        cx.stroke();
      });
      ell(cxi, cy, 1.4, 1.4);
      cx.fill();
    } else if (v.a === "stats")
      [
        [-5, 5],
        [-1.4, 9],
        [2.2, 6.5],
      ].forEach(([dx, q]) => {
        rr(cxi + dx, cy + 4.5 - q, 2.8, q, 0.8);
        cx.fill();
      });
    else {
      cx.beginPath();
      cx.moveTo(cxi + 0.6, cy - 7);
      cx.bezierCurveTo(cxi + 1.4, cy - 3, cxi + 5.4, cy - 1.6, cxi + 4.7, cy + 2.2);
      cx.bezierCurveTo(cxi + 4, cy + 6.6, cxi - 4, cy + 6.6, cxi - 4.7, cy + 2.2);
      cx.bezierCurveTo(cxi - 5, cy - 0.4, cxi - 3, cy - 1.6, cxi - 2.4, cy - 3.4);
      cx.bezierCurveTo(cxi - 1.4, cy - 2.4, cxi + 0.4, cy - 4, cxi + 0.6, cy - 7);
      cx.fill();
      cx.fillStyle = "#3a1608";
      ell(cxi, cy + 3, 1.7, 2.1);
      cx.fill();
    }
    const nx = x + 31,
      ex = x + rw - 8;
    cx.font = `700 ${wide ? 12 : 11}px ${MF}`;
    cx.fillStyle = "#f4f5ff";
    cx.fillText(CREW[v.a].name, nx, y + 12);
    const nw = cx.measureText(CREW[v.a].name).width;
    cx.font = `800 ${wide ? 13 : 11}px ${MF}`;
    cx.fillStyle = c2;
    cx.textAlign = "right";
    cx.fillText(`${p}%`, ex, y + 12);
    const pw = cx.measureText("100%").width;
    const room2 = ex - pw - 5 - nx - nw - 4,
      l1 = `${v.done}/${v.total}주차${wide ? " 완료" : ""}`,
      l2 = [v.last ? `최근 ${scoreText(v.last)}` : "", v.open ? `풀기 ${v.open}` : ""].filter(Boolean);
    cx.font = `8.4px ${FONT}`;
    cx.fillStyle = "#c3cbec";
    const l2t = !l2.length
      ? ""
      : cx.measureText(l2.join(" · ")).width <= room2
        ? l2.join(" · ")
        : v.open
          ? `풀기 ${v.open}`
          : l2[0];
    cx.fillText(fitText(l1, room2), ex - pw - 5, y + (l2t ? 7.5 : 12));
    if (l2t) {
      cx.fillStyle = v.open ? "#ffc46b" : "#98a3cc";
      cx.fillText(fitText(l2t, room2), ex - pw - 5, y + 16.8);
    }
    cx.textAlign = "left";
    const lw = ex - nx;
    cx.fillStyle = "rgba(120,130,190,.25)";
    rr(nx, y + 23, lw, 5, 2.5);
    cx.fill();
    if (v.done && v.total) {
      const w = Math.max(5, (lw * v.done) / v.total),
        g = cx.createLinearGradient(nx, 0, nx + w, 0);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      cx.save();
      cx.shadowColor = c2;
      cx.shadowBlur = 5;
      cx.fillStyle = g;
      rr(nx, y + 23, w, 5, 2.5);
      cx.fill();
      cx.restore();
      cx.fillStyle = "rgba(255,255,255,.85)";
      ell(nx + w - 2.5, y + 25.5, 1.6, 1.6);
      cx.fill();
    }
  });
  // 전체 진행률
  const ring = (x, y, q, lwid) => {
    cx.lineWidth = lwid;
    cx.strokeStyle = "rgba(140,150,200,.35)";
    cx.beginPath();
    cx.arc(x, y, q, 0, 6.3);
    cx.stroke();
    if (!allP) return;
    const g = cx.createLinearGradient(x, y - q, x, y + q);
    g.addColorStop(0, "#63d3ee");
    g.addColorStop(1, "#a86bff");
    cx.strokeStyle = g;
    cx.beginPath();
    cx.arc(x, y, q, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * allP) / 100);
    cx.stroke();
  };
  if (wide) {
    const x = bx + bw - 30,
      y = ty + 80;
    ring(x, y, 17, 4);
    cx.textAlign = "center";
    cx.font = `800 10.5px ${MF}`;
    cx.fillStyle = "#fff";
    cx.fillText(`${allP}%`, x, y + 0.5);
    cx.font = `8.6px ${FONT}`;
    cx.fillStyle = "#aeb7dc";
    cx.fillText("전체 진행률", x, y + 27);
    cx.textAlign = "left";
  }
  // 아래 줄
  const fy = ty + 154;
  cx.fillStyle = "rgba(140,150,230,.2)";
  cx.fillRect(bx + 8, ty + 143, bw - 16, 0.8);
  if (wide) {
    cx.fillStyle = "#a9d4ff";
    cx.beginPath();
    for (let k = 0; k < 8; k++) {
      const q = k % 2 ? 1.4 : 5,
        u = (k * Math.PI) / 4;
      cx.lineTo(bx + 16 + Math.cos(u) * q, fy + Math.sin(u) * q);
    }
    cx.closePath();
    cx.fill();
  } else ring(bx + 16, fy, 5, 2.2);
  cx.font = `9.2px ${FONT}`;
  cx.fillStyle = "#b4bde0";
  cx.fillText(wide ? (openN ? `지금 풀 퀴즈 ${openN}개` : "지금 풀 퀴즈가 없어요") : `전체 진행률 ${allP}%`, bx + 26, fy + 0.5);
  cx.textAlign = "right";
  cx.fillStyle = "#dfe4ff";
  cx.fillText("자세히 보기 ›", bx + bw - 12, fy + 0.5);
  cx.restore();
  cx.textAlign = "left";
  BOARDS.top = { x: bx, y: ty, w: bw, h: th };
  // school calendar D-day
  const ly = 382,
    lh = 146,
    evAll = academicList(),
    ev = evAll.slice(0, 4);
  cx.save();
  cx.textBaseline = "middle";
  cx.textAlign = "left";
  const bg2 = cx.createLinearGradient(bx, ly, bx + bw, ly + lh);
  bg2.addColorStop(0, "#0c1738");
  bg2.addColorStop(0.6, "#080d26");
  bg2.addColorStop(1, "#141038");
  const ed2 = cx.createLinearGradient(bx, ly, bx + bw, ly + lh);
  ed2.addColorStop(0, "#58c7e8");
  ed2.addColorStop(0.5, "#5a6bd0");
  ed2.addColorStop(1, "#9a7cf0");
  cx.save();
  cx.shadowColor = "rgba(90,130,255,.5)";
  cx.shadowBlur = 12;
  cx.fillStyle = bg2;
  rr(bx, ly, bw, lh, 12);
  cx.fill();
  cx.restore();
  cx.strokeStyle = ed2;
  cx.lineWidth = 1.3;
  rr(bx, ly, bw, lh, 12);
  cx.stroke();
  // 달력 아이콘과 이름
  cx.fillStyle = "rgba(60,130,190,.3)";
  rr(bx + 8, ly + 6, 22, 22, 6);
  cx.fill();
  cx.strokeStyle = "#6fd6f0";
  cx.lineWidth = 1;
  rr(bx + 8, ly + 6, 22, 22, 6);
  cx.stroke();
  cx.lineWidth = 1.2;
  rr(bx + 13, ly + 12, 12, 11, 2);
  cx.stroke();
  cx.fillStyle = "#6fd6f0";
  cx.fillRect(bx + 13, ly + 14.6, 12, 1.2);
  cx.fillRect(bx + 15.6, ly + 9.8, 1.3, 3.6);
  cx.fillRect(bx + 21.1, ly + 9.8, 1.3, 3.6);
  [
    [15.4, 17.6],
    [18.4, 17.6],
    [21.4, 17.6],
    [15.4, 20.2],
    [18.4, 20.2],
  ].forEach(([dx, dy]) => cx.fillRect(bx + dx, ly + dy, 1.4, 1.4));
  cx.font = `700 13px "Orbitron", sans-serif`;
  const dw = cx.measureText("D-DAY").width,
    dg = cx.createLinearGradient(bx + 37, 0, bx + 37 + dw, 0);
  dg.addColorStop(0, "#66dcf5");
  dg.addColorStop(1, "#a98bff");
  cx.fillStyle = dg;
  cx.fillText("D-DAY", bx + 37, ly + 17.5);
  cx.font = `800 12.5px ${MF}`;
  cx.fillStyle = "#f4f6ff";
  cx.fillText("학사일정", bx + 43 + dw, ly + 17.5);
  const hx = bx + 43 + dw + cx.measureText("학사일정").width;
  cx.font = `9.5px ${FONT}`;
  const ct = [`${evAll.length}건 ›`, `${evAll.length}건`].find((q) => hx + 5 + cx.measureText(q).width + 12 < bx + bw - 7) || "",
    cw = cx.measureText(ct).width + 12;
  if (ct) {
    cx.fillStyle = "rgba(20,28,66,.9)";
    rr(bx + bw - 9 - cw, ly + 9, cw, 16, 8);
    cx.fill();
    cx.strokeStyle = "rgba(150,175,235,.55)";
    cx.lineWidth = 0.9;
    rr(bx + bw - 9 - cw, ly + 9, cw, 16, 8);
    cx.stroke();
    cx.fillStyle = "#e8ecff";
    cx.textAlign = "center";
    cx.fillText(ct, bx + bw - 9 - cw / 2, ly + 17.5);
    cx.textAlign = "left";
  }
  const ln2 = cx.createLinearGradient(bx + 10, 0, bx + bw - 10, 0);
  ln2.addColorStop(0, "rgba(110,225,245,.9)");
  ln2.addColorStop(0.5, "rgba(130,150,235,.4)");
  ln2.addColorStop(1, "rgba(130,150,235,.1)");
  cx.fillStyle = ln2;
  cx.fillRect(bx + 10, ly + 33, bw - 20, 1);
  if (!ev.length) {
    cx.font = `11.5px ${FONT}`;
    cx.fillStyle = "#9aa6c8";
    cx.fillText("다가오는 학사일정이 없어요", bx + 14, ly + 56);
  }
  // 왼쪽 시간 줄 + D-day 알약 + 일정 이름. 7일 안은 하늘색, 그 뒤는 주황색(레퍼런스)
  const tone2 = (d) => (d <= 7 ? ["#5fe0ee", "#5b86f0"] : ["#ffb35c", "#c77cf0"]),
    ry = (i) => ly + 50 + i * 26,
    tlx = bx + 13;
  ev.forEach((e, i) => {
    const y = ry(i),
      d0 = daysLeft(isDate(e.start) ? e.start : e.end),
      [t1, t2] = tone2(d0);
    if (i < ev.length - 1) {
      cx.fillStyle = t1 + "77";
      cx.fillRect(tlx - 0.6, y, 1.2, 26);
    }
    cx.fillStyle = t1;
    ell(tlx, y, 3.4, 3.4);
    cx.fill();
    cx.fillStyle = "#fff";
    ell(tlx, y, 1.5, 1.5);
    cx.fill();
    const pg = cx.createLinearGradient(bx + 21, 0, bx + 59, 0);
    pg.addColorStop(0, t1);
    pg.addColorStop(1, t2);
    cx.fillStyle = pg;
    rr(bx + 21, y - 8.5, 38, 17, 8.5);
    cx.fill();
    cx.font = `800 10px ${MF}`;
    cx.fillStyle = "#0a1030";
    cx.textAlign = "center";
    cx.fillText(d0 > 0 ? `D-${d0}` : "진행", bx + 40, y + 0.5);
    cx.textAlign = "left";
    const x3 = bx + 64,
      w3 = bx + bw - 9 - x3,
      ic = wide;
    cx.fillStyle = "rgba(42,54,104,.55)";
    rr(x3, y - 10.5, w3, 21, 6);
    cx.fill();
    cx.strokeStyle = "rgba(130,150,220,.32)";
    cx.lineWidth = 0.8;
    rr(x3, y - 10.5, w3, 21, 6);
    cx.stroke();
    cx.font = `600 10.5px ${MF}`;
    cx.fillStyle = "#eef1ff";
    const mw = w3 - (ic ? 28 : 12),
      nm =
        [
          String(e.name),
          String(e.name).replace(/^\d{4}학년도\s*/, ""),
          String(e.name).replace(/^\d{4}학년도\s*(\d학기\s*)?/, ""),
        ].find((q, k) => q && (k === 2 || cx.measureText(q).width <= mw)) || e.name;
    cx.fillText(fitText(nm, mw), x3 + 7, y + 0.5);
    if (ic) {
      const qx = bx + bw - 21,
        n = String(e.name);
      cx.strokeStyle = t1;
      cx.lineWidth = 1;
      cx.beginPath();
      if (/장학|등록|납부/.test(n)) {
        cx.arc(qx, y, 4.8, 0, 6.3);
        cx.moveTo(qx + 1.8, y - 1.8);
        cx.arc(qx, y, 2.4, -0.8, 0.8, true);
      } else if (/입학|휴학|복학|학위|졸업/.test(n)) {
        cx.arc(qx, y - 2.4, 2.4, 0, 6.3);
        cx.moveTo(qx - 4.4, y + 5);
        cx.bezierCurveTo(qx - 4.4, y + 0.6, qx + 4.4, y + 0.6, qx + 4.4, y + 5);
      } else if (/성적|시험|논문/.test(n)) {
        cx.roundRect(qx - 4, y - 5, 8, 10, 1.6);
        cx.moveTo(qx - 2, y - 1.8);
        cx.lineTo(qx + 2, y - 1.8);
        cx.moveTo(qx - 2, y + 1);
        cx.lineTo(qx + 2, y + 1);
      } else {
        cx.roundRect(qx - 4.6, y - 4, 9.2, 8.6, 1.6);
        cx.moveTo(qx - 4.6, y - 1.2);
        cx.lineTo(qx + 4.6, y - 1.2);
        cx.moveTo(qx - 2, y - 5.4);
        cx.lineTo(qx - 2, y - 3);
        cx.moveTo(qx + 2, y - 5.4);
        cx.lineTo(qx + 2, y - 3);
      }
      cx.stroke();
    }
  });
  cx.restore();
  BOARDS.low = { x: bx, y: ly, w: bw, h: lh };
  cx.textAlign = "left";
}
