import { notify } from "../../../core/store.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { gmail } from "../../../platform/gmail.js";
import { QZ_DAY_MAX } from "../../quizzes/service/quizzes.js";
import { askAnalysisAgain } from "../service/daily-mail.js";
import { checkGradeItem, masteryClass, missionControl } from "../service/mission-control.js";

/** 한 주차 분석 보고서: 게이지+결론 → 다시 할 것 → 개념별 숙련도 막대 → 다음 미션 3개 */
export function WeekReport({ block }) {
  const { card, ga } = block;
  return (
    <div className="rp">
      <div className="rp-head">
        <b>교안 {block.week}주차</b>
        {block.title ? `「${block.title}」 · ` : ""}1~{QZ_DAY_MAX}회차 합산
      </div>
      {!card && (
        <p className="gd-wait">
          ⏳ {block.done}/{QZ_DAY_MAX}회차 진행 중 · {QZ_DAY_MAX}회차까지 풀면 합산 성적표가 Nova에게 가고 크요롱에게 분석을
          부탁해요.
        </p>
      )}
      {card && (
        <>
          <div className="rp-top">
            <Gauge
              percent={card.total ? Math.round((100 * card.score) / card.total) : null}
              sub={`${card.score}/${card.total}`}
            />
            <Conclusion block={block} />
          </div>
          <RedoList analysis={ga} />
          <Mastery analysis={ga} />
          <WrongTypes types={ga?.wrongTypes} />
          <NextMissions missions={ga?.missions?.length ? ga.missions : ga?.next} />
          {!ga && <AskAgain block={block} />}
        </>
      )}
    </div>
  );
}

const RADIUS = 46;
const ROUND = 2 * Math.PI * RADIUS;

/** 정답률 원형 게이지 */
const Gauge = ({ percent, sub }) => (
  <div className="rp-gauge" role="img" aria-label={`정답률 ${percent == null ? "없음" : percent + "%"} ${sub}`}>
    <svg viewBox="0 0 112 112" aria-hidden="true">
      <circle className="bg" cx={56} cy={56} r={RADIUS} />
      <circle
        className="fg"
        cx={56}
        cy={56}
        r={RADIUS}
        strokeDasharray={ROUND}
        strokeDashoffset={ROUND * (1 - (percent || 0) / 100)}
      />
    </svg>
    <div className="in">
      <b>{percent == null ? "-" : `${percent}%`}</b>
      <span>{sub}</span>
    </div>
  </div>
);

function Conclusion({ block: { ga, req } }) {
  if (!ga) {
    const why =
      req?.status === "failed"
        ? "요청 메일이 실패해서 다시 보낼게요"
        : req
          ? "크요롱에게 분석을 부탁했어요"
          : "3과목 성적표가 다 모이면 Nova가 한 메일로 요청해요";
    return (
      <div>
        <div className="rp-con wait">⏳ 분석 대기 중 · {why}</div>
      </div>
    );
  }
  const numbers = [ga.score, ga.accuracy].filter(Boolean).join(" · ");
  return (
    <div>
      {ga.conclusion ? <div className="rp-con">{ga.conclusion}</div> : <div className="rp-con wait">결론 한 줄: 분석에 없음</div>}
      {numbers && <div className="rp-sub">크요롱 분석: {numbers}</div>}
    </div>
  );
}

function RedoList({ analysis: ga }) {
  const redo = ga?.redo || [];
  return (
    <div className="gd-redo">
      <h4>
        ✅ 다시 해야 할 것
        {redo.length > 0 && (
          <small>
            {redo.filter((_, i) => ga.checks?.[i]).length}/{redo.length} 완료
          </small>
        )}
      </h4>
      {!ga && <p className="wait">분석 대기 중이에요. 크요롱의 분석이 오면 여기에 체크리스트가 생겨요.</p>}
      {ga && !redo.length && <p className="wait">분석에 다시 할 것이 없어요.</p>}
      {redo.map((text, i) => {
        const on = !!ga.checks?.[i];
        return (
          <label key={i} className={on ? "done" : undefined}>
            <input type="checkbox" checked={on} onChange={(e) => checkGradeItem(ga.id, i, e.target.checked)} />
            <span>{text}</span>
          </label>
        );
      })}
    </div>
  );
}

const ORDER = { red: 0, yel: 1, non: 2, grn: 3 };
const bare = { mastery: null, wrong: null, fix: "", page: "", why: "" };

/** 약한 개념부터, 잘하는 개념까지 */
function masteryRows(ga) {
  const rows = [...(ga.concepts || [])].sort((a, b) => ORDER[masteryClass(a.status)] - ORDER[masteryClass(b.status)]);
  const known = new Set(rows.map((r) => r.name));
  const good = (ga.good || []).filter((name) => !known.has(name)).map((name) => ({ ...bare, name, status: "잘함" }));
  // 크요롱이 개념 표를 안 보냈으면 약한 개념 목록을 막대 없이 보여 준다(숫자는 지어내지 않는다).
  const weak = rows.length
    ? []
    : (ga.weak || []).map((w) => ({ ...bare, name: w.concept, status: w.level || "", why: w.note || "" }));
  return [...weak, ...rows, ...good];
}

function Mastery({ analysis: ga }) {
  const rows = ga ? masteryRows(ga) : [];
  return (
    <div className="gd-sec">
      <h5>개념별 숙련도 · 막대를 누르면 왜 틀렸는지 펼쳐져요</h5>
      {!ga && <p className="gd-wait">⏳ 분석 대기 중</p>}
      {ga && !rows.length && <p className="gd-wait">분석에 개념 정리가 없어요.</p>}
      {rows.length > 0 && (
        <div className="rp-bars">
          {rows.map((r, i) => (
            <MasteryBar key={i} row={r} id={`${ga.id}|${r.name}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function MasteryBar({ row: r, id }) {
  const open = missionControl.why.has(id);
  const toggle = () => {
    if (open) missionControl.why.delete(id);
    else missionControl.why.add(id);
    notify();
  };
  return (
    <button
      type="button"
      className={`rp-bar ${masteryClass(r.status)}${r.why ? "" : " still"}`}
      aria-expanded={open}
      onClick={r.why ? toggle : undefined}
    >
      <div className="l1">
        <span className="nm">{r.name}</span>
        <div className="tr">
          <i style={{ width: `${r.mastery == null ? 0 : Math.max(0, Math.min(100, r.mastery))}%` }} />
        </div>
        <div className="meta">
          <span className="pc">{r.mastery == null ? "" : `${Math.round(r.mastery)}%`}</span>
          {r.wrong != null && <span className="cnt">틀림 {r.wrong}회</span>}
          {r.status && <span className="rp-st">{r.status}</span>}
        </div>
      </div>
      {(r.fix || r.page) && (
        <div className="fix">
          보완: {r.fix || "-"}
          {r.page ? ` (교안 ${/p|쪽|페이지/i.test(r.page) ? r.page : "p." + r.page})` : ""}
        </div>
      )}
      {r.why && (
        <div className="why" hidden={!open}>
          {r.why}
        </div>
      )}
    </button>
  );
}

const WrongTypes = ({ types }) =>
  types?.length > 0 && (
    <div className="gd-sec">
      <h5>틀린 유형</h5>
      <ul className="gd-list">
        {types.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );

const NextMissions = ({ missions }) =>
  missions?.length > 0 && (
    <div className="gd-sec">
      <h5>다음 미션</h5>
      <div className="rp-missions">
        {missions.slice(0, 3).map((text, i) => (
          <div key={i} className="rp-mission">
            <b>MISSION {i + 1}</b>
            <span>{text}</span>
          </div>
        ))}
      </div>
    </div>
  );

/** 분석이 아직 안 왔을 때 크요롱에게 다시 부탁한다. */
function AskAgain({ block }) {
  const props = {
    disabled: !gmail.gm || block.req?.status === "sending",
    title: gmail.gm ? "" : "Gmail에 연결되어야 보낼 수 있어요",
  };
  return (
    <div className="gd-rq">
      <Button {...props} onClick={() => askAnalysisAgain(block.day, false)}>
        크요롱에게 다시 요청
      </Button>
      <Button {...props} onClick={() => askAnalysisAgain(block.day, true)}>
        📞 급하게 요청
      </Button>
    </div>
  );
}
