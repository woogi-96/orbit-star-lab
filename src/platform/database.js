import { notify, store, ui } from "../core/store.js";

export const pendingWrites = new Map();

/** 내 기록 폴더(arcana) 안의 문서 하나 */
export const docRef = (path) => store.db.doc(`${store.base}/${path}`);

/** 문서를 한 번 읽는다. 없으면 null */
export async function readDoc(path) {
  const d = await docRef(path).get();
  return d.exists ? { ...d.data(), id: d.id } : null;
}

/** 모음이 바뀔 때마다 { 아이디: 문서 } 로 알려 준다. */
export function watchDocs(kind, { order, limit }, onDocs, onError = () => {}) {
  let query = store.db.collection(`${store.base}/${kind}`);
  if (order) query = query.orderBy(order, "desc");
  return query.limit(limit).onSnapshot((snap) => onDocs(toMap(snap)), onError);
}

/** 모음을 한 번만 읽는다. */
export const readDocs = (kind, limit) => store.db.collection(`${store.base}/${kind}`).limit(limit).get().then(toMap);

const toMap = (snap) => new Map(snap.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));

function showSaveState(text) {
  if (ui.saveState === text) return;
  ui.saveState = text;
  notify();
}

// 저장소는 문서 하나에 256KB까지만 담는다. 큰 파일은 capfile에 조각으로 나눠 두고, 캡슐에는 조각 수만 적는다.
export const bigFiles = new Map(),
  FILE_PART_SIZE = 200000,
  partCount = (s) => s?.nparts || (typeof s?.parts === "number" ? s.parts : 0);

async function saveBigFile(id, d) {
  const { b64, ...rest } = d,
    n = Math.ceil(b64.length / FILE_PART_SIZE),
    old = bigFiles.get(id);
  if (old?.b64 !== b64) {
    try {
      for (let i = 0; i < n; i++)
        await docRef(`capfile/${id}-${i}`).set({ d: b64.slice(i * FILE_PART_SIZE, (i + 1) * FILE_PART_SIZE) });
      bigFiles.set(id, { b64, n });
    } catch {
      const c = store.scrolls.get(id),
        bad = {
          content: "파일을 캡슐에 저장하지 못했어요. 아래 링크로 메일을 열어 받아 주세요.",
          mailUrl: d.srcUrl || d.mailUrl || "https://mail.google.com/",
        };
      if (c) {
        delete c.b64;
        Object.assign(c, bad);
      }
      return { ...rest, ...bad };
    }
  }
  return { ...rest, nparts: n };
}

export async function loadBigFile(s) {
  const n = partCount(s);
  if (!n || s.b64) return s;
  let hit = bigFiles.get(s.id);
  if (!hit) {
    const got = await Promise.all(Array.from({ length: n }, (_, i) => docRef(`capfile/${s.id}-${i}`).get()));
    if (got.some((x) => !x.exists)) throw new Error("파일을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    hit = { b64: got.map((x) => x.data().d).join(""), n };
    bigFiles.set(s.id, hit);
  }
  s.b64 = hit.b64;
  return s;
}

export function writeDoc(kind, id, data) {
  if (!store.db) return;
  const path = `${store.base}/${kind}/${id}`;
  const slot = pendingWrites.get(path);
  if (slot) {
    slot.next = data;
    return;
  }
  const s = { next: null };
  pendingWrites.set(path, s);
  (async () => {
    let d = data;
    while (d) {
      try {
        await store.db.doc(path).set(kind === "scrolls" && d.b64?.length > 100000 ? await saveBigFile(id, d) : d);
        showSaveState("");
      } catch (e) {
        showSaveState("저장 실패: 다음 변경 때 다시 저장합니다");
      }
      d = s.next;
      s.next = null;
    }
    pendingWrites.delete(path);
  })();
}

export async function deleteDoc(kind, id) {
  if (!store.db) return;
  if (kind === "scrolls") {
    const saved = await readDoc(`scrolls/${id}`).catch(() => null);
    const n = bigFiles.get(id)?.n || partCount(saved);
    bigFiles.delete(id);
    for (let i = 0; i < n; i++) docRef(`capfile/${id}-${i}`).delete().catch(ignoreMissing);
  }
  await docRef(`${kind}/${id}`).delete().catch(ignoreMissing);
}

// 이미 지워진 문서를 다시 지우는 경우가 있어 실패해도 넘어간다. 남은 문서는 다음에 불러올 때 다시 보인다.
const ignoreMissing = () => {};

const profileRef = () => store.db.doc(`${store.root}/profile`);

export function saveProfile() {
  if (store.db && store.root)
    return profileRef()
      .set(store.profile)
      .catch(() => showSaveState("저장 실패: 다음 변경 때 다시 저장합니다"));
}

export async function readProfile() {
  const d = await profileRef().get();
  return d.exists ? d.data() || {} : null;
}
