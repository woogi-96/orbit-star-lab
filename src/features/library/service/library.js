import { SUBJECT_OF } from "../../../core/crew.js";
import { isMarkdownExt } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { openCommand, openDialog, requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { commandDeck } from "../../command-deck/service/command-deck.js";
import { MAT_LIMIT, fairJoin } from "../../missions/service/context.js";
import { wantFile } from "../../missions/service/formats.js";
import { selectAgent } from "../../talk/service/talk.js";

export const LIB_LOCK = {
  locked: ["교안 서재가 잠겨 있어요", "교안은 센터 주인만 볼 수 있어요. 주인이 Claude에 로그인해서 열면 교안이 나타나요."],
  error: ["교안을 불러오지 못했어요", "잠시 뒤 페이지를 다시 열어 주세요."],
};
export const LIB_LIMIT = 14000;
export const libList = (agent) =>
  [...store.lib.values()]
    .filter((e) => !agent || e.agent === agent)
    .sort((a, b) => a.agent.localeCompare(b.agent) || a.week - b.week);
export const libName = (e) => `${e.subject} ${e.source === "ipynb" && +e.week === 15 ? "기말" : e.week + "주차"} · ${e.title}`;

// Practice notebooks (.ipynb) keep their code indentation; OCR lecture text gets cleaned.
export const isLab = (e) => e?.source === "ipynb";
export const libText = (e) =>
  isLab(e) || /^(pyref|sqlref|noteref|xlsx|sql)$/.test(e?.source || "") ? String(e.text) : cleanLecture(e.text);
export const libHead = (e) =>
  e.source === "sql"
    ? `[실습 SQL · ${libName(e)}]`
    : e.source === "xlsx"
      ? `[엑셀 실습 · ${libName(e)}]`
      : isLab(e)
        ? `[실습노트북 · ${libName(e)}]`
        : `[굿노트 교안 · ${libName(e)}]`;
export const refHead = (e) =>
  e.source === "pyref"
    ? `[파이썬 레퍼런스 · ${e.title}]`
    : e.id === "sqlref-notes"
      ? "[Query SQL 학습 노트 · 교안 1~5주차]"
      : e.source === "noteref"
        ? `[${e.title}]`
        : e.source === "sqlref"
          ? "[SQL 교안 색인]"
          : libHead(e);

// A message that mentions GoodNotes / lectures / "N주차" gets the matching lectures attached automatically.
export const LIB_TRIGGER =
  /굿노트|goodnotes?|교안|서재|강의\s*(자료|노트|내용|파일)|수업\s*자료|\d+\s*주\s*차|실습\s*(파일|노트북|코드)|ipynb|노트북|기초\s*특강|특강\s*실습/i;

export function autoLib(text, agent, cap = 12) {
  if (!store.lib.size || !LIB_TRIGGER.test(text)) return [];
  const subs = new Set();
  if (/예측|orbit|이동평균|지수평활|시계열|분할법/i.test(text)) subs.add("predict");
  if (/통계|quanty|가설검정|확률분포|중심극한/i.test(text) || /데이터\s*분석(?!\s*예측)/.test(text)) subs.add("stats");
  if (/sql|query|쿼리|조인|join/i.test(text)) subs.add("sqld");
  // Statistics practice notebooks: asked for by name, or "실습" in a statistics / Pyro context.
  if (
    /ipynb|노트북|특강/i.test(text) ||
    (/실습/.test(text) && (subs.has("stats") || agent === "python" || /파이썬|pyro/i.test(text)))
  )
    subs.add("python");
  if (!subs.size && SUBJECT_OF[agent]) subs.add(agent);
  const weeks = new Set();
  for (const g of text.matchAll(/(\d+)\s*(?:주\s*차)?\s*(?:[~\-–]|부터|에서)\s*(\d+)\s*주\s*차/g))
    for (let w = +g[1]; w <= +g[2] && w - g[1] < 16; w++) weeks.add(w);
  for (const g of text.matchAll(/(\d+)\s*주\s*차/g)) weeks.add(+g[1]);
  // Asking for practice files (not lectures) means notebooks only.
  if (subs.has("python") && /실습|노트북|ipynb|특강/i.test(text) && !/교안|굿노트|강의\s*(자료|노트|내용)/.test(text)) {
    subs.clear();
    subs.add("python");
  }
  let pick = libList().filter((e) => (!subs.size || subs.has(e.agent)) && (!weeks.size || weeks.has(+e.week)));
  // Two notebook sets share Pyro: the Python basics course and the statistics practice notebooks.
  const beyond = /기말|통계|전체|모든|전부/.test(text) || [...weeks].some((w) => w > 2);
  if (/기초\s*(특강|교육)|특강/.test(text) && !beyond)
    pick = pick.filter((e) => e.agent !== "python" || e.id.startsWith("lab-pybasic"));
  else if ((subs.has("stats") || /통계/.test(text)) && !/특강/.test(text))
    pick = pick.filter((e) => !e.id.startsWith("lab-pybasic"));
  if (/기말/.test(text) && weeks.size && !/기말[^\n,.)]{0,12}(제외|빼|말고)/.test(text))
    libList().forEach((e) => {
      if ((!subs.size || subs.has(e.agent)) && /기말/.test(e.title) && !pick.includes(e)) pick.push(e);
    });
  for (const g of text.matchAll(
    /([가-힣A-Za-z0-9]{2,})(?:\s*(?:레포트|리포트|보고서|노트북|파일|교안))?\s*(?:은|는|을|를)?\s*(?:제외|빼고|말고)/g,
  )) {
    const w = g[1].replace(/(레포트|리포트|보고서|노트북|은|는|을|를)$/, "");
    if (w.length >= 2 && !/^(실습|교안|파일|함수|코드|통계|파이썬)$/.test(w))
      pick = pick.filter((e) => !String(e.title).includes(w));
  }
  // Narrow by title words only when the user did not ask for everything; subject names
  // ("통계", "데이터분석", "실습") are not title hints.
  const ALL_RE = /전부|전체|모든|모두|다\s*(읽|정리|봐|보고)|싹\s*다|빠짐없이/;
  const subjWords = Object.values(SUBJECT_OF).join(" ") + " " + [...store.lib.values()].map((e) => e.subject).join(" ");
  if (!weeks.size && !ALL_RE.test(text)) {
    const hit = pick.filter((e) =>
      String(e.title)
        .split(/[\s:()·,—]+/)
        .some((w) => w.length >= 2 && !subjWords.includes(w) && text.includes(w)),
    );
    if (hit.length) pick = hit;
  }
  return pick.slice(0, cap);
}

// 우기 지시(2026-12-23): 교안이 많아 한 번에 다 못 넣으면 뒤를 자르지 않고, 묶음으로 나눠 원문을 끝까지 읽는다.
const LIB_BIG = 60000,
  LIB_BATCH = 30000;
const libSize = (list) => list.reduce((n, e) => n + libText(e).length, 0);

export function libBatches(list) {
  const out = [];
  let cur = [],
    n = 0;
  for (const e of list) {
    const k = libText(e).length;
    if (cur.length && n + k > LIB_BATCH) {
      out.push(cur);
      cur = [];
      n = 0;
    }
    cur.push(e);
    n += k;
  }
  if (cur.length) out.push(cur);
  return out;
}

// 이 임무에서 이 Crew가 나눠 읽을 교안. 파일 결과물일 때만 쓰고, 한 장짜리·PPT·데이터 파일은 예전처럼 한 번에 만든다.
export function splitLib(run, task) {
  if (!run.libList?.length || run.talkOnly || task.agent === "manager") return null;
  const g = run.m.goal,
    w = wantFile(g, run.revisionOf);
  if (
    w.kyo ||
    !(w.ext === null || w.ext === undefined || isMarkdownExt(w.ext)) ||
    w.ext === "pptx" ||
    w.ext === "xlsx" ||
    /(한|1)\s*(장|쪽|페이지)(?!\s*씩)/.test(g)
  )
    return null;
  const own = run.libList.filter((e) => e.agent === task.agent),
    list = own.length ? own : run.libList;
  return libSize(list) > LIB_BIG ? list : null;
}
const HAS_LIB = /\[굿노트 교안|\[교안 |\[실습노트북|\[파이썬 레퍼런스|\[SQL 교안 색인/;

// 이어지는 부탁("다시 해줘", 반려)이면 앞선 임무가 읽은 교안 목록을 그대로 다시 쓴다.
export function prevLibList(agent, revisionOf) {
  const day = Date.now() - 864e5,
    r = revisionOf && store.missions.get(revisionOf.missionId);
  const m = r?.libIds
    ? r
    : [...store.missions.values()]
        .filter(
          (x) =>
            HAS_LIB.test(x.material || "") &&
            Date.parse(x.createdAt) > day &&
            (x.chat === agent || (x.tasks || []).some((t) => t.agent === agent)),
        )
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  return (m?.libIds || []).map((id) => store.lib.get(id)).filter(Boolean);
}

export function prevLibMaterial(agent, revisionOf) {
  const r = revisionOf && store.missions.get(revisionOf.missionId);
  if (r && HAS_LIB.test(r.material || "")) return r.material;
  const day = Date.now() - 864e5;
  const hit = [...store.missions.values()]
    .filter(
      (m) =>
        HAS_LIB.test(m.material || "") &&
        Date.parse(m.createdAt) > day &&
        (m.chat === agent || (m.tasks || []).some((t) => t.agent === agent)),
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  return hit?.material || "";
}

export function libMaterial(list, material) {
  return fairJoin([{ head: "", text: material }, ...list.map((e) => ({ head: libHead(e), text: libText(e) }))]);
}

// Shared lecture library on the lab wall: read lectures, pick weeks, send them to any crew chat or the Command Deck.
export const lectureView = { subj: "all", q: "", picked: new Set(), to: "" };

export function openLectures(to) {
  if (to) lectureView.to = to;
  openDialog("lecPanel");
  notify();
}

/** 고른 교안을 채팅이나 Command Deck에 붙인다. */
export function sendLectures(to) {
  const list = [...lectureView.picked].map((id) => store.lib.get(id)).filter(Boolean);
  if (!list.length) return;
  lectureView.to = to;
  lectureView.picked.clear();
  if (to === "cmd") {
    list.forEach((e) => {
      if (!commandDeck.lib.includes(e)) commandDeck.lib.push(e);
    });
    openCommand();
    return;
  }
  selectAgent(to, true);
  list.forEach((e) => {
    if (ui.files.some((f) => f.libId === e.id) || ui.files.length >= 12) return;
    ui.files.push({
      id: newId(),
      name: "📚 " + libName(e),
      size: 0,
      busy: false,
      text: String(e.text).slice(0, MAT_LIMIT),
      err: "",
      lib: true,
      libId: e.id,
    });
  });
  requestFocus("msg");
  notify();
}

// PDF text loses math layout ("MAMAMA tttt ++=") — drop those fragments so the crew does not copy them.
const GARBLED = /([A-Za-z]{2})\1{1,}|t{3,}|[*+=−]{2,}|[*+=−].*[*+=−].*[*+=−]/;
export const isGarbled = (tok) => !/[가-힣]/.test(tok) && tok.length >= 4 && GARBLED.test(tok);
export const cleanLecture = (t) =>
  String(t)
    .split(/(\s+)/)
    .filter((x) => !isGarbled(x))
    .join("")
    .replace(/[ \t]{2,}/g, " ");
