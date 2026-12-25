// 테스트에 쓰는 지어낸 기록. 실제 우기의 기록·교안·메일 주소는 하나도 들어 있지 않다.
import { BASE, ROOT } from "./lab.js";

const at = (kind, docs) => Object.fromEntries(Object.entries(docs).map(([id, doc]) => [`${BASE}/${kind}/${id}`, doc]));
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const DAY = "2026-12-28";
const time = (day, hour = 11) => `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;

const lecture = (agent, subject, week, title, more = {}) => ({
  agent,
  subject,
  week,
  title,
  source: "note",
  text: `${title} 설명입니다. `.repeat(30),
  ...more,
});
const LIBRARY = {
  p1: lecture("predict", "데이터기반 예측", 1, "이동평균 기초"),
  p2: lecture("predict", "데이터기반 예측", 2, "지수평활 이해"),
  s1: lecture("stats", "통계와 데이터분석", 1, "확률분포 소개"),
  s2: lecture("stats", "통계와 데이터분석", 2, "가설검정 순서"),
  q1: lecture("sqld", "SQL 정형 데이터 분석", 1, "JOIN 기초"),
  "lab-2": lecture("python", "통계 실습", 2, "가설검정 실습", { source: "ipynb", text: "import pandas as pd\n\ndf.mean()" }),
};

const blanks = times(10, (i) => ({
  kind: "blank",
  sec: i < 5 ? "첫 소주제" : "둘째 소주제",
  lead: "안내 한 줄",
  q: `${i + 1}번 문장의 ____ 을(를) 고른다`,
  answer: `답${i + 1}`,
  point: "",
}));
const choices = times(10, (i) => ({
  kind: "choice",
  level: ["쉬움", "보통", "어려움"][Math.floor(i / 4)],
  q: `${i + 1}번 질문`,
  options: ["가", "나", "다", "라"],
  ans: i % 4,
  answer: ["가", "나", "다", "라"][i % 4],
  point: "이유",
}));
const results = (wrong) =>
  times(10, (i) => ({ ok: !wrong.includes(i), feedback: wrong.includes(i) ? "다시 보세요" : "맞았어요", concept: `개념 ${i}` }));
const note = {
  summary: "오늘의 요약",
  concepts: [{ term: "표본", desc: "뽑은 것", ex: "예: 100명" }],
  compare: [{ a: "표본", b: "모집단", diff: "크기" }],
  wrong: [{ round: 1, q: "문제", answer: "답1", mine: "틀린 답", why: "까닭" }],
  asks: ["무엇을 배웠나요?"],
};

const round = (agent, week, title, date, n, more) => ({
  agent,
  week,
  title,
  round: n,
  date,
  plan: 1,
  createdAt: time(date, n),
  type: "mixed",
  status: "graded",
  gradedAt: time(date, n + 1),
  ...more,
});
const threeRounds = (agent, week, title, date) => ({
  [`qz-${agent}-${date}-w${week}-1`]: round(agent, week, title, date, 1, {
    questions: blanks,
    answers: times(10, (i) => (i < 8 ? `답${i + 1}` : "모름")),
    results: results([8, 9]),
    score: 8,
    expl: 1,
    analysis: "뒤쪽을 다시 보세요",
  }),
  [`qz-${agent}-${date}-w${week}-2`]: round(agent, week, title, date, 2, {
    questions: choices,
    answers: times(10, (i) => String(i === 3 ? 0 : i % 4)),
    results: results([3]),
    score: 9,
    expl: 1,
  }),
  [`qz-${agent}-${date}-w${week}-3`]: round(agent, week, title, date, 3, {
    type: "note",
    questions: [],
    note,
    answers: ["배운 것을 적었어요"],
    check: { right: ["좋아요"], fix: [], missing: [], comment: "잘했어요" },
    score: 0,
  }),
});

const capsule = (agent, title, more) => ({
  agent,
  title,
  kind: "요약 노트",
  content: `### ${title}\n본문 **내용**과 \`코드\`\n\n#### 작은 제목\n- 하나\n\n1. 첫째\n\n| 말 | 뜻 |\n|---|---|\n| 평균 | 가운데 |\n\n---\n\n\`\`\`sql\nSELECT 1;\n\`\`\``,
  createdAt: time("2026-12-27"),
  missionId: "m1",
  review: "pending",
  version: 1,
  ...more,
});
const contest = (name, end, more) => ({
  name,
  kind: "공모전",
  host: "어느 재단",
  start: "2026-12-01",
  end,
  url: "https://contest.example/a",
  online: "온라인",
  individual: "가능",
  prize: "상금",
  ...more,
});

/** 화면마다 볼 것이 있는, 며칠 쓴 센터 */
export const usedCenter = () => ({
  [`${ROOT}/profile`]: {
    board: [
      {
        id: "n1",
        t: time("2026-12-27"),
        title: "이번 주는 복습 위주로",
        text: "천천히 해요",
        pinned: true,
        reads: { manager: time("2026-12-27") },
      },
      {
        id: "n2",
        t: time("2026-12-20"),
        title: "지난 공지",
        text: "",
        pinned: false,
        acts: [{ icon: "📌", name: "안내", detail: "확인" }],
      },
    ],
    museFrom: ["friend@example.test"],
  },
  ...at("private", { center: { museTo: "friend@example.test", grad: "표본대학원", gradFull: "표본대학교 대학원" } }),
  ...at("library", LIBRARY),
  ...at("missions", {
    m1: {
      goal: "표본 정리해 줘",
      chat: "predict",
      status: "done",
      createdAt: time("2026-12-27"),
      tasks: [{ agent: "predict", task: "표본 정리", status: "done", steps: [{ t: time("2026-12-27"), text: "정리 끝" }] }],
      log: [],
    },
    m2: {
      goal: "두 과목 준비\n\n[원하는 결과물] 요약 노트",
      chat: "manager",
      status: "done",
      createdAt: time("2026-12-26"),
      summary: "둘이 나눠 했어요",
      tasks: [
        { agent: "predict", task: "하나", status: "done", no: 1, steps: [] },
        { agent: "stats", task: "둘", status: "error", no: 2, uses: [1], steps: [] },
      ],
      log: [],
    },
  }),
  ...at("talk", {
    t1: { agent: "manager", role: "user", text: "이번 주 계획 세워 줘", createdAt: time("2026-12-26", 1) },
    t2: {
      agent: "manager",
      role: "agent",
      text: "### 이번 주\n네! **계획**을 세울게요\n- 하나\n- 둘\n\n1. 먼저\n2. 다음\n\n| 날 | 할 일 |\n|---|---|\n| 월 | 복습 |\n\n`mean()`을 쓴 코드예요.\n\n```python\nprint(1)\n```",
      createdAt: time("2026-12-26", 2),
      capsuleIds: ["c1"],
    },
    t3: {
      agent: "predict",
      role: "user",
      text: "표본 정리해 줘",
      createdAt: time("2026-12-27", 1),
      files: ["표본.pdf"],
      attached: 1200,
    },
    t4: { agent: "predict", role: "system", text: "업무를 시작했어요", createdAt: time("2026-12-27", 2) },
  }),
  ...at("scrolls", {
    c1: capsule("manager", "주간 계획", { note: "모아서 정리했어요\n둘째 줄", kind: "학습 계획", missionId: "m2" }),
    c2: capsule("predict", "표본 정리", { seenAt: time("2026-12-27"), version: 2, novaReview: { ok: true, reason: "좋아요" } }),
    c3: capsule("stats", "가설검정 정리", { review: "approved", reviewedAt: time("2026-12-26"), seenAt: time("2026-12-26") }),
    c4: capsule("python", "실습 코드", {
      review: "approved",
      reviewedAt: time("2026-12-02"),
      isFile: true,
      ext: "py",
      filename: "practice.py",
      content: "```python\nprint(1)\n```",
      createdAt: time("2026-12-02"),
    }),
    c5: capsule("sqld", "조인 정리", { review: "draft" }),
  }),
  ...at("contests", {
    k1: contest("새해 데이터 공모전", "2027-01-15"),
    k2: contest("겨울 해커톤", "2027-02-10", { kind: "해커톤", url: "", note: "팀 가능", verified: false, start: "" }),
    k3: contest("연말 경진대회", "2026-12-30", { kind: "경진대회" }),
  }),
  ...at("joins", {
    k1: {
      name: "새해 데이터 공모전",
      end: "2027-01-15",
      host: "어느 재단",
      joinedAt: time("2026-12-10"),
      plan: {
        summary: "차근차근",
        skills: ["분석"],
        crew: [{ agent: "python", needs: "코드", prep: ["연습"] }],
        timeline: [{ when: "2027-01-05", todo: "초안 쓰기", owner: "predict" }],
        check: ["마감 시각"],
      },
    },
    k3: {
      name: "연말 경진대회",
      end: "2026-12-30",
      host: "어느 재단",
      joinedAt: time("2026-12-05"),
      submittedAt: time("2026-12-20"),
      entrant: "우기",
      resultStatus: "announced",
      resultDate: "2026-12-27",
    },
    k9: {
      name: "지난 가을 공모전",
      end: "2026-11-30",
      joinedAt: time("2026-11-01"),
      submittedAt: time("2026-11-29"),
      resultDate: "2026-12-27",
      work: "작품",
      workDesc: "설명",
      entrant: "우기팀",
    },
  }),
  ...at("academic", { a1: { name: "겨울 계절학기", start: "2027-01-04", end: "2027-01-20", announced: true, kind: "학사" } }),
  ...at("activities", {
    x1: { name: "예전 공모전", host: "학교", when: "2025-05", status: "수상", src: "resume", work: "앱", desc: "설명", repo: "" },
  }),
  ...at("docs", {
    d1: {
      title: "이력서 대외활동 (표본)",
      at: time("2026-12-20"),
      sig: "old",
      items: [{ name: "예전 공모전", host: "학교", when: "2025-05", won: true, work: "앱", desc: "설명" }],
      md: "## 대외활동",
      text: "대외활동",
      changes: ["처음 정리"],
    },
  }),
  ...at("papers", {
    w1: {
      kind: "paper",
      title: "표본에 관한 연구",
      authors: "홍길동",
      year: "2024",
      venue: "표본학회",
      link: "https://paper.example/a.pdf",
      summary: "요약",
      method: "방법",
      findings: "결과",
      keywords: ["표본", "추정"],
      status: 0,
      by: "paper",
      createdAt: time("2026-12-20"),
    },
    w2: {
      kind: "paper",
      title: "읽은 논문",
      authors: "",
      year: "",
      venue: "",
      link: "",
      status: 1,
      by: "me",
      createdAt: time("2026-12-19"),
    },
    w3: { kind: "memo", title: "검색 전략", content: "**검색식** 메모", createdAt: time("2026-12-18") },
  }),
  ...at("worklog", {
    l1: {
      date: "2026-12-29",
      rows: { predict: "교안 정리", manager: "모아서 보고" },
      common: "꼼꼼히",
      status: "ready",
      reads: {},
      createdAt: time("2026-12-27"),
    },
    l2: {
      date: "2026-12-22",
      rows: { stats: "퀴즈 점검" },
      common: "",
      status: "sent",
      sentAt: time("2026-12-22", 2),
      reads: { stats: time("2026-12-22", 1) },
      createdAt: time("2026-12-21"),
    },
  }),
  ...at("ccboard", {
    n1: { status: "done", reply: "맥북에서도 확인했어요", doneAt: time("2026-12-27", 12) },
    b1: { from: "claude", title: "일정 업데이트 끝", text: "새 대회 하나", createdAt: time("2026-12-27", 13), pinned: false },
  }),
  ...at("muse", {
    u1: {
      subject: "[Muse] 작업 결과: 그림",
      from: "friend@example.test",
      date: time("2026-12-27", 3),
      receivedAt: time("2026-12-27", 3),
      body: "그림을 보냈어",
      status: "read",
      tasks: [{ agent: "paper", task: "정리" }],
      url: "https://mail.example/1",
    },
    u2: {
      subject: "[Muse] 모르는 메일",
      from: "who@example.test",
      date: time("2026-12-27", 4),
      receivedAt: time("2026-12-27", 4),
      body: "안녕",
      status: "held",
    },
  }),
  ...at("museReq", {
    r1: {
      name: "그림 그리기",
      crew: "manager",
      task: "포스터 그림 한 장",
      format: "png",
      subject: "[Nova] 그림 그리기",
      to: "friend@example.test",
      status: "done",
      at: time("2026-12-27", 1),
      doneAt: time("2026-12-27", 3),
    },
    r2: {
      name: "자료 조사",
      crew: "paper",
      task: "통계 자료",
      format: "표",
      subject: "[Nova] 자료 조사",
      to: "friend@example.test",
      status: "sent",
      at: time("2026-12-28", 0),
    },
  }),
  ...at("quizzes", {
    ...threeRounds("predict", 1, "이동평균 기초", "2026-12-26"),
    ...threeRounds("stats", 1, "확률분포 소개", "2026-12-26"),
  }),
});

/** 오늘 아침 정리 공지를 이미 알린 센터. 규칙 안내가 되풀이되지 않는다. */
export const TODAY = DAY;
