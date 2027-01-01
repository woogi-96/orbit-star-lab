import { deleteDoc, docRef, readDoc, writeDoc } from "../../platform/database.js";

export const saveNews = (id, doc) => writeDoc("muse", id, doc);
export const saveKyoRequest = (id, doc) => writeDoc("museReq", id, doc);
/** 클로드 코드 요청함. 맥의 Claude Code와 약속된 모음 이름이라 바꾸지 않는다. */
export const saveClaudeRequest = (id, doc) => writeDoc("ccreq", id, doc);
/** 저장이 끝날 때까지 기다린다. */
export const claimClaude = (id, doc) => docRef(`ccreq/${id}`).set(doc);
export const readClaudeRequest = (id) => readDoc(`ccreq/${id}`);
export const saveLesson = (id, doc) => writeDoc("kyolearn", id, doc);
export const removeLesson = (id) => deleteDoc("kyolearn", id);
export const readNews = (id) => readDoc(`muse/${id}`);
/** 읽을 메일을 맡았다고 바로 적는다(다른 탭과 겹치지 않게 저장이 끝날 때까지 기다린다). */
export const claimNews = (id, doc) => docRef(`muse/${id}`).set(doc);
