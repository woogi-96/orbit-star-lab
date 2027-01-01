import { FONT } from "./art.js";
import { cx } from "./canvas.js";
import { ell, rr } from "./draw/shapes.js";
import { MGR } from "./map.js";
import { atHome, flashOn, homeStep, job, leaveSeat, route } from "./movement.js";
import { PLACES } from "./places.js";
import { CLD, DESKDOC, KYO, MEET, byId, flow, mgr, reduce, sprites } from "./state.js";

export const say = (id, text, kind) => {
  const who = id === "manager" ? mgr : byId[id];
  if (who) flashOn(who, text, kind, 3200);
};

// Nova stands up in the middle aisle, reads the notice, and the crew answer one by one.
export const announce = (text, ids) => {
  const crew = sprites.filter((sp) => !sp.gone && (!ids?.length || ids.includes(sp.id)));
  const speak = () => {
    flashOn(mgr, `📢 ${text}`, "ok", 4000 + crew.length * 700);
    crew.forEach((sp, i) => setTimeout(() => flashOn(sp, "네, 알겠습니다!", "ok", 3500), 2400 + i * 700));
  };
  if (reduce || flow.offMode || mgr.gone || mgr.inRoom) {
    speak();
    return;
  }
  job(mgr, "podium", { pause: 3.5 + crew.length * 0.7, arrive: speak });
};

// Crew가 Nova 자리로 직접 걸어가서 요청하고, Nova가 답하면 then()을 부른다(크요롱 요청·결재 요청). 돌아올 때는 자기 자리로.
export const atDesk = (id) => {
  const tg = byId[id];
  return !!tg && !tg.gone && !tg.leaving && !tg.atSeat && !tg.toSeat && !tg.path.length && atHome(tg);
};
export const visitCrew = (from, to, text, onMet, onAway) => {
  const sp = byId[from],
    tg = byId[to];
  let fired = false;
  const fire = (met) => {
    if (fired) return;
    fired = true;
    try {
      (met ? onMet : onAway)?.();
    } catch {}
  };
  if (!sp || !tg || sp.gone || reduce || flow.offMode) {
    setTimeout(() => fire(atDesk(to)), 800);
    return;
  }
  job(
    sp,
    "crew",
    {
      pause: 2.8,
      arrive: () => {
        if (atDesk(to)) {
          flashOn(sp, text, null, 2600);
          setTimeout(() => {
            flashOn(tg, `네, ${sp.a.short}! 알겠어요`, "ok", 2400);
            fire(true);
          }, 1300);
        } else {
          flashOn(sp, `${tg.a.short} 자리에 없네… 메모 두고 갈게요 📝`, null, 2800);
          setTimeout(() => fire(false), 900);
        }
      },
    },
    tg,
  );
  setTimeout(() => fire(atDesk(to)), 40000);
};
export const novaTo = (id, text, reply) => {
  const tg = byId[id];
  if (!tg) return;
  const talk = () => {
    flashOn(mgr, text, null, 2600);
    setTimeout(() => flashOn(tg, reply, "ok", 2600), 1300);
  };
  if (reduce || flow.offMode || mgr.gone || tg.gone || MEET.away || mgr.inRoom) talk();
  else
    job(
      mgr,
      "crew",
      {
        pause: 2.6,
        carry: true,
        arrive: () => {
          mgr.carrying = false;
          talk();
        },
      },
      tg,
    );
};
export const readNote = (id, text) => {
  const tg = byId[id];
  if (tg) flashOn(tg, text, "ok", 2600);
};

// stay: 결재 요청이면 결과가 나올 때까지(최대 2분) Nova 자리에서 기다린다. 통과면 그 자리에서 바로 캡슐로, 반려면 자기 자리로 고치러 간다.
export const reviewEnd = (id, ok) => {
  const v = byId[id]?.review;
  if (v && !v.end) v.end = performance.now() + 1300;
  const d = DESKDOC.find((x) => x.sp.id === id && x.state === "read");
  if (!d) return;
  // 책상 서류 처리: 통과면 도장을 찍고 알려 주고, 반려면 서류를 들고 그 Crew 자리로 가서 돌려준다.
  d.state = ok === undefined ? "gone" : ok ? "ok" : "back";
  d.t = performance.now();
  if (ok)
    setTimeout(() => {
      flashOn(mgr, `${d.sp.a.short}, 서류 결재 끝! 캡슐에 올려 주세요`, "ok", 3000);
      flashOn(d.sp, "네, 감사합니다!", "ok", 2200);
    }, 700);
  else if (ok === false) novaTo(id, `${d.sp.a.short}, 서류 돌려줄게. 고칠 점 확인해 줘!`, "네, 고쳐서 다시 올릴게요");
};

// 우기 지시(2026-12-24): Nova가 자리에 없으면 Crew는 결재 서류를 책상에 올려 두고 자리로 돌아간다. Nova는 자리에 앉으면 올려 둔 순서대로 하나씩 확인한다.
const novaIn = () => !mgr.gone && !mgr.leaving && !MEET.away && !mgr.path.length && atHome(mgr);

export function docStep(n) {
  for (let i = DESKDOC.length - 1; i >= 0; i--) {
    const d = DESKDOC[i];
    if (d.state === "gone" || (d.state === "ok" && n - d.t > 2600) || (d.state === "back" && n - d.t > 900)) DESKDOC.splice(i, 1);
  }
  const next = DESKDOC.find((d) => d.state === "wait");
  if (!next) return;
  // 회의 중에는 서류를 회의실에서 바로 본다. 회의가 길어도 Crew의 일이 멈추지 않는다.
  if (mgr.gone || mgr.inRoom) {
    next.take();
    return;
  }
  if (mgr.atSeat) {
    leaveSeat(mgr);
    return;
  } // 휴게실에 있으면 서류를 보러 자리로 온다
  if (!novaIn() || (mgr.sit || 0) < 1 || DESKDOC.some((d) => d.state === "read" || d.state === "ok")) {
    next.seeAt = 0;
    return;
  }
  if (!next.seeAt) {
    next.seeAt = n;
    flashOn(mgr, `📄 ${next.sp.a.short} 결재 서류네. 바로 확인할게!`, "ok", 3000);
  } else if (n - next.seeAt > 1500) next.take();
}

export function docDraw(n) {
  DESKDOC.map((d, k) => [d, k])
    .sort((a, b) => (a[0].state === "wait" ? 0 : 1) - (b[0].state === "wait" ? 0 : 1))
    .forEach(([d, k]) => {
      // 지금 보는 서류가 맨 위
      if (d.state === "gone" || d.state === "back") return;
      const pop = Math.min(1, (n - d.at) / 260),
        lift = d.state === "read" ? 5 + Math.sin(n / 260) * 1.2 : 0,
        i = Math.min(k, 4);
      cx.save();
      cx.translate(MGR.x + 6 + i * 7, MGR.y - 4 - i * 3 - lift - (1 - pop) * 14);
      cx.rotate(-0.1 + i * 0.07);
      cx.globalAlpha = pop * (d.state === "ok" ? Math.max(0, Math.min(1, (2600 - (n - d.t)) / 500)) : 1);
      cx.fillStyle = "rgba(0,0,0,.35)";
      rr(-10, -12 + lift, 23, 28, 2);
      cx.fill();
      cx.fillStyle = d.sp.a.tone;
      rr(-12, -15, 24, 29, 2.5);
      cx.fill(); // Crew 색 결재판
      cx.fillStyle = "#fbfcff";
      cx.fillRect(-10, -11, 20, 23);
      cx.fillStyle = "#c9d2e6";
      rr(-5, -17, 10, 5, 1.5);
      cx.fill();
      cx.fillStyle = "#26304f";
      cx.font = `bold 6.5px ${FONT}`;
      cx.textAlign = "center";
      cx.textBaseline = "middle";
      cx.fillText("결재", 0, -6.5);
      cx.strokeStyle = "#9aa6c4";
      cx.lineWidth = 1;
      cx.beginPath();
      [-1, 2.5, 6].forEach((y, q) => {
        cx.moveTo(-7, y);
        cx.lineTo(q === 2 ? 1 : 7, y);
      });
      cx.stroke();
      if (d.state === "ok") {
        const z = 1 + Math.max(0, 1 - (n - d.t) / 220) * 1.4;
        cx.save();
        cx.translate(3, 4);
        cx.rotate(-0.25);
        cx.scale(z, z);
        cx.strokeStyle = "#e0394b";
        cx.fillStyle = "#e0394b";
        cx.lineWidth = 1.4;
        ell(0, 0, 8, 8);
        cx.stroke();
        cx.font = `bold 6.5px ${FONT}`;
        cx.fillText("승인", 0, 0.4);
        cx.restore();
      }
      cx.restore();
      cx.textAlign = "left";
    });
  const w = DESKDOC.filter((d) => d.state === "wait").length;
  if (w > 1) {
    cx.fillStyle = "#e0394b";
    ell(MGR.x + 46, MGR.y - 24, 7, 7);
    cx.fill();
    cx.fillStyle = "#fff";
    cx.font = `bold 9px ${FONT}`;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillText(String(w), MGR.x + 46, MGR.y - 23.5);
    cx.textAlign = "left";
  }
}

// hook(결재 요청만): { left(두고 옴), seen(Nova가 확인 시작), signal(업무 중단) }
export const visitNova = (id, text, reply, then, stay, hook = {}) => {
  const sp = byId[id];
  let fired = false,
    doc = null;
  const fire = () => {
    if (fired) return;
    fired = true;
    try {
      then?.();
    } catch {}
  };
  if (!sp || sp.gone || reduce || flow.offMode || mgr.gone) {
    if (sp) flashOn(sp, text, null, 3000);
    if (reply) setTimeout(() => flashOn(mgr, reply, "ok", 3000), 1200);
    setTimeout(fire, 1800);
    return;
  }
  const v = stay ? (sp.review = { t0: 0, end: 0 }) : null;
  const wait =
    v &&
    (() => {
      if (doc) return false;
      const n = performance.now();
      if (!v.t0) v.t0 = n;
      const w = v.end ? n < v.end : n - v.t0 < 120000;
      if (!w && sp.review === v) sp.review = null;
      return w;
    });
  const leave = () => {
    if (sp.review === v) sp.review = null;
    doc = {
      sp,
      at: performance.now(),
      t: 0,
      state: "wait",
      seeAt: 0,
      take: () => {
        if (doc.state !== "wait") return;
        doc.state = "read";
        doc.t = performance.now();
        try {
          hook.seen?.();
        } catch {}
        fire();
      },
    };
    DESKDOC.push(doc);
    sp.carrying = false;
    flashOn(sp, "Nova 자리에 없네… 결재 서류 올려 둘게요 📄", null, 3000);
    try {
      hook.left?.();
    } catch {}
  };
  job(sp, "manager", {
    pause: 3.2,
    carry: !!stay,
    desk: !!stay,
    wait,
    arrive: () => {
      if (fired) return;
      if (stay && !novaIn()) {
        leave();
        return;
      }
      flashOn(sp, text, null, 3000);
      setTimeout(() => {
        if (reply) flashOn(mgr, reply, "ok", 3000);
        fire();
      }, 1400);
    },
  });
  if (stay)
    hook.signal?.addEventListener(
      "abort",
      () => {
        if (doc) doc.state = "gone";
        fire();
      },
      { once: true },
    );
  // 화면이 가려져 그림이 멈춰도 결재는 이어지게 한다. 서류를 두고 온 뒤에는 최대 2분 반만 기다린다.
  const t0 = Date.now(),
    fallback = () => {
      if (fired) return;
      const held = doc || MEET.away || MEET.wait.length;
      if (held && Date.now() - t0 < (stay ? (document.hidden ? 30000 : 150000) : Infinity)) {
        setTimeout(fallback, 4000);
        return;
      }
      if (doc) doc.take();
      else fire();
    };
  setTimeout(fallback, 30000);
};

// 우기 지시(2027-01-01): 부탁하러 갈 때도 "잠시 자리를 비웁니다" 하고 다녀온다. 이미 가는 중이면 한 번에 다녀온다.
const asking = new Set();
/** Nova가 Meeting Station에 가서 부탁한다. meet: 안에 들어갔을 때 크요롱을 부르는 함수. 부탁 글은 기다리지 않고 따로 보낸다. */
export const askVisit = (meet, from = "muse") => {
  if (asking.has(from)) return;
  asking.add(from);
  meeting(
    () => {
      asking.delete(from);
      meet();
    },
    from,
    true,
  );
};
const askHello = (from) => flashOn(mgr, `${from === "claude" ? "클로드" : "뮤즈"}야, 부탁할게!`, "ok", 2600);

/** 문 앞의 Nova가 온 크요롱에게 고맙다고 하고 메일을 읽는다. from: "muse"(초록) · "claude"(주황) */
export const greet = (from) => {
  const visitor = from === "claude" ? CLD : KYO,
    who = from === "claude" ? "클로드" : "뮤즈";
  flashOn(mgr, `${who}야 고마워! 바로 읽어 볼게`, "ok", 2600);
  setTimeout(() => {
    if (visitor.on && !visitor.off) {
      visitor.say = "천만에! 여기 있어";
      visitor.sayUntil = performance.now() + 2200;
    }
  }, 1300);
  setTimeout(() => flashOn(mgr, `📨 ${who} 답 읽는 중`, "ok", 4200), 2800);
};

// Nova walks to the Meeting Station door, taps the badge on the reader (green light, door opens), reads the news there, then walks back.
// Only the two Kyorongs appear inside. from: "muse" (green) or "claude" (orange).
export const meeting = (read, from = "muse", isAsk = false) => {
  const note = (k) => {
    MEET.log.push({ k, t: performance.now() });
    if (MEET.log.length > 20) MEET.log.shift();
  };
  if (reduce || flow.offMode || mgr.gone || mgr.inRoom) {
    note("scan");
    note("enter");
    note("thanks");
    read();
    return;
  }
  let done = false,
    readEnd = 0;
  const t0 = { v: 0 };
  // 읽기가 끝나고 맡길 일이 정해질 때까지 방에서 기다린다(최대 2분). whenHome을 부르면(성적 분석 보고) 바로 나온다.
  const wait = () => {
    const n = performance.now();
    return !(MEET.leave || mgr.queue[0]?.place || (readEnd && n - readEnd > 1500) || n - t0.v > 120000);
  };
  const crewSay = () =>
    sprites
      .filter((sp) => sp !== mgr && !sp.gone && !sp.leaving)
      .forEach((sp, i) => setTimeout(() => flashOn(sp, "네!", "ok", 1800), 700 + 260 * i));
  const home = () => {
    MEET.away = false;
    note("home");
    const w = MEET.wait.splice(0);
    w.forEach((f, i) => setTimeout(f, 600 + 900 * i));
  };
  const go = () => {
    const d = PLACES.meeting(mgr),
      out = route(mgr, d),
      back = out.slice(0, -1).reverse(),
      doorAt = out.length - 2;
    MEET.away = true;
    MEET.leave = false;
    mgr.onHome = home;
    mgr.path = [
      {
        x: mgr.x,
        y: mgr.y,
        pause: 2.4,
        arrive: () => {
          flashOn(mgr, "잠시 자리를 비웁니다", null, 2400);
          note("away");
          crewSay();
        },
      },
      ...out.map((p, i) =>
        i === doorAt
          ? {
              ...p,
              pause: 1.5,
              arrive: () => {
                MEET.scanAt = performance.now();
                MEET.open = true;
                note("scan");
                flashOn(mgr, "🪪 출입증 삑! 확인 완료", "ok", 1600);
              },
            }
          : i === out.length - 1
            ? {
                ...p,
                pause: isAsk ? 4 : 7.5,
                arrive: () => {
                  mgr.inMeeting = true;
                  MEET.open = false;
                  note("enter");
                  note("thanks");
                  if (isAsk) askHello(from);
                  else greet(from);
                  if (!done) {
                    done = true;
                    t0.v = performance.now();
                    Promise.resolve(read())
                      .catch(() => {})
                      .finally(() => {
                        readEnd = performance.now();
                      });
                  }
                },
              }
            : p,
      ),
      ...back.map((p, i) =>
        i === 0
          ? {
              ...p,
              turn: { d, wait },
              arrive: () => {
                mgr.inMeeting = false;
                MEET.open = false;
                note("exit");
              },
            }
          : p,
      ),
      homeStep(mgr),
    ];
  };
  mgr.inMeeting = false;
  if (mgr.atSeat || mgr.toSeat) leaveSeat(mgr);
  if (mgr.path.length || mgr.pause > 0 || !atHome(mgr)) mgr.queue.push(go);
  else go();
};
