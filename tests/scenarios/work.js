// Crew에게 일을 맡기고 결재하기
import { MINUTE, attach, button, clickOffice, openTalk, say, tap } from "../support/actions.js";
import { answerDifferently, answerLikeClaude, claudeError } from "../support/fake-claude.js";
import { usedCenter } from "../support/sample-data.js";

const claude = { answer: answerLikeClaude };

const REVIEW = /"can_fix"/;
const REJECTED = { ok: false, reason: "예시가 없어요", fix: "예시를 넣어 주세요", can_fix: true };

const codeCell = (...source) => ({ cell_type: "code", execution_count: 1, metadata: {}, outputs: [], source });
const practiceNotebook = {
  cells: [codeCell("import numpy as np"), codeCell("score = np.random.normal(70, 10, 30)"), codeCell("score.mean()")],
  metadata: {},
  nbformat: 4,
  nbformat_minor: 0,
};

export const work = {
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

  "교안과 파일을 함께 보내기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      await attach(
        lab,
        "#chatFile",
        ["점수.csv", "이름,점수\n가,10"],
        ["메모.md", "# 메모\n내용"],
        ["실습.ipynb", '{"cells":[{"cell_type":"code","source":["1+1"]}]}'],
        ["표.xlsx", "x"],
        ["글.docx", "x"],
      );
      look("파일을 붙인 뒤");
      await lab.click(lab.all("#attList button")[1]);
      look("하나를 뺀 뒤");
      await clickOffice(lab, 180, 40);
      await lab.click(lab.all("#lecList input[type=checkbox]")[0]);
      await lab.type("#lecTo", "predict", "change");
      await lab.click("#lecSendBtn");
      look("교안을 고른 뒤");
      await say(lab, "붙인 교안으로 요약 노트를 docx 파일로 만들어 줘");
      await lab.wait(2 * MINUTE);
      look("일을 마친 뒤");
    },
  },

  "시험지 만들기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      await say(lab, "1주차 교안으로 예상 문제 5개 만들어 줘");
      await lab.wait(3 * MINUTE);
      look("시험지가 나온 뒤");
      await clickOffice(lab, 850, 140);
      await lab.click(lab.all("#capList .cap-row")[0]);
      look("시험지 캡슐");
      await lab.click("#sdApprove");
      await lab.click("#sdSave");
      await lab.wait(3000);
      look("받은 뒤");
    },
  },

  "캡슐을 여러 형식으로 받기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await clickOffice(lab, 850, 140);
      await tap(lab, "#counts", "승인 내역");
      await tap(lab, "#capList", "가설검정 정리");
      await lab.click("#sdCopy");
      for (const format of ["docx", "xlsx", "pptx", "pdf", "md"]) {
        await lab.type("#sdFmt", format, "change");
        await lab.click("#sdSave");
        await lab.wait(2000);
      }
      look("다섯 가지로 받은 뒤");
      await tap(lab, "#scrollDrawer", "삭제", 2);
      look("캡슐을 지운 뒤");
      await tap(lab, "#counts", "승인 내역");
      await tap(lab, "#capList", "실습 코드");
      look("파이썬 파일 캡슐");
    },
  },

  "반려하고 지우기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await clickOffice(lab, 850, 140);
      await tap(lab, "#capList", "주간 계획");
      await lab.click("#sdReject");
      await lab.click("#rvCancel");
      await lab.click("#sdReject");
      await lab.type("#rvText", "필요 없어요");
      await lab.click("#rvOnly");
      look("반려하고 지운 뒤");
      await lab.click("#capClear");
      look("비우기를 한 번 누른 뒤");
      await lab.click("#capClear");
      await lab.wait(2000);
      look("비운 뒤");
    },
  },

  "Nova가 반려하고 고친 뒤 통과": {
    opts: { ...claude, seed: usedCenter(), answer: answerDifferently([REVIEW, [REJECTED, { ok: true, reason: "이제 좋아요" }]]) },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 요약 노트 만들어 줘");
      await lab.wait(3 * MINUTE);
      look("고쳐서 낸 뒤");
    },
  },

  "Nova가 두 번 반려": {
    opts: { ...claude, seed: usedCenter(), answer: answerDifferently([REVIEW, REJECTED]) },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 요약 노트 만들어 줘");
      await lab.wait(4 * MINUTE);
      look("Quanty 채팅");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
    },
  },

  "연습한 Colab 노트북을 Pyro에게 확인받기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Pyro");
      await attach(lab, "#chatFile", ["점수 연습.ipynb", JSON.stringify(practiceNotebook)]);
      await say(lab, "방금 연습한 거야. 확인하고 부족한 곳 수정해 줘");
      await lab.wait(3 * MINUTE);
      look("확인을 마친 뒤");
      await clickOffice(lab, 850, 140);
      await lab.click(lab.all("#capList .cap-row")[0]);
      look("캡슐을 연 뒤");
      await lab.click("#sdApprove");
      await lab.click("#sdSave");
      await lab.wait(3000);
      look("내려받은 뒤");
    },
  },

  "작업 중 오류": {
    opts: {
      ...claude,
      seed: usedCenter(),
      answer: answerDifferently(
        [/결과물은 반드시 캡슐 하나로|"capsule": \{"title"/, claudeError("invalid_json", "답을 읽지 못했어요")],
        [/"cause":"원인 한 문장/, { cause: "형식이 어긋났어요", how: "짧게 다시 써요" }],
      ),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Pyro");
      await say(lab, "가설검정 실습 요약 노트 만들어 줘");
      await lab.wait(3 * MINUTE);
      look("Pyro 채팅");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
    },
  },

  "사용량 한도에 걸렸을 때": {
    opts: { ...claude, seed: usedCenter(), answer: () => claudeError("rate_limited") },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      await say(lab, "요약 노트 만들어 줘");
      await lab.wait(2 * MINUTE);
      look("쉬었다 다시 해 보는 중");
      await lab.wait(6 * MINUTE);
      look("세 번 다시 해 본 뒤");
    },
  },

  "일하는 중에 멈추기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      await say(lab, "요약 노트 만들어 줘");
      await lab.wait(1000);
      await say(lab, "그다음에 표도 만들어 줘");
      look("다음 일을 줄 세운 뒤");
      await lab.click("#sendBtn");
      look("멈춘 뒤");
      await lab.wait(2 * MINUTE);
      look("줄 선 일이 끝난 뒤");
    },
  },

  "끊긴 일 이어서 하기": {
    opts: {
      ...claude,
      seed: { ...usedCenter(), ...unfinishedMission() },
    },
    run: async (lab, look) => {
      await lab.wait(3 * MINUTE);
      await openTalk(lab, "Quanty");
      look("Quanty 채팅");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
    },
  },

  "Crew끼리 부탁하기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      answer: answerDifferently([
        /ask: \[\{"to": "Crew id"/,
        [
          { progress: "답함", reply: "Pyro에게 부탁할게요.", muse: [], ask: [{ to: "python", task: "예시 코드 써 줘" }] },
          { progress: "답함", reply: "해 드릴게요.", muse: [], ask: [] },
        ],
      ]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      await say(lab, "이동평균이 뭐야?");
      await lab.wait(3 * MINUTE);
      look("Orbit 채팅");
      await openTalk(lab, "Pyro");
      look("Pyro 채팅");
    },
  },

  "승인하면서 배우기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await openTalk(lab, "Nova");
      await say(lab, "내 승인 반려 기록으로 결재 기준을 학습해 줘");
      await lab.wait(MINUTE);
      await say(lab, "내 스타일을 학습해 줘");
      await lab.wait(MINUTE);
      look("배운 뒤");
    },
  },

  "예약한 일 취소하기": {
    opts: { ...claude, seed: usedCenter(), now: "2026-12-28T21:00:00+09:00" },
    run: async (lab, look) => {
      await openTalk(lab, "Orbit");
      await say(lab, "내일 표 만들어 줘");
      await lab.click("#toCmd");
      await tap(lab, "#orders", "예약 취소");
      look("취소를 한 번 누른 뒤");
      await tap(lab, "#orders", "한 번 더");
      look("취소한 뒤");
    },
  },
};

/** 페이지가 닫혀 하다 만 일 */
function unfinishedMission() {
  const at = "2026-12-28T01:00:00.000Z";
  const task = { agent: "stats", task: "가설검정 정리", status: "running", steps: [] };
  return {
    "data/users/tester/arcana/missions/cut1": {
      goal: "가설검정 정리해 줘",
      chat: "stats",
      status: "running",
      createdAt: at,
      updatedAt: at,
      tasks: [task],
      log: [],
    },
  };
}
