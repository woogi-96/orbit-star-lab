// 공지, 업무일지, 크요롱 메일, 출근과 퇴근
import { MINUTE, attach, clickOffice, openTalk, say, tap, openRequests } from "../support/actions.js";
import { answerDifferently, answerLikeClaude, claudeError } from "../support/fake-claude.js";
import { BASE } from "../support/lab.js";
import { fakeBox } from "../support/fake-box.js";
import { gmailWithAnswered, gmailWithBoth, gmailWithClaude, gmailWithClaudeFiles, fakeGmail } from "../support/fake-gmail.js";
import { usedCenter } from "../support/sample-data.js";

const claude = { answer: answerLikeClaude };
const CREW_WORK = /"capsule": \{"title"/;
/** 노바가 올린 회의기록이 있는 센터 */
function withMinutes(notice) {
  const seed = usedCenter();
  const profile = Object.keys(seed).find((k) => k.endsWith("/profile"));
  seed[profile] = { ...seed[profile], board: [...(seed[profile].board || []), notice] };
  return seed;
}
/** 스스로 만들지 않고 크요롱에게 부탁했다고만 답하는 Crew */
const passOn = (name, task) => ({
  progress: "부탁함",
  capsule: null,
  reply: "크요롱에게 부탁했어요.",
  muse: [{ name, task, format: "파일" }],
});

/** 부탁을 받자마자 답하는 뮤즈 */
const museInBox = fakeBox({ muse: () => ({ result: "봄 그림을 다 그렸어." }) });

const duetBox = fakeBox({ gmail: fakeGmail });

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

  "회의에서 정한 일을 Crew가 확인하고 시작하기": {
    opts: {
      ...claude,
      seed: withMinutes({
        id: "mn1",
        t: "2026-12-28T01:20:00.000Z",
        title: "회의기록 · 복습 계획",
        text: "**정한 것**",
        pinned: false,
        from: "nova",
        acts: [{ icon: "ℹ️", name: "안내", detail: "노바가 회의 결과를 정리했어요" }],
        todo: [{ id: "w1", crew: "stats", task: "통계 3주차 요약 노트 만들기" }],
      }),
    },
    run: async (lab, look) => {
      await lab.click("#openNotice");
      await lab.click("#nbTabMinutes");
      look("회의기록");
      await lab.wait(6 * MINUTE);
      look("Crew가 확인하고 일을 마친 뒤");
      await lab.click("#nbTabLog");
      look("업무일지");
    },
  },

  "클로드 코드에게 부탁하기": {
    opts: {
      seed: usedCenter(),
      gmail: fakeGmail,
      answer: answerDifferently([
        /"mode": "reply\|announce\|work"/,
        {
          mode: "reply",
          reply: "크요롱에게 부탁했어요.",
          tasks: [],
          muse: [{ name: "통계 자료 찾기", crew: "stats", task: "인터넷에서 인구 통계 자료를 찾아 줘", format: "표" }],
          after: [],
        },
      ]),
    },
    run: async (lab, look) => {
      const requests = () => Object.entries(lab.db.dump()).filter(([path]) => path.startsWith(`${BASE}/ccreq/`));
      await openTalk(lab, "Nova");
      await say(lab, "클로드 코드 요청: 인구 통계 자료를 인터넷에서 찾아 줘");
      await lab.wait(MINUTE);
      look("Nova가 요청함에 넣은 뒤");
      const [path, asked] = requests()[0];
      await openRequests(lab);
      await lab.wait(8000);
      look("Meeting Station");
      await lab.click("#claudeCallBtn");
      look("여기서 부를 수 없을 때");
      lab.db.put(path, { ...asked, status: "doing", startedAt: "2026-12-28T01:40:00Z" });
      await lab.wait(5000);
      look("클로드 코드가 시작한 뒤");
      lab.db.put(path, {
        ...asked,
        status: "done",
        startedAt: "2026-12-28T01:40:00Z",
        doneAt: "2026-12-28T01:42:00Z",
        reply: "자료 두 개를 찾았어요.",
      });
      await lab.wait(3 * MINUTE);
      look("끝난 뒤");
      await openTalk(lab, "Nova");
      look("Nova의 보고");
    },
  },

  "클로드 듀엣에게 부탁하기": {
    opts: { ...claude, seed: usedCenter(), gmail: duetBox.reply },
    run: async (lab, look) => {
      const asked = () =>
        Object.values(Object.fromEntries(Object.entries(lab.db.dump()).filter(([p]) => p.startsWith(`${BASE}/ccreq/`))));
      await openTalk(lab, "Nova");
      await lab.click("#kyoBtn");
      await lab.click("#kyoMenu .claude");
      await say(lab, "인구 통계 자료를 인터넷에서 찾아 줘");
      await lab.wait(MINUTE);
      await openRequests(lab);
      look("듀엣에게 알리기 전");
      const id = [...duetBox.tasks.keys()].find((x) => x.startsWith("cc-"));
      if (!id || asked()[0]?.by !== "duet") throw new Error("듀엣의 부탁은 우체통 서버에 들어가야 한다");
      await lab.click("#duetCallBtn");
      look("듀엣에게 알린 뒤");
      duetBox.answer(id, { result: "자료 두 개를 찾았어요.", state: "done" });
      await lab.wait(3 * MINUTE);
      look("듀엣의 답이 온 뒤");
      if (asked()[0].status !== "done") throw new Error("듀엣의 답이 부탁에 적혀야 한다");
      await openTalk(lab, "Nova");
      look("Nova의 보고");
    },
  },

  "크요롱과 메일": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await openRequests(lab);
      await lab.wait(8000);
      look("Meeting Station");
      await lab.click("#museAskTest");
      await lab.wait(10_000);
      look("테스트 메일을 보낸 뒤");
      await openTalk(lab, "Nova");
      await lab.click("#kyoBtn");
      look("크요롱 고르기");
      await lab.click("#kyoMenu .muse");
      look("크요롱 요청 모드");
      await say(lab, "봄 느낌 그림 하나 부탁해");
      await lab.wait(MINUTE);
      look("부탁한 뒤");
      await lab.wait(11 * MINUTE);
      await openRequests(lab);
      await lab.wait(8000);
      look("답장이 온 뒤");
    },
  },

  "뮤즈가 요청함에 답을 넣었을 때": {
    opts: { ...claude, seed: usedCenter(), gmail: museInBox.reply },
    run: async (lab, look) => {
      await openTalk(lab, "Nova");
      await lab.click("#kyoBtn");
      await lab.click("#kyoMenu .muse");
      await say(lab, "봄 느낌 그림 하나 부탁해");
      await lab.wait(3 * MINUTE);
      if (lab.trace.mails.some((x) => /^send_(message|email)$/.test(x.tool) && !/출근/.test(x.args.subject)))
        throw new Error("부탁은 메일로 가지 않아야 한다");
      if (!lab.trace.mails.some((x) => x.tool === "confirm_result")) throw new Error("답을 받았으면 확인했다고 알려야 한다");
      look("Nova가 답을 읽은 뒤");
      await openRequests(lab);
      await lab.wait(8000);
      look("요청함");
    },
  },

  "퇴근한 크루의 모니터를 눌러 채팅 열기": {
    opts: { ...claude, seed: usedCenter(), now: "2026-12-28T21:00:00+09:00" },
    run: async (lab, look) => {
      for (const [name, x, y] of [
        ["Nova", 338, 105],
        ["첫째 줄 왼쪽 크루", 113, 250],
        ["둘째 줄 오른쪽 크루", 633, 432],
      ]) {
        await clickOffice(lab, x, y);
        look(`${name}의 모니터`);
      }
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

  "오늘만 일찍 퇴근시키기": {
    opts: { ...claude, seed: usedCenter(), gmail: gmailWithClaude, now: "2026-12-28T13:20:00+09:00" },
    run: async (lab, look) => {
      await lab.wait(2 * MINUTE);
      await openTalk(lab, "Nova");
      await say(lab, "오늘은 특별 퇴근으로 지금 전부 퇴근 지시하고 뮤즈랑 클로드에게도 전해");
      look("지시한 직후");
      await lab.wait(5 * MINUTE);
      look("모두 퇴근한 뒤");
      await lab.click("#shiftBtn");
      await lab.wait(2 * MINUTE);
      look("다시 출근시킨 뒤");
    },
  },

  "Nova가 읽고 일찍 퇴근시키기": {
    opts: {
      seed: usedCenter(),
      gmail: fakeGmail,
      now: "2026-12-28T13:20:00+09:00",
      answer: answerDifferently([
        /"mode": "reply\|announce\|work"/,
        { mode: "announce", reply: "네, 알겠습니다.", notice: "오늘은 지금 퇴근합니다.", to: [], leave_now: true, tasks: [] },
      ]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Nova");
      await say(lab, "오늘 다들 고생했으니까 이만 들어가라고 해 줘");
      await lab.wait(5 * MINUTE);
      look("모두 퇴근한 뒤");
    },
  },

  "출근과 퇴근을 뮤즈와 클로드에게 각각 알리기": {
    opts: { ...claude, seed: usedCenter(), gmail: gmailWithClaude, now: "2026-12-28T18:40:00+09:00" },
    run: async (lab, look) => {
      await lab.wait(8 * MINUTE);
      await openTalk(lab, "Nova");
      look("출근을 알리고 클로드의 답장을 읽은 뒤");
      await lab.wait(25 * MINUTE);
      look("퇴근한 뒤");
    },
  },

  "클로드가 보낸 파일을 캡슐에서 승인하기": {
    opts: { ...claude, seed: usedCenter(), gmail: gmailWithClaudeFiles, now: "2026-12-28T17:40:00+09:00" },
    run: async (lab, look) => {
      await lab.wait(8 * MINUTE);
      await openTalk(lab, "Nova");
      look("클로드의 답장을 읽은 뒤");
      await clickOffice(lab, 850, 130);
      await lab.click(lab.all("button, [role=button]").find((b) => b.textContent.includes("강좌 정리")));
      look("올라온 캡슐");
    },
  },

  "마인드맵은 표로 대신하지 않고 부탁하기": {
    opts: {
      seed: usedCenter(),
      gmail: fakeGmail,
      answer: answerDifferently([
        /너는 그림을 그릴 수 없다/,
        {
          name: "통계 개념 마인드맵",
          work: "통계 개념을 마인드맵 한 장으로 그려 줘.",
          needs: ["가운데 주제는 통계", "큰 가지는 자료·분포·추정 세 개", "A4 가로 한 장(제안)"],
          format: "PDF 한 장 (A4 가로)",
          content: "- 통계\n  - 자료\n  - 분포\n  - 추정",
          say: "큰 가지 세 개로 정리했어요.",
        },
      ]),
    },
    run: async (lab, look) => {
      const count = (kind) => Object.keys(lab.db.dump()).filter((path) => path.startsWith(`${BASE}/${kind}/`)).length;
      const [capsules, asked] = [count("scrolls"), count("museReq")];
      await openTalk(lab, "Quanty");
      await say(lab, "마인드맵으로 개념 pdf한장으로 가로버전으로 만들어줘");
      await lab.wait(3 * MINUTE);
      look("뮤즈에게 부탁한 뒤");
      if (count("museReq") !== asked + 1) throw new Error("크요롱에게 한 번 부탁해야 한다");
      await say(lab, "클로드한테 부탁해서 마인드맵으로 그려줘");
      for (let i = 0; i < 10 && !count("ccreq"); i++) await lab.wait(MINUTE); // Nova가 자리에 돌아온 뒤에 보낸다
      await lab.wait(MINUTE);
      look("클로드에게 부탁한 뒤");
      if (count("ccreq") !== 1) throw new Error("클로드 요청함에 한 건이 들어가야 한다");
      if (count("scrolls") !== capsules) throw new Error("표로 만든 캡슐을 올리면 안 된다");
    },
  },

  "그림 파일을 붙여 클로드에게 부탁하기": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await openTalk(lab, "Nova");
      await attach(lab, "#chatFile", ["필기.png", "그림"]);
      look("그림 파일을 붙인 뒤");
      await lab.click("#kyoBtn");
      await lab.click("#kyoMenu .claude");
      await say(lab, "이 필기를 글로 옮겨 줘");
      await lab.wait(MINUTE);
      look("부탁한 뒤");
    },
  },

  "Command Deck에서 크요롱을 골라 부탁하기": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await lab.click("#toCmd");
      await lab.click(".deck-kyo.claude");
      await lab.submit("#cmdForm");
      look("부탁할 일을 적지 않았을 때");
      await lab.type("#cmdNova", "새해 카드 그림을 그려 줘");
      await lab.submit("#cmdForm");
      await lab.wait(MINUTE);
      look("주황 크요롱에게 바로 부탁한 뒤");
      await lab.type(lab.all("#cmdRows textarea")[0], "이동평균 정리");
      await lab.click(".deck-kyo.muse");
      await lab.type("#cmdNova", "맞는지 봐 줘");
      await lab.submit("#cmdForm");
      look("Crew에게 시키고 초록 크요롱을 고른 뒤");
      await lab.wait(6 * MINUTE);
      look("결재가 끝난 뒤");
    },
  },

  "주황 크요롱을 골라 클로드에게 부탁하기": {
    opts: { ...claude, seed: usedCenter(), gmail: fakeGmail },
    run: async (lab, look) => {
      await openTalk(lab, "Nova");
      await lab.click("#kyoBtn");
      await lab.click("#kyoMenu .claude");
      look("주황 크요롱을 고른 뒤");
      await say(lab, "다운로드 폴더 정리 부탁해");
      await lab.wait(MINUTE);
      look("부탁한 뒤");
      const asked = Object.entries(lab.db.dump()).filter(([path]) => path.startsWith(`${BASE}/ccreq/`));
      if (asked.length !== 1) throw new Error("클로드 요청함에 한 건이 들어가야 한다");
    },
  },

  "클로드의 답을 읽고 부탁 메일 치우기": {
    opts: { ...claude, seed: usedCenter(), gmail: gmailWithAnswered },
    run: async (lab, look) => {
      const moved = () => lab.trace.mails.filter((x) => x.tool === "update_message_labels").map((x) => x.args.messageId);
      for (let i = 0; i < 48 && !moved().includes("claude1"); i++) await lab.wait(15_000);
      await lab.wait(15_000);
      if (!moved().includes("asked1")) throw new Error(`답을 읽자마자 부탁 메일도 치워야 한다: ${moved()}`);
      await openTalk(lab, "Nova");
      look("답을 읽은 뒤");
    },
  },

  "뮤즈와 클로드의 메일이 같이 왔을 때": {
    opts: { ...claude, seed: usedCenter(), gmail: gmailWithBoth },
    run: async (lab, look) => {
      await lab.wait(12 * MINUTE);
      const read = lab.trace.mails.filter((x) => x.tool === "get_message").map((x) => x.args.messageId);
      if (read.indexOf("muse1") < 0 || read.indexOf("claude1") < read.indexOf("muse1"))
        throw new Error(`뮤즈의 메일을 먼저 읽어야 한다: ${read}`);
      await openTalk(lab, "Nova");
      look("뮤즈, 클로드 순서로 읽은 뒤");
      await openRequests(lab);
      await lab.wait(8000);
      look("Meeting Station");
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
        CREW_WORK,
        (p) => ({
          ...answerLikeClaude(p),
          muse: [{ name: "노트 확인", task: "표에 적은 수치를 확인해 주세요", format: "확인 결과" }],
        }),
      ]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 요약 노트를 md 파일로 만들고 크요롱에게 확인받아 줘");
      await lab.wait(3 * MINUTE);
      look("확인을 맡긴 뒤");
      await openRequests(lab);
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

  "크루가 할 수 있는 일을 크요롱에게 미룰 때": {
    opts: {
      ...claude,
      seed: usedCenter(),
      gmail: fakeGmail,
      answer: answerDifferently([CREW_WORK, [passOn("노트 정리", "가설검정 내용을 표로 정리해 주세요"), answerLikeClaude]]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 요약 노트를 md 파일로 만들어 줘");
      await lab.wait(4 * MINUTE);
      look("Quanty 채팅");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
    },
  },

  "센터가 못 하는 일을 크요롱에게 부탁하기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      gmail: fakeGmail,
      answer: answerDifferently([CREW_WORK, passOn("표지 이미지", "노트 표지 이미지를 그려 주세요")]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 노트 표지를 파일로 만들어 줘");
      await lab.wait(4 * MINUTE);
      look("Quanty 채팅");
      await openTalk(lab, "Nova");
      look("Nova 채팅");
    },
  },

  "두 번 반려된 결과물을 크요롱에게 보내기": {
    opts: {
      ...claude,
      seed: usedCenter(),
      gmail: fakeGmail,
      answer: answerDifferently([/"can_fix"/, { ok: false, reason: "예시가 없어요", fix: "예시를 넣어 주세요", can_fix: true }]),
    },
    run: async (lab, look) => {
      await openTalk(lab, "Quanty");
      await say(lab, "가설검정 요약 노트를 md 파일로 만들어 줘");
      await lab.wait(9 * MINUTE);
      await openTalk(lab, "Nova");
      look("Nova 채팅");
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
