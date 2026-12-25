import { deleteDoc, docRef, readDoc, writeDoc } from "../../platform/database.js";

export const saveNews = (id, doc) => writeDoc("muse", id, doc);
export const removeNews = (id) => deleteDoc("muse", id);
export const saveKyoRequest = (id, doc) => writeDoc("museReq", id, doc);
export const removeKyoRequest = (id) => deleteDoc("museReq", id);
export const saveLesson = (id, doc) => writeDoc("kyolearn", id, doc);
export const removeLesson = (id) => deleteDoc("kyolearn", id);
export const readNews = (id) => readDoc(`muse/${id}`);
/** 읽을 메일을 맡았다고 바로 적는다(다른 탭과 겹치지 않게 저장이 끝날 때까지 기다린다). */
export const claimNews = (id, doc) => docRef(`muse/${id}`).set(doc);
