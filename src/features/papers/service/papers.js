import { newId } from "../../../core/ids.js";
import { openDialog } from "../../../core/navigation.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { removePaper, writePaperDoc } from "../repository.js";
import { analysisView } from "./analysis.js";
import { STUDY_LEVEL, studyPaper } from "./study.js";

// 우기 지시(2026-12-28): 읽기 → 읽는 중 → (읽음 완료) 분석 중 → (Scout에게 제출) 분석 완료 → (승인) 정리 완료
export const PAPER_STAGES = ["안 읽음", "읽는 중", "분석 중", "분석 완료", "정리 완료"];
export const STAGE = { unread: 0, reading: 1, writing: 2, submitted: 3, settled: 4 };
/** 지금 단계. 저장된 값은 status(0 읽기 전 · 1 읽음 · 2 검토받음 · 3 승인)와 reading, review다. */
export function stageOf(p) {
  const status = p.status || 0;
  if (status >= 3) return STAGE.settled;
  if (analysisView.busy.has(p.id) || (status && p.review && !p.editing)) return STAGE.submitted;
  if (status) return STAGE.writing;
  return p.reading ? STAGE.reading : STAGE.unread;
}
export const PAPER_HINT = `\n논문 서재(Lunaria): 우기의 자료(<학습자료>)나 메시지에 실제로 나온 논문만 "papers" 배열에 넣는다. 인터넷에 접속할 수 없으니 자료에 없는 논문을 지어내지 않는다(없으면 빈 배열). 형식: "papers":[{"title":"","authors":"","year":"","venue":"","link":"자료에 PDF 주소·논문 페이지 주소·DOI가 있을 때만 https 주소(DOI는 https://doi.org/ 뒤에 붙임)","summary":"3문장 요약","method":"연구방법","findings":"주요 결과","keywords":["",""]}]. 논문 정리는 서재에 들어가므로 capsule에는 검색 전략이나 비교 메모만 쓰고, 쓸 것이 없으면 capsule은 null로 둔다. 데이터를 정리한 엑셀 표·CSV·파이썬 코드처럼 논문이 아닌 파일은 capsule의 file_type을 xlsx(마크다운 표, '### 시트이름' 아래 표)·csv·py로 정해 만든다. 이런 파일은 Lunaria가 아니라 StarCapsule에 올라가 우기가 내려받는다. 출처(기관·URL·기준 시점)를 꼭 적는다.`;
// justFiled: 방금 논문을 꽂아 벽의 서재가 잠깐 빛난다
export const paperView = { filter: "all", q: "", open: new Set(), justFiled: false };
export const normalizeTitle = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, "");

// Scout: 우기가 Orbit Talk로 논문을 찾아 달라고 하면 웹 검색으로 논문 사이트를 찾아 하이퍼링크 목록으로 답한다.
export const PAPER_ASK_RE = /논문|paper|선행\s*연구|문헌|학술|저널|journal|아티클|article|학위/i;
const PAPER_FIND_RE = /찾아|찾기|찾을|검색|리스트|목록|추천|모아|골라|\d+\s*편|몇\s*편/;
const PAPER_WORK_RE = /분석해|분석을|분석\s*(좀|부탁|해\s*줘)|검토|첨삭|리뷰|피드백|수정할|고쳐|고칠|요약|해부|읽고/;
export const paperFindAsk = (g, material) =>
  PAPER_ASK_RE.test(g) && PAPER_FIND_RE.test(g) && !PAPER_WORK_RE.test(g) && !String(material || "").trim();
export const linkSafe = (u) => {
  const t = String(u || "").trim();
  return /^https:\/\/[^\s<>"']+$/.test(t) ? t.replace(/\(/g, "%28").replace(/\)/g, "%29") : "";
};

export function savePapers(run, task, list) {
  let n = 0;
  const have = new Set([...store.papers.values()].filter((p) => p.kind !== "memo").map((p) => normalizeTitle(p.title)));
  (Array.isArray(list) ? list : []).slice(0, 20).forEach((x) => {
    const title = String(x?.title || "")
      .trim()
      .slice(0, 300);
    if (!title || have.has(normalizeTitle(title))) return;
    have.add(normalizeTitle(title));
    const link = String(x.link || x.url || "").trim();
    const d = {
      kind: "paper",
      title,
      authors: String(x.authors || "").slice(0, 300),
      year: String(x.year || "").slice(0, 10),
      venue: String(x.venue || "").slice(0, 200),
      link: /^https:\/\//.test(link) ? link.slice(0, 500) : "",
      summary: String(x.summary || "").slice(0, 1500),
      method: String(x.method || "").slice(0, 800),
      findings: String(x.findings || "").slice(0, 1000),
      keywords: (Array.isArray(x.keywords) ? x.keywords : []).map(String).slice(0, 8),
      status: 0,
      by: task.agent,
      missionId: run.m.id,
      createdAt: nowIso(),
    };
    const id = newId();
    store.papers.set(id, { ...d, id });
    writePaperDoc(id, d);
    n++;
  });
  if (n) {
    paperView.justFiled = true;
    setTimeout(() => {
      paperView.justFiled = false;
    }, 15000);
    task.steps.push({ t: nowIso(), text: `🌙 논문 ${n}편을 Lunaria에 정리` });
    scene.say(task.agent, `논문 ${n}편 Lunaria에 담았어요`, "ok");
  }
  notify();
  return n;
}

export function paperMemo(run, task, parts) {
  if (!parts.length) return;
  const d = {
    kind: "memo",
    title: parts
      .map((p) => p.title)
      .join(" · ")
      .slice(0, 200),
    content: parts
      .map((p) => (parts.length > 1 ? `### ${p.title}\n` : "") + p.content)
      .join("\n\n")
      .slice(0, 60000),
    status: 0,
    by: task.agent,
    missionId: run.m.id,
    createdAt: nowIso(),
  };
  const id = newId();
  store.papers.set(id, { ...d, id });
  writePaperDoc(id, d);
  task.memo = true;
  task.steps.push({ t: nowIso(), text: "🌙 Scout 메모를 Lunaria에 저장" });
}
export const paperUrl = (p) =>
  /^https:\/\//.test(p.link || "") ? p.link : `https://scholar.google.com/scholar?q=${encodeURIComponent(p.title)}`;
export const updatePaper = (p) => {
  const { id, ...d } = p;
  writePaperDoc(id, d);
};

const FACT_NAME = { q: "질문", data: "자료", vars: "변수", method: "방법", result: "결과", limit: "한계" };
const studyText = (p) =>
  p.study?.facts && Object.keys(p.study.facts).length
    ? `\n   Scout가 읽고 쌓은 자료(${STUDY_LEVEL[p.study.level]}): ${Object.entries(FACT_NAME)
        .filter(([key]) => p.study.facts[key])
        .map(([key, name]) => `${name} ${p.study.facts[key].text.slice(0, 300)}`)
        .join(" / ")}`
    : "";

// Scout sees what is on 우기's Lunaria shelf (so "4편 중 쉬운 것" works).
export function lunariaText() {
  const ps = [...store.papers.values()]
    .filter((p) => p.kind !== "memo")
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  if (!ps.length) return "\n\n[Lunaria 서재] 지금은 논문이 한 편도 없다.";
  return (
    `\n\n[Lunaria 서재 — 지금 우기의 서재에 올라가 있는 논문 ${ps.length}편. 우기가 "Lunaria 논문", "그 ${ps.length}편", "n번 논문"이라고 하면 이 목록이다. 이 목록의 논문은 "없다"고 하지 않는다. 서지·요약은 여기 적힌 것만 쓰고, 원문 내용이 필요하면 제목을 눌러 논문 사이트에서 확인하라고 안내한다]\n` +
    ps
      .map(
        (p, i) =>
          `${i + 1}. 「${p.title}」 ${[p.authors, p.year, p.venue].filter(Boolean).join(" · ")}${p.link ? ` · ${p.link}` : ""} · 진행: ${PAPER_STAGES[stageOf(p)]}${p.summary ? `\n   요약: ${String(p.summary).slice(0, 500)}` : ""}${p.method ? `\n   방법: ${String(p.method).slice(0, 300)}` : ""}${p.findings ? `\n   결과: ${String(p.findings).slice(0, 300)}` : ""}${studyText(p)}${p.review ? `\n   우기의 해부도 분석: Scout 검토 ${p.approved ? "후 승인(정리 완료)" : "완료, 승인 전"}` : p.analysis && Object.values(p.analysis).some((v) => String(v).trim()) ? "\n   우기의 해부도 분석: 작성 중" : ""}`,
      )
      .join("\n")
  );
}

const savePaper = (p, part) => {
  Object.assign(p, part, { updatedAt: nowIso() });
  updatePaper(p);
  notify();
};

/** 「읽기」: 논문을 열고 읽는 중이 된다. */
export const startReading = (p) => savePaper(p, { reading: true, readingAt: nowIso(), nudgedAt: "" });

/** 「읽음 완료」: 분석 중으로 넘어가 여섯 칸이 열리고, Scout도 이 논문을 찾아 읽는다. */
export function finishReading(p) {
  paperView.open.add(p.id);
  savePaper(p, { reading: false, status: 1 });
  postMessage({
    agent: "paper",
    role: "agent",
    text: `[Lunaria] 「${p.title}」 다 읽으셨군요! 이제 분석할 차례예요. Lunaria에서 이 논문 아래에 1. 연구 질문 · 2. 자료 · 3. 변수와 척도 · 4. 분석 방법 · 5. 결과 · 6. 해석과 한계 칸을 열어 두었어요. 저도 이 논문을 찾아 읽고 자료를 쌓아 둘게요. 다 적어서 제출하면 그 자료와 대조해서 틀린 곳과 보충할 곳을 고쳐 드릴게요.`,
  });
  setHandUp("paper", true);
  scene.say("paper", "분석 내용 기다릴게요!", "ok");
  studyPaper(p.id);
}

/** 잘못 눌렀을 때 한 단계 앞으로 돌아간다. 적어 둔 분석과 검토는 지우지 않는다. */
export function stepBack(p) {
  const stage = stageOf(p);
  if (stage === STAGE.reading) savePaper(p, { reading: false });
  if (stage === STAGE.writing) savePaper(p, { reading: true, readingAt: nowIso(), nudgedAt: "", status: 0 });
  if (stage === STAGE.settled) savePaper(p, { status: 2, approved: false });
}

export function approveMsg(p) {
  postMessage({
    agent: "paper",
    role: "agent",
    text: `[Lunaria] 「${p.title}」 분석을 승인하셨어요. 정리 완료! 🌙 정리한 내용은 PPT로 만들어 StarCapsule에 올릴게요. 다음 논문은 「읽기」를 눌러 시작해 주세요.`,
  });
  scene.say("paper", "정리 완료 🌙", "ok");
}

export function openPapers() {
  openDialog("paperPanel");
  notify();
}

/** 우기가 제목만 적어 서재에 넣는다. 이미 있으면 넣지 않는다. */
export function addPaper(title) {
  const exists = [...store.papers.values()].some((p) => p.kind !== "memo" && normalizeTitle(p.title) === normalizeTitle(title));
  if (!title || exists) return;
  const id = newId();
  const paper = {
    kind: "paper",
    title: title.slice(0, 300),
    authors: "",
    year: "",
    venue: "",
    link: "",
    summary: "",
    method: "",
    findings: "",
    keywords: [],
    status: 0,
    by: "me",
    createdAt: nowIso(),
  };
  store.papers.set(id, { ...paper, id });
  writePaperDoc(id, paper);
  notify();
}

export function deletePaper(id) {
  store.papers.delete(id);
  removePaper(id);
  notify();
}

export function setPaperLink(paper, link) {
  paper.link = link;
  paper.updatedAt = nowIso();
  updatePaper(paper);
  notify();
}
