import { writeDoc } from "../../platform/database.js";

export const saveGrade = (id, doc) => writeDoc("grades", id, doc);
