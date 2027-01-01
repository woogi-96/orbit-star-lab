import { CREW, SUBJECT_CREW } from "../../../../core/crew.js";
import { AISLE_MID, AISLE_TOP, DESKS, MGR } from "./map.js";

export const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// 출입증 리더기: 문 오른쪽 벽. Nova가 문 앞에 서서 찍으면 초록불이 켜지고 문이 열린다.
export const DESKDOC = []; // Nova 책상 위 결재 서류
// id·greet·begun: 우기와 하는 회의. Nova가 방에 들어가면 begun이 켜지고 방에 회의 그림이 뜬다.
// visit: 우기가 누른 회의실 창 · met: 회의를 했는지 · back: 자리로 돌아가 알릴 것이 있는지 · minutes: 알리지 않은 회의 요약
export const MEET = {
  scanAt: 0,
  open: false,
  log: [],
  away: false,
  wait: [],
  id: null,
  greet: false,
  begun: false,
  visit: null,
  met: false,
  back: false,
  minutes: false,
};
const person = (a, home, aisle, seat) => ({
  id: a.id,
  a,
  home,
  x: home.x,
  y: home.y,
  aisle,
  seat,
  path: [],
  queue: [],
  carrying: false,
  pause: 0,
  idleT: 6 + Math.random() * 14,
  flash: null,
  moving: false,
  say: "",
  status: "",
  dir: 0,
  atSeat: false,
  toSeat: false,
  act: null, // 산책 중에 들른 휴게실 자리 번호
  actAt: 0, // 휴게실 자리에 온 때
  lie: 0, // 누운 정도(0~1)
  eatT: 3 + Math.random() * 6,
  stack: 0,
  gone: false,
  leaving: false,
  offAt: 0,
  arriveAt: 0,
});
export const sprites = SUBJECT_CREW.map((a, i) =>
  person(a, { x: DESKS[i][0] - 52, y: DESKS[i][1] - 40 }, i < 3 ? AISLE_TOP : AISLE_MID, i + 1),
);
export const byId = Object.fromEntries(sprites.map((s) => [s.id, s]));
export const mgr = person(CREW.manager, { x: MGR.x - 68, y: MGR.y - 44 }, AISLE_TOP, 0);
export const people = [mgr, ...sprites];
/** 책상마다 모니터가 놓인 자리. 그릴 때와 누를 때 같이 쓴다. */
export const MONITORS = [
  { id: "manager", x: MGR.x - 47, y: MGR.y + 1 },
  ...sprites.map((sp, i) => ({ id: sp.id, x: DESKS[i][0] - 32, y: DESKS[i][1] + 1 })),
];
export const prev = {},
  seen = new Set(),
  delivered = new Set(),
  sparks = [];
export const winStars = Array.from({ length: 70 }, () => ({
  x: Math.random() * 520,
  y: Math.random() * 66,
  s: Math.random() * 1.4 + 0.4,
  v: Math.random() * 6 + 3,
}));
export const sceneStartedAt = Date.now();
export const states = {}; // Crew마다 지금 무엇을 하는지(움직임 계산용)

/** 출근·휴게·퇴근 흐름 */
export const flow = {
  lastFrame: performance.now(),
  breakId: undefined,
  checkedAt: 0,
  offMode: undefined, // 퇴근한 상태인지
  wasOvertime: false,
  morningTimer: 0,
  boardHold: 0,
  swapT: 40, // 휴게실에서 다음에 자리를 바꿀 때까지
};
export const view = { sc: 1, sy: 1, ox: 0, oy: 0, slack: 0, xb: 764 };
export const rail = { x: -200, v: 0, state: "away", wait: [], inbound: [], hold: 0, tick: 0, riders: 0 };
export const CLD = { on: false, t0: 0, off: 0, say: "", sayUntil: 0, log: [] }; // 주황 크요롱(클로드)
export const KYO = { on: false, t0: 0, off: 0, say: "", sayUntil: 0, log: [] };

// Morning: once everyone is in, Nova says "좋은 아침!", the crew answer, and everyone checks the notice board.
