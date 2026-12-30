// 화면을 열고 닫기
import { button, clickOffice, openTalk, say, tap, openRequests } from "../support/actions.js";
import { answerLikeClaude } from "../support/fake-claude.js";
import { usedCenter } from "../support/sample-data.js";

const claude = { answer: answerLikeClaude };

export const screens = {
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
      await lab.click(button(lab, "#calScope", "학사일정"));
      look("일정 · 학사일정만");
      await lab.click(button(lab, "#calScope", "공모전 일정"));
      look("일정 · 공모전만");
      await lab.click(button(lab, "#calScope", "통합 일정"));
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
      await openRequests(lab);
      await lab.wait(6000);
      look("Meeting Station · 요청함");
      await lab.click(button(lab, "#msTabs", "회의실"));
      look("Meeting Station · 회의실");
      await lab.click(button(lab, "#msTabs", "지난 회의"));
      look("Meeting Station · 지난 회의");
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

  "지난 기록 고치고 지우기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.click("#openNotice");
      await tap(lab, "#nbList", "고정 해제");
      look("공지 고정을 푼 뒤");
      await lab.wait(90_000);
      await tap(lab, "#nbList", "삭제", 2);
      look("공지를 지운 뒤");
      await lab.click("#nbTabLog");
      await tap(lab, "#wlList", "고치기");
      look("업무일지 고치기");
      await lab.type("#wlCommon", "더 꼼꼼히");
      await lab.submit("#wlForm");
      look("고친 업무일지");
      await tap(lab, "#wlList", "다시 쓰기");
      look("업무일지 다시 쓰기");
      await lab.click("#wlCancel");
      await tap(lab, "#wlList", "삭제", 2);
      look("업무일지를 지운 뒤");
    },
  },

  "서류함 정리하기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Finder");
      await lab.click(".th-docs");
      await lab.type("#dbAddName", "새 활동");
      await lab.type("#dbAddHost", "동아리");
      await lab.type("#dbAddWhen", "2026-09");
      await lab.submit("#dbAdd");
      look("활동을 더한 뒤");
      await tap(lab, "#dbActs", "목록에서 빼기", 2);
      look("활동을 빼려고 할 때");
      await lab.click("#dbMake");
      await lab.wait(3000);
      look("문서를 만든 뒤");
      for (const b of lab.all("#dbDocs button").slice(0, 3)) await lab.click(b);
      look("문서 버튼을 눌러 본 뒤");
    },
  },

  "연말 인사": {
    opts: { ...claude, seed: usedCenter(), now: "2026-12-31T23:59:40+09:00" },
    run: async (lab, look) => {
      look("한 해의 끝");
      await lab.wait(60_000);
      look("새해");
    },
  },

  "사무실을 키보드로 다니기": {
    opts: { ...claude, seed: usedCenter(), reduce: true },
    run: async (lab, look) => {
      const office = lab.$("office");
      for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "Enter"]) await lab.key(office, key);
      look("Enter로 연 채팅");
      await lab.key(null, "Escape");
      look("Escape로 닫은 뒤");
    },
  },
};
