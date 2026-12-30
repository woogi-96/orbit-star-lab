import { AISLE_MID, AISLE_TOP, CORR, LTABLE, MGR, SEATS, SOFA_Y } from "./map.js";
import { people, sprites } from "./state.js";

// 휴게실 자리로 가는 길
function toSpot(i) {
  const [x, y] = SEATS[i],
    way = y !== SOFA_Y && x < LTABLE.x ? y : 484;
  return {
    x,
    y,
    spot: i,
    lane: "corr",
    via: [
      { x: CORR, y: way },
      { x, y: way },
    ],
  };
}

// 비어 있는 자리 하나를 고른다
function visit(sp, spots) {
  const free = spots.filter((i) => !people.some((o) => o !== sp && (o.act === i || o.goal === i || (o.atSeat && o.seat === i)))),
    list = free.length ? free : spots;
  sp.goal = list[Math.floor(Math.random() * list.length)];
  return toSpot(sp.goal);
}

// Crew가 걸어가는 곳. 장소마다 설 자리(x, y)와 지나갈 통로(lane)를 준다.
export const PLACES = {
  manager: (sp) => {
    const L = sp.home.x < MGR.x,
      n = sprites.filter((o) => o !== sp && o.review && o.home.x < MGR.x === L).length;
    return { x: MGR.x + (L ? -1 : 1) * (46 + 30 * Math.min(n, 2)), y: 182, lane: AISLE_TOP };
  },
  crew: (sp, target) => ({ x: target.home.x + 34, y: target.aisle, lane: target.aisle }),
  archive: () => ({ x: 752, y: 122 + Math.random() * 40, lane: "corr" }),
  seat: (sp) => toSpot(sp.seat),
  window: () => ({ x: 640, y: AISLE_TOP, lane: AISLE_TOP }),
  podium: () => ({ x: 430, y: AISLE_TOP, lane: AISLE_TOP }),
  // 산책 중에 들르는 휴게실: 간식·음료 기계 앞, 누워 쉬는 자리
  snack: (sp) => visit(sp, [3, 4]),
  rest: (sp) => visit(sp, [5, 6, 1, 2]),
  plant: () => ({ x: 60, y: AISLE_MID, lane: AISLE_MID }),
  door: () => ({ x: CORR, y: 548, lane: "corr" }),
  strip: () => ({ x: 300 + Math.random() * 160, y: AISLE_MID, lane: AISLE_MID }),
  board: (sp, i) => ({ x: 530 + (i || 0) * 30, y: AISLE_TOP, lane: AISLE_TOP }),
  // 우기 지시(2026-12-27): Meeting Station 안에는 초록·주황 크요롱만 나온다. Nova는 문 옆 출입증 기계 앞에 선다.
  // 우기 지시(2026-12-30): 우기와 회의할 때는 Nova가 문 안으로 들어간다.
  meeting: () => ({ x: 290, y: AISLE_TOP, lane: AISLE_TOP }),
  room: () => ({ x: 227, y: AISLE_TOP, lane: AISLE_TOP }),
};
