// 사무실 그림(캔버스)에 말을 거는 통로. 로직 층은 그림 코드를 직접 부르지 않고 여기로만 부탁한다.
// 그림이 아직 없으면(테스트, 화면을 그리기 전) 조용히 넘어가고, 결재처럼 결과를 기다리는 일은 바로 이어 간다.
const quiet = {
  sync() {},
  say() {},
  announce() {},
  atDesk: () => true,
  novaHere: () => true,
  novaTo() {},
  readNote() {},
  reviewEnd() {},
  kyoIn() {},
  kyoOut() {},
  claudeIn() {},
  claudeOut() {},
  checkBoard() {},
  minutesPosted() {},
  meeting: (read) => read(),
  askVisit: (meet) => meet(),
  greet() {},
  visitCrew: (from, to, text, onMet) => onMet?.(),
  visitNova: (id, text, reply, then) => then?.(),
  whenHome: () => Promise.resolve(),
};

export const scene = { ...quiet };

/** 사무실 그림이 준비되면 실제 동작을 연결한다. */
export const connectScene = (office) => Object.assign(scene, office);
