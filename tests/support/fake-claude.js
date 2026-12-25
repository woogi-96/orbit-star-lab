// 질문에 적힌 답 형식을 보고 그럴듯한 답을 돌려주는 가짜 Claude. 실제 사용량은 들지 않는다.
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));
const choice = (n) => ({ kind: "choice", level: ["쉬움", "보통", "어려움"][n % 3], q: `보기 ${n}번 문제`, options: times(4, (k) => `보기 ${n}-${k}`), ans: n % 4, point: `이유 ${n}` });

const quizPlan = () => ({
  sections: times(3, (s) => ({
    title: `소주제 ${s}`,
    lead: `소주제 ${s}의 안내`,
    items: times(s === 1 ? 4 : 3, (n) => ({ q: `${s}-${n}번 문장의 ____ 을(를) 채운다`, answer: `정답${s}${n}`, point: "" })),
  })),
});
const studyNote = () => ({
  summary: "오늘 배운 것을 두 문장으로 정리했어요.",
  concepts: times(3, (n) => ({ term: `용어 ${n}`, desc: `용어 ${n}의 뜻`, ex: `예시 ${n}` })),
  compare: [{ a: "가", b: "나", diff: "가와 나의 차이" }],
  wrong: [{ n: 1, why: "헷갈리기 쉬워요" }],
  asks: ["첫째 물음", "둘째 물음"],
});
const result = (prompt) => ({
  progress: "정리 끝",
  capsule: {
    title: "표본 정리 노트",
    kind: "요약 노트",
    file_type: "md",
    content: "### 핵심\n- 첫째 내용\n- 둘째 내용\n\n| 말 | 뜻 |\n|---|---|\n| 평균 | 가운데 |\n\n```python\nprint('안녕')\n```",
  },
  reply: "요청하신 내용을 **정리**해서 캡슐로 올렸어요.",
  muse: [],
  ...(/"contests":/.test(prompt) ? { contests: [] } : {}),
});

/** [질문에 들어 있는 답 형식, 돌려줄 답] 위에서부터 처음 맞는 것을 쓴다. */
const ANSWERS = [
  [/"sections":\[\{"title":"소주제 이름"/, quizPlan],
  [/"asks":\["\.\.\."/, studyNote],
  [/"right":\["\.\.\."\]/, () => ({ right: ["핵심을 잘 잡았어요"], fix: [{ mine: "틀린 말", correct: "바른 말" }], missing: ["더 볼 내용"], comment: "잘 정리했어요." })],
  [/"results":\[\{"ok":true/, (p) => ({ results: times(+(p.match(/문제 순서대로 (\d+)개/)?.[1] || 10), (n) => ({ ok: n % 3 !== 0, feedback: `${n}번 설명`, concept: `개념 ${n}` })), analysis: "3의 배수 문제를 다시 보세요." })],
  [/"questions":\[\{"kind":"(blank|choice)"/, () => ({ questions: times(10, choice) })],
  [/"mode": "reply\|announce\|work"/, (p) => (/안녕/.test(p) ? { mode: "reply", reply: "안녕하세요, 우기!" } : { mode: "work", summary: "Orbit이 정리해요.", tasks: [{ agent: "predict", task: "표본 정리", uses: [] }], order_reason: "", muse: [], after: [] })],
  [/"order": \[\{"n": 1/, () => ({ order: [{ n: 2, uses: [] }, { n: 1, uses: [2] }], reason: "자료를 먼저 정리해야 해요." })],
  [/"after": \[\], "self": ""/, () => ({ after: [], self: "", say: "" })],
  [/"can_fix"/, () => ({ ok: true, reason: "요청에 맞아요", fix: "", kyo_check: "", can_fix: true })],
  [/"title": "결과물 제목"/, () => ({ title: "나눠 만든 노트", kind: "요약 노트", progress: "끝", reply: "다 만들었어요.", muse: [] })],
  [/"capsule": \{"title"/, result],
  [/"progress": "한 줄 보고", "reply"/, () => ({ progress: "답함", reply: "**짧은 답**이에요.", muse: [] })],
  [/"timeline":\[\{"when"/, () => ({ summary: "준비 요약", skills: ["기획"], crew: [{ agent: "python", needs: "데이터가 필요해요", prep: ["정리", "그림"] }], timeline: [{ when: "2027-01-10", todo: "주제 정하기", owner: "predict" }], check: ["참가 자격"] })],
  [/"overall":"총평/, () => ({ overall: "좋아요", checked: "초록 확인", fields: ["q", "data", "vars", "method", "result", "limit"].map((key, i) => ({ key, verdict: ["ok", "add", "fix"][i % 3], feedback: "의견", better: "고친 글" })) })],
  [/"always":\[/, () => ({ summary: "세 회차를 잘 마쳤어요.", trend: "점점 올라가요.", often: [{ concept: "개념 3", count: "2/3", why: "헷갈려요", tip: "다시 읽기" }], always: [{ concept: "개념 1", count: "3/3", note: "잘 알아요" }], next: "다음 주차로" })],
  [/"mustKnow":\[/, () => ({ summary: "오늘 정리", weak: ["개념 3"], lacking: [], plan: "다시 보기", items: [], concepts: [], mustKnow: [] })],
  [/"wrongTypes":\["틀린 유형"\]/, () => ({ subjects: ["predict", "stats", "python"].map((agent) => ({ agent, period: "", crew: "담당", score: "14/20", accuracy: "70%", conclusion: `${agent} 결론`, concepts: [{ name: "개념 가", mastery: 40, wrong: 3, status: "먼저 볼 것", fix: "다시 읽기", page: "3", why: "헷갈림" }], missions: ["미션 하나"], good: ["개념 나"], weak: [], wrongTypes: ["빈칸"], redo: ["개념 가 복습"] })) })],
  [/"brief":"우기에게 보고할 요약/, () => ({ brief: "- 새 소식이 왔어요", tasks: [{ agent: "paper", task: "소식 정리" }], reqs: [] })],
  [/"case": "already\|send\|none"/, () => ({ case: "none", muse: [], reply: "" })],
];

export function answerLikeClaude(prompt) {
  const found = ANSWERS.find(([shape]) => shape.test(prompt));
  return found ? found[1](prompt) : {};
}
