import { scene } from "../../../core/scene.js";
import { postCrewNotice } from "../../notices/service/board.js";
import { hasJoined, keep } from "./meetings.js";

const plain = (text) => text.replace(/\*\*/g, "").replace(/^\s*[-*•]\s+/gm, "· ");

/** 회의 요약을 노바 이름으로 공지 게시판에 올린다. 이어서 한 회의를 다시 마치면 같은 공지를 고쳐 올린다. */
export function postMinutes(m) {
  const people = ["우기", "노바", "클로드", ...(hasJoined(m) ? ["뮤즈"] : [])].join(", ");
  m.noticeId = postCrewNotice({
    id: m.noticeId,
    title: `회의 요약 · ${m.name}`,
    text: `참석: ${people}\n\n${plain(m.summary.text)}`,
  });
  if (!m.noticeId) throw { say: "공지 게시판을 아직 불러오지 못했어요." };
  m.noticeAt = m.lines.length;
  keep(m);
  scene.minutesPosted();
  return "노바가 회의 요약을 공지 게시판에 올렸어요. 크루들이 가서 확인해요.";
}
