import { deleteDoc, writeDoc } from "../../platform/database.js";

export const saveJoin = (id, doc) => writeDoc("joins", id, doc);
export const removeJoin = (id) => deleteDoc("joins", id);
export const saveContest = (id, doc) => writeDoc("contests", id, doc);
export const removeContest = (id) => deleteDoc("contests", id);
export const saveAcademicEvent = (id, doc) => writeDoc("academic", id, doc);
export const removeAcademicEvent = (id) => deleteDoc("academic", id);
