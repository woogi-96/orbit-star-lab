import { expect, it } from "vitest";
import { parseQuizQs } from "../../src/features/quizzes/service/parse.js";

const blank = (q) => parseQuizQs({ questions: [{ kind: "blank", q, answer: "답" }] })[0]?.q;

it("함수 이름에 붙은 빈 괄호를 빈칸으로 착각하지 않는다", () => {
  for (const q of ["df.mean()은 ____을 구한다", "분산을 확인하는 함수는 ____()이다", "a()와 b()를 쓰면 ____이 나온다"])
    expect(blank(q)).toBe(q);
  expect(blank("df.mean()은 [빈칸]을 구한다")).toBe("df.mean()은 ____을 구한다");
});

it("밑줄 대신 괄호로 적은 빈칸은 지금처럼 알아본다", () => {
  expect(blank("평균은 자료의 (  )을 나타낸다")).toBe("평균은 자료의 ____을 나타낸다");
  expect(blank("평균은 자료의 _____을 나타낸다")).toBe("평균은 자료의 ____을 나타낸다");
});

it("빈칸이 없거나 둘이면 문제로 쓰지 않는다", () => {
  expect(blank("df.mean()은 평균을 구한다")).toBeUndefined();
  expect(blank("____은 ____이다")).toBeUndefined();
});
