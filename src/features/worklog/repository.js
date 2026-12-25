import { deleteDoc, docRef, isWriting, readDoc, writeDoc } from "../../platform/database.js";

export const saveWorklog = (id, doc) => writeDoc("worklog", id, doc);
export const removeWorklog = (id) => deleteDoc("worklog", id);
export const readWorklog = (id) => readDoc(`worklog/${id}`);
export const isWorklogSaving = (id) => isWriting("worklog", id);
/** 저장이 끝날 때까지 기다리는 쓰기(전달 순서를 지켜야 할 때) */
export const putWorklog = (id, doc) => docRef(`worklog/${id}`).set(doc);

// 전달한 업무일지 표시. 여러 탭·기기에서 열려 있어도 한 번만 전달한다.
export const readSentMark = (id) => readDoc(`wlsent/${id}`);
export const putSentMark = (id, doc) => docRef(`wlsent/${id}`).set(doc);
export const dropSentMark = (id) => docRef(`wlsent/${id}`).delete();
export const removeSentMark = (id) => deleteDoc("wlsent", id);
