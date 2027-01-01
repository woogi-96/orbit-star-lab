import { libText } from "../library/service/library.js";

const LAB_TEXT = 18000;
const tasksText = (week) => week.tasks.map((t, i) => `${i + 1}. ${t.do} [코드: ${t.use}]`).join("\n");

/** 노트북 확인 지시에 덧붙이는 글: 오늘 연습이면 실습파일의 코드와 정답 값까지 맞춰 본다. */
export function practiceCheckPrompt({ week, plan, lab }) {
  return `

[이 노트북은 오늘의 연습이다: ${week.label} 「${week.title}」]
우기는 실습파일의 코드를 가상 데이터 「${plan.data}」(${plan.about})에 적용해 연습했다.
가장 중요한 규칙: 어느 열로 연습할지는 우기가 정한다. 할 일에 적힌 열은 예시일 뿐이다. 할 일이 A열 히스토그램인데 우기가 B열로 그렸으면 did다. 열이 다르다는 이유로 wrong이나 missing으로 보지 않고, 맞게 쓴 코드의 열을 바꾸지 않으며, 같은 분석을 다른 열로 또 더하지도 않는다. 이 규칙은 아래 모든 것보다 앞선다.
위에서 본 것에 더해 세 가지를 꼭 확인한다.
가. 실습파일의 코드를 연습했는가. 아래 할 일마다 codes에 하나씩 쓴다. state는 did(맞게 함), wrong(했지만 틀림), missing(안 함)이다. "# 여기에 코드를 써 보세요"만 있는 칸은 missing이다. 같은 일을 하는 다른 함수를 썼으면 did다.
나. 데이터를 정확하게 분석했는가. 노트북의 실행 결과와 해석에 나온 숫자를 아래 정답 값과 맞춰 facts에 쓴다. 중요한 것부터 8개까지, mine에는 노트북의 값, right에는 정답 값을 쓴다. 노트북에 나온 값만 쓴다. 우기가 계산하지 않은 값은 틀린 것이 아니므로 facts에 쓰지 않는다. 우기가 고른 열의 정답은 [열마다 계산한 값]에서 찾는다. 결과 해석이 틀린 것도 facts에 쓴다.
다. 실습파일과 견주어 빠진 것이 있는가. 실습파일의 실습을 처음부터 순서대로 보며, 중요한 코드나 분석인데 노트북에도 할 일에도 없는 것을 찾는다. 환경 준비와 예제 데이터에만 있는 내용은 빼고, 가상 데이터에 맞게 바꿔 edits로 더한다. why는 "실습파일 실습 N의 ○○가 빠졌어요"처럼 쓴다.
- 노트북에 다른 주차의 코드가 함께 있어도 틀린 것이 아니다. 그 부분은 코드가 맞는지만 본다.
- 정답 값은 원본 그대로, 결측만 빼고 계산했다. 우기가 이상치를 빼거나 결측을 채웠으면 그 방법을 기준으로 판단하고 값이 다르다는 이유만으로 틀렸다고 하지 않는다. 반올림 차이도 맞은 것이다.
- 정답 값에 없는 숫자는 맞다 틀리다 단정하지 않는다.
- missing과 wrong인 할 일은 edits로 채운다: 그 할 일 자리에 바로 실행되는 짧은 코드와 쉬운 주석, 결과를 읽는 방법을 넣는다. 빈 코드 칸은 replace로 채운다. 할 일마다 실습파일과 같은 방식으로 쓰고, 우기가 고른 열이 있으면 그 열을 쓴다.
- facts에서 틀린 해석도 edits로 고친다.
JSON에 두 가지를 더 넣는다: "codes": [{"n": 할 일 번호, "state": "did|wrong|missing", "note": "한 문장"}], "facts": [{"what": "무엇", "mine": "노트북의 값", "right": "정답 값", "ok": true}]

[오늘 할 일 · 열 이름은 예시]
${tasksText(week)}

[데이터의 열]
${plan.cols.map((c) => `${c.name}(${c.note})`).join(", ")}

[정답 값]
${week.answers.map((x) => `- ${x}`).join("\n")}${plan.stats ? `\n\n[열마다 계산한 값]\n${plan.stats.map((x) => `- ${x}`).join("\n")}` : ""}

[실습파일 ${week.label} 「${week.title}」]
${lab ? libText(lab).slice(0, LAB_TEXT) : "(지금은 읽을 수 없다. 할 일만 보고 확인한다)"}`;
}

/** 코드 퀴즈: 연습한 실습파일의 코드를 다시 손으로 써 보게 한다. review면 노트북을 승인한 한 주차의 복습, 아니면 일요일 퀴즈다. */
export function codeQuizPrompt({ A, weeks, plan, weak, review }) {
  const room = Math.floor(36000 / weeks.length);
  return `너는 Orbit Star Lab의 ${A.name}(파이썬 실습 담당)이다. ${review ? `우기(대학원생, 파이썬 초보)가 방금 연습을 마친 ${weeks[0].week.label} 실습파일의 코드를` : "오늘은 일요일이다. 우기(대학원생, 파이썬 초보)가 이번 주에 연습한 실습파일의 코드를"} 다시 써 보며 손에 익히도록 코드 퀴즈 10문제를 만든다.
구성: 앞 5문제는 코드 빈칸(blank), 뒤 5문제는 코드 직접 쓰기(write)다. 답은 모두 서로 달라야 한다. 쉬운 것부터 어려운 것 순서로 낸다.${weeks.length > 1 ? " 연습한 주차를 고르게 섞는다." : ""}
- 아래 실습파일과 할 일에 나온 함수와 코드만 다룬다. 문제마다 다른 함수를 묻는다.${review ? " 실습파일의 처음부터 끝까지 중요한 코드를 고르게 고른다." : ""}
- 우기는 문제만 보고 푼다. "실습 5번", "3번 셀", "위에서 만든 df"처럼 문제 밖을 가리키는 말은 쓰지 않는다. 필요한 import와 작은 예제 데이터(3~6행)는 그 문제의 code에 모두 넣어, Colab에 붙이면 바로 실행되게 한다.
- 예제 데이터는 우기가 연습한 「${plan.about}」의 열 이름(${plan.cols.map((c) => c.name).join(", ")})을 빌려 작게 만든다. 숫자는 지어낸 예시여도 된다.
- blank: code에 준비 코드, q에 "하려는 일: 빈칸 ____ 이 하나 든 코드 한 줄"을 쓴다. 답은 함수·메서드·인자 이름 하나다. code에 답을 적지 않는다. point에는 인정할 다른 표현을 쓴다(없으면 빈 문자열).
- write: code에 준비 코드, q에 무엇을 구하는 코드인지 한 문장과 쓸 함수의 힌트를 쓴다. 답은 한 줄에서 세 줄이다. answer에 모범 코드, point에 꼭 들어가야 할 것을 쓴다.
- fn에는 그 문제가 다루는 함수 이름을 쓴다.
${weak.length ? `- 노트북에서 빠뜨리거나 틀린 코드는 꼭 다시 낸다: ${weak.slice(0, 10).join(" / ")}\n` : ""}JSON만 답한다: {"questions":[{"kind":"blank","fn":"함수 이름","code":"준비 코드","q":"하려는 일: 빈칸 ____ 이 든 코드 한 줄","answer":"정답","point":""},{"kind":"write","fn":"함수 이름","code":"준비 코드","q":"과제","answer":"모범 코드","point":"채점 핵심"}]} questions는 정확히 10개.

${weeks
  .map(
    ({ week, lab }) =>
      `[${week.label} 「${week.title}」 할 일]\n${tasksText(week)}\n\n[${week.label} 실습파일]\n${lab ? libText(lab).slice(0, room) : "(읽을 수 없음)"}`,
  )
  .join("\n\n")}`;
}
