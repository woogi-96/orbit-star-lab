import { CREW, CREW_LIST, DIVISIONS, STATE_LABEL } from "../../../core/crew.js";
import { closeDrawers } from "../../../core/navigation.js";
import { ui } from "../../../core/store.js";
import { Drawer } from "../../../design-system/components/Drawer.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { MINI } from "../../../design-system/images.js";
import { agentState } from "../../missions/service/missions.js";
import { selectAgent } from "../../talk/service/talk.js";
import "./crew.css";

const WIDTH = 1200;
const ROW = 84;
const CENTER_X = WIDTH / 2;
const DIVISION = { w: 160, h: 58, away: 235 };
const LEAF = { w: 196, h: 58, away: 450 };

/** 조직도: 가운데 Nova, 본부가 가지, Crew가 잎. 누르면 그 Crew와 대화한다. */
export function OrgChart() {
  return (
    <Drawer
      id="orgDrawer"
      label="조직도"
      className="wide orgmap"
      head={
        <>
          <div className="eyebrow">One Crew, Infinite Knowledge</div>
          <h3>Orbit Star Lab 조직도</h3>
        </>
      }
    >
      <div className="drawer-body" id="orgBody">
        {ui.drawer === "orgDrawer" && (
          <>
            <div className="org-map-wrap">
              <OrgMap />
            </div>
            <p className="org-map-note">
              One Crew, Infinite Knowledge · 직원을 누르면 그 직원과 대화할 수 있어요. 오른쪽 위 점은 지금 상태예요(초록 작업 중 ·
              주황 대기열 · 회색 대기).
            </p>
          </>
        )}
      </div>
    </Drawer>
  );
}

const membersOf = (division) => CREW_LIST.filter((a) => a.div === division.id);

/** 본부를 왼쪽과 오른쪽에 고르게 나눈다. 식구가 많은 본부부터, 자리가 덜 찬 쪽에 둔다. */
function splitSides() {
  const sides = { L: { divisions: [], rows: 0 }, R: { divisions: [], rows: 0 } };
  [...DIVISIONS]
    .sort((a, b) => membersOf(b).length - membersOf(a).length)
    .forEach((d) => {
      const side = sides.L.rows <= sides.R.rows ? sides.L : sides.R;
      side.divisions.push(d);
      side.rows += Math.max(1, membersOf(d).length);
    });
  return sides;
}

function OrgMap() {
  const { L, R } = splitSides();
  const height = Math.max(L.rows, R.rows, 3) * ROW + 70;
  const links = [];
  const nodes = [];
  [
    [L, -1],
    [R, 1],
  ].forEach(([side, dir]) => {
    let top = (height - side.rows * ROW) / 2;
    side.divisions.forEach((d) => {
      const crew = membersOf(d);
      const band = Math.max(1, crew.length) * ROW;
      const x = CENTER_X + dir * DIVISION.away;
      const y = top + band / 2;
      links.push({ from: [CENTER_X + dir * 118, height / 2], to: [x - (dir * DIVISION.w) / 2, y], color: d.tone, width: 3 });
      nodes.push(<DivisionBox key={d.id} division={d} x={x} y={y} />);
      crew.forEach((a, i) => {
        const leafX = CENTER_X + dir * LEAF.away;
        const leafY = top + ROW * i + ROW / 2;
        links.push({ from: [x + (dir * DIVISION.w) / 2, y], to: [leafX - (dir * LEAF.w) / 2, leafY], color: d.tone, width: 2 });
        nodes.push(<CrewLeaf key={a.id} crew={a} x={leafX} y={leafY} />);
      });
      top += band;
    });
  });
  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="org-map" role="img" aria-label="Orbit Star Lab 조직도">
      <g className="om-links">
        {links.map((link, i) => (
          <Curve key={i} {...link} />
        ))}
      </g>
      <g>
        {nodes}
        <NovaRoot y={height / 2} />
      </g>
    </svg>
  );
}

function Curve({ from: [x1, y1], to: [x2, y2], color, width }) {
  const middle = (x1 + x2) / 2;
  return (
    <path
      d={`M${x1},${y1} C${middle},${y1} ${middle},${y2} ${x2},${y2}`}
      stroke={color}
      strokeWidth={width}
      fill="none"
      className="om-link"
    />
  );
}

const DivisionBox = ({ division: d, x, y }) => (
  <g className="om-div" transform={`translate(${x - DIVISION.w / 2},${y - DIVISION.h / 2})`} style={tone(d.tone)}>
    <rect width={DIVISION.w} height={DIVISION.h} rx={14} className="om-div-box" />
    <text x={DIVISION.w / 2} y={25} className="om-div-en">
      {d.en}
    </text>
    <text x={DIVISION.w / 2} y={44} className="om-div-ko">
      {d.ko}
    </text>
    <title>{d.desc}</title>
  </g>
);

/** 누르거나 Enter·스페이스로 대화를 여는 그림 */
const talkTo = (id) => {
  const open = () => {
    closeDrawers();
    selectAgent(id, true);
  };
  return {
    tabIndex: 0,
    role: "button",
    onClick: open,
    onKeyDown: (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      open();
    },
  };
};

function CrewLeaf({ crew: a, x, y }) {
  const { state } = agentState(a.id);
  return (
    <g
      className="om-leaf"
      transform={`translate(${x - LEAF.w / 2},${y - LEAF.h / 2})`}
      aria-label={`${a.name} ${a.subj} 대화하기`}
      style={tone(a.tone)}
      {...talkTo(a.id)}
    >
      <rect width={LEAF.w} height={LEAF.h} rx={14} className="om-leaf-box" />
      <rect width={5} height={LEAF.h - 16} x={0} y={8} rx={2.5} className="om-bar" />
      <circle cx={32} cy={LEAF.h / 2} r={22} className="om-ava" />
      <Face crew={a} x={32} y={LEAF.h / 2} radius={21} />
      <text x={58} y={25} className="om-name">
        {a.name}
      </text>
      <text x={58} y={43} className="om-subj">
        {a.subj.length > 11 ? a.subj.slice(0, 11) + "…" : a.subj}
      </text>
      <circle cx={LEAF.w - 14} cy={14} r={5} className={`om-dot ${state}`} />
      <title>{`${a.name} · ${a.subj} — ${STATE_LABEL[state] || state}. 누르면 대화`}</title>
    </g>
  );
}

function Face({ crew, x, y, radius }) {
  const face = MINI[crew.id];
  const k = (radius * 1.66) / face.h;
  const clip = "omf-" + crew.id;
  return (
    <g>
      <clipPath id={clip}>
        <circle cx={x} cy={y} r={radius} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <circle cx={x} cy={y} r={radius} fill="#1b2447" />
        <ellipse cx={x} cy={y + radius} rx={radius * 0.8} ry={radius * 0.5} fill={face.fit} />
        <image href={face.src} x={x - face.cx * k} y={y - radius * 0.9} width={face.w * k} height={face.h * k} />
      </g>
    </g>
  );
}

function NovaRoot({ y }) {
  const nova = CREW.manager;
  const { state } = agentState("manager");
  return (
    <g
      className="om-root"
      transform={`translate(${CENTER_X - 118},${y - 50})`}
      aria-label="Nova 학습 총괄 매니저 대화하기"
      {...talkTo("manager")}
    >
      <rect width={236} height={100} rx={22} className="om-root-box" />
      <text x={118} y={26} className="om-root-lab">
        ORBIT STAR LAB
      </text>
      <text x={118} y={58} className="om-root-name">
        {nova.name}
      </text>
      <text x={118} y={82} className="om-root-subj">
        {`${nova.subj} · ${STATE_LABEL[state] || state}`}
      </text>
      <title>Nova가 업무를 나눠 각 본부 Crew에게 전달하고 결과를 검토합니다. 누르면 대화</title>
    </g>
  );
}
