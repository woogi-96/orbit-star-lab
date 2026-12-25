import { mgr, sprites } from "./state.js";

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

// 소파에 다섯, 탁자 양옆에 둘
export const SEATS = [
  [856, SOFA_Y],
  [829, SOFA_Y],
  [883, SOFA_Y],
  [803, SOFA_Y],
  [909, SOFA_Y],
  [803, 511],
  [909, 511],
];
export const PLACES = {
  manager: (sp) => {
    const L = sp.home.x < MGR.x,
      n = sprites.filter((o) => o !== sp && o.review && o.home.x < MGR.x === L).length;
    return { x: MGR.x + (L ? -1 : 1) * (46 + 30 * Math.min(n, 2)), y: 182, lane: AISLE_TOP };
  },
  crew: (sp, target) => ({ x: target.home.x + 34, y: target.aisle, lane: target.aisle }),
  archive: () => ({ x: 752, y: 122 + Math.random() * 40, lane: "corr" }),
  seat: (sp) => {
    const [x, y] = SEATS[sp.seat];
    const way = y === SOFA_Y ? 484 : x > LTABLE.x ? 484 : y;
    return {
      x,
      y,
      lane: "corr",
      via: [
        { x: CORR, y: way },
        { x, y: way },
      ],
    };
  },
  window: () => ({ x: 640, y: AISLE_TOP, lane: AISLE_TOP }),
  podium: () => ({ x: 430, y: AISLE_TOP, lane: AISLE_TOP }),
  snack: () => ({ x: 806, y: 532, lane: AISLE_LOW }),
  plant: () => ({ x: 60, y: AISLE_MID, lane: AISLE_MID }),
  door: () => ({ x: CORR, y: 548, lane: "corr" }),
  strip: () => ({ x: 300 + Math.random() * 160, y: AISLE_MID, lane: AISLE_MID }),
  board: (sp, i) => ({ x: 530 + (i || 0) * 30, y: AISLE_TOP, lane: AISLE_TOP }),
  meeting: () => ({ x: 227, y: 160, lane: AISLE_TOP }),
};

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
export const SIT = (sp) => (sp === mgr ? 36 : 32) * (sp.sit || 0);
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
export const EAT = ["냠냠", "맛있어요!", "오늘 메뉴 최고", "든든하다", "후식은 뭐예요?", "커피 한 잔"];

// Wide screens: the widened corridor right of Review DB holds two boards (Orbit Mission Control, school D-day).
export const BOARDS = { top: null, low: null };
