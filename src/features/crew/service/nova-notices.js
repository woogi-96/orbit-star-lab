import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { libList } from "../../library/service/library.js";
import { saveProfile } from "../../profile/repository.js";
import { LEAVE_TEXT, clockIn, leaveNow } from "../../shift/service/clock.js";
import { postMessage } from "../../talk/service/talk.js";

// Query가 새로 받은 실습 SQL을 학습했다고 한 번 보고한다.
export function sqlLabNote() {
  const labs = libList("sqld").filter((e) => e.source === "sql");
  if (!store.profileLoaded || !labs.length || store.profile.sqlLabAt === labs.length) return;
  store.profile = { ...store.profile, sqlLabAt: labs.length };
  saveProfile();
  postMessage({
    agent: "sqld",
    role: "agent",
    text: `[학습 완료] 수업 실습 SQL ${labs.length}건을 교안 서재(SQL 정형 데이터 분석 실습)에 올리고 전부 학습했어요.\n${labs.map((e) => `· ${e.week}주차 ${e.title.replace("[실습 SQL] ", "")}`).join("\n")}\n이제 실습·예제·연습문제를 만들 때 이 테이블과 컬럼 이름을 그대로 쓰고, 수업 환경인 SQL Server 문법으로 맞춰 드릴게요.`,
  });
  scene.say("sqld", "실습 SQL 학습 완료!", "ok");
}

export function announceToCrew(m) {
  const ids = m.to?.length ? m.to : SUBJECT_CREW.map((a) => a.id);
  if (!m.leaveNow) scene.announce(m.notice, ids); // 퇴근은 Nova가 자리에서 직접 말한다
  ids.forEach((a, i) =>
    setTimeout(
      () => postMessage({ agent: a, role: "agent", text: `[Nova 공지] ${m.notice}\n→ ${CREW[a].name}: 네, 알겠습니다!` }),
      300 + i * 120,
    ),
  );
  if (m.leaveNow) {
    leaveNow();
    postMessage({ agent: "manager", role: "agent", text: LEAVE_TEXT });
    return;
  }
  const pr = store.profile,
    add = m.leave || [],
    del = m.unleave || [];
  store.profile = {
    ...pr,
    notices: [...(pr.notices || []), { t: nowIso(), text: m.notice }].slice(-12),
    leaves: [...new Set([...(pr.leaves || []).filter((k) => !del.includes(k)), ...add])]
      .filter((k) => k >= ymd(new Date(Date.now() - 60 * 864e5)))
      .sort(),
    unleaves: [...new Set([...(pr.unleaves || []).filter((k) => !add.includes(k)), ...del])],
  };
  saveProfile();
  if (m.overtime) {
    clockIn();
    postMessage({
      agent: "manager",
      role: "agent",
      text: "[특별 야근] 오늘은 19:00에 퇴근하지 않고 모두 24:00까지 남아서 근무합니다.",
    });
  }
  if (add.length || del.length)
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[특별휴가] ${add.length ? `${add.map((k) => k.slice(5).replace("-", "/")).join(", ")}은 센터 전체 휴무로 정했어요. 그날은 퀴즈와 업무를 쉬고, 보낸 메시지는 다음 출근일에 처리해요.` : ""}${del.length ? ` ${del.map((k) => k.slice(5).replace("-", "/")).join(", ")} 휴가는 취소했어요.` : ""}`.trim(),
    });
  notify();
}
