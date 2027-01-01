// 페이지가 기억하는 것 전부. 로직 층이 값을 바꾸고 notify()를 부르면 화면(React)이 다시 그려진다.

/** 저장소(db)에서 읽어 온 기록과 지금 하는 일 */
export const store = {
  db: null,
  root: null, // data/users/{id}
  base: null, // data/users/{id}/arcana
  loaded: false,
  profileLoaded: false,
  profile: {},
  live: new Map(), // 지금 하고 있는 업무
  missions: new Map(),
  talk: new Map(),
  scrolls: new Map(), // StarCapsule 결과물
  creqs: new Map(), // Crew끼리의 부탁
  contests: new Map(),
  joins: new Map(),
  academic: new Map(),
  acts: new Map(), // 이력서 대외활동
  docs: new Map(), // Finder 서류함
  quizzes: new Map(),
  practice: new Map(), // Pyro의 하루 한 주차 연습: plan과 주차별 기록
  grades: new Map(),
  papers: new Map(),
  cc: new Map(), // 맥북의 Claude Code가 올린 공지
  wlog: new Map(), // 업무일지
  shift: null,
  muse: new Map(), // 크요롱이 보낸 소식 메일
  museReq: new Map(), // 크요롱에게 부탁한 일
  ccreq: new Map(), // 클로드 코드에게 부탁한 일
  meetings: new Map(), // Meeting Station 회의실의 회의
  klearn: new Map(), // 크요롱에게 배운 점
  imgs: new Map(),
  lib: new Map(), // 교안 서재
  libState: "load", // load | ready | locked | error
  ref: new Map(), // Crew가 보는 학습 참고 자료
  kmooc: null,
};

/** 화면에만 필요한 상태(저장하지 않는다) */
export const ui = {
  agent: "manager", // 지금 채팅하는 Crew
  talkOpen: false,
  dialog: null, // 열려 있는 큰 창
  drawer: null, // 열려 있는 옆 서랍
  openCapsule: null,
  capsulesOpen: false,
  capFilter: "pending",
  capAgent: "all",
  capFlash: 0,
  capMonths: null,
  files: [], // 채팅에 붙인 파일
  threadToBottom: false, // 다음에 그릴 때 대화를 맨 아래로 내린다
  kyoMode: "", // Nova 채팅에서 고른 크요롱: "muse"(초록) · "claude"(주황)
  kyoMenu: false, // 크요롱 고르기 칸을 열었는지
  boardTab: "log",
  notice: "", // 채팅 입력칸 아래 안내
  commandNotice: "",
  saveState: "",
  alert: null, // 오른쪽 아래 알림
  focus: null, // 다음에 그린 뒤 커서를 둘 곳
};

export const bootAt = Date.now();

const listeners = new Set();
let version = 0;
let queued = false;

/** 값이 바뀌었다고 화면에 알린다. 여러 번 불러도 한 번만 다시 그린다. */
export function notify() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    version += 1;
    listeners.forEach((listen) => listen());
  });
}

export const subscribe = (listen) => {
  listeners.add(listen);
  return () => listeners.delete(listen);
};
export const currentVersion = () => version;
