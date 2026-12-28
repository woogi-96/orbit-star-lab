import { Button } from "../../../design-system/components/Button.jsx";
import { DraftField } from "../../../design-system/components/fields.jsx";
import { store } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { openCapsule } from "../../capsules/service/capsules.js";
import {
  ANALYSIS_FIELDS,
  ANALYSIS_MARK,
  analysisValue,
  analysisView,
  approvePaper,
  cancelRewrite,
  commitAnalysis,
  rewriteAnalysis,
  submitAnalysis,
} from "../service/analysis.js";
import { deckOf, deckState, makeDeck } from "../service/deck.js";

const VERDICT_CLASS = { ok: "ok", fix: "ng" };

/** 내 논문 분석. 여섯 칸을 써서 제출하면 Scout가 칸마다 검토하고, 우기가 승인하면 정리가 끝난다. */
export function PaperAnalysis({ paper }) {
  return (
    <div className="pl-an">
      <div className="pl-an-title">🔬 내 논문 분석 (9주차 논문 해부도)</div>
      {paper.review && !paper.editing ? <Review paper={paper} /> : <AnalysisForm paper={paper} />}
    </div>
  );
}

function Review({ paper: p }) {
  const { overall, checked, fields, mine } = p.review;
  const approved = p.approved || (p.status || 0) >= 3;
  return (
    <>
      {overall && <p className="pl-an-overall">Scout 총평 · {overall}</p>}
      {checked && <p className="muted pl-an-checked">대조 근거: {checked}</p>}
      {ANALYSIS_FIELDS.map(([key, label], i) => {
        const field = fields?.find((x) => x.key === key) || { verdict: "empty" };
        return (
          <div key={key} className={`qz-q pl-an-q ${VERDICT_CLASS[field.verdict] || "add"}`}>
            <p>
              <b>{i + 1}.</b>
              {label} <span className="qz-mark">{ANALYSIS_MARK[field.verdict] || ""}</span>
            </p>
            <div className="qz-mine">{mine?.[key] || "(빈칸)"}</div>
            {field.feedback && <div className="qz-fb">{field.feedback}</div>}
            {field.evidence && <div className="pl-an-evidence">근거 · {field.evidence}</div>}
            {field.better && field.verdict !== "ok" && (
              <>
                <div className="pl-an-blabel">Scout 수정·보충본</div>
                <div className="qz-ans pl-an-better">{field.better}</div>
              </>
            )}
          </div>
        );
      })}
      <div className="pl-an-acts">
        {approved ? (
          <span className="pl-an-ok">✓ 승인함 · 정리 완료</span>
        ) : (
          <Button kind="primary" onClick={() => approvePaper(p.id)}>
            승인
          </Button>
        )}
        <Button className="tiny" onClick={() => rewriteAnalysis(p.id)}>
          고쳐서 다시 제출
        </Button>
        {approved && <DeckStatus paper={p} />}
      </div>
    </>
  );
}

/** 정리한 논문으로 만든 PPT */
function DeckStatus({ paper: p }) {
  const state = deckState(p);
  const { capsuleId } = deckOf(p) || {};
  if (state === "making") return <span className="muted">📊 Scout가 PPT를 만드는 중…</span>;
  if (state === "done" && !store.scrolls.has(capsuleId)) return <span className="muted">📊 PPT를 만들었어요</span>;
  if (state === "done")
    return (
      <Button className="tiny" onClick={() => openCapsule(capsuleId)}>
        📊 PPT 보기
      </Button>
    );
  return (
    <Button className="tiny" disabled={!runtime.sample} onClick={() => makeDeck(p.id)}>
      📊 PPT {state === "failed" ? "다시 " : ""}만들기
    </Button>
  );
}

function AnalysisForm({ paper: p }) {
  const busy = analysisView.busy.has(p.id);
  const submit = (e) => {
    e.preventDefault();
    submitAnalysis(p);
  };
  return (
    <>
      <p className="muted pl-an-help">
        논문을 읽고 여섯 칸을 채워 Scout에게 제출하세요. Scout가 퀴즈 오답 정리처럼 칸마다 맞음·보충·수정을 표시하고 고친 글을
        보여 줘요. 제출하면 분석 완료, 확인 후 「승인」을 누르면 정리 완료로 넘어가요.
      </p>
      <form className="pl-an-form" onSubmit={submit}>
        {ANALYSIS_FIELDS.map(([key, label, hint], i) => (
          <label key={key} className="pl-an-f">
            <span>
              {i + 1}. {label}
            </span>
            <DraftField
              rows={3}
              placeholder={hint}
              disabled={busy}
              value={analysisValue(p, key)}
              onDraft={(value) => {
                (analysisView.draft[p.id] ||= {})[key] = value;
              }}
              onBlur={() => commitAnalysis(p.id)}
            />
          </label>
        ))}
        <div className="pl-an-acts">
          <Button kind="primary" type="submit" disabled={busy || !runtime.sample}>
            {busy ? "Scout가 읽는 중…" : "Scout에게 제출"}
          </Button>
          {p.editing && p.review && (
            <Button className="tiny" onClick={() => cancelRewrite(p.id)}>
              취소
            </Button>
          )}
          {!runtime.sample && <span className="muted">Claude 연결이 필요해요</span>}
        </div>
      </form>
    </>
  );
}
