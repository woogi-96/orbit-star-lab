// 퀴즈, 성적, 대회, 논문
import { MINUTE, attach, button, clickOffice, openTalk, say, tap } from "../support/actions.js";
import { answerDifferently, answerLikeClaude } from "../support/fake-claude.js";
import { fakeGmail, gmailWithGrades } from "../support/fake-gmail.js";
import { usedCenter } from "../support/sample-data.js";
import { BASE } from "../support/lab.js";

const claude = { answer: answerLikeClaude };
/** 지금 열려 있는 퀴즈의 빈칸과 보기를 모두 채운다. */
const fillQuiz = async (lab) => {
  for (const [i, blank] of lab.all("#rvList .qz-blank").entries()) await lab.type(blank, i < 6 ? `정답${i}` : "모름");
  for (const group of lab.all("#rvList .qz-opts")) await lab.click(group.querySelectorAll("input")[1]);
};

export const study = {
  "퀴즈 하루": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.wait(2 * MINUTE);
      await clickOffice(lab, 680, 232);
      await tap(lab, "#rvFilters", "Orbit");
      look("오늘의 퀴즈가 나온 뒤");
      for (const round of ["복습", "일요일 복습", "1회차", "2회차"]) {
        await lab.click(lab.all("#rvList .rv-round.open")[0]);
        look(`${round}`);
        await fillQuiz(lab);
        await lab.click(button(lab, "#rvBar", "제출"));
        look(`${round} 제출`);
        await lab.wait(MINUTE);
        look(`${round} 채점`);
        await lab.wait(MINUTE);
        await lab.click(button(lab, "#rvList", "목록"));
        look(`${round} 뒤 목록`);
      }
      await lab.wait(3 * MINUTE);
      look("한참 뒤");
      await lab.click(lab.all("#rvList .rv-round.open")[0]);
      look("3회차 정리");
      for (const area of lab.all("#rvList textarea")) await lab.type(area, "제가 이해한 대로 적었어요");
      await lab.wait(1000);
      await tap(lab, "#rvBar", "제출");
      look("정리를 낸 뒤");
      await lab.wait(MINUTE);
      await tap(lab, "#rvBar", "승인");
      look("승인한 뒤");
      await lab.wait(2 * MINUTE);
      look("하루를 마친 뒤");
    },
  },

  "하루 한 주차 연습과 일요일 코드 퀴즈": {
    opts: {
      now: "2027-01-03T10:30:00+09:00",
      answer: answerDifferently([
        /코드 퀴즈 10문제/,
        {
          questions: Array.from({ length: 10 }, (_, i) =>
            i < 5
              ? { kind: "blank", fn: `f${i}`, code: "import pandas as pd", q: `${i}번 df.____()`, answer: `f${i}`, point: "" }
              : { kind: "write", fn: `f${i}`, code: "", q: `${i}번 코드 쓰기`, answer: `df.f${i}()`, point: "" },
          ),
        },
      ]),
      seed: {
        ...usedCenter(),
        [`${BASE}/practice/plan`]: {
          data: "가짜.csv",
          about: "지어낸 기록",
          cols: [{ name: "가격원", note: "숫자" }],
          weeks: [1, 2].map((n) => ({
            lib: `lab-x${n}`,
            label: `연습용 ${n}주차`,
            title: `가짜 주제 ${n}`,
            goal: "표를 읽어요.",
            tasks: [{ do: "표 열기", use: "read_csv" }],
            answers: ["3"],
          })),
        },
        [`${BASE}/practice/lab-x1`]: { lib: "lab-x1", status: "done", givenOn: "2027-01-01", doneOn: "2027-01-01" },
        [`${BASE}/practice/lab-x2`]: { lib: "lab-x2", status: "open", givenOn: "2027-01-02" },
      },
    },
    run: async (lab, look) => {
      await lab.wait(2 * MINUTE);
      await openTalk(lab, "Pyro");
      look("연습 카드");
      await lab.click("#practiceBook");
      await lab.wait(1000);
      await clickOffice(lab, 680, 232);
      await tap(lab, "#rvFilters", "Pyro");
      look("일요일");
      await lab.click(lab.all("#rvList .rv-round.open")[0]);
      for (const blank of lab.all("#rvList .qz-blank")) await lab.type(blank, "f1");
      await lab.click(button(lab, "#rvBar", "제출"));
      await lab.wait(MINUTE);
      look("채점한 뒤");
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

  "읽은 논문을 Scout도 읽고 분석을 대조하기": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await clickOffice(lab, 110, 40);
      await lab.click(lab.all("#paperList .pl-more")[0]);
      await lab.click(lab.all("#paperList .pl-item")[0].querySelector(".pl-step"));
      await lab.wait(100);
      look("읽기를 누른 뒤");
      await lab.click(lab.all("#paperList .pl-item")[0].querySelector(".pl-step"));
      await lab.wait(MINUTE);
      look("원문을 부탁한 뒤");
      await attach(lab, "#paperList .pl-study input[type=file]", [
        "원문.txt",
        "표본에 관한 연구. 표본 100명을 조사했다. ".repeat(20),
      ]);
      await lab.wait(MINUTE);
      look("원문을 넣은 뒤");
      const fields = lab.all("#paperList .pl-an-form textarea");
      await lab.type(fields[1], "표본 200명");
      await lab.submit("#paperList .pl-an-form");
      await lab.wait(MINUTE);
      look("원문과 대조한 뒤");
    },
  },

  "Quanty 퀴즈를 풀고 채점받기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await lab.wait(3 * MINUTE);
      await clickOffice(lab, 680, 232);
      for (const name of ["Quanty"]) {
        const chip = lab.all("#rvFilters button, #rvFilters [role=tab]").find((b) => b.textContent.includes(name));
        if (chip) await lab.click(chip);
        look(`${name} 퀴즈 목록`);
        const open = lab.all("#rvList .rv-round.open")[0];
        if (!open) continue;
        await lab.click(open);
        await fillQuiz(lab);
        look(`${name} 1회차`);
        await tap(lab, "#rvBar", "제출");
        await lab.wait(2 * MINUTE);
        look(`${name} 1회차 채점`);
        await tap(lab, "#rvList", "목록");
      }
    },
  },

  "성적 분석 메일": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail, now: "2026-12-27T14:00:00+09:00" },
    run: async (lab, look) => {
      await lab.wait(4 * MINUTE);
      await clickOffice(lab, 680, 232);
      await lab.click("#rvToMC");
      look("Mission Control");
      const again = lab.all("#mcList button").filter((b) => /다시|요청|분석/.test(b.textContent))[0];
      if (again) await lab.click(again);
      await lab.wait(MINUTE);
      look("분석을 다시 부탁한 뒤");
    },
  },

  "성적 분석 결과 받기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      gmail: gmailWithGrades("2026-12-26"),
      now: "2026-12-27T14:00:00+09:00",
    },
    run: async (lab, look) => {
      await lab.wait(5 * MINUTE);
      await clickOffice(lab, 680, 232);
      await lab.click("#rvToMC");
      look("Mission Control");
      for (const day of lab.all("#mcList .gd-day, #mcList .gd-nav button").slice(0, 2)) await lab.click(day);
      for (const bar of lab.all("#mcList .rp-bar").slice(0, 2)) await lab.click(bar);
      for (const box of lab.all("#mcList .gd-redo input").slice(0, 1)) await lab.click(box);
      look("펼치고 체크한 뒤");
    },
  },

  "Scout에게 논문과 자료 찾기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      answer: answerDifferently(
        [
          /"papers":\[\{"title":"논문 제목"/,
          {
            reply: "두 편을 찾았어요.",
            papers: [
              {
                title: "새 논문",
                authors: "김표본",
                year: "2025",
                venue: "학회",
                site: "KCI",
                url: "https://paper.example/new",
                summary: "요약",
                why: "맞는 까닭",
              },
              {
                title: "주소 없는 논문",
                authors: "이표본",
                year: "2024",
                venue: "학위논문",
                site: "RISS",
                url: "",
                summary: "요약",
                why: "까닭",
              },
            ],
            note: "더 찾을 말: 표본",
          },
        ],
        [
          /"files":\[\{"title":"파일 제목"/,
          {
            reply: "자료를 모았어요.",
            files: [{ title: "표본 자료", file_type: "csv", content: "이름,값\n가,1", source: "표본 기관 · 2026" }],
            links: [{ title: "원본", url: "https://data.example/" }],
          },
        ],
      ),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Scout");
      await say(lab, "표본 추정에 관한 논문 두 편 찾아 줘");
      await lab.wait(2 * MINUTE);
      look("논문을 찾은 뒤");
      await say(lab, "표본 데이터를 csv로 찾아 줘");
      await lab.wait(2 * MINUTE);
      look("자료를 찾은 뒤");
      await clickOffice(lab, 110, 40);
      look("Lunaria");
      await lab.click(lab.all("#paperList .pl-more").at(-1));
      await tap(lab, "#paperList", "삭제", 2);
      look("기록을 지운 뒤");
    },
  },

  "Astra C에서 제출하고 결과 적기": {
    opts: { ...claude, seed: usedCenter() },
    run: async (lab, look) => {
      await clickOffice(lab, 250, 40);
      for (const box of lab.all("#myCalList details")) box.open = true;
      await lab.wait(500);
      look("펼친 목록");
      await tap(lab, "#myCalList", "수상했어요");
      look("결과를 적은 뒤");
      await tap(lab, "#myCalList", "참가 완료 ✓");
      look("참가를 마쳤다고 한 뒤");
      await tap(lab, "#myCalList", "참가 완료 취소", 2);
      look("참가 완료를 취소한 뒤");
      await tap(lab, "#myCalList", "참여 취소", 2);
      look("참여를 취소한 뒤");
    },
  },
};
