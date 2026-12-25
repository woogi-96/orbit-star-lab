// 메모리 안에서만 도는 가짜 저장소. 실제 오빗이 쓰는 db 기능(doc, collection, onSnapshot, orderBy, limit)만 흉내 낸다.
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export function createFakeDb({ seed = {}, later, log }) {
  const docs = new Map(Object.entries(clone(seed)));
  const watchers = new Set();
  const parent = (path) => path.slice(0, path.lastIndexOf("/"));
  const snapOf = (path) => {
    const d = docs.get(path);
    return { id: path.split("/").pop(), exists: d !== undefined, data: () => clone(d) };
  };

  const run = (q) => {
    let rows = [...docs.keys()]
      .filter((p) => parent(p) === q.path)
      .sort()
      .map(snapOf);
    if (q.order) {
      const { field, dir } = q.order;
      rows = rows
        .filter((r) => r.data()[field] !== undefined)
        .sort((a, b) => {
          const x = String(a.data()[field]),
            y = String(b.data()[field]);
          return (x < y ? -1 : x > y ? 1 : 0) * (dir === "desc" ? -1 : 1);
        });
    }
    if (q.max) rows = rows.slice(0, q.max);
    return { docs: rows, size: rows.length, empty: !rows.length };
  };
  const touch = (path) =>
    watchers.forEach((w) => {
      if (w.path === path || w.path === parent(path)) later(w.fire);
    });
  const write = (op, path, data) => {
    log?.({ op, path, data: clone(data) });
    if (op === "delete") docs.delete(path);
    else if (op === "update") {
      if (!docs.has(path)) throw Object.assign(new Error("not found"), { code: "not_found" });
      docs.set(path, { ...docs.get(path), ...clone(data) });
    } else docs.set(path, clone(data));
    touch(path);
  };
  const soon = (fn) =>
    new Promise((ok, no) =>
      later(() => {
        try {
          ok(fn());
        } catch (e) {
          no(e);
        }
      }),
    );

  const doc = (path) => ({
    id: path.split("/").pop(),
    path,
    get: () => soon(() => snapOf(path)),
    set: (data) => soon(() => write("set", path, data)),
    update: (data) => soon(() => write("update", path, data)),
    delete: () => soon(() => write("delete", path)),
    onSnapshot: (cb) => {
      const w = { path, fire: () => watchers.has(w) && cb(snapOf(path)) };
      watchers.add(w);
      later(w.fire);
      return () => watchers.delete(w);
    },
  });
  const query = (q) => ({
    orderBy: (field, dir = "asc") => query({ ...q, order: { field, dir } }),
    limit: (max) => query({ ...q, max }),
    get: () => soon(() => run(q)),
    onSnapshot: (cb) => {
      const w = { path: q.path, fire: () => watchers.has(w) && cb(run(q)) };
      watchers.add(w);
      later(w.fire);
      return () => watchers.delete(w);
    },
  });
  return {
    api: { doc, collection: (path) => ({ path, doc: (id) => doc(`${path}/${id}`), ...query({ path }) }) },
    dump: () => Object.fromEntries([...docs].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, clone(v)])),
    put: (path, data) => {
      docs.set(path, clone(data));
      touch(path);
    }, // 밖(맥북 작업)에서 쓴 것처럼 넣기
    drop: (path) => {
      docs.delete(path);
      touch(path);
    },
  };
}
