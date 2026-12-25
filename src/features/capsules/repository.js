import { store } from "../../core/store.js";
import { deleteDoc, docRef, ignoreMissing, readDoc, writeDoc } from "../../platform/database.js";

export const saveCapsule = (id, doc) => writeDoc("scrolls", id, doc, { needsPrepare: isBigFile, prepare: splitBigFile });
export const readCapsule = (id) => readDoc(`scrolls/${id}`);

/** 캡슐을 지운다. 조각으로 나눠 둔 큰 파일도 함께 지운다. */
export async function removeCapsule(id) {
  if (!store.db) return;
  const n = bigFiles.get(id)?.n || partCount(await readCapsule(id).catch(() => null));
  bigFiles.delete(id);
  for (let i = 0; i < n; i++) partRef(id, i).delete().catch(ignoreMissing);
  await deleteDoc("scrolls", id);
}

/** 열어 본 시각만 따로 적는다(내용을 통째로 다시 쓰지 않는다). */
export function markCapsuleSeen(id, seenAt) {
  if (store.db)
    docRef(`scrolls/${id}`)
      .update({ seenAt })
      .catch(() => {}); // 방금 지운 캡슐이면 실패할 수 있다
}

// 저장소는 문서 하나에 256KB까지만 담는다. 큰 파일은 capfile에 조각으로 나눠 두고, 캡슐에는 조각 수만 적는다.
const FILE_PART_SIZE = 200000;
const bigFiles = new Map(); // 캡슐 id → { b64, n }
const partRef = (id, i) => docRef(`capfile/${id}-${i}`);

export const partCount = (s) => s?.nparts || (typeof s?.parts === "number" ? s.parts : 0);
export const forgetBigFile = (id) => bigFiles.delete(id);

const isBigFile = (doc) => doc.b64?.length > 100000;

async function splitBigFile(id, doc) {
  const { b64, ...rest } = doc;
  const n = Math.ceil(b64.length / FILE_PART_SIZE);
  if (bigFiles.get(id)?.b64 !== b64) {
    try {
      for (let i = 0; i < n; i++) await partRef(id, i).set({ d: b64.slice(i * FILE_PART_SIZE, (i + 1) * FILE_PART_SIZE) });
      bigFiles.set(id, { b64, n });
    } catch {
      const failed = {
        content: "파일을 캡슐에 저장하지 못했어요. 아래 링크로 메일을 열어 받아 주세요.",
        mailUrl: doc.srcUrl || doc.mailUrl || "https://mail.google.com/",
      };
      const capsule = store.scrolls.get(id);
      if (capsule) {
        delete capsule.b64;
        Object.assign(capsule, failed);
      }
      return { ...rest, ...failed };
    }
  }
  return { ...rest, nparts: n };
}

/** 조각으로 나눠 둔 파일을 다시 붙여 캡슐에 넣는다. */
export async function loadBigFile(s) {
  const n = partCount(s);
  if (!n || s.b64) return s;
  let hit = bigFiles.get(s.id);
  if (!hit) {
    const got = await Promise.all(Array.from({ length: n }, (_, i) => partRef(s.id, i).get()));
    if (got.some((x) => !x.exists)) throw new Error("파일을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    hit = { b64: got.map((x) => x.data().d).join(""), n };
    bigFiles.set(s.id, hit);
  }
  s.b64 = hit.b64;
  return s;
}
