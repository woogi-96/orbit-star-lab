// 우기 지시(2026-12-30): Nova의 부탁은 메일 대신 Meeting Station 요청함에 넣고, 제목에 뮤즈는 [muse], 클로드는 [claude]를 붙인다.
export const FOR_MUSE = "[muse]";
export const FOR_CLAUDE = "[claude]";
// 아래는 메일의 앞머리다. 예전 부탁 메일과 답장, 출근·퇴근 안내, 뮤즈가 메일로 보내는 새 소식을 가릴 때 쓴다.
// 우기 지시(2026-12-27): 메일은 모두 우기의 학교 Gmail로 오가므로 제목으로 누구의 일인지 가린다.
// - 크요롱(뮤즈): 부탁 [NOVA_Muse] 작업 이름 → 답장 [Muse] …  (출근·퇴근 같은 안내는 [Nova])
// - 클로드 코드: 부탁 [Nova_Claude] 작업 이름 → 답장 [Nova_Claude] 작업 결과: 작업 이름  (출근·퇴근도 [Nova_Claude])
export const TO_MUSE = "[NOVA_Muse]";
export const TO_CLAUDE = "[Nova_Claude]";

const HEAD = /^\s*(?:📞)?\s*\[(?:Nova|NOVA_Muse|NOVA_Claude|Nova_Claude)\]\s*/;
// 부탁과 답장의 앞머리가 같아서 "작업 결과:"로 구분한다. [Claude]로 시작하는 메일도 답장으로 읽는다.
const CLAUDE_ANSWER = /^\s*(?:\[Nova_Claude\]\s*작업\s*결과\s*[:：]|\[Claude\](?:\s*작업\s*결과\s*[:：])?)\s*/i;

export const isMuseMail = (subject) => /^\s*\[Muse\]/i.test(String(subject || ""));
export const isClaudeMail = (subject) => CLAUDE_ANSWER.test(String(subject || ""));
// 우기 지시(2026-12-28): 따로 만든 앱 Meeting Station(AI 회의실)의 초대 메일과 답장은 센터의 일이 아니다.
// 뮤즈가 회의 답장도 [Muse] 작업 결과: …로 보내므로, 메일에 든 회의 번호(MS + 8자)로 가린다. 센터는 이 메일을 읽거나 옮기거나 지우지 않는다.
const MEETING = /\(MS[A-HJ-NP-Z2-9]{8}\)|회의\s*번호\s*[:：]\s*MS[A-HJ-NP-Z2-9]{8}(?![A-Z0-9])/;
export const isMeetingMail = (...texts) => texts.some((t) => MEETING.test(String(t || "")));
/** 클로드의 답장 제목에서 작업 이름만 */
export const claudeMailName = (subject) =>
  String(subject || "")
    .replace(CLAUDE_ANSWER, "")
    .trim();
/** Nova가 보낸 부탁·안내 메일인가 */
export const fromNova = (subject) => HEAD.test(String(subject || "")) && !isClaudeMail(subject);
/** 제목에서 앞머리를 뺀 작업 이름 */
export const plainSubject = (subject) =>
  String(subject || "")
    .replace(/^\s*(?:📞\s*)?\[(?:muse|claude)\]\s*/, "")
    .replace(HEAD, "");
