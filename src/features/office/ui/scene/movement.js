import { CORR, SEATS, SPOTS, doorOut, roomOf } from "./map.js";
import { PLACES } from "./places.js";
import { MEET, flow, mgr, people, reduce, view } from "./state.js";
import { crewBusy } from "./workday.js";

// Wide screens: the lab keeps its proportions; the right block (StarCapsule, Command Deck, lounge) slides to the right edge
// and the corridor between widens. shiftW gives how far (in lab units) something at lab x moves right.
export const shiftW = (x) =>
  !view.slack || x <= 752 ? 0 : x >= 800 ? view.slack / view.sc : ((view.slack / view.sc) * (x - 752)) / 48;

// Walk along aisles and the right-hand corridor so nobody passes through a console.
// Nova leaves the command deck by its right side first.
export function route(sp, d) {
  const isNova = sp === mgr,
    a = sp.aisle;
  const rm = isNova ? null : roomOf(sp);
  const pts = isNova
    ? [
        { x: 500, y: sp.home.y + 4 },
        { x: 500, y: a },
      ]
    : rm?.side === "left"
      ? [{ x: rm.wx + 18, y: rm.dy, inDoor: true }, doorOut(rm, sp), { x: rm.wx - 6, y: a }]
      : rm
        ? [
            { x: rm.dx, y: sp.home.y, inDoor: true },
            { x: rm.dx, y: a },
          ]
        : [{ x: sp.home.x, y: a }];
  if (d.lane === a) pts.push({ x: d.x, y: a });
  else {
    pts.push({ x: CORR, y: a });
    if (d.lane === "corr") {
      if (!d.via) pts.push({ x: CORR, y: d.y });
    } else pts.push({ x: CORR, y: d.lane }, { x: d.x, y: d.lane });
  }
  if (d.via) pts.push(...d.via);
  pts.push({ x: d.x, y: d.y });
  return pts;
}

// 우기 지시(2026-12-23): 볼일이 이어지면 자기 책상에 들르지 않고 다음 곳으로 바로 간다.
// link: 한 볼일 자리에서 다음 볼일 자리까지 통로만 따라가는 길
function link(a, b) {
  const ax = a.lane === "corr" ? CORR : a.x,
    ay = a.lane === "corr" ? a.y : a.lane,
    pts = [...(a.via || [])].reverse();
  pts.push({ x: ax, y: ay });
  if (b.lane !== a.lane || b.lane === "corr") pts.push({ x: CORR, y: ay }, { x: CORR, y: b.lane === "corr" ? b.y : b.lane });
  if (b.lane !== "corr") pts.push({ x: b.x, y: b.lane });
  return [...pts, ...(b.via || []), { x: b.x, y: b.y }];
}
export const homeStep = (sp, done) => ({
  ...sp.home,
  arrive: () => {
    done?.();
    const h = sp.onHome;
    sp.onHome = null;
    h?.();
  },
});

// 볼일을 마치고 돌아서는 순간: 기다릴 일이 있으면 기다리고, 다음 볼일이 있으면 바로 그곳으로 간다. true면 이번 순서는 끝.
export function turnNow(sp) {
  const p = sp.path[0],
    t = p.turn;
  if (t.wait?.()) {
    sp.pause = 0.25;
    sp.moving = false;
    sp.dir = 0;
    return true;
  }
  const next = sp.queue[0];
  if (!next?.place || (next.place === "manager" && MEET.away && sp !== mgr && !next.desk)) {
    sp.path[0] = { ...p, turn: null };
    if (next?.place !== "archive") sp.carrying = false;
    return false;
  }
  sp.queue.shift();
  t.done?.();
  next(t.d);
  if (p.arrive) sp.path[0] = { ...sp.path[0], arrive: p.arrive };
  return true;
}
export const atHome = (sp) => Math.hypot(sp.x - sp.home.x, sp.y - sp.home.y) < 1;

export function job(sp, place, opts = {}, arg) {
  // 우기 지시(2026-12-21): Nova가 Meeting Station에 가 있는 동안 Crew는 결재하러 가지 않고, Nova가 돌아오면 움직인다.
  if (place === "manager" && MEET.away && sp !== mgr && !opts.desk) {
    MEET.wait.push(() => job(sp, place, opts, arg));
    flashOn(sp, "Nova 돌아오면 말할게요", null, 2600);
    return;
  }
  if (reduce) {
    opts.arrive?.();
    opts.done?.();
    return;
  }
  // from: 이어서 갈 때 지금 서 있는 곳. 없으면 자기 자리에서 출발한다.
  const go = (from) => {
    const d = PLACES[place](sp, arg),
      out = from ? link(from, d) : route(sp, d),
      back = route(sp, d).slice(0, -1).reverse();
    back[0] = { ...back[0], turn: { d, wait: opts.wait, done: opts.done } };
    sp.path = [
      ...out.map((p, i) => (i === out.length - 1 ? { ...p, arrive: opts.arrive, pause: opts.pause ?? 1.2 } : p)),
      ...back,
      homeStep(sp, opts.done),
    ];
    if (opts.carry) sp.carrying = true;
  };
  go.place = place;
  go.desk = !!opts.desk;
  if (sp.atSeat || sp.toSeat) leaveSeat(sp);
  if (sp.path.length || sp.pause > 0 || !atHome(sp)) sp.queue.push(go);
  else go();
}

/** 앞을 보고 서서 손을 흔드는 중인지 */
export const waving = (sp, now = performance.now()) => now < (sp.waveUntil || 0) && !sp.moving;

export function sitStep(dt) {
  people.forEach((sp) => {
    const w = atHome(sp) && !sp.path.length && !sp.gone && !sp.atSeat && !waving(sp) ? 1 : 0;
    sp.sit = reduce ? w : Math.max(0, Math.min(1, (sp.sit || 0) + (w ? dt : -dt) * 3.2));
  });
}
export const flashOn = (sp, text, kind, ms = 3500) => {
  sp.flash = { text, kind, until: performance.now() + ms };
};

export function goSeat(sp, instant) {
  const d = PLACES.seat(sp);
  if (instant || reduce) {
    sp.x = d.x;
    sp.y = d.y;
    sp.atSeat = true;
    sp.actAt = performance.now() - 60000;
    return;
  }
  walkToSeat(sp, route(sp, d));
}

function walkToSeat(sp, path) {
  sp.toSeat = true;
  sp.path = path.map((p, i, arr) =>
    i === arr.length - 1
      ? {
          ...p,
          arrive: () => {
            sp.toSeat = false;
            sp.atSeat = true;
            sp.actAt = performance.now();
            if (!flow.breakId) leaveSeat(sp);
          },
        }
      : p,
  );
}

/** 우기 지시(2026-12-28): 쉬는 동안 간식 먹던 크루와 누워 있던 크루가 가끔 자리를 바꾼다. */
export function swapSeats() {
  const now = performance.now(),
    ready = people.filter((sp) => sp.atSeat && !sp.path.length && !sp.queue.length && now - sp.actAt > 30000 && !crewBusy(sp)),
    any = (list) => list[Math.floor(Math.random() * list.length)],
    a = any(ready.filter((sp) => SPOTS[sp.seat].use === "eat")),
    b = any(ready.filter((sp) => SPOTS[sp.seat].use !== "eat"));
  if (!a || !b) return;
  const from = [a, b].map((sp) => SEATS[sp.seat]);
  [a.seat, b.seat] = [b.seat, a.seat];
  [a, b].forEach((sp, i) => {
    const [x0] = from[i],
      [x, y] = from[1 - i];
    sp.atSeat = false;
    sp.say = "";
    walkToSeat(sp, [
      { x: x0, y: 484 },
      { x, y: 484 },
      { x, y },
    ]);
  });
}

export function leaveSeat(sp) {
  if (!sp.atSeat && !sp.toSeat) return;
  const d = PLACES.seat(sp),
    out = route(sp, d);
  sp.atSeat = false;
  sp.toSeat = false;
  sp.say = "";
  if (reduce) {
    sp.lie = 0;
    sp.x = sp.home.x;
    sp.y = sp.home.y;
    sp.path = [];
    return;
  }
  // From wherever the walk got to, retrace the lounge route back home.
  const back = out.slice(0, -1).reverse();
  let start = 0,
    best = Infinity;
  back.forEach((p, i) => {
    const dd = Math.hypot(p.x - sp.x, p.y - sp.y);
    if (dd < best) {
      best = dd;
      start = i;
    }
  });
  sp.path = [...back.slice(start), { ...sp.home }];
}

export function startBreak(b, first) {
  flashOn(mgr, `${b.name}입니다! 모두 휴게실로 이동하세요`, "ok", 6000);
  if (first) {
    people.forEach((sp) => {
      if (!crewBusy(sp)) goSeat(sp, true);
    });
    return;
  }
  // Crew start moving once Nova has finished the announcement.
  people.forEach((sp, i) => {
    sp.breakAt = performance.now() + 1500 + i * 450;
  });
}

export function endBreak() {
  flashOn(mgr, "휴게 끝! 모두 업무에 복귀합니다", "ok", 5000);
  people.forEach((sp, i) => {
    sp.breakAt = 0;
    setTimeout(() => leaveSeat(sp), 900 + i * 350);
  });
}
export const backHome = (sp) => {
  sp.clock = "in";
  const r = route(sp, PLACES.door(sp));
  sp.path = [...r.slice(0, -1).reverse(), { ...sp.home }];
};
