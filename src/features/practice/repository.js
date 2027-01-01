import { readDoc, writeDoc } from "../../platform/database.js";

// practice/plan: 주차별 할 일과 정답 값, practice/{실습파일 id}: 그 주차를 언제 내고 언제 끝냈는지
export const savePractice = (id, doc) => writeDoc("practice", id, doc);

// 가상 데이터는 커서 따로 두고, 내려받을 때만 읽는다.
export const readPracticeData = () => readDoc("practicedata/main");
