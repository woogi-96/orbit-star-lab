// 카드 그림: 교안 제목에 맞는 간단한 선 그림(장식). SVG 안쪽 코드만 적는다.
export const LECTURE_ART = {
  bars: `<path class="f" d="M20 86V60h12v26zM42 86V46h12v40zM64 86V54h12v32zM140 86V40h12v46zM162 86V26h12v60zM184 86V34h12v52z"/><path d="M14 70L48 50 78 58 112 36 142 42 194 12M182 13l12-1-3 12"/>`,
  scatter: `<path class="d" d="M24 6v82h176"/><path d="M30 80L192 18"/><g class="p"><circle cx="44" cy="70" r="3"/><circle cx="58" cy="78" r="2.4"/><circle cx="72" cy="58" r="3"/><circle cx="90" cy="64" r="2.4"/><circle cx="104" cy="46" r="3.4"/><circle cx="122" cy="52" r="2.4"/><circle cx="138" cy="32" r="3"/><circle cx="156" cy="40" r="2.4"/><circle cx="172" cy="20" r="3"/></g>`,
  wave: `<path class="d" d="M4 50h208" stroke-dasharray="3 4"/><path d="M4 74C40 74 48 18 84 18s52 62 88 62 30-30 40-34"/><path class="d" d="M4 62C40 62 56 38 88 38s48 28 84 28 32-14 40-18"/>`,
  expo: `<path class="d" d="M24 6v82h176M60 88V20M100 88V20M140 88V20M180 88V14M24 66h176M24 44h176M24 22h176" stroke-dasharray="1 7"/><path class="f" d="M24 86C100 82 150 52 196 10v78H24z"/><path d="M24 86C100 82 150 52 196 10"/>`,
  series: `<path class="d" d="M20 6v82h184"/><path d="M20 66l14-14 14 16 14-28 16 26 16-20 16 24 16-34 16 22 16-26 16 14 18-32"/><path class="d" d="M20 76l20-10 22 8 24-16 26 8 26-18 24 6 34-22"/>`,
  split: `<rect class="f" x="22" y="38" width="44" height="20" rx="4"/><rect class="f" x="148" y="10" width="44" height="20" rx="4"/><rect class="f" x="148" y="66" width="44" height="20" rx="4"/><path d="M66 48h26C118 48 114 20 148 20M92 48C118 48 114 76 148 76"/><circle class="p" cx="92" cy="48" r="3"/>`,
  bell: `<path class="f" d="M14 84C70 84 76 14 108 14s38 70 94 70z"/><path d="M14 84C70 84 76 14 108 14s38 70 94 70M108 14v70"/><path class="d" d="M8 84h200M74 84V56M142 84V56" />`,
  box: `<path class="d" d="M12 88h196"/><path d="M50 14v14M50 62v14M108 8v12M108 50v18M166 24v14M166 72v10M34 44h32M92 34h32M150 54h32"/><rect class="f" x="34" y="28" width="32" height="34" rx="3"/><rect class="f" x="92" y="20" width="32" height="30" rx="3"/><rect class="f" x="150" y="38" width="32" height="34" rx="3"/>`,
  dummy: `<path class="d" d="M24 6v82h176"/><path d="M28 78L190 40M28 50L190 12"/><g class="p"><circle cx="56" cy="68" r="2.8"/><circle cx="98" cy="64" r="2.8"/><circle cx="146" cy="46" r="2.8"/><circle cx="64" cy="38" r="2.8"/><circle cx="112" cy="34" r="2.8"/><circle cx="160" cy="16" r="2.8"/></g>`,
  logit: `<path class="d" d="M20 14h184M20 82h184" stroke-dasharray="3 4"/><path d="M20 80C104 80 98 16 204 16"/><g class="p"><circle cx="38" cy="82" r="3"/><circle cx="62" cy="82" r="3"/><circle cx="90" cy="82" r="3"/><circle cx="128" cy="14" r="3"/><circle cx="156" cy="14" r="3"/><circle cx="184" cy="14" r="3"/></g>`,
  net: `<path class="d" d="M46 20L106 14 170 30M46 20L106 48 170 30M46 72L106 48 170 66M46 72L106 82 170 66M46 20L106 82M46 72L106 14"/><g class="p"><circle cx="46" cy="20" r="6"/><circle cx="46" cy="72" r="6"/><circle cx="106" cy="14" r="6"/><circle cx="106" cy="48" r="6"/><circle cx="106" cy="82" r="6"/><circle cx="170" cy="30" r="6"/><circle cx="170" cy="66" r="6"/></g>`,
  sheet: `<rect class="f" x="26" y="14" width="164" height="72" rx="5"/><path d="M26 32h164M26 50h164M26 68h164M67 14v72M108 14v72M149 14v72"/><path class="p" d="M71 36h33v10H71zM112 54h33v10h-33zM153 36h33v10h-33z"/>`,
  db: `<path class="f" d="M72 20v54c0 8 16 14 36 14s36-6 36-14V20z"/><ellipse cx="108" cy="20" rx="36" ry="11"/><path d="M72 20v54c0 8 16 14 36 14s36-6 36-14V20M72 38c0 8 16 13 36 13s36-5 36-13M72 56c0 8 16 13 36 13s36-5 36-13"/>`,
  join: `<circle class="f" cx="86" cy="48" r="34"/><circle class="f" cx="130" cy="48" r="34"/><circle cx="86" cy="48" r="34"/><circle cx="130" cy="48" r="34"/>`,
  erd: `<rect class="f" x="18" y="16" width="56" height="40" rx="4"/><rect class="f" x="142" y="10" width="56" height="34" rx="4"/><rect class="f" x="142" y="56" width="56" height="30" rx="4"/><path d="M18 28h56M142 21h56M142 67h56M74 36h34V28h34M108 36v36h34"/>`,
  code: `<rect class="f" x="28" y="10" width="160" height="78" rx="7"/><path class="d" d="M28 26h160"/><g class="p"><circle cx="38" cy="18" r="2.2"/><circle cx="46" cy="18" r="2.2"/><circle cx="54" cy="18" r="2.2"/></g><path d="M44 40l12 9-12 9M66 60h30M110 40h54M110 52h38M110 64h46"/>`,
};

// 위에서부터 보고 처음 맞는 그림을 쓴다.
const RULES = [
  ["sheet", (e) => e.source === "xlsx"],
  ["join", (e) => e.source !== "sql" && /JOIN|외래키/i.test(e.title)],
  ["erd", (e) => e.source === "sql"],
  ["db", (e) => e.agent === "sqld"],
  ["dummy", (e) => /더미/.test(e.title)],
  ["net", (e) => /앙상블|모형|비지도/.test(e.title)],
  ["logit", (e) => /로지스틱|분류/.test(e.title)],
  ["box", (e) => /모집단|평균 비교/.test(e.title)],
  ["split", (e) => /분할/.test(e.title)],
  ["expo", (e) => /지수평활/.test(e.title)],
  ["series", (e) => /시계열/.test(e.title)],
  ["wave", (e) => /이동평균/.test(e.title)],
  ["scatter", (e) => /회귀|변수 간|데이터와 통계/.test(e.title)],
  ["bell", (e) => /분포|확률|추론|가설/.test(e.title)],
  ["code", (e) => e.agent === "python" && !/통계|EDA/.test(e.title)],
];

export const lectureArt = (lecture) => LECTURE_ART[RULES.find(([, fits]) => fits(lecture))?.[0] || "bars"];
