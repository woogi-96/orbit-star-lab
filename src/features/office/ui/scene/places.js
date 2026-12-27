import { AISLE_LOW, AISLE_MID, AISLE_TOP, CORR, LTABLE, MGR, SEATS, SOFA_Y } from "./map.js";
import { sprites } from "./state.js";

// Crew가 걸어가는 곳. 장소마다 설 자리(x, y)와 지나갈 통로(lane)를 준다.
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
  // 우기 지시(2026-12-27): Meeting Station 안에는 초록·주황 크요롱만 나온다. Nova는 문 옆 출입증 기계 앞에 선다.
  meeting: () => ({ x: 290, y: AISLE_TOP, lane: AISLE_TOP }),
};
