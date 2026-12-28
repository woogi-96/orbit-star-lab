export const W = 960,
  H = 560;
export const DESKS = [
  [140, 270],
  [330, 270],
  [512, 270],
  [235, 452],
  [500, 452],
  [660, 452],
];
export const AISLE_TOP = 194,
  AISLE_MID = 352,
  AISLE_LOW = 510,
  CORR = 752;
export const MGR = { x: 380, y: 124 };
export const ARCHIVE = { x: 772, y: 104, w: 168, h: 60 };
export const CMDBTN = { x: 772, y: 18, w: 168, h: 60 };
export const PAPERBTN = { x: 84, y: 12, w: 60, h: 72 };
export const LECBTN = { x: 152, y: 12, w: 60, h: 72 };
export const ASTRABTN = { x: 220, y: 12, w: 60, h: 72 };
export const REVIEWBTN = { x: 622, y: 226, w: 124, h: 98 };
export const LOUNGE = { x: 772, y: 346, w: 168, h: 200 };
export const LTABLE = { x: 856, y: 503, rx: 27, ry: 10 },
  SOFA_Y = 448;

// 우기 지시(2026-12-28): 휴게실 자리 일곱. 소파 가운데 하나, 소파 양 끝에 눕는 자리 둘, 간식·음료 기계 앞 둘, 앞쪽 누워 쉬는 의자 둘
export const SEATS = [
  [856, SOFA_Y],
  [819, SOFA_Y],
  [893, SOFA_Y],
  [808, 500],
  [904, 500],
  [806, 522],
  [906, 522],
];
// 자리마다 하는 일: eat 간식, bed 간식 하나 먹고 눕기, chair 기대서 마시다 잠들기. dir은 보는 쪽(eat) 또는 머리 쪽(bed·chair)
export const SPOTS = [
  { use: "eat", dir: 1 },
  { use: "bed", dir: -1, y: 447 },
  { use: "bed", dir: 1, y: 447 },
  { use: "eat", dir: -1 },
  { use: "eat", dir: 1 },
  { use: "chair", dir: -1, y: 526 },
  { use: "chair", dir: 1, y: 526 },
];
// Notice board beside Nova's desk (사내 공지 게시판)
export const NOTICEB = { x: 514, y: 98, w: 232, h: 94 };

// Meeting Station beside Nova's desk: only Nova goes in.
export const MEETB = { x: 96, y: 98, w: 176, h: 92 };

// 우기 지시(2026-12-21): 본부(방)마다 문 하나와 크루증 센서. 들어갈 때는 센서에 크루증을 찍어야 문이 열리고, 나갈 때는 안에서 다가가면 열린다.
// x0~x1·y0: 방 범위와 위쪽 벽. 문은 위쪽 벽(dx: 문 가운데 x)에 있고, Extra Lab만 위쪽 벽이 이름표로 꽉 차서 왼쪽 벽(wx, dy)에 있다.
// rs: 센서가 문 오른쪽(1)인지 왼쪽(-1)인지(왼쪽 벽 문은 1이면 문 위쪽)
export const ROOMS = [
  { id: "kb", x0: 62, x1: 416, y0: 212, dx: 382, rs: -1 },
  { id: "extra", x0: 428, x1: 602, y0: 212, side: "left", wx: 428, dy: 252, rs: 1 },
  { id: "tech", x0: 70, x1: 390, y0: 380, dx: 300, rs: 1 },
  { id: "disc", x0: 410, x1: 760, y0: 380, dx: 446, rs: 1 },
].map((r) => ({ ...r, open: 0, hold: 0, scanAt: -1e9 }));
export const roomOf = (sp) =>
  sp && sp.home ? ROOMS.find((r) => sp.home.x > r.x0 && sp.home.x < r.x1 && sp.home.y > r.y0 && sp.home.y < r.y0 + 60) : null;

// 문 바로 바깥(크루증 찍는 자리)
export const doorOut = (r, sp) => (r.side === "left" ? { x: r.wx - 6, y: r.dy } : { x: r.dx, y: sp.aisle });

// 자리에 오면 책상 왼쪽에 앉는다. 걸어 다니는 길은 그대로 두고, 앉은 만큼(0~1)만 아래로 내려 그린다.
export const SIT = (sp) => (sp.id === "manager" ? 36 : 32) * (sp.sit || 0);
export const RAIL_Y = 540,
  DOCK_X = CORR - 68;

// 우기 지시(2026-12-23): 책상 조명은 크루 옷 색으로 은은하게 켠다.
export const LAMP = {
  manager: "#9a63f0",
  predict: "#4660e6",
  stats: "#2cc4ba",
  sqld: "#3d8bff",
  python: "#3fae5c",
  paper: "#b87643",
  finder: "#f04a2c",
};
export const EAT = ["냠냠", "맛있어요!", "오늘 간식 최고", "바삭바삭", "간식 충전 중", "한 입만 더!"];

// Wide screens: the widened corridor right of Review DB holds two boards (Orbit Mission Control, school D-day).
export const BOARDS = { top: null, low: null };
