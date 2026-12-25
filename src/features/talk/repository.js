import { deleteDoc, writeDoc } from "../../platform/database.js";

export const saveMessage = (id, doc) => writeDoc("talk", id, doc);
export const removeMessage = (id) => deleteDoc("talk", id);
