import { CREW } from "../../../../core/crew.js";
import { strollTime } from "../../../shift/service/hours.js";
import { docStep } from "./actions.js";
import { isLying, restNow } from "./draw/lounge.js";
import { meetingStep } from "./meeting-walk.js";
import { EAT, MGR, ROOMS, SPOTS, doorOut, roomOf } from "./map.js";
import { clockScan, railStep, sensorAt } from "./monorail.js";
import { atHome, flashOn, goSeat, job, sitStep, swapSeats, turnNow } from "./movement.js";
import { flow, mgr, people, reduce, sparks, sprites, states } from "./state.js";
import { arriveWork, checkBreak, crewBusy, lastDay, leaveWork, overtimeNow, yearBye } from "./workday.js";

export function step(dt) {
  railStep(dt);
  const nowT = performance.now();
  // 방 문: 크루증을 찍은 직후, 또는 방 안에서 나가려고 다가오면(찍은 Crew가 들어오는 중이어도) 열린다.
  for (const r of ROOMS) {
    let want = nowT - r.scanAt > 350 && nowT - r.scanAt < 2600;
    for (const sp of sprites) {
      if (want) break;
      if (sp.gone || atHome(sp)) continue;
      const lf = r.side === "left",
        along = lf ? sp.y - r.dy : sp.x - r.dx,
        across = lf ? sp.x - r.wx : sp.y - r.y0;
      if (Math.abs(along) > 18 || Math.abs(across) > 24) continue;
      if (across > 0 || sp.badgeOk) want = true;
    }
    r.hold = want ? 0.5 : r.hold - dt;
    const tg = r.hold > 0 ? 1 : 0;
    r.open += Math.max(-dt * 5, Math.min(dt * 5, tg - r.open));
    if (reduce) r.open = 0;
  }
  if ((flow.checkedAt -= dt) <= 0) {
    flow.checkedAt = 1;
    checkBreak();
  }
  sitStep(dt);
  if (flow.breakId && !reduce && (flow.swapT -= dt) <= 0) {
    flow.swapT = 18 + Math.random() * 10;
    swapSeats();
  }
  docStep(nowT);
  meetingStep(nowT);
  for (const sp of people) {
    const st = states[sp.id]?.state || "idle";
    if (sp.act != null && sp.pause > 0 && (flow.breakId || flow.offMode || sp.queue.length || crewBusy(sp))) sp.pause = 0; // 할 일이 생기면 바로 일어난다
    // 눕고 일어나는 동작. 다 일어난 다음에 걷는다.
    const lying = (sp.atSeat || sp.pause > 0) && isLying(sp, nowT);
    if (lying) sp.bed = sp.atSeat ? sp.seat : sp.act;
    sp.lie = reduce ? +lying : Math.max(0, Math.min(1, sp.lie + (lying ? dt : -dt) * 1.8));
    if (sp.lie > 0 && !lying && sp.path.length) {
      sp.moving = false;
      continue;
    }
    if (sp.pause > 0) {
      sp.pause -= dt;
      sp.moving = false;
      continue;
    }
    if (!sp.path.length && sp.queue.length && atHome(sp)) sp.queue.shift()();
    if (sp.path.length) {
      if (sp.act != null) {
        sp.act = sp.goal = null;
        sp.say = "";
      }
      if (sp.path[0].turn && turnNow(sp)) continue;
      const p = sp.path[0];
      // 우기 지시(2026-12-21): Crew는 자기 본부(방)에 들어갈 때 문 앞에서 크루증을 찍고 들어간다.
      const lineR =
        !reduce &&
        sp !== mgr &&
        ((sp.clock === "in" && !sp.badgeOk && sp.path.slice(0, 3).some((q) => q.inDoor)) ||
          sp.path.slice(0, 2).some((q) => q.scanOut))
          ? roomOf(sp)
          : null;
      if (lineR) {
        const o = doorOut(lineR, sp),
          far = Math.hypot(sp.x - o.x, sp.y - o.y);
        if (far < 54 && lineR.by !== sp) {
          if (lineR.by && nowT < lineR.byUntil) {
            sp.moving = false;
            sp.dir = 0;
            continue;
          }
          lineR.by = sp;
          lineR.byUntil = nowT + 2600;
        }
      }
      const toHome = Math.abs(p.x - sp.home.x) < 1 && Math.abs(p.y - sp.home.y) < 1;
      const rmD = p.inDoor && sp !== mgr ? roomOf(sp) : null,
        outD = rmD && doorOut(rmD, sp);
      if (rmD && !sp.badgeOk && Math.hypot(sp.x - outD.x, sp.y - outD.y) < 2 && !reduce) {
        sp.badgeOk = true;
        sp.moving = false;
        sp.dir = 0;
        if (sp.clock === "in") {
          sp.clock = null;
          clockScan(sp, rmD, "출근");
          sp.pause = 1.6;
        } else {
          rmD.scanAt = nowT;
          sp.badgeAt = nowT;
          sp.tag = { t: nowT, ...sensorAt(rmD) };
          sp.pause = 1.1;
          flashOn(sp, "🪪 크루증 삑!", "ok", 1300);
        }
        continue;
      }
      if (toHome && Math.hypot(p.x - sp.x, p.y - sp.y) <= 120 * dt) sp.badgeOk = false;
      const dx = p.x - sp.x,
        dy = p.y - sp.y,
        dist = Math.hypot(dx, dy),
        v = 120 * dt;
      sp.moving = true;
      sp.dir = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0;
      if (dist <= v) {
        sp.x = p.x;
        sp.y = p.y;
        sp.path.shift();
        p.arrive?.();
        if (p.pause) sp.pause = p.pause;
        if (!sp.path.length) {
          sp.moving = false;
          sp.dir = 0;
        }
      } else {
        sp.x += (dx / dist) * v;
        sp.y += (dy / dist) * v;
      }
      continue;
    }
    if (sp.gone) {
      if ((!flow.offMode && nowT >= sp.arriveAt) || crewBusy(sp)) arriveWork(sp);
      continue;
    }
    if (flow.offMode && sp === mgr) {
      const ot = overtimeNow();
      if (flow.wasOvertime && !ot) {
        setTimeout(() => flashOn(mgr, "야근 끝! 남은 업무를 다 마쳤어요. 모두 퇴근합니다", "ok", 6000), 2600);
        sp.offAt = nowT + 8000;
      }
      flow.wasOvertime = ot;
    }
    if (flow.offMode) {
      // Off duty: go home through the exit once free (busy crew stay for overtime).
      if (!sp.leaving && atHome(sp) && !sp.queue.length && nowT >= sp.offAt && !crewBusy(sp)) {
        if (sp === mgr) flashOn(mgr, "저도 이제 퇴근합니다!", "ok", 3500);
        else if (lastDay()) yearBye(sp);
        leaveWork(sp);
      }
    } else if (flow.breakId) {
      // Break time: head to the lounge once free, then eat.
      if (!sp.atSeat && !sp.toSeat && atHome(sp) && !sp.queue.length && (!sp.breakAt || nowT >= sp.breakAt) && !crewBusy(sp))
        goSeat(sp);
      if (sp.atSeat && (sp.eatT -= dt) <= 0) {
        // 말은 간식 먹는 크루만, 한 번에 둘까지. 말풍선이 쉬는 얼굴을 가리지 않게 한다.
        const quiet =
          SPOTS[sp.seat].use === "chair" || restNow(sp, nowT) !== "eat" || people.filter((o) => o.atSeat && o.say).length > 1;
        sp.say = !quiet && Math.random() < 0.55 ? EAT[Math.floor(Math.random() * EAT.length)] : "";
        sp.eatT = 5 + Math.random() * 8;
        if (sp.say)
          setTimeout(() => {
            if (sp.atSeat) sp.say = "";
          }, 2600);
      }
    } else if (sp !== mgr && st !== "running" && st !== "queued" && atHome(sp)) {
      sp.idleT -= dt;
      if (sp.idleT <= 0 && !reduce && !strollTime()) sp.idleT = 20;
      else if (sp.idleT <= 0 && !reduce) {
        const places = ["window", "snack", "rest", "plant", "strip"],
          pl = places[Math.floor(Math.random() * places.length)];
        const lines = {
          window: "행성이 보여요",
          snack: "간식 충전!",
          rest: "잠깐 누울래요",
          plant: "식물 돌보는 중",
          strip: "순찰 중",
        };
        job(sp, pl, {
          pause: pl === "snack" ? 13 : pl === "rest" ? 14 + Math.random() * 8 : 3 + Math.random() * 3,
          arrive: () => {
            sp.say = lines[pl];
            if (sp.goal == null) return;
            sp.act = sp.goal;
            sp.actAt = nowT;
            setTimeout(() => {
              if (sp.act != null) sp.say = "";
            }, 2600);
          },
          done: () => {
            sp.say = "";
            sp.act = sp.goal = null;
          },
        });
        sp.idleT = 14 + Math.random() * 22;
      }
    }
    if (sp !== mgr && !sp.gone && st === "running" && !reduce && atHome(sp) && Math.random() < dt * 10) {
      sparks.push({
        x: sp.home.x + (Math.random() - 0.5) * 80,
        y: sp.home.y + 34,
        vy: -(20 + Math.random() * 30),
        life: 1.4,
        tone: sp.a.tone,
        bit: Math.random() < 0.5 ? "0" : "1",
      });
    }
  }
  if (states.manager?.state === "running" && atHome(mgr) && !reduce && Math.random() < dt * 10)
    sparks.push({
      x: MGR.x + (Math.random() - 0.5) * 120,
      y: MGR.y,
      vy: -(20 + Math.random() * 30),
      life: 1.4,
      tone: CREW.manager.tone,
      bit: Math.random() < 0.5 ? "0" : "1",
    });
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) sparks.splice(i, 1);
  }
}
