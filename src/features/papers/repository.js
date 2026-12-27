import { deleteDoc, readDoc, writeDoc } from "../../platform/database.js";

export const writePaperDoc = (id, doc) => writeDoc("papers", id, doc);
export const removePaper = (id) => {
  deleteDoc("papers", id);
  deleteDoc("papertext", id);
};

// 원문 글은 길어서 서재 목록과 따로 두고, 분석을 검토할 때만 읽는다.
export const writePaperText = (id, doc) => writeDoc("papertext", id, doc);
export const readPaperText = (id) => readDoc(`papertext/${id}`);
