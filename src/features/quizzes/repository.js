import { deleteDoc, writeDoc } from "../../platform/database.js";

export const saveQuiz = (id, doc) => writeDoc("quizzes", id, doc);
export const removeQuiz = (id) => deleteDoc("quizzes", id);
