// 질문에 적힌 답 형식을 보고 그럴듯한 답을 돌려주는 가짜 Claude. 실제 사용량은 들지 않는다.
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));
const choice = (n) => ({
  kind: "choice",
  level: ["쉬움", "보통", "어려움"][n % 3],
  q: `보기 ${n}번 문제`,
  options: times(4, (k) => `보기 ${n}-${k}`),
  ans: n % 4,
  point: `이유 ${n}`,
});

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

const concept = (name, mastery, status) => ({
  name,
  mastery,
  wrong: 3,
  status,
  fix: "다시 읽기",
  page: "3",
  why: "헷갈리기 쉬워요",
});
const gradeOf = (agent) => ({
  agent,
  period: "1주차",
  crew: "담당",
  score: "21/30",
  accuracy: "70%",
  conclusion: `${agent} 결론`,
  concepts: [
    concept("개념 가", 30, "먼저 볼 것"),
    concept("개념 나", 60, "복습 권장"),
    concept("개념 다", 95, "잘함"),
    concept("개념 라", "", ""),
  ],
  missions: ["첫 미션", "둘째 미션"],
  good: ["개념 다"],
  weak: [{ concept: "개념 가", level: "먼저 다시", note: "꼭 보기" }],
  wrongTypes: ["빈칸"],
  redo: ["개념 가 복습"],
});

/** [질문에 들어 있는 답 형식, 돌려줄 답] 위에서부터 처음 맞는 것을 쓴다. */
const ANSWERS = [
  [
    /"action": "replace\|before\|after"/,
    () => ({
      summary: "가상 데이터를 잘 만들었어요. 난수 시드와 열 이름만 고치면 돼요.",
      good: ["변수 이름이 알아보기 쉬워요."],
      edits: [
        {
          cell: 2,
          action: "replace",
          source: "rng = np.random.default_rng(42)\nscore = rng.normal(70, 10, 30)",
          why: "시드를 정해야 같은 값이 나와요.",
        },
        { cell: 3, action: "after", type: "markdown", source: "평균은 70점에 가까워요.", why: "결과 해석이 없었어요." },
        { cell: 99, action: "replace", source: "x = 1", why: "없는 셀" },
      ],
      next: ["t검정 해 보기"],
    }),
  ],
  [/"sections":\[\{"title":"소주제 이름"/, quizPlan],
  [/"asks":\["\.\.\."/, studyNote],
  [
    /"right":\["\.\.\."\]/,
    () => ({
      right: ["핵심을 잘 잡았어요"],
      fix: [{ mine: "틀린 말", correct: "바른 말" }],
      missing: ["더 볼 내용"],
      comment: "잘 정리했어요.",
    }),
  ],
  [
    /"results":\[\{"ok":true/,
    (p) => ({
      results: times(+(p.match(/문제 순서대로 (\d+)개/)?.[1] || 10), (n) => ({
        ok: n % 3 !== 0,
        feedback: `${n}번 설명`,
        concept: `개념 ${n}`,
      })),
      analysis: "3의 배수 문제를 다시 보세요.",
    }),
  ],
  [/"questions":\[\{"kind":"(blank|choice)"/, () => ({ questions: times(10, choice) })],
  [
    /"mode": "reply\|announce\|work"/,
    (p) =>
      /안녕/.test(p)
        ? { mode: "reply", reply: "안녕하세요, 우기!" }
        : {
            mode: "work",
            summary: "Orbit이 정리해요.",
            tasks: [{ agent: "predict", task: "표본 정리", uses: [] }],
            order_reason: "",
            muse: [],
            after: [],
          },
  ],
  [
    /"order": \[\{"n": 1/,
    () => ({
      order: [
        { n: 2, uses: [] },
        { n: 1, uses: [2] },
      ],
      reason: "자료를 먼저 정리해야 해요.",
    }),
  ],
  [/"after": \[\], "self": ""/, () => ({ after: [], self: "", say: "" })],
  [/"can_fix"/, () => ({ ok: true, reason: "요청에 맞아요", fix: "", can_fix: true })],
  [
    /"title": "결과물 제목"/,
    () => ({ title: "나눠 만든 노트", kind: "요약 노트", progress: "끝", reply: "다 만들었어요.", muse: [] }),
  ],
  [/"capsule": \{"title"/, result],
  [/"progress": "한 줄 보고", "reply"/, () => ({ progress: "답함", reply: "**짧은 답**이에요.", muse: [] })],
  [
    /"timeline":\[\{"when"/,
    () => ({
      summary: "준비 요약",
      skills: ["기획"],
      crew: [{ agent: "python", needs: "데이터가 필요해요", prep: ["정리", "그림"] }],
      timeline: [{ when: "2027-01-10", todo: "주제 정하기", owner: "predict" }],
      check: ["참가 자격"],
    }),
  ],
  [
    /"slides":\[\{"title"/,
    () => ({
      slides: [
        { title: "한눈에 보기", points: ["표본 100명을 조사함 (1쪽)", "설문으로 자료를 모음 (2쪽)"], table: [] },
        { title: "연구 질문", points: ["표본이 결과에 주는 영향"], table: [] },
        {
          title: "주요 숫자",
          points: [],
          table: [
            ["항목", "값"],
            ["표본 수", "100명"],
          ],
        },
        { title: "정리", points: ["더 큰 표본이 필요함"], table: [] },
      ],
    }),
  ],
  [
    /"same":true,"why"/,
    () => ({
      same: true,
      facts: { data: { text: "표본 100명", from: "1쪽" }, method: { text: "설문 조사", from: "2쪽" } },
      numbers: [{ what: "표본 수", value: "100명", from: "1쪽" }],
      missing: [],
    }),
  ],
  [
    /"overall":"총평/,
    () => ({
      overall: "좋아요",
      checked: "초록 확인",
      fields: ["q", "data", "vars", "method", "result", "limit"].map((key, i) => ({
        key,
        verdict: ["ok", "add", "fix"][i % 3],
        feedback: "의견",
        better: "고친 글",
      })),
    }),
  ],
  [
    /"always":\[/,
    () => ({
      summary: "세 회차를 잘 마쳤어요.",
      trend: "점점 올라가요.",
      often: [{ concept: "개념 3", count: "2/3", why: "헷갈려요", tip: "다시 읽기" }],
      always: [{ concept: "개념 1", count: "3/3", note: "잘 알아요" }],
      next: "다음 주차로",
    }),
  ],
  [
    /\{"items":\[\{"t":"빈칸/,
    () => ({
      items: [
        { t: "빈칸", d: "쉬움", q: "____은 가운데 값이다", a: "평균", e: "해설 1" },
        { t: "OX", d: "중간", q: "표본은 모집단보다 크다", a: "X", e: "해설 2" },
        { t: "객관식", d: "어려움", q: "맞는 것을 고른다", c: ["보기 1", "보기 2", "보기 3", "보기 4"], a: "②", e: "해설 3" },
        { t: "서술", d: "중간", q: "뜻을 적는다", a: "뜻", e: "해설 4" },
      ],
    }),
  ],
  [
    /"mustKnow":\[/,
    () => ({ summary: "오늘 정리", weak: ["개념 3"], lacking: [], plan: "다시 보기", items: [], concepts: [], mustKnow: [] }),
  ],
  [/"wrongTypes":\["틀린 유형"\]/, () => ({ subjects: ["predict", "stats"].map(gradeOf) })],
  [
    /"brief":"우기에게 보고할 요약/,
    () => ({ brief: "- 새 소식이 왔어요", tasks: [{ agent: "paper", task: "소식 정리" }], reqs: [] }),
  ],
  [/"case": "already\|send\|none"/, () => ({ case: "none", muse: [], reply: "" })],
];

export function answerLikeClaude(prompt) {
  const found = ANSWERS.find(([shape]) => shape.test(prompt));
  return found ? found[1](prompt) : {};
}

/** 몇 가지 질문에만 다르게 답하는 Claude. 답이 배열이면 차례로 하나씩 쓰고, 마지막 것은 되풀이한다. */
export function answerDifferently(...others) {
  const used = new Map();
  return (prompt) => {
    const hit = others.find(([shape]) => shape.test(prompt));
    if (!hit) return answerLikeClaude(prompt);
    const turns = Array.isArray(hit[1]) ? hit[1] : [hit[1]];
    const turn = used.get(hit) || 0;
    used.set(hit, turn + 1);
    const answer = turns[Math.min(turn, turns.length - 1)];
    return typeof answer === "function" ? answer(prompt) : answer;
  };
}

export const claudeError = (code, message = code) => Object.assign(new Error(message), { code });
