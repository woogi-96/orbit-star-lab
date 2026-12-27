import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsuleRecord } from "../../capsules/service/capsules.js";
import { PAPER_DECK } from "../../files/service/paper-pptx.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { paperDeckPrompt } from "../prompts.js";
import { ANALYSIS_FIELDS } from "./analysis.js";
import { updatePaper } from "./papers.js";

// 우기 지시(2026-12-27): 분석을 승인해 정리 완료가 된 논문은 Scout가 PPT로 만들어 StarCapsule에 결재를 올린다.
// 문서: papers/{id}.deck = { for: 승인한 검토의 at, state: "making"|"done"|"failed", at, capsuleId }
const STALE = 15 * 60000; // 만들다가 페이지가 닫혔으면 이만큼 뒤에 다시 만든다
const running = new Set();

const line = (x, max) =>
  String(x ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const cell = (x) => line(x, 80).replace(/\|/g, "/") || "-";

/** 이 검토로 만든 PPT의 상태. 다시 제출해 새로 검토받으면 처음부터 다시 만든다. */
export const deckOf = (p) => (p.deck && p.review && p.deck.for === p.review.at ? p.deck : null);
const isMaking = (deck) => deck?.state === "making" && Date.now() - Date.parse(deck.at) < STALE;
export const deckState = (p) => (running.has(p.id) || isMaking(deckOf(p)) ? "making" : deckOf(p)?.state);

/** 우기가 승인한 여섯 칸: 맞은 칸은 우기의 글, 나머지는 Scout가 고친 글 */
export const approvedFields = ({ review }) =>
  ANALYSIS_FIELDS.map(([key, label]) => {
    const f = review.fields.find((x) => x.key === key) || {};
    const mine = String(review.mine?.[key] || "").trim();
    return { label, text: f.verdict === "ok" ? mine || f.better : f.better || mine, evidence: f.evidence || "" };
  }).filter((f) => f.text);

/** Claude가 정한 슬라이드를 PPT가 되는 마크다운으로 바꾼다. */
export function deckMarkdown(p, slides) {
  const about = [
    ["저자", p.authors],
    ["발표", [p.year, p.venue].filter(Boolean).join(" · ")],
    ["대조 근거", p.review.checked],
    ["주소", p.link],
  ].filter(([, value]) => value);
  const pages = (Array.isArray(slides) ? slides : [])
    .slice(0, 12)
    .map((s) => {
      const points = (Array.isArray(s?.points) ? s.points : [])
        .map((x) => line(x, 140))
        .filter(Boolean)
        .slice(0, 6);
      const rows = (Array.isArray(s?.table) ? s.table : []).filter(Array.isArray).slice(0, 9);
      const width = Math.min(4, Math.max(0, ...rows.map((r) => r.length)));
      const table =
        rows.length > 1 ? rows.map((r) => `| ${Array.from({ length: width }, (_, i) => cell(r[i])).join(" | ")} |`) : [];
      if (table.length) table.splice(1, 0, `|${" --- |".repeat(width)}`);
      const message = line(s?.message, 60).replace(/^[-*•#|]+\s*/, "");
      return {
        title: line(s?.title, 40),
        lead: message,
        body: [...points.map((x) => `- ${x}`), ...(table.length ? ["", ...table] : [])],
      };
    })
    .filter((s) => s.title && s.body.length);
  if (pages.length < 3) throw new Error("슬라이드 내용이 모자라요");
  return [
    `## 논문 소개\n${about.map(([name, value]) => `- ${name}: ${line(value, 200)}`).join("\n")}`,
    ...pages.map((s) => `## ${s.title}\n${s.lead ? `${s.lead}\n` : ""}${s.body.join("\n")}`),
  ].join("\n\n");
}

const mark = (id, part) => {
  const p = store.papers.get(id);
  if (!p) return;
  p.deck = { ...part, at: nowIso() };
  updatePaper(p);
  notify();
};

export async function makeDeck(id) {
  const p = store.papers.get(id);
  if (!p?.review || !runtime.sample || running.has(id)) return;
  const made = p.review.at;
  running.add(id);
  mark(id, { for: made, state: "making" });
  scene.say("paper", "논문 PPT 만드는 중…", null);
  try {
    const res = await runtime.sample.json(paperDeckPrompt({ p, fields: approvedFields(p) }), { cache: false });
    const title = `논문 정리 - ${p.title.replace(/\s*\([A-Za-z][^()]*\)\s*$/, "")}`.slice(0, 120);
    const content = deckMarkdown(p, res?.slides);
    if (!store.papers.has(id)) return; // 그사이 우기가 서재에서 뺐다
    const capsule = {
      id: newId(),
      agent: "paper",
      title,
      kind: PAPER_DECK,
      ext: "pptx",
      isFile: true,
      filename: `${safeName(title)}.pptx`,
      content,
      createdAt: nowIso(),
      review: "pending",
      note: "승인한 논문 분석으로 만든 발표 자료예요. 승인하면 PPT로 받을 수 있어요.",
    };
    saveCapsuleRecord(capsule);
    mark(id, { for: made, state: "done", capsuleId: capsule.id });
    postMessage({
      agent: "paper",
      role: "agent",
      text: `[논문 PPT] 「${p.title}」 정리한 내용을 PPT로 만들어 StarCapsule에 올렸어요. 확인하고 승인하면 받을 수 있어요.`,
      capsuleIds: [capsule.id],
    });
    setHandUp("paper", true);
    scene.say("paper", "논문 PPT 결재 부탁해요!", "ok");
  } catch (e) {
    mark(id, { for: made, state: "failed" });
    postMessage({
      agent: "paper",
      role: "agent",
      text: `[논문 PPT] 「${p.title}」 PPT를 만들지 못했어요 (${line(e?.message || e?.code || e, 120)}). Lunaria에서 「PPT 다시 만들기」를 누르면 한 번 더 해 볼게요.`,
    });
    scene.say("paper", "PPT 만들기 실패", "err");
  } finally {
    running.delete(id);
    notify();
  }
}

/** 정리 완료인데 PPT가 없는 논문을 한 편씩 만든다. 실패한 것은 우기가 누를 때만 다시 만든다. */
export function deckTick() {
  if (!store.loaded || !runtime.sample || running.size) return;
  const next = [...store.papers.values()].find(
    (p) => p.approved && p.review?.fields && (!deckOf(p) || (deckOf(p).state === "making" && !isMaking(deckOf(p)))),
  );
  if (next) makeDeck(next.id);
}
