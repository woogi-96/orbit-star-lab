import { deleteDoc, writeDoc } from "../../platform/database.js";

export const saveGrade = (id, doc) => writeDoc("grades", id, doc);
export const removeGrade = (id) => deleteDoc("grades", id);
