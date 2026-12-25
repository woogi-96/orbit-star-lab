import { writeDoc } from "../../platform/database.js";

export const saveMessage = (id, doc) => writeDoc("talk", id, doc);
