import { deleteDoc, writeDoc } from "../../platform/database.js";

export const saveBoardPost = (id, doc) => writeDoc("ccboard", id, doc);
export const removeBoardPost = (id) => deleteDoc("ccboard", id);
