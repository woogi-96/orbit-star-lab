import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/core/store.js";
import { notebookText } from "../../src/features/files/service/notebook.js";
import { checkNotebook, notebookAsk } from "../../src/features/missions/service/notebook-check.js";
import { partsOf } from "../../src/features/missions/service/parts.js";
import { practiceCheckPrompt } from "../../src/features/practice/prompts.js";
import { approveCapsule } from "../../src/features/capsules/service/approval.js";
import { codeQuizTick, weekQuizTick } from "../../src/features/practice/service/code-quiz.js";
import {
  downloadData,
  downloadStarter,
  openWeek,
  practiceOf,
  practiceTick,
} from "../../src/features/practice/service/practice.js";
import { starterNotebook } from "../../src/features/practice/service/starter.js";
import { approveNote, gradeQuiz } from "../../src/features/quizzes/service/grade.js";
import { quizList, quizState } from "../../src/features/quizzes/service/quizzes.js";
import { keepOriginal } from "../../src/features/talk/service/talk.js";
import { runtime } from "../../src/platform/runtime.js";

// 모두 지어낸 데이터다.
const week = (n) => ({
  lib: `lab-${n}`,
  label: `연습용 ${n}주차`,
  title: `가짜 주제 ${n}`,
  goal: "목표",
  tasks: [1, 2, 3, 4].map((k) => ({ do: `${n}-${k}번 할 일`, use: `func${n}${k}()` })),
  answers: [`비밀 정답 ${n}`],
});
const plan = {
  id: "plan",
  data: "가짜.csv",
  about: "지어낸 기록",
  cols: ["과일이름", "무게그램", "가격원"].map((name) => ({ name, note: "예시" })),
  stats: ["무게그램: 평균 5"],
  weeks: [week(1), week(2)],
};
const at = (day, time = "11:00") => vi.setSystemTime(new Date(`2027-03-${day}T${time}:00`)); // 3월 1일은 월요일
const tick = (day, time) => {
  at(day, time);
  practiceTick();
};
const talks = (word) => [...store.talk.values()].filter((m) => m.text.includes(word));
const log = (n) => store.practice.get(`lab-${n}`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at("01");
  store.loaded = true;
  quizState.loaded = true;
  store.practice = new Map([["plan", plan]]);
  store.lib = new Map([1, 2].map((n) => [`lab-${n}`, { id: `lab-${n}`, agent: "python", source: "ipynb", text: `실습글 ${n}` }]));
});
afterEach(() => {
  vi.useRealTimers();
  store.practice = new Map();
  store.lib = new Map();
  store.quizzes.clear();
  store.scrolls.clear();
  store.talk.clear();
  store.loaded = false;
  store.db = null;
  quizState.failAt = {};
  runtime.sample = null;
  runtime.downloads = null;
});

/** 우기가 받은 연습 노트북에 코드를 채워 올린 것처럼 Pyro에게 맡긴다. */
async function handIn(n, answer, goal = "다 했어") {
  const book = starterNotebook(plan.weeks[n - 1], plan);
  const name = `연습용 ${n}주차 연습.ipynb`;
  keepOriginal(new File([JSON.stringify(book)], name));
  runtime.sample = { json: vi.fn().mockResolvedValue({ summary: "잘했어요", good: [], edits: [], next: [], ...answer }) };
  const task = { agent: "python", task: goal, steps: [] };
  const run = { m: { id: "m", goal, material: `[${name}]\n${notebookText(book)}`, createdAt: "", tasks: [task] }, ctl: {} };
  expect(notebookAsk(run, task, true)).toBe(true);
  await checkNotebook(run, task, true);
  return task;
}
const codes = (...states) => states.map((state, i) => ({ n: i + 1, state, note: "메모" }));
const ALL = codes("did", "did", "wrong", "missing");

describe("하루 한 주차씩 연습", () => {
  it("근무 시간에 첫 주차를 내고, 올리기 전에는 다음 주차로 넘어가지 않는다", () => {
    tick("01", "09:00");
    expect(openWeek()).toBeNull();
    tick("01");
    tick("01", "15:00");
    expect(talks("[오늘의 연습]")).toHaveLength(1);
    expect(talks("1-4번 할 일")).toHaveLength(1);
    expect(talks("비밀 정답")).toHaveLength(0);
    tick("02");
    tick("02", "15:00");
    expect(talks("아직 남아 있어서")).toHaveLength(1);
    expect(openWeek().label).toBe("연습용 1주차");
  });

  it("끝낸 날에는 더 내지 않고 다음 날 다음 주차를 낸다", async () => {
    tick("01");
    await handIn(1, { codes: ALL });
    expect(log(1)).toMatchObject({ status: "done", doneOn: "2027-03-01", weak: ["func13()", "func14()"] });
    tick("01", "16:00");
    expect(openWeek()).toBeNull();
    tick("02");
    expect(openWeek().label).toBe("연습용 2주차");
  });

  it("일요일과 퀴즈 쉬는 날에는 내지 않고, 계획이 없으면 조용하다", () => {
    tick("07");
    store.profile.noQuizDays = ["2027-03-08"];
    tick("08");
    delete store.profile.noQuizDays;
    store.practice.delete("plan");
    tick("09");
    expect(talks("[오늘의 연습]")).toHaveLength(0);
  });

  it("연습 노트북과 데이터를 내려받는다. 노트북에는 정답이 없다", async () => {
    const save = vi.fn().mockResolvedValue({});
    runtime.downloads = { save };
    store.db = {
      doc: () => ({ get: async () => ({ exists: true, id: "main", data: () => ({ name: "가짜.csv", text: "a\n1" }) }) }),
    };
    await downloadStarter(plan.weeks[0]);
    await downloadData();
    const [book, csv] = save.mock.calls.map(([f]) => f);
    expect(book.filename).toBe("연습용 1주차 연습.ipynb");
    expect(
      JSON.parse(book.data)
        .cells.map((c) => c.source)
        .join("\n"),
    ).toContain("## 4. 1-4번 할 일");
    expect(book.data).not.toContain("비밀 정답");
    expect(csv).toEqual({ filename: "가짜.csv", data: "\ufeffa\n1" });
  });
});

describe("올린 연습 확인", () => {
  const facts = [
    { what: "평균", mine: "3.1", right: "3.1", ok: true },
    { what: "결측", mine: "0", right: "24", ok: false },
  ];

  it("실습파일과 정답 값을 함께 보고, 무엇을 연습했고 무엇이 맞는지 알려 준 뒤 고친 노트북을 만든다", async () => {
    tick("01");
    const edits = [{ cell: 5, action: "replace", source: "df.isna().sum()", why: "빠진 할 일이에요" }];
    const task = await handIn(1, { codes: ALL, facts, edits });
    const prompt = runtime.sample.json.mock.calls[0][0];
    expect(prompt).toContain("실습글 1");
    expect(prompt).toContain("비밀 정답 1");
    expect(prompt).not.toContain("비밀 정답 2");
    const [part] = partsOf(task);
    expect(part.notebook.filename).toBe("연습용 1주차 연습 (Pyro 확인).ipynb");
    expect(part.content).toContain("| 1-4번 할 일 | ➕ 빠져서 채웠어요 |");
    expect(part.content).toContain("| 결측 | 0 | 24 | ❌ |");
    expect(task.reply).toContain("4개 중 2개를 맞게");
    expect(task.reply).toContain("결측: 0 → 24");
    expect(task.reply).toContain("다음 연습은 「연습용 2주차");
  });

  it("우기가 직접 만든 노트북도 가상 데이터를 썼으면 이름의 주차나 오늘 주차의 실습파일과 비교한다", () => {
    tick("01");
    const own = "x = df['무게그램']; y = df['가격원']; df.groupby('과일이름')";
    expect(practiceOf("내 분석.ipynb", own).week.label).toBe("연습용 1주차");
    expect(practiceOf("2주차 실습.ipynb", own).week.label).toBe("연습용 2주차");
    expect(practiceOf("12주차 실습.ipynb", own).week.label).toBe("연습용 1주차");
    expect(practiceOf("2주차 실습.ipynb", "x = 1")).toBeNull();
    const prompt = practiceCheckPrompt(practiceOf("내 분석.ipynb", own));
    expect(prompt).toContain("열은 예시일 뿐이다");
    expect(prompt).toContain("- 무게그램: 평균 5");
  });

  it("계산하지 않은 값은 틀린 값으로 세지 않는다", async () => {
    tick("01");
    const skipped = { what: "이상치", mine: "계산하지 않았어요.", right: "17개", ok: false };
    const task = await handIn(1, { codes: ALL, facts: [...facts, skipped] });
    expect(task.reply).toContain("| 결측 | 0 | 24 | ❌ |");
    expect(task.reply).not.toContain("17개");
  });

  it("절반도 안 했으면 끝난 것으로 보지 않는다", async () => {
    tick("01");
    const task = await handIn(1, { codes: codes("did", "missing", "missing", "missing") });
    expect(openWeek().label).toBe("연습용 1주차");
    expect(task.reply).toContain("4개 중 1개를 연습했어요");
  });

  it("주차 이름에 다른 부탁처럼 보이는 말이 있어도 확인 부탁으로 알아듣는다", async () => {
    plan.weeks[0].label = "기말 정리";
    const book = starterNotebook(plan.weeks[0], plan);
    const run = { m: { goal: "기말 정리 연습이야", material: `[기말 정리 연습.ipynb]\n${notebookText(book)}` } };
    expect(notebookAsk(run, { agent: "python", task: "" }, true)).toBe(true);
    plan.weeks[0].label = "연습용 1주차";
  });

  it("연습과 상관없는 노트북은 예전처럼 확인만 한다", async () => {
    tick("01");
    const name = "다른 공부.ipynb";
    const raw = { cells: [{ cell_type: "code", metadata: {}, outputs: [], source: "x = 1" }], metadata: {}, nbformat: 4 };
    keepOriginal(new File([JSON.stringify(raw)], name));
    runtime.sample = { json: vi.fn().mockResolvedValue({ summary: "좋아요", edits: [] }) };
    const task = { agent: "python", task: "확인해줘", steps: [] };
    const material = `[${name}]\n${notebookText(raw)}`;
    await checkNotebook({ m: { id: "m", goal: "확인해줘", material, createdAt: "", tasks: [task] }, ctl: {} }, task, true);
    expect(runtime.sample.json.mock.calls[0][0]).not.toContain("오늘의 연습이다");
    expect(openWeek()).not.toBeNull();
  });
});

describe("일요일 코드 퀴즈", () => {
  const questions = Array.from({ length: 10 }, (_, i) =>
    i < 5
      ? { kind: "blank", fn: `f${i}`, code: "import pandas as pd", q: `${i}번: df.____()`, answer: `f${i}`, point: "" }
      : { kind: "write", fn: `f${i}`, code: "", q: `${i}번 코드 쓰기`, answer: `df.f${i}()`, point: "" },
  );
  const sunday = async (day = "07", time = "11:00") => {
    runtime.sample = { json: vi.fn().mockResolvedValue({ questions }) };
    at(day, time);
    codeQuizTick();
    await vi.waitFor(() => expect(quizState.busy.size).toBe(0));
    return runtime.sample.json;
  };

  it("그 주에 연습한 주차의 코드로 한 번만 내고, 틀린 코드는 다시 내게 한다", async () => {
    tick("01");
    await handIn(1, { codes: ALL });
    expect(await sunday("06")).not.toHaveBeenCalled(); // 토요일
    const ask = await sunday();
    expect(ask.mock.calls[0][0]).toContain("실습글 1");
    expect(ask.mock.calls[0][0]).not.toContain("실습글 2");
    expect(ask.mock.calls[0][0]).toContain("func13() / func14()");
    expect(quizList("python")).toMatchObject([{ kind: "exam", title: "3/7 일요일 코드 퀴즈", status: "open" }]);
    expect(quizList("python")[0].questions.map((q) => q.kind)).toEqual(Array(5).fill(["blank", "write"]).flat());
    expect(await sunday("07", "15:00")).not.toHaveBeenCalled();
    expect(await sunday("09")).not.toHaveBeenCalled();
  });

  it("끝낸 연습이 없으면 하고 있던 주차로 내고, 연습을 시작하지 않았으면 내지 않는다", async () => {
    expect(await sunday()).not.toHaveBeenCalled();
    tick("08");
    expect((await sunday("14")).mock.calls[0][0]).toContain("실습글 1");
  });

  describe("캡슐 승인 뒤 주차 복습", () => {
    const capsule = (n, extra = {}) => {
      const c = {
        id: `c${n}`,
        agent: "python",
        title: "확인",
        notebook: true,
        ext: "ipynb",
        content: "",
        review: "pending",
        ...extra,
      };
      store.scrolls.set(c.id, c);
      return c;
    };
    const roundQs = (kind) =>
      Array.from({ length: 10 }, (_, i) => ({
        kind,
        level: i % 2 ? "쉬움" : "중간",
        fn: `f${i}`,
        code: "",
        q: kind === "blank" ? `${i}번: df.____()` : `${i}번 코드 쓰기`,
        answer: kind === "blank" ? `f${i}` : `df.f${i}()`,
        point: "",
      }));
    const ready = (json = vi.fn().mockResolvedValue({ questions: roundQs("blank") })) => (runtime.sample = { json }).json;
    const made = () => vi.waitFor(() => expect(quizState.busy.size).toBe(0));

    it("승인해야 그 주차 코드 10문제를 한 번만 낸다", async () => {
      tick("01");
      await handIn(1, { codes: ALL, edits: [{ cell: 1, action: "after", type: "code", source: "x = 1", why: "빠졌어요" }] });
      const c = capsule(1, { practice: "lab-1" });
      const ask = ready();
      weekQuizTick();
      expect(ask).not.toHaveBeenCalled();
      approveCapsule(c);
      await made();
      weekQuizTick();
      await made();
      expect(ask).toHaveBeenCalledTimes(1);
      expect(ask.mock.calls[0][0]).toContain("실습글 1");
      expect(ask.mock.calls[0][0]).toContain("func13() / func14()");
      expect(ask.mock.calls[0][0]).not.toContain("오늘은 일요일이다");
      expect(quizList("python")).toMatchObject([
        { kind: "exam", lib: "lab-1", title: "연습용 1주차 코드 복습", round: 1, status: "open" },
      ]);
      expect(quizList("python")[0].questions).toHaveLength(10);
      expect(talks("연습용 1주차 복습 퀴즈 1회차 10문제")).toHaveLength(1);
    });

    it("1회차 빈칸, 2회차 직접 쓰기, 3회차 설명을 차례로 하고 승인하면 끝난다", async () => {
      tick("01");
      const ask = ready(
        vi.fn(async (p) => {
          if (p.includes("채점한다")) return { results: Array.from({ length: 10 }, (_, i) => ({ ok: i > 0, feedback: "설명" })) };
          if (p.includes("[우기의 설명]"))
            return { right: ["평균 설명이 맞아요"], fix: [], missing: [], comment: "잘 이해했어요" };
          return { questions: [...roundQs("blank"), ...roundQs("write")] };
        }),
      );
      const round = (n) => quizList("python").find((q) => q.round === n);
      approveCapsule(capsule(1, { practice: "lab-1" }));
      await made();
      expect(round(1).questions.map((q) => q.kind)).toEqual(Array(10).fill("blank"));
      expect(round(1).questions.map((q) => q.level)).toEqual([...Array(5).fill("쉬움"), ...Array(5).fill("중간")]);
      expect(round(2)).toBeUndefined();

      quizState.draft[round(1).id] = { 0: "틀린답", 1: round(1).questions[1].answer };
      await gradeQuiz(round(1).id);
      expect(round(1)).toMatchObject({ status: "graded", score: 1 });
      expect(round(2).questions.map((q) => q.kind)).toEqual(Array(10).fill("write"));
      const second = ask.mock.calls.map(([p]) => p).find((p) => p.includes("이번은 2회차다"));
      expect(second).toContain("어려운 문제는 내지 않는다");
      expect(second).toContain(round(1).questions[0].answer); // 1회차에서 틀린 코드

      quizState.draft[round(2).id] = { 1: "df.f3()" };
      const before = ask.mock.calls.length;
      await gradeQuiz(round(2).id);
      expect(ask.mock.calls.length).toBe(before + 1); // 채점만 부르고, 3회차는 Claude 없이 만든다
      expect(round(3)).toMatchObject({ type: "note", status: "open" });
      expect(round(3).note.codes).toHaveLength(10);

      approveNote(round(3).id); // 코멘트를 받기 전에는 승인되지 않는다
      expect(round(3).status).toBe("open");
      quizState.draft[round(3).id] = { 0: "평균을 구해요" };
      await gradeQuiz(round(3).id);
      expect(round(3)).toMatchObject({ status: "open", check: { comment: "잘 이해했어요" } });
      approveNote(round(3).id);
      expect(round(3).status).toBe("graded");
      weekQuizTick();
      await made();
      expect(quizList("python")).toHaveLength(3);
      expect(talks("「연습용 1주차 코드 복습」이 끝났어요")).toHaveLength(1);
    });

    it("코드 빈칸은 괄호까지 비교하고, 그림 코드에 plt.show()를 요구하지 않는다", async () => {
      const id = "qz-python-exp-lab-1";
      const blank = (q, answer) => ({ kind: "blank", q, answer, point: "" });
      store.quizzes.set(id, {
        ...{ id, agent: "python", kind: "exam", examType: "code", title: "코드", round: 1, type: "mixed", status: "open" },
        questions: [
          blank("df.____", "shape"),
          blank("x.____()", "median"),
          blank("x.quantile(____)", ".75"),
          { kind: "write", q: "상자그림", answer: "sns.boxplot(data=df)", point: "" },
        ],
        answers: ["shape()", " median ", "75", "sns.boxplot(data=df)"],
      });
      const ask = ready(
        vi.fn().mockResolvedValue({
          results: [false, true, false, true].map((ok) => ({ ok, feedback: ok ? "맞는 까닭" : "괄호 없이 써요" })),
        }),
      );
      await gradeQuiz(id);
      expect(store.quizzes.get(id).results.map((r) => r.ok)).toEqual([false, true, false, true]);
      expect(store.quizzes.get(id).results[0].feedback).toBe("괄호 없이 써요");
      expect(ask.mock.calls[0][0]).toContain("plt.show()나 print()가 없어도");
      expect(ask.mock.calls[0][0]).toContain("속성에 괄호를 붙이면 오류가 나므로 오답");
    });

    it("회차 표시가 없는 예전 퀴즈는 다음 회차를 만들지 않는다", async () => {
      const id = "qz-python-exp-lab-1";
      const old = { id, agent: "python", kind: "exam", examType: "code", lib: "lab-1", title: "예전", round: 1, type: "mixed" };
      store.quizzes.set(id, { ...old, questions: questions.slice(0, 2), answers: ["f0", ""], results: [], status: "open" });
      ready(vi.fn().mockResolvedValue({ results: [{ ok: true }, { ok: false }] }));
      await gradeQuiz(id);
      expect(quizList("python")).toMatchObject([{ status: "graded", score: 1 }]);
    });

    it("답이 겹치는 문제는 빼고 남은 문제만 낸다", async () => {
      tick("01");
      const ask = ready(
        vi.fn().mockResolvedValue({ questions: roundQs("blank").map((q, i) => (i > 7 ? { ...q, answer: "f7" } : q)) }),
      );
      approveCapsule(capsule(1, { practice: "lab-1" }));
      await made();
      expect(ask).toHaveBeenCalledTimes(1);
      expect(quizList("python")[0].questions).toHaveLength(8);
    });

    it("빈칸을 두 번 적거나 준비 코드에 적어도 빈칸 문제가 빠지지 않는다", async () => {
      tick("01");
      const blank = (q, answer, code = "x = df['무게']") => ({ kind: "blank", fn: answer, q, answer, code, point: "" });
      ready(
        vi.fn().mockResolvedValue({
          questions: [
            blank("평균을 구한다: 빈칸 ____ 을 채우세요. x.____()", "mean"),
            blank("중앙값을 구한다: 빈칸(____)에 들어갈 함수는? x.____()", "median"),
            blank("가장 큰 값을 구한다", "max", "x = df['무게']\nx.____()"),
            blank("가장 작은 값을 구한다: 빈칸 ____", "min", "x = df['무게']\nx.____()"),
            blank("합을 구한다: x.____()", "sum"),
          ],
        }),
      );
      approveCapsule(capsule(1, { practice: "lab-1" }));
      await made();
      const made5 = quizList("python")[0].questions;
      expect(made5.map((q) => q.answer)).toEqual(["mean", "median", "max", "min", "sum"]);
      expect(made5.every((q) => q.q.split("____").length === 2 && q.q.includes("x.____()"))).toBe(true);
      expect(made5.every((q) => q.code === "x = df['무게']")).toBe(true);
    });

    it("만들지 못하면 캡슐을 지워도 30분 뒤 다시 낸다", async () => {
      tick("01");
      ready(vi.fn().mockRejectedValue(new Error("한도")));
      approveCapsule(capsule(1, { content: "### 실습파일 코드 연습 (연습용 1주차)" })); // 예전 캡슐에는 주차 표시가 없다
      await made();
      store.scrolls.clear();
      const ask = ready();
      weekQuizTick();
      expect(ask).not.toHaveBeenCalled();
      at("01", "11:31");
      weekQuizTick();
      await made();
      expect(quizList("python")).toHaveLength(1);
    });

    it("다른 결과물은 승인해도 내지 않고, 고칠 곳이 없던 주차는 승인 없이 낸다", async () => {
      tick("01");
      const ask = ready();
      approveCapsule(capsule(9));
      await made();
      expect(ask.mock.calls.filter(([p]) => p.includes("코드 퀴즈"))).toEqual([]); // 결재 기록을 배우는 일은 따로 부른다
      await handIn(1, { codes: codes("did", "did", "did", "did") });
      ready();
      weekQuizTick();
      await made();
      expect(quizList("python")).toMatchObject([{ lib: "lab-1" }]);
    });

    it("시작하지 않은 주차를 미리 올려도 그 주차 연습을 건너뛰지 않는다", async () => {
      ready();
      approveCapsule(capsule(2, { practice: "lab-2" }));
      await made();
      expect(quizList("python")).toMatchObject([{ lib: "lab-2" }]);
      expect(log(2)).toBeUndefined();
    });
  });

  it("예전 매일 퀴즈는 여전히 보이지 않는다", () => {
    store.quizzes.set("old", { id: "old", agent: "python", kind: "week", questions: [] });
    expect(quizList("python")).toEqual([]);
  });
});
