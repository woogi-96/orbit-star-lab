import { notify, store, ui } from "../core/store.js";

const pendingWrites = new Map(); // 쓰는 중인 문서 경로 → 다음에 쓸 내용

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

/** 화면 위쪽의 저장 상태 글 */
export function showSaveState(text) {
  if (ui.saveState === text) return;
  ui.saveState = text;
  notify();
}

export const isWriting = (kind, id) => pendingWrites.has(`${store.base}/${kind}/${id}`);

/**
 * 문서를 저장한다. 앞의 저장이 끝나지 않았으면 마지막 내용만 이어서 쓴다.
 * needsPrepare(내용)이면 쓰기 직전에 prepare(id, 내용)로 바꾼다(큰 파일 나누기).
 */
export function writeDoc(kind, id, data, { needsPrepare, prepare } = {}) {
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
        await store.db.doc(path).set(needsPrepare?.(d) ? await prepare(id, d) : d);
        showSaveState("");
      } catch {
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
  await docRef(`${kind}/${id}`).delete().catch(ignoreMissing);
}

// 이미 지워진 문서를 다시 지우는 경우가 있어 실패해도 넘어간다. 남은 문서는 다음에 불러올 때 다시 보인다.
export const ignoreMissing = () => {};
