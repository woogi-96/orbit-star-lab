import { deleteDoc, isWriting, writeDoc } from "../../platform/database.js";

const KIND = "meetings";
export const saveMeeting = (m) => writeDoc(KIND, m.id, JSON.parse(JSON.stringify(m)));
export const removeMeeting = (id) => deleteDoc(KIND, id);
export const isSaving = (id) => isWriting(KIND, id);
