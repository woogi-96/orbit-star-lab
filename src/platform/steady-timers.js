// 우기 지시(2026-12-28): 센터가 다른 창에 가려져 있어도 일이 계속 돌아가게 한다.
// 가려진 페이지의 타이머는 브라우저가 1분에 한 번까지 늦춘다. 늦춰지지 않는 작은 일꾼(Worker)이 신호를 보내 제때 돌린다.
const BEAT = 250;
const WORKER = `let t;onmessage=(e)=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),${BEAT})}`;

function openWorker(win) {
  try {
    const url = win.URL.createObjectURL(new win.Blob([WORKER], { type: "text/javascript" }));
    return new win.Worker(url);
  } catch {
    return null; // 일꾼을 못 쓰는 브라우저: 원래 타이머 그대로
  }
}

export function keepTimersSteady(win = window) {
  const worker = win.Worker && openWorker(win);
  if (!worker) return false;
  const start = { once: win.setTimeout.bind(win), every: win.setInterval.bind(win) },
    stop = win.clearTimeout.bind(win),
    now = () => win.performance.now(),
    jobs = new Map(); // 타이머 번호 → 할 일. 원래 타이머와 일꾼 중 먼저 온 쪽이 돌린다.

  const run = (id) => {
    const job = jobs.get(id);
    if (!job) return;
    if (job.every)
      job.due = Math.max(job.due, now() - job.every) + job.every; // 조금 늦어도 밀리지 않게 원래 박자를 지킨다
    else {
      jobs.delete(id);
      stop(id);
    }
    job.fn.apply(win, job.args);
  };
  const add = (kind, fn, ms, args) => {
    if (typeof fn !== "function") return start[kind](fn, ms, ...args);
    const wait = Math.max(0, +ms || 0),
      every = kind === "every" ? Math.max(4, wait) : 0;
    const id = start[kind](() => {
      // 일꾼이 방금 돌린 반복은 건너뛴다
      const job = jobs.get(id);
      if (job && (!every || now() >= job.due - every / 2)) run(id);
    }, wait);
    jobs.set(id, { fn, args, every, due: now() + (every || wait) });
    return id;
  };
  const drop = (id) => {
    jobs.delete(id);
    stop(id);
  };
  win.setTimeout = (fn, ms, ...args) => add("once", fn, ms, args);
  win.setInterval = (fn, ms, ...args) => add("every", fn, ms, args);
  win.clearTimeout = win.clearInterval = drop;

  worker.onmessage = () => {
    const t = now();
    [...jobs]
      .filter(([, job]) => job.due <= t)
      .sort((a, b) => a[1].due - b[1].due)
      .forEach(([id]) => {
        try {
          run(id);
        } catch (e) {
          console.error(e); // 하나가 틀려도 나머지는 돌린다
        }
      });
  };
  const follow = () => worker.postMessage(win.document.hidden);
  win.document.addEventListener("visibilitychange", follow);
  follow();
  return true;
}
