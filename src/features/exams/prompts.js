import { CREW } from "../../core/crew.js";
import { goalHead } from "../../core/text.js";
import { LIB_LIMIT, cleanLecture } from "../library/service/library.js";

export function examPrompt(e, goal, material, attempt) {
  const a = CREW[e.agent] || CREW.manager;
  return `너는 Orbit Star Lab의 "${a.name}"(${a.subj})다. 대학원생 우기의 시험 대비 예상문제를 만든다.
아래 <교안>은 ${e.subject} ${e.week}주차 「${e.title}」 강의자료다. 교안의 개념·공식·예제 숫자만 근거로 문제를 만들고, 교안에 없는 내용은 만들지 않는다. [p12] 같은 표시는 교안의 쪽 번호다. 교안은 PDF에서 뽑은 글이라 수식이 빠지거나 깨져 있을 수 있다. 수식은 말로 풀어 쓰고(예: "최근 3개월 판매량의 평균"), 깨진 기호 덩어리를 옮겨 적지 않는다.
만들 문제(7문항 안팎): 개념 빈칸 2, OX 1, 객관식 2(보기 4~5개), 계산 1(교안에 숫자 예제가 있을 때만, 없으면 서술), 서술 1. 난이도(쉬움·중간·어려움)를 섞는다.
규칙: 빈칸 문제는 문장 안의 빈칸을 ( ① ), ( ② )처럼 표시하고 정답은 "① 답 ② 답"으로 쓴다. 객관식 정답은 ①~⑤ 번호. OX 정답은 O 또는 X. 계산 문제는 교안 예제 풀이에 나온 숫자를 그대로 정답으로 쓰고(새로 계산해서 바꾸지 않는다), 해설에 그 풀이 과정을 옮긴다. 객관식 보기는 서로 뜻이 분명히 달라야 한다. 해설에는 교안 근거 쪽 번호를 넣는다.${attempt ? "\n지난번 답은 문항 수가 모자랐다. 이번에는 반드시 6문항 이상 만든다." : ""}
우기의 요청: ${goalHead(goal).slice(0, 400)}${material ? `\n<문제 스타일 예시>\n${material.slice(0, 2500)}\n</문제 스타일 예시>\n(예시의 문제 유형·말투·난이도 구성만 따르고, 내용은 베끼지 않는다.)` : ""}
JSON으로만 답한다: {"items":[{"t":"빈칸|OX|객관식|계산|서술","d":"쉬움|중간|어려움","q":"문제","c":["보기1","보기2","보기3","보기4"],"a":"정답","e":"해설"}]} (c는 객관식에만)
<교안>
${cleanLecture(e.text).slice(0, LIB_LIMIT)}
</교안>`;
}
