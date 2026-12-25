// 공지, 업무일지, 크요롱 메일, 출근과 퇴근
import { MINUTE, clickOffice, openTalk, say, tap } from "../support/actions.js";
import { answerDifferently, answerLikeClaude, claudeError } from "../support/fake-claude.js";
import { fakeGmail } from "../support/fake-gmail.js";
import { usedCenter } from "../support/sample-data.js";

const claude = { answer: answerLikeClaude };

export const office = {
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

  "출근과 퇴근 메일": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail, now: "2026-12-28T17:45:00+09:00" },
    run: async (lab, look) => {
      await lab.wait(6 * MINUTE);
      look("퇴근 전 메일을 확인한 뒤");
      await lab.wait(12 * MINUTE);
      await openTalk(lab, "Nova");
      look("퇴근한 뒤");
    },
  },

  "내일 쉬는 날": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await lab.click("#openNotice");
      await lab.type("#nbTitle", "내일 휴무");
      await lab.type("#nbText", "12월 29일은 센터가 쉽니다. 퀴즈도 쉬어요.");
      await lab.submit("#nbForm");
      await lab.wait(4 * MINUTE);
      look("휴무 공지를 읽은 뒤");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
    },
  },

  "크요롱에게 오류를 묻고 답 받기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      gmail: answerAboutError,
      answer: answerDifferently(
        [
          /"capsule": \{"title"/,
          [
            claudeError("invalid_json", "답을 읽지 못했어요"),
            claudeError("invalid_json", "답을 읽지 못했어요"),
            answerLikeClaude,
          ],
        ],
        [/"act":"redo\|wait\|user"/, { act: "redo", how: "나눠서 다시 써 봐", after_min: 0, say: "" }],
      ),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Pyro");
      await say(lab, "가설검정 실습 요약 노트 만들어 줘");
      await lab.wait(3 * MINUTE);
      look("Pyro 채팅");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
      await lab.wait(8 * MINUTE);
      look("답을 받은 뒤");
    },
  },

  "크요롱에게 결과물 확인받기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      gmail: fakeGmail,
      answer: answerDifferently([
        /"can_fix"/,
        { ok: true, reason: "좋아요", fix: "", kyo_check: "표에 적은 수치가 최신인지 확인해 주세요", can_fix: true },
      ]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 요약 노트 만들어 줘");
      await lab.wait(3 * MINUTE);
      look("확인을 맡긴 뒤");
      await clickOffice(lab, 120, 120);
      await lab.wait(9 * MINUTE);
      look("Meeting Station");
      await tap(lab, "#museList", "이 주소 허용");
      look("새 주소를 허용한 뒤");
      await lab.click("#museCheck");
      await lab.wait(5000);
      await lab.click("#museCallBtn");
      look("메일을 다시 확인한 뒤");
    },
  },
};

/** 물어본 메일에 방법을 알려 주는 크요롱 */
function answerAboutError(tool, args) {
  const reply = {
    id: "mail9",
    subject: "Re: [Nova] Pyro 오류 해결",
    sender: "friend@example.test",
    date: "2026-12-28T10:36:00+09:00",
    labelIds: ["INBOX", "UNREAD"],
    snippet: "나눠서 해 봐",
  };
  if (tool === "search_threads") return { threads: [{ id: "thread9", messages: [reply] }] };
  if (tool === "get_message") return { ...reply, plaintextBody: "나눠서 다시 써 봐" };
  if (tool === "get_thread") return { messages: [{ ...reply, plaintextBody: "나눠서 다시 써 봐" }] };
  return fakeGmail(tool, args);
}
