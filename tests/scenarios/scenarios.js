// 오빗을 실제로 쓰는 순서. 단계마다 화면을 글로 적어, 바뀐 곳이 있으면 바로 보이게 한다.
import { answerLikeClaude } from "../support/fake-claude.js";
import { usedCenter } from "../support/sample-data.js";

const MINUTE = 60_000;
const claude = { answer: answerLikeClaude };
const button = (lab, root, text) => {
  const found = lab.all(`${root} button`).find((b) => b.textContent.includes(text));
  if (!found) throw new Error(`'${text}' 버튼이 없어요: ${root}`);
  return found;
};
// 사무실 그림은 960×560을 1400×760에 맞춰 그리고, 남는 폭은 오른쪽 구역(x > 764) 앞 복도에 넣는다.
const SCALE = 760 / 560;
const CORRIDOR = 1400 - 960 * SCALE - 1;
const clickOffice = async (lab, x, y) => {
  lab.fire(lab.$("office"), "click", { clientX: x * SCALE + (x > 764 ? CORRIDOR : 0), clientY: y * SCALE });
  await lab.wait(800);
};
const openTalk = async (lab, name) => {
  await lab.click(button(lab, ".bar-right", "조직도"));
  const leaf = lab.all("#orgBody [role=button]").find((g) => g.getAttribute("aria-label").startsWith(name));
  lab.fire(leaf, "click");
  await lab.wait(800);
};
const say = async (lab, text) => {
  await lab.type("#msg", text);
  await lab.submit("#composer");
};

export const SCENARIOS = {
  "처음 켠 화면": { opts: claude, run: async (lab, look) => look("첫 화면") },

  "Claude 밖에서 연 화면": {
    opts: { claude: false },
    run: async (lab, look) => {
      look("첫 화면");
      await openTalk(lab, "Nova");
      await say(lab, "안녕");
      look("채팅을 보내 본 뒤");
    },
  },

  "로그인하지 않은 화면": {
    opts: { signedIn: false },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      look("채팅 창");
      await clickOffice(lab, 180, 40);
      look("잠긴 교안 서재");
    },
  },

  "창을 하나씩 열어 보기": {
    opts: { ...claude, seed: usedCenter(), now: "2026-12-28T12:05:00+09:00", boot: 6000 },
    run: async (lab, look) => {
      look("사무실");
      await lab.click("#toCmd");
      look("Command Deck");
      await lab.click("#openNotice");
      look("공지");
      await lab.click("#nbTabLog");
      look("업무일지");
      await lab.click("#openCal");
      look("일정");
      await lab.click(lab.all("#calMonths button")[2]);
      look("일정 · 다음 달");
      await lab.click(lab.all("#calGrid .has")[0]);
      look("일정 · 하루");
      await clickOffice(lab, 250, 40);
      look("Astra C");
      await clickOffice(lab, 110, 40);
      look("Lunaria");
      await lab.click(lab.all("#paperList .pl-more")[0]);
      look("Lunaria · 논문 펼침");
      await clickOffice(lab, 180, 40);
      look("교안 서재");
      await clickOffice(lab, 680, 232);
      look("Review DB");
      await lab.click(button(lab, "#rvList", "1회차"));
      look("Review DB · 채점한 빈칸");
      await lab.click(button(lab, "#rvList", "목록"));
      await lab.click(button(lab, "#rvList", "2회차"));
      look("Review DB · 채점한 객관식");
      await lab.click(button(lab, "#rvList", "목록"));
      await lab.click(button(lab, "#rvList", "3회차"));
      look("Review DB · 정리");
      await lab.click("#rvToMC");
      look("Mission Control");
      await clickOffice(lab, 120, 120);
      await lab.wait(6000);
      look("Meeting Station");
      await clickOffice(lab, 850, 140);
      look("StarCapsule");
      await lab.click(button(lab, "#counts", "승인 내역"));
      look("StarCapsule · 승인 내역");
      await lab.click(lab.all("#capList .cap-row")[0]);
      look("승인한 캡슐");
      await lab.key(null, "Escape");
      await lab.key(null, "Escape");
      await openTalk(lab, "Finder");
      look("Finder 채팅");
      await lab.click(".th-docs");
      look("서류함");
      await lab.click(button(lab, ".bar-right", "조직도"));
      look("조직도");
    },
  },

  "채팅으로 일을 맡기고 결재하기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      look("Orbit 채팅");
      await say(lab, "이동평균 요약 노트를 md 파일로 만들어 줘");
      look("보낸 직후");
      await lab.wait(2 * MINUTE);
      look("일을 마친 뒤");
      await clickOffice(lab, 850, 140);
      look("결재함");
      await lab.click(lab.all("#capList .cap-row")[0]);
      look("캡슐");
      await lab.click("#sdApprove");
      look("승인한 뒤");
      await lab.click("#sdSave");
      await lab.wait(3000);
      look("내려받은 뒤");
    },
  },

  "반려하고 다시 시키기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await clickOffice(lab, 850, 140);
      await lab.click(button(lab, "#capList", "표본 정리"));
      await lab.click("#sdReject");
      await lab.click("#rvRedo");
      look("이유 없이 다시 시키기");
      await lab.type("#rvText", "예시를 더 넣어 주세요");
      await lab.click("#rvRedo");
      look("다시 시킨 직후");
      await lab.wait(2 * MINUTE);
      look("다시 만든 뒤");
    },
  },

  "Command Deck으로 여러 Crew에게 지시하기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.click("#toCmd");
      await lab.submit("#cmdForm");
      look("빈 지시");
      const rows = lab.all("#cmdRows textarea");
      await lab.type(rows[0], "이동평균 정리");
      await lab.type(rows[1], "가설검정 정리");
      await lab.type("#cmdNova", "둘을 모아 짧게 보고해 줘");
      await lab.click(button(lab, "#cmdOut", "요약 노트"));
      look("적은 뒤");
      await lab.submit("#cmdForm");
      look("지시한 직후");
      await lab.wait(6 * MINUTE);
      look("모두 마친 뒤");
    },
  },

  "퀴즈 하루": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.wait(2 * MINUTE);
      await clickOffice(lab, 680, 232);
      look("오늘의 퀴즈가 나온 뒤");
      for (const round of [1, 2]) {
        await lab.click(lab.all("#rvList .rv-round.open")[0]);
        look(`${round}회차`);
        for (const [i, blank] of lab.all("#rvList .qz-blank").entries()) await lab.type(blank, i < 6 ? `정답${i}` : "모름");
        for (const group of lab.all("#rvList .qz-opts")) await lab.click(group.querySelectorAll("input")[1]);
        await lab.click(button(lab, "#rvBar", "제출"));
        look(`${round}회차 제출`);
        await lab.wait(MINUTE);
        look(`${round}회차 채점`);
        await lab.wait(MINUTE);
        await lab.click(button(lab, "#rvList", "목록"));
        look(`${round}회차 뒤 목록`);
      }
      await lab.wait(3 * MINUTE);
      look("한참 뒤");
    },
  },

  "공지와 업무일지 올리기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.click("#openNotice");
      await lab.submit("#nbForm");
      look("제목 없는 공지");
      await lab.type("#nbTitle", "오늘 야근");
      await lab.type("#nbText", "24시까지 야근합니다");
      await lab.submit("#nbForm");
      look("야근 공지");
      await lab.wait(3 * MINUTE);
      look("Crew가 읽은 뒤");
      await lab.click("#nbTabLog");
      await lab.type("#wl-predict", "교안 점검");
      await lab.type("#wlDate", "2026-12-28", "change");
      look("업무일지 쓰는 중");
      await lab.submit("#wlForm");
      look("업무일지 저장");
      await lab.wait(5 * MINUTE);
      look("전달한 뒤");
    },
  },

  "대회와 논문": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.click("#openCal");
      await lab.click(lab.all("#calList .ev-join")[0]);
      await lab.wait(MINUTE);
      look("참여하기를 누른 뒤");
      await clickOffice(lab, 250, 40);
      look("Astra C에 들어온 대회");
      await clickOffice(lab, 110, 40);
      await lab.type("#paperAddTitle", "직접 넣은 논문");
      await lab.submit("#paperAdd");
      await lab.click(lab.all("#paperList .pl-more").at(-1));
      await lab.click(lab.all("#paperList .pl-item").at(-1).querySelectorAll(".pl-step")[1]);
      look("분석 쓰는 칸");
      const fields = lab.all("#paperList .pl-an-form textarea");
      await lab.type(fields[0], "연구 질문을 적었다");
      lab.fire(fields[0], "blur");
      lab.fire(fields[0], "focusout");
      await lab.submit("#paperList .pl-an-form");
      await lab.wait(MINUTE);
      look("Scout가 검토한 뒤");
      await lab.click(button(lab, "#paperList .pl-an-acts", "승인"));
      look("승인한 뒤");
    },
  },

  "크요롱과 메일": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await clickOffice(lab, 120, 120);
      await lab.wait(8000);
      look("Meeting Station");
      await lab.click("#museAskTest");
      await lab.wait(10_000);
      look("테스트 메일을 보낸 뒤");
      await openTalk(lab, "Nova");
      await lab.click("#kyoBtn");
      look("크요롱 요청 모드");
      await say(lab, "봄 느낌 그림 하나 부탁해");
      await lab.wait(MINUTE);
      look("부탁한 뒤");
      await lab.wait(11 * MINUTE);
      await clickOffice(lab, 120, 120);
      await lab.wait(8000);
      look("답장이 온 뒤");
    },
  },

  "퇴근한 뒤 예약": {
    opts: { ...claude, seed: usedCenter(), now: "2026-12-28T21:00:00+09:00" },
    run: async (lab, look) => {
      await openTalk(lab, "Nova");
      await say(lab, "내일 할 일 정리해 줘");
      look("예약한 뒤");
      await lab.click("#toCmd");
      look("예약이 보이는 Command Deck");
      await lab.click("#shiftBtn");
      await lab.wait(2 * MINUTE);
      look("지금 출근을 누른 뒤");
    },
  },
};

/** 크요롱의 답장이 한 통 와 있는 가짜 Gmail. 실제 메일함과는 관계가 없다. */
function fakeGmail(tool) {
  const mail = { id: "mail1", subject: "[Muse] 작업 결과: 봄 그림", sender: "friend@example.test", date: "2026-12-28T10:35:00+09:00", labelIds: ["INBOX", "UNREAD"], snippet: "그림을 완성했어" };
  const answers = {
    search_threads: { threads: [{ id: "thread1", messages: [mail] }] },
    get_message: { ...mail, plaintextBody: "그림을 완성했어. 확인해 줘!" },
    get_thread: { messages: [{ ...mail, plaintextBody: "그림을 완성했어. 확인해 줘!" }] },
    list_labels: { labels: [{ id: "L1", name: "Muse" }] },
    create_label: { id: "L1" },
    send_message: { id: "sent1", threadId: "sent1" },
  };
  return answers[tool] || {};
}
