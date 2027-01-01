import { scene } from "../../../core/scene.js";
import { postCrewNotice } from "../../notices/service/board.js";
import { crewWorkOf, splitShare } from "../prompts.js";
import { hasJoined, keep } from "./meetings.js";

const plain = (text) => text.replace(/\*\*/g, "").replace(/^\s*[-*•]\s+/gm, "· ");

/** 회의 결과를 노바 이름으로 공지 게시판의 ‘회의기록’에 올린다. 우기가 공유할 내용을 정했으면 그것만 올린다. 이어서 한 회의를 다시 마치면 같은 기록을 고쳐 올린다. */
export function postMinutes(m) {
  const { only, rest } = splitShare(m.minutes.text);
  const people = ["우기", "노바", "클로드", ...(hasJoined(m) ? ["뮤즈"] : [])].join(", ");
  const given = new Set((m.todo || []).map((x) => x.crew + x.task));
  const work = crewWorkOf(m.minutes.text).filter((x) => !given.has(x.crew + x.task));
  const noticeId = postCrewNotice({
    id: m.noticeId,
    work,
    title: `회의기록 · ${m.name}`,
    text: only ? plain(only) : `참석: ${people}\n\n${plain(rest)}`,
  });
  if (!noticeId) throw { say: "공지 게시판을 아직 불러오지 못했어요." };
  m.noticeId = noticeId;
  m.todo = [...(m.todo || []), ...work];
  m.noticeAt = m.lines.length;
  keep(m);
  scene.minutesPosted();
  return (
    `노바가 공지 게시판의 ‘회의기록’에 ${only ? "우기가 공유하라고 한 내용만" : "회의 결과를"} 올렸어요. 크루들이 가서 확인하고 체크해요.` +
    (work.length ? ` 할 일이 생긴 Crew ${work.length}명은 확인하면 바로 업무에 넣어요.` : "")
  );
}
