import { CREW, CREW_LIST, SUBJECT_CREW } from "../../../core/crew.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso, ymd } from "../../../core/time.js";
import { libList } from "../../library/service/library.js";
import { saveProfile } from "../../profile/repository.js";
import { LEAVE_TEXT, clockIn, leaveNow } from "../../shift/service/clock.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";

// Nova tells every crew member the new rule once: results come to Nova first, only what passes goes to StarCapsule.
// Query가 새로 받은 실습 SQL을 학습했다고 한 번 보고한다.
export function sqlLabNote() {
  const labs = libList("sqld").filter((e) => e.source === "sql");
  if (!store.profileLoaded || !labs.length) return;
  if (store.profile.sqlLabAt === labs.length) {
    sqlNotesNote();
    return;
  }
  store.profile = { ...store.profile, sqlLabAt: labs.length };
  saveProfile();
  postMessage({
    agent: "sqld",
    role: "agent",
    text: `[학습 완료] 수업 실습 SQL ${labs.length}건을 교안 서재(SQL 정형 데이터 분석 실습)에 올리고 전부 학습했어요.\n${labs.map((e) => `· ${e.week}주차 ${e.title.replace("[실습 SQL] ", "")}`).join("\n")}\n이제 실습·예제·연습문제를 만들 때 이 테이블과 컬럼 이름을 그대로 쓰고, 수업 환경인 SQL Server 문법으로 맞춰 드릴게요.`,
  });
  scene.say("sqld", "실습 SQL 학습 완료!", "ok");
}

function sqlNotesNote() {
  const nt = store.ref.get("sqlref-notes");
  if (!nt || store.profile.sqlNotesAt) return;
  store.profile = { ...store.profile, sqlNotesAt: nowIso() };
  saveProfile();
  postMessage({
    agent: "sqld",
    role: "agent",
    text: "[학습 완료] SQL 정형 데이터 분석 교안 1~7주차를 전부 읽고 학습 노트로 정리했어요.\n이제 무엇을 물어보셔도 교안의 용어와 예제(academy·회사·쇼핑몰 DB)를 기준으로 답할게요.",
  });
  scene.say("sqld", "SQL 교안 1~7주차 학습 완료!", "ok");
}

// Nova's standing order: each subject crew masters its lectures and answers from them first.
export function crewStudyOrder() {
  if (
    !store.profileLoaded ||
    store.profile.crewStudyAt ||
    !["predictref-notes", "statsref-notes", "pyref-notes"].every((k) => store.ref.has(k))
  )
    return;
  store.profile = { ...store.profile, crewStudyAt: nowIso() };
  saveProfile();
  postMessage({
    agent: "manager",
    role: "agent",
    text: "[업무 지시 · 과목 담당 Crew] 우기님 지시를 전달합니다.\n1. Orbit: 데이터분석 예측 전문가이자 담당자. 데이터기반 예측 교안을 모두 정확하고 완벽하게 숙지할 것.\n2. Quanty: 통계와 데이터분석 전문가이자 담당자. 통계와 데이터분석 교안을 모두 정확하고 완벽하게 숙지할 것.\n3. Query: SQL 전문가이자 담당자. SQL 교안과 실습파일의 쿼리·함수를 정확하고 완벽하게 숙지할 것.\n4. Pyro: 파이썬 전문가이자 담당자. 통계와 데이터분석 실습파일의 파이썬 내용을 모두 정확하고 완벽하게 숙지할 것.\n공통: 우기님이 물어보면 교안 서재의 교안을 먼저 확인하고, 교안을 근거로 몇 주차인지 밝혀 답할 것.",
  });
  const ack = {
    predict:
      "[Nova 업무 지시 접수] 데이터기반 예측 교안 11개 주차와 엑셀 실습파일 5개를 학습 노트로 정리했어요. 질문하시면 교안부터 확인하고 몇 주차 내용인지 밝혀 답할게요.",
    stats:
      "[Nova 업무 지시 접수] 통계와 데이터분석 교안 13개 주차를 학습 노트로 정리했어요. 질문하시면 교안과 실습 노트북을 먼저 확인하고 근거 주차를 밝혀 답할게요.",
    sqld: "[Nova 업무 지시 접수] SQL 교안 1~7주차와 실습 SQL 4개의 쿼리·함수를 숙지했어요. 질문하시면 교안과 실습파일부터 확인하고 답할게요.",
    python:
      "[Nova 업무 지시 접수] 통계와 데이터분석 실습 노트북 전체(2~14주차, 기말 검증노트북, 기초 특강)의 코드와 함수를 학습 노트로 정리했어요. 코드는 실습 노트북 방식 그대로 쓸게요.",
  };
  Object.entries(ack).forEach(([a, text], i) => setTimeout(() => postMessage({ agent: a, role: "agent", text }), 800 * (i + 1)));
}

export function orderCrew() {
  if (store.profile.gateAt) return;
  store.profile = { ...store.profile, gateAt: nowIso() };
  saveProfile();
  const crew = CREW_LIST.filter((a) => a.id !== "manager");
  postMessage({
    agent: "manager",
    role: "agent",
    text: `[업무 지시 · 전 Crew] ${crew.map((a) => a.name).join(", ")} 모두 들어 주세요. 오늘부터 업무 방식이 바뀝니다.\n1. 결과물을 만들면 우기에게 바로 결재를 올리지 말고 먼저 저(Nova)에게 결재를 받으세요.\n2. 저는 우기의 승인·반려 기록으로 배운 결재 기준에 맞춰, 우기가 원하는 답변인지 확인합니다.\n3. 방향이 맞을 때만 StarCapsule에 올립니다. 맞지 않으면 수정 요청을 받아 다시 만들고, 두 번 고쳐도 맞지 않으면 올리지 않고 우기에게 이유를 보고합니다.`,
  });
  crew.forEach((a, i) =>
    setTimeout(
      () => {
        postMessage({
          agent: a.id,
          role: "agent",
          text: `[Nova 업무 지시 접수] 앞으로 제 결과물은 먼저 Nova에게 결재를 받고, Nova가 우기님이 원하는 방향이라고 승인한 것만 StarCapsule에 올릴게요.`,
        });
        scene.say(a.id, "Nova 결재 먼저!", "ok");
      },
      600 * (i + 1),
    ),
  );
  scene.say("manager", "전 Crew: 결재는 나에게 먼저!", "ok");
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

// 우기 지시(2026-12-19): 전 Crew에게 Meeting Station·크요롱 규칙을 한 번 알린다.
export function crewMuseOrder() {
  if (!store.profileLoaded || store.profile.crewMuseAt || offDuty()) return;
  store.profile = { ...store.profile, crewMuseAt: nowIso() };
  saveProfile();
  scene.announce("Meeting Station은 Nova만 출입! 못 하는 일은 Nova에게 말하면 크요롱에게 부탁할게요");
  postMessage({
    agent: "manager",
    role: "agent",
    text: "[Nova 공지 · 전 Crew] 우기님 지시를 전달합니다.\n1. Meeting Station은 Nova만 출입할 수 있어요. Crew는 들어올 수 없고 크요롱에게 직접 연락하지도 못해요.\n2. 크요롱(Muse)은 우기님의 개인 비서라서 우리가 센터 안에서 못 하는 모든 일(이미지 생성, 영상 자료, 데이터 정리, 논문·자료 조사, 외부 사이트·앱 등)을 할 수 있어요.\n3. 못 하는 일이 있으면 '못 한다'로 끝내지 말고 Nova에게 말해 주세요. Nova가 크요롱에게 \"[Nova] 작업 요청\" 메일을 보내고, 결과가 [Muse] 메일로 오면 담당 Crew에게 전달할게요.",
  });
  const ack =
    "[Nova 공지 접수] Meeting Station은 Nova만 출입하는 걸 알았어요. 이미지 생성이나 제가 센터 안에서 못 하는 일은 Nova에게 말해서 크요롱에게 부탁할게요.";
  CREW_LIST.filter((a) => a.id !== "manager").forEach((a, i) =>
    setTimeout(() => postMessage({ agent: a.id, role: "agent", text: ack }), 900 * (i + 1)),
  );
}

export function libAllOrder() {
  if (!store.profileLoaded || store.profile.libAllAt || offDuty()) return;
  store.profile = {
    ...store.profile,
    libAllAt: nowIso(),
    notices: [
      ...(store.profile.notices || []),
      { t: nowIso(), text: '"교안 서재 전부"는 교안 서재에 올라간 파일 전부라는 뜻(주차가 이어지지 않아도 빠진 것이 아님)' },
    ].slice(-30),
  };
  saveProfile();
  scene.announce('"교안 서재 전부" = 서재에 올라간 파일 전부! 주차가 띄엄띄엄이어도 괜찮아요');
  postMessage({
    agent: "manager",
    role: "agent",
    text: '[Nova 공지 · 전 Crew] 우기님 지시를 전달합니다.\n우기님이 "교안 서재에 있는 파일 전부", "교안 서재 전부"라고 하면 1주차부터 이어지는 모든 주차가 아니라 지금 교안 서재에 올라가 있는 파일 전부를 뜻해요. 주차가 띄엄띄엄이거나 일부 주차가 없어도 빠진 게 아니니, 올라온 파일만 모두 다루면 돼요. 없는 주차를 지어내지 않고, 주차가 이어지지 않는다는 이유로 반려하지 않아요. (지난번 제가 이 이유로 반려한 건 제 잘못이었어요.)',
  });
  const ack =
    '[Nova 공지 접수] "교안 서재 전부"는 서재에 올라간 파일 전부라는 뜻으로 알았어요. 주차가 이어지지 않아도 올라온 파일만 모두 다룰게요.';
  CREW_LIST.filter((a) => a.id !== "manager").forEach((a, i) =>
    setTimeout(() => postMessage({ agent: a.id, role: "agent", text: ack }), 900 * (i + 1)),
  );
}

export function workRuleOrder() {
  if (!store.profileLoaded || store.profile.workRuleAt || offDuty()) return;
  store.profile = {
    ...store.profile,
    workRuleAt: nowIso(),
    notices: [
      ...(store.profile.notices || []),
      {
        t: nowIso(),
        text: "업무 순서: Crew → Nova 확인 → (필요하면) 크요롱 확인 → Nova가 Crew에게 전달 → Crew가 StarCapsule에서 우기 승인 요청. 반려하면 처음부터 다시",
      },
    ].slice(-30),
  };
  saveProfile();
  scene.announce("업무 순서: Crew → Nova → (필요하면) 크요롱 → Crew → 우기 승인!");
  postMessage({
    agent: "manager",
    role: "agent",
    text: "[Nova 공지 · 전 Crew 업무 규칙] 우기님 지시를 전달합니다.\n1. Crew가 결과물을 만들면 저에게 확인을 요청해 주세요.\n2. 제가 확인하고, 다르면 이유를 알려 돌려보낼게요.\n3. 크요롱의 확인이 필요한 일만 제가 크요롱에게 파일을 보내 확인받을게요. 필요 없으면 건너뛰어요.\n4. 크요롱의 답이 오면 담당 Crew에게 전달할게요. 고칠 점은 한 번 고치고, 크요롱에게 다시 보내지 않아요.\n5. 담당 Crew가 StarCapsule에 올려 우기님께 승인 검토를 요청해요.\n6. 우기님이 반려하면 사유를 반영해 1번부터 다시 시작해요.",
  });
  const ack =
    "[Nova 공지 접수] 업무 규칙 확인했어요. Nova 확인을 받고, 필요하면 크요롱 확인까지 거친 뒤 StarCapsule에서 우기님께 승인 검토를 요청할게요. 반려하시면 처음부터 다시 할게요.";
  CREW_LIST.filter((a) => a.id !== "manager").forEach((a, i) =>
    setTimeout(() => postMessage({ agent: a.id, role: "agent", text: ack }), 900 * (i + 1)),
  );
}

export function workRule2Order() {
  if (!store.profileLoaded || !store.profile.workRuleAt || store.profile.workRule2At || offDuty()) return;
  store.profile = {
    ...store.profile,
    workRule2At: nowIso(),
    notices: [
      ...(store.profile.notices || []),
      {
        t: nowIso(),
        text: "Nova가 두 번 반려한 결과물은 우기 요청·첨부파일과 함께 크요롱에게 보내 고침. 크요롱의 완성본은 Crew가 고치지 않고 그대로 올리고, 방식을 배워 다음 비슷한 요청에 적용",
      },
    ].slice(-30),
  };
  saveProfile();
  scene.announce("두 번 반려되면 크요롱이 도와줘요!");
  postMessage({
    agent: "manager",
    role: "agent",
    text: "[Nova 공지 · 전 Crew 추가 규칙] 우기님 지시를 전달합니다.\n1. 제가 한 번 반려하면 담당 Crew가 고쳐서 다시 결재를 요청해 주세요.\n2. 다시 봐도 맞지 않으면 제가 우기님 요청과 첨부파일, 결과물을 크요롱에게 보내 수정을 부탁할게요.\n3. 크요롱의 완성본이 오면 담당 Crew에게 전달해요. Crew는 고치지 않고 그대로 StarCapsule에 올려 우기님께 승인 검토를 요청해요.\n4. 담당 Crew는 크요롱이 어떻게 했는지 배워서, 다음에 비슷한 요청이 오면 크요롱이 한 것처럼 만들어요.",
  });
  const ack =
    "[Nova 공지 접수] 추가 규칙 확인했어요. 반려되면 고쳐서 다시 결재를 요청할게요. 크요롱의 완성본은 고치지 않고 그대로 올리고, 방식을 배워서 다음 비슷한 요청에 쓸게요.";
  CREW_LIST.filter((a) => a.id !== "manager").forEach((a, i) =>
    setTimeout(() => postMessage({ agent: a.id, role: "agent", text: ack }), 900 * (i + 1)),
  );
}

// 우기 지시(2026-12-24): 할 수 있는 일은 스스로 하고, 꼭 필요한 일만 크요롱에게 부탁한다.
export function workRule3Order() {
  if (!store.profileLoaded || !store.profile.workRule2At || store.profile.workRule3At || offDuty()) return;
  store.profile = {
    ...store.profile,
    workRule3At: nowIso(),
    notices: [
      ...(store.profile.notices || []),
      {
        t: nowIso(),
        text: "센터에서 할 수 있는 일은 스스로 하고, 해결 못 한 오류·두 번째 반려·센터에서 할 수 없는 일만 크요롱에게 부탁",
      },
    ].slice(-30),
  };
  saveProfile();
  scene.announce("할 수 있는 일은 우리가 직접! 꼭 필요한 일만 크요롱에게");
  postMessage({
    agent: "manager",
    role: "agent",
    text: "[Nova 공지 · 전 Crew 업무 규칙] 우기님 지시를 전달합니다.\n1. 저와 Crew가 할 수 있는 일은 크요롱에게 부탁하지 않고 스스로 해요.\n2. 해결하지 못한 오류, 제가 두 번째로 반려한 결과물, 이미지·영상·인터넷 자료처럼 센터에서 할 수 없는 일만 제가 크요롱에게 부탁할게요. 우기님이 크요롱에게 맡기라고 하신 일도 보내요.\n3. 크요롱은 첨부파일 종류를 보고 알아서 해요. PDF·Word는 디자인하고 내용을 확인해서 다시 보내 주고, 엑셀은 분석할 수 있게 데이터를 모아 줘요.",
  });
  const ack = "[Nova 공지 접수] 할 수 있는 일은 제가 직접 끝까지 할게요. 꼭 필요한 일만 Nova에게 말할게요.";
  CREW_LIST.filter((a) => a.id !== "manager").forEach((a, i) =>
    setTimeout(() => postMessage({ agent: a.id, role: "agent", text: ack }), 900 * (i + 1)),
  );
}
