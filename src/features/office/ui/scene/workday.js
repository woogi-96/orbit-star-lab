import { CREW_LIST, SUBJECT_CREW } from "../../../../core/crew.js";
import { store } from "../../../../core/store.js";
import { ymd } from "../../../../core/time.js";
import { reportState } from "../../../grades/service/report-card.js";
import { agentState, missionList } from "../../../missions/service/missions.js";
import { heldMessages } from "../../../missions/service/queue.js";
import { boardList, isMinutes, crewNoticeLine, markRead, newWorkFor, unreadBy } from "../../../notices/service/board.js";
import { flushNotices } from "../../../notices/service/rules.js";
import {
  WORK_HOURS,
  currentBreak,
  extraOn,
  leaveDay,
  leftEarly,
  minuteOf,
  offDuty,
  regularOff,
} from "../../../shift/service/hours.js";
import { endMailHold, shiftHold, shiftWait } from "../../../shift/service/shift-mail.js";
import { postMessage } from "../../../talk/service/talk.js";
import { readWorklogs, todaysWorklogs, unreadWorklogs, worklogLine } from "../../../worklog/service/worklog.js";
import { roomOf } from "./map.js";
import { clockScan } from "./monorail.js";
import { atHome, endBreak, flashOn, job, leaveSeat, route, startBreak } from "./movement.js";
import { PLACES } from "./places.js";
import { MEET, byId, delivered, flow, mgr, people, prev, rail, reduce, sceneStartedAt, seen, sprites, states } from "./state.js";

export const overtimeNow = () => flow.offMode && (store.live.size > 0 || reportState.busy.size > 0);

// 우기 지시(2026-12-23): Nova는 요청함에 퇴근을 적고(2026-12-30부터, 전에는 메일), Crew가 모두 열차에 탄 뒤 마지막에 퇴근한다.
const novaLast = () =>
  !!flow.offMode && !mgr.gone && !mgr.leaving && !mgr.waitTrain && (shiftHold() || sprites.some((sp) => !sp.gone));

/** 회의 중에는 Nova가 쉬러 가지 않는다. 퇴근 시간이 되면 회의실에서 나와 퇴근한다. */
const inMeeting = () => (!!MEET.id || !!MEET.visit || MEET.back) && !flow.offMode;

export function crewBusy(sp) {
  const st = states[sp.id]?.state;
  if (st === "running" || st === "queued") return true;
  if (reportState.busy.has(sp.id)) return true;
  if (sp === mgr)
    return store.live.size > 0 || reportState.busy.size > 0 || sp.queue.length > 0 || endMailHold() || novaLast() || inMeeting();
  return false;
}

export function leaveWork(sp, instant) {
  if (sp.gone || sp.leaving || sp.waitTrain) return;
  if (instant || reduce) {
    sp.gone = true;
    sp.atSeat = sp.toSeat = false;
    sp.act = null;
    sp.lie = 0;
    sp.path = [];
    sp.x = sp.home.x;
    sp.y = sp.home.y;
    sp.say = "";
    return;
  }
  if (sp.atSeat || sp.toSeat) leaveSeat(sp);
  sp.leaving = true;
  sp.queue.push(() => {
    const rm = sp === mgr ? null : roomOf(sp);
    sp.path = route(sp, PLACES.door(sp)).map((p, i, arr) =>
      rm && i === 1
        ? {
            ...p,
            scanOut: true,
            pause: 1.6,
            arrive: () => {
              clockScan(sp, rm, "퇴근");
            },
          }
        : i === arr.length - 1
          ? {
              ...p,
              arrive: () => {
                sp.leaving = false;
                sp.waitTrain = true;
                sp.say = "열차 기다리는 중";
                rail.wait.push(sp);
              },
            }
          : p,
    );
  });
}

export function arriveWork(sp, instant) {
  if (!sp.gone || sp.riding) return;
  if (instant || reduce) {
    sp.gone = false;
    sp.x = sp.home.x;
    sp.y = sp.home.y;
    sp.path = [];
    return;
  }
  sp.riding = true;
  rail.inbound.push(sp);
}

// 우기 지시(2026-12-24): 2026년 마지막 근무(12/31) 퇴근 인사. 자정까지 특근한 날도 그날의 퇴근으로 본다.
export const lastDay = () => ymd(new Date(Date.now() - 3 * 36e5)) === "2026-12-31";
export const yearBye = (sp) => {
  if (performance.now() - (sp.byeAt || -1e9) < 60000) return;
  sp.byeAt = performance.now();
  flashOn(sp, "네, 내년에 봐요!", "ok", 5000);
};

// 우기 지시(2027-01-01): 새해 첫날 퇴근 인사. Nova의 새해 인사 → Crew의 대답 → 모두 앞을 보고 손을 흔들며 우기에게 인사하고 퇴근한다.
export const newYearDay = () => ymd(new Date(Date.now() - 3 * 36e5)) === "2027-01-01";
const NEW_YEAR = { answer: 6000, wave: 11500, gather: 9000, hold: 6000 };
function newYearBye() {
  flashOn(mgr, "2027년 새해가 밝았습니다. 여러분들 새해 복 많이 받으세요.", "say", NEW_YEAR.answer);
  const here = () => (flow.offMode ? people.filter((sp) => !sp.gone && !sp.leaving) : []);
  setTimeout(
    () =>
      here()
        .filter((sp) => sp !== mgr)
        .forEach((sp, i) => setTimeout(() => flashOn(sp, "노바도 새해 복 많이 받으세요!", "say", 4200), i * 200)),
    NEW_YEAR.answer,
  );
  // 산책하던 Crew가 자리에 돌아올 때까지 조금 기다렸다가 다 같이 인사한다.
  const latest = performance.now() + NEW_YEAR.wave + NEW_YEAR.gather;
  const wave = () => {
    const now = performance.now(),
      all = here();
    if (now < latest && all.some((sp) => !atHome(sp) || sp.path.length)) return setTimeout(wave, 300);
    all.forEach((sp, i) => {
      sp.waveUntil = now + NEW_YEAR.hold;
      sp.offAt = now + NEW_YEAR.hold + i * 500;
      flashOn(sp, "우기도 새해 복 많이 받아. 그럼\u00a0퇴근해볼게!", "say", NEW_YEAR.hold); // 둘째 문장은 한 줄에 둔다
    });
  };
  setTimeout(wave, NEW_YEAR.wave);
}

function startOff(first) {
  const t = performance.now(),
    bye = !first && lastDay(),
    hello = !first && newYearDay();
  const left = people.filter((sp) => sp !== mgr && crewBusy(sp));
  if (hello) newYearBye();
  else if (bye) {
    flashOn(
      mgr,
      "2026년 마지막 근무가 끝났습니다. 2027년 새해부터는 과목본부에 새로운 크루가 들어올 예정입니다. 따뜻하게 맞이해 주세요.",
      "say",
      10500,
    );
    sprites
      .filter((sp) => !sp.gone)
      .forEach((sp, i) =>
        setTimeout(
          () => {
            if (flow.offMode) {
              if (crewBusy(sp)) flashOn(sp, "하던 일만 끝내고 갈게요!", "ok", 4000);
              else yearBye(sp);
            }
          },
          9000 + i * 400,
        ),
      );
  } else if (!first) {
    if (store.live.size || reportState.busy.size) {
      flashOn(
        mgr,
        `${leftEarly() ? "오늘은 일찍 퇴근이지만" : "퇴근 시간이지만"} 남은 업무가 있어요. ${left.length ? left.map((sp) => sp.a.name).join(", ") + "와 " : ""}야근합니다!`,
        "err",
        7000,
      );
      left.forEach((sp) => flashOn(sp, "야근 시작! 끝내고 갈게요", "err", 5000));
    } else {
      flashOn(
        mgr,
        leftEarly()
          ? `우기 특별 지시예요! 오늘은 모두 일찍 퇴근하세요. ${shiftWait() ? "저는 요청함에 적고 갈게요" : "저는 마지막에 갈게요"}`
          : shiftWait()
            ? "오늘 업무 끝! 모두 퇴근하세요. 저는 요청함에 퇴근을 적고 갈게요"
            : "오늘 업무 끝! 모두 퇴근하세요. 저는 마지막에 갈게요",
        "ok",
        4500,
      );
      sprites
        .filter((sp) => !sp.gone)
        .forEach((sp, i) =>
          setTimeout(
            () => {
              if (flow.offMode) flashOn(sp, "네, 먼저 퇴근할게요!", "ok", 2600);
            },
            1200 + i * 400,
          ),
        );
    }
  }
  flow.wasOvertime = store.live.size > 0 || reportState.busy.size > 0;
  [...sprites, mgr].forEach((sp, i) => {
    sp.arriveAt = 0;
    sp.offAt = first ? 0 : t + (hello ? NEW_YEAR.wave + NEW_YEAR.gather + NEW_YEAR.hold : bye ? 10500 : 2400) + i * 500;
    if (first && !crewBusy(sp)) leaveWork(sp, true);
  });
}

function startWork() {
  const t = performance.now();
  people.forEach((sp, i) => {
    sp.offAt = 0;
    sp.arriveAt = t + (sp === mgr ? 0 : 1200 + i * 600);
  });
  const resv = heldMessages().length;
  const mm0 = minuteOf(new Date()),
    early = !leaveDay() && mm0 >= 300 && mm0 < WORK_HOURS.s,
    ex = extraOn() && regularOff() && !early,
    hi = ex ? "특근 출근!" : "좋은 아침!";
  if (ex || resv)
    setTimeout(
      () => flashOn(mgr, resv ? `${hi} 예약된 업무 ${resv}건부터 차례로 처리할게요` : "특근 출근! 지시를 기다릴게요", "ok", 7000),
      2500,
    );
  if (!ex) {
    clearTimeout(flow.morningTimer);
    flow.boardHold = performance.now() + 15000;
    flow.morningTimer = setTimeout(() => morning(), resv ? 9000 : 2500);
  }
}

// 우기 지시(2026-12-24): 하루만 하는 특별 인사. [Nova의 말, Crew의 대답]
const DAY_HELLO = {
  "2026-12-31": ["오늘은 2026년 마지막 날입니다. 최선을 다해 봅시다!", "네! 최선을 다하겠습니다!"],
};
const morningDue = () => {
  try {
    return localStorage.getItem("orbit:morning") !== ymd(new Date());
  } catch {
    return true;
  }
};

function morning(tries = 0) {
  if (flow.offMode || flow.breakId || !morningDue()) {
    flow.boardHold = 0;
    return;
  }
  flow.boardHold = performance.now() + 20000;
  const here = people.filter((sp) => !sp.gone && !sp.riding);
  const settled = here.every((sp) => !sp.path.length && (atHome(sp) || crewBusy(sp)));
  const loading = !store.loaded || (store.db && !store.profileLoaded);
  if ((here.length < people.length || !settled || mgr.gone || loading) && tries < 60) {
    flow.morningTimer = setTimeout(() => morning(tries + 1), 1000);
    return;
  }
  if (mgr.gone) return;
  try {
    localStorage.setItem("orbit:morning", ymd(new Date()));
  } catch {}
  const crew = here.filter((sp) => sp !== mgr);
  // 우기 지시(2026-12-23): 평소 인사를 하고 공지·특별 업무 일지를 안내한다.
  const grand = DAY_HELLO[ymd(new Date())],
    t1 = grand ? 5000 : 1500,
    t2 = t1 + crew.length * 420 + (grand ? 3200 : 2400),
    t3 = 4200;
  flow.boardHold = performance.now() + t2 + t3 + 15000;
  flashOn(mgr, grand ? grand[0] : "좋은 아침!", "say", grand ? t1 + 1000 : 3200);
  crew.forEach((sp, i) =>
    setTimeout(() => flashOn(sp, grand ? grand[1] : "Nova님도 좋은 아침입니다!", "ok", grand ? 4200 : 3000), t1 + i * 420),
  );
  setTimeout(() => {
    if (flow.offMode) return;
    const list = boardList(),
      n = list.length,
      top = list[0];
    flashOn(mgr, "오늘 공지와 각 크루들은 우기의 특별 업무 일지를 확인하세요", "say", 4600);
    const team = [mgr, ...crew.filter((sp) => !crewBusy(sp))];
    team.forEach((sp, i) =>
      setTimeout(
        () => {
          if (flow.offMode || sp.gone) return;
          const line =
            worklogLine(sp.id, unreadWorklogs(sp.id)) ||
            (sp === mgr
              ? n
                ? `📋 오늘 공지 ${n}건 · ${top.title.length > 18 ? top.title.slice(0, 18) + "…" : top.title}`
                : "오늘은 새 공지가 없어요"
              : n
                ? "공지 확인했습니다!"
                : "확인했습니다!");
          sp.boardGo = performance.now();
          job(
            sp,
            "board",
            {
              pause: 3.4,
              arrive: () => {
                markRead(sp.id);
                readWorklogs(sp.id);
                flashOn(sp, line, "ok", 3600);
              },
            },
            i,
          );
        },
        t3 + 900 + i * 380,
      ),
    ); // Nova의 말이 끝난 뒤에 본부에서 나온다
    if (n)
      setTimeout(
        () =>
          postMessage({
            agent: "manager",
            role: "agent",
            text: `[아침 조회] 좋은 아침! 전 Crew와 사내 공지 게시판을 확인했어요.\n${list
              .slice(0, 5)
              .map((x) => `· ${x.pinned ? "📌 " : ""}${x.title}`)
              .join("\n")}${n > 5 ? `\n· 외 ${n - 5}건` : ""}\n오늘도 공지대로 업무할게요.`,
          }),
        t3 + 6000,
      );
  }, t2);
}

// Anyone free who has not read a notice yet walks to the board, reads it and ticks their box.
export function boardRound() {
  flushNotices();
  if (flow.offMode || flow.breakId || performance.now() < flow.boardHold || (!boardList().length && !todaysWorklogs().length))
    return;
  if (!store.loaded || (store.db && !store.profileLoaded)) return;
  let sent = 0;
  people.forEach((sp) => {
    if (sent >= 3 || sp.gone || sp.riding || sp.atSeat || sp.toSeat || sp.path.length || !atHome(sp) || crewBusy(sp)) return;
    if ((sp.boardGo && performance.now() - sp.boardGo < 60000) || (!unreadBy(sp.id).length && !unreadWorklogs(sp.id).length))
      return;
    sp.boardGo = performance.now();
    const i = sent++;
    setTimeout(() => {
      if (flow.offMode || sp.gone) return;
      job(
        sp,
        "board",
        {
          pause: 3,
          arrive: () => {
            const wl = worklogLine(sp.id, unreadWorklogs(sp.id)),
              nl = crewNoticeLine(unreadBy(sp.id)),
              log = unreadBy(sp.id).some(isMinutes),
              work = newWorkFor(sp.id).length,
              c = markRead(sp.id);
            readWorklogs(sp.id);
            flashOn(
              sp,
              work
                ? "제 할 일 확인! 업무에 추가할게요 ✓"
                : wl
                  ? wl
                  : nl
                    ? `${nl} · 체크 ✓`
                    : log
                      ? "회의기록 확인했어요 · 체크 ✓"
                      : c
                        ? `공지 ${c}건 읽었어요 · 체크 ✓`
                        : "공지 확인했습니다!",
              "ok",
              3800,
            );
          },
        },
        i,
      );
    }, i * 600);
  });
}

export function checkBreak() {
  if (offDuty() && !flow.offMode) flushNotices();
  const off = offDuty(),
    firstOff = flow.offMode === undefined;
  if (off !== flow.offMode) {
    flow.offMode = off;
    if (off) startOff(firstOff);
    else if (!firstOff) startWork();
    // Opened the page in the first hour of the workday: run the morning check-in once.
    else {
      const mm = minuteOf(new Date());
      if (
        !(extraOn() && regularOff()) &&
        mm >= WORK_HOURS.s &&
        mm < (DAY_HELLO[ymd(new Date())] ? WORK_HOURS.e - 10 : WORK_HOURS.s + 60)
      ) {
        flow.boardHold = performance.now() + 15000;
        flow.morningTimer = setTimeout(() => morning(), 3000);
      }
    }
  }
  const b = off ? null : currentBreak(),
    id = b ? b.id : null;
  if (id === flow.breakId) return;
  const first = flow.breakId === undefined;
  flow.breakId = id;
  if (b) startBreak(b, first);
  else if (!first) endBreak();
}

function flashFor(state) {
  if (state === "done") return ["임무 완료!", "ok", 7000];
  if (state === "error") return ["문제 발생", "err", 9000];
  if (state === "stopped") return ["중단", "err", 5000];
  return null;
}

export function syncCrew() {
  CREW_LIST.forEach((a) => {
    const st = agentState(a.id),
      p = prev[a.id];
    const who = a.id === "manager" ? mgr : byId[a.id];
    if (p && p !== st.state) {
      const f = flashFor(st.state);
      if (f) flashOn(who, ...f);
      // Work given during a break pulls that crew member back to their desk.
      if ((st.state === "running" || st.state === "queued") && (who.atSeat || who.toSeat)) leaveSeat(who);
      // Urgent work outside work hours calls that crew member back in.
      if ((st.state === "running" || st.state === "queued") && who.gone) arriveWork(who);
    }
    prev[a.id] = st.state;
    states[a.id] = st;
  });
  // Nova walks the assignments over to each crew member.
  missionList().forEach((m) => {
    if (m.chat !== "manager" || !m.tasks?.length || delivered.has(m.id)) return;
    delivered.add(m.id);
    if (!store.live.has(m.id)) return;
    m.tasks
      .filter((t) => t.agent !== "manager" && byId[t.agent])
      .forEach((t) => {
        const target = byId[t.agent];
        job(
          mgr,
          "crew",
          {
            pause: 1.4,
            arrive: () => {
              flashOn(mgr, `${target.a.short}에게 업무 전달`, null, 2200);
              flashOn(target, "업무 접수!", "ok", 2500);
            },
          },
          target,
        );
      });
  });
  // Finished capsules go straight to StarCapsule.
  for (const s of store.scrolls.values()) {
    if (seen.has(s.id) || s.review === "draft") continue;
    seen.add(s.id);
    if (Date.parse(s.createdAt) <= sceneStartedAt) continue;
    const viaNova = missionList().find((m) => m.id === s.missionId)?.chat === "manager";
    if (s.agent === "manager") {
      if (s.kind === "종합 보고서")
        job(mgr, "archive", {
          carry: true,
          pause: 0.9,
          arrive: () => {
            mgr.carrying = false;
            mgr.stack = 0;
            flashOn(mgr, "종합 보고서 제출", "ok", 3000);
          },
        });
      else if (viaNova) mgr.stack++;
      else
        job(mgr, "archive", {
          carry: true,
          pause: 0.8,
          arrive: () => {
            mgr.carrying = false;
          },
        });
    } else if (byId[s.agent]) {
      const sp = byId[s.agent];
      // 결재는 이미 Nova 자리에서 받았다 → 다시 들르지 않고 바로 StarCapsule로
      if (sp.queue.some((q) => q.place === "archive")) continue;
      job(sp, "archive", {
        carry: true,
        pause: 0.9,
        arrive: () => {
          sp.carrying = false;
          flashOn(sp, "캡슐에 올렸어요!", "ok", 2400);
        },
      });
    }
  }
  const planning = missionList().some((m) => store.live.has(m.id) && m.status === "planning");
  const busy = SUBJECT_CREW.find((a) => states[a.id]?.state === "running");
  const ms = states.manager;
  mgr.status = planning
    ? "업무 나누는 중…"
    : ms?.state === "running"
      ? ms.task.steps?.at(-1)?.text || "정리하는 중"
      : busy
        ? `${busy.short} 진행 확인 중`
        : "";
}
