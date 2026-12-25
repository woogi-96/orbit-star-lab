import { store } from "../../core/store.js";
import { deleteDoc, docRef, readDoc, writeDoc } from "../../platform/database.js";

export const saveCapsule = (id, doc) => writeDoc("scrolls", id, doc);
export const removeCapsule = (id) => deleteDoc("scrolls", id);
export const readCapsule = (id) => readDoc(`scrolls/${id}`);

/** 열어 본 시각만 따로 적는다(내용을 통째로 다시 쓰지 않는다). */
export function markCapsuleSeen(id, seenAt) {
  if (store.db)
    docRef(`scrolls/${id}`)
      .update({ seenAt })
      .catch(() => {}); // 방금 지운 캡슐이면 실패할 수 있다
}
