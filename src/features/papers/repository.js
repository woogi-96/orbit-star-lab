import { deleteDoc, writeDoc } from "../../platform/database.js";

export const writePaperDoc = (id, doc) => writeDoc("papers", id, doc);
export const removePaper = (id) => deleteDoc("papers", id);
