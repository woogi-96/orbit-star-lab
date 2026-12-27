import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { CENTER } from "../../library/service/center.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { analysisReviewPrompt } from "../prompts.js";
import { readPaperText } from "../repository.js";
import { deckTick } from "./deck.js";
import { approveMsg, updatePaper } from "./papers.js";
import { studyPaper } from "./study.js";

// Scout's paper-analysis method, taken from the owner's private notes (CENTER.scout).
export const scoutMethod = () => `

${CENTER.scout}

[분석 검토 — 우기가 쓴 논문 분석을 주면]
위 분석법을 기준으로 우기의 분석을 한 줄씩 확인한다. 원문 논문도 주어졌으면 숫자·변수·방법을 원문과 대조한다.
- 잘한 점 2~3개.
- 고칠 부분: 표 | 우기가 쓴 내용 | 고칠 점 | 이렇게 고치기 | 이유 |. 척도 판단, 독립·종속 구분, 방법 선택, p값과 효과 크기 해석, 숫자 옮김, 용어를 특히 본다. 틀린 것이 없으면 억지로 만들지 않는다.
- 빠진 부분: 해부도 6요소(연구 질문·자료·변수와 척도·분석 방법·결과·해석과 한계)와 점검표 중 빠진 것.
- 마지막에 고친 분석 전문(우기 글의 말투와 구성은 살리고 고칠 곳만 고침).

[그림 규칙 — Scout만 그린다]
논문 분석에는 그림을 넣고, 우기가 그림을 부탁하면 그린다. 그림은 \`\`\`svg 코드 블록 하나에 <svg> 하나로 쓴다. viewBox="0 0 960 540", 배경 흰색, 글꼴 font-family="Apple SD Gothic Neo, Noto Sans KR, sans-serif", 글자 크기 16~22. 색은 교안처럼 남색 #1f2a5a(제목 칸·번호 원), 주황 #d9692f(핵심 칸: 변수와 척도·분석 방법, 연한 배경 #fbe9df), 연한 파랑 #eef1f8 칸, 테두리 #5b7bc4. 둥근 사각형(rx 10)과 화살표로 단계를 잇고, 칸 안 글자는 칸을 넘지 않게 짧게 줄을 나눈다. script·foreignObject·외부 이미지·링크는 쓰지 않는다. 그림 위나 아래에 "그림 1. …" 설명을 한 줄 쓴다. 해부도 그림은 왼쪽 남색 라벨(자료·변수와 척도·분석 방법·결과) + 오른쪽 내용 칸, 분석 흐름 그림은 번호 원이 달린 칸 3~6개를 왼쪽에서 오른쪽 화살표로 잇는다.`;

// 우기's own paper analysis: 읽음 완료 → Scout asks for it → 분석 완료 opens six boxes → Scout reviews → 승인 = 정리 완료.
export const ANALYSIS_FIELDS = [
  ["q", "연구 질문", "원인과 결과의 관계를 어떻게 설정했나"],
  ["data", "자료", "대상 · 표본 수 · 수집 방법"],
  ["vars", "변수와 척도", "결과·원인 변수와 측정 수준(명목·서열·등간·비율)"],
  ["method", "분석 방법", "척도에 맞는 통계기법, 분석 순서"],
  ["result", "결과", "계수 · p값 · 효과 크기 · 설명력"],
  ["limit", "해석과 한계", "일반화 범위와 연구의 한계"],
];
export const ANALYSIS_MARK = { ok: "✓ 맞음", add: "＋ 보충", fix: "✗ 수정", empty: "○ 빈칸" };
export const analysisView = { busy: new Set(), err: {}, hint: {}, draft: {} };
export const analysisValue = (p, k) => analysisView.draft[p.id]?.[k] ?? p.analysis?.[k] ?? "";

export function commitAnalysis(id) {
  const p = store.papers.get(id),
    d = analysisView.draft[id];
  if (!p || !d) return p;
  p.analysis = { ...(p.analysis || {}), ...d };
  p.updatedAt = nowIso();
  updatePaper(p);
  return p;
}

// 무엇과 대조했는지는 Claude의 말이 아니라 실제로 쌓은 자료로 적는다.
const checkedBy = (study) =>
  study.level === "full"
    ? `원문 (${study.from})${study.cut ? " · 글이 길어 앞부분만 읽음" : ""}`
    : `초록과 상세 페이지만 확인, 원문은 아직 못 봄${study.sources?.length ? ` (${study.sources.map((s) => s.title).join(", ")})` : ""}`;

async function reviewAnalysis(id) {
  let p = commitAnalysis(id) || store.papers.get(id);
  if (!p || !runtime.sample || analysisView.busy.has(id)) return;
  analysisView.busy.add(id);
  analysisView.err[id] = "";
  notify();
  scene.say("paper", "우기 논문 분석 읽는 중…", null);
  try {
    // 원문 자료를 먼저 갖춘다(읽는 중이면 끝나기를 기다린다). 자료가 없을 때만 검토하면서 검색한다.
    await studyPaper(id);
    p = store.papers.get(id) || p;
    const study = p.study?.facts && Object.keys(p.study.facts).length ? p.study : null;
    const original = study?.level === "full" ? await readPaperText(id).catch(() => null) : null;
    const lim = await runtime.sample.limits?.().catch(() => null),
      web = !study && !!lim?.webSearch;
    const mine = Object.fromEntries(ANALYSIS_FIELDS.map(([k]) => [k, String(p.analysis?.[k] || "").trim()]));
    const prompt = analysisReviewPrompt({ p, web, mine, study, original: original?.text });
    const res = await runtime.sample.json(prompt, { cache: false, ...(web ? { webSearch: true } : {}) });
    const fields = ANALYSIS_FIELDS.map(([k]) => {
      const f = (Array.isArray(res?.fields) ? res.fields : []).find((x) => x?.key === k) || {};
      const v = ["ok", "add", "fix", "empty"].includes(f.verdict) ? f.verdict : mine[k] ? "add" : "empty";
      return {
        key: k,
        verdict: v,
        feedback: String(f.feedback || "").slice(0, 1500),
        better: String(f.better || "").slice(0, 3000),
        ...(f.evidence ? { evidence: String(f.evidence).slice(0, 400) } : {}),
      };
    });
    p = store.papers.get(id) || p;
    p.review = {
      overall: String(res?.overall || "").slice(0, 1500),
      checked: study ? checkedBy(study) : String(res?.checked || "").slice(0, 300),
      fields,
      mine,
      at: nowIso(),
    };
    p.editing = false;
    p.approved = false;
    if ((p.status || 0) < 2) p.status = 2;
    if (p.status > 2) p.status = 2;
    p.updatedAt = nowIso();
    updatePaper(p);
    delete analysisView.draft[id];
    const nFix = fields.filter((f) => f.verdict === "fix").length,
      nAdd = fields.filter((f) => f.verdict === "add" || f.verdict === "empty").length;
    postMessage({
      agent: "paper",
      role: "agent",
      text: `[Lunaria 분석 검토] 「${p.title}」 분석을 읽었어요. ${nFix || nAdd ? [nFix ? `고칠 칸 ${nFix}개` : "", nAdd ? `보충할 칸 ${nAdd}개` : ""].filter(Boolean).join(", ") + "가 있어요." : "여섯 칸 모두 잘 썼어요!"} Lunaria에서 칸마다 제 수정본을 보고, 괜찮으면 「승인」을 눌러 주세요.`,
    });
    setHandUp("paper", true);
    scene.say("paper", "분석 검토 완료!", "ok");
  } catch (e) {
    analysisView.err[id] = `Scout가 검토하지 못했어요 (${e?.message || e}). 잠시 뒤 다시 제출해 주세요.`;
    scene.say("paper", "검토 실패 · 다시 제출해 주세요", "err");
  } finally {
    analysisView.busy.delete(id);
    notify();
  }
}

/** 여섯 칸을 Scout에게 낸다. */
export function submitAnalysis(paper) {
  if (ANALYSIS_FIELDS.some(([key]) => String(analysisValue(paper, key)).trim())) {
    delete analysisView.hint[paper.id];
    reviewAnalysis(paper.id);
    return;
  }
  analysisView.err[paper.id] = "한 칸 이상 적어 주세요.";
  notify();
}

/** Scout의 검토를 받아들이고 정리를 끝낸다. */
export function approvePaper(id) {
  const paper = store.papers.get(id);
  Object.assign(paper, { status: 3, approved: true, updatedAt: nowIso() });
  updatePaper(paper);
  approveMsg(paper);
  deckTick();
  notify();
}

/** 검토받은 분석을 고쳐서 다시 낸다. */
export function rewriteAnalysis(id) {
  const paper = store.papers.get(id);
  paper.editing = true;
  analysisView.draft[id] = { ...paper.review.mine, ...paper.analysis };
  notify();
}

export function cancelRewrite(id) {
  store.papers.get(id).editing = false;
  delete analysisView.draft[id];
  notify();
}
