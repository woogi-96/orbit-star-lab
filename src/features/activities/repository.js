import { deleteDoc, writeDoc } from "../../platform/database.js";

export const saveActivityDoc = (id, doc) => writeDoc("docs", id, doc);
export const removeActivityDoc = (id) => deleteDoc("docs", id);
export const saveActivity = (id, doc) => writeDoc("activities", id, doc);
export const removeActivity = (id) => deleteDoc("activities", id);
