import { CREW } from "../../../core/crew.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { escapeHtml, goalHead, safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { HTML2PDF, loadScript } from "../../../platform/cdn.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsule } from "../../capsules/repository.js";
import { pdfFrom } from "../../files/service/pdf.js";
import { sosAsk, sosDone, sosJob } from "../../kyorong/service/sos.js";
import { isGarbled, libName } from "../../library/service/library.js";
import { ERROR_TEXT, errorReason } from "../../missions/service/launch.js";
import { missionCapsules, revisionInfo, sync } from "../../missions/service/missions.js";
import { postMessage } from "../../talk/service/talk.js";
import { examPrompt } from "../prompts.js";
import "../exam-paper.css";

// 우기 지적(2026-12-23): 함수 정리를 시켰는데 "기말 레포트 제외"의 "기말" 때문에 퀴즈가 나왔다.
export function examAsk(goal, revisionOf) {
  let t = String(goal || "");
  if (/\[원하는 결과물\][^\n]*시험지/.test(t)) return true;
  t = t
    .replace(/「[^」]*」/g, " ")
    .replace(
      /(시험지|문제지|예상\s*문제|기출\s*문제|모의고사|연습\s*문제|퀴즈|문제)\s*(은|는|이|가|을|를|도)?\s*(제외|빼|말고|없이|아니|넣지|만들지|내지|필요\s*없)[^\s]*/g,
      " ",
    );
  const other = /정리|요약|함수|코드|보고서|설명/;
  if (revisionOf?.exam && !other.test(t)) return true;
  const NOT = /에서|에\s|나온|틀린|참고|바탕|왜/;
  return t.split(/\n|[.!?？]\s/).some((l) => {
    if (/왜/.test(l)) return false;
    const m =
      l.match(
        /(시험지|문제지|예상\s*문제|기출(\s*문제)?|모의고사|연습\s*문제|퀴즈)(.{0,25}?)(만들|내\s*줘|내\s*주|출제|뽑|작성|준비)/,
      ) ||
      l.match(
        /(시험지|문제지|예상\s*문제|기출\s*문제|모의고사|연습\s*문제|퀴즈)(\s*(좀|하나|몇\s*개|\d+\s*(개|문항|문제)))?()\s*(부탁|줘|주세요)/,
      );
    if (m && !NOT.test(m[3] || "") && !other.test(m[3] || "")) return true;
    return /문제\s*(를|을|도|만)?\s*(좀\s*)?(\d+\s*(개|문항|문제)(씩)?\s*(를|을|만)?\s*)?(만들어|내\s*줘|내\s*주|출제|뽑아)/.test(
      l,
    );
  });
}
const QUESTION_TYPES = ["빈칸", "OX", "객관식", "계산", "서술"],
  DIFFICULTIES = ["쉬움", "중간", "어려움"];
const CHOICE_MARK = { A: "①", B: "②", C: "③", D: "④", E: "⑤", 1: "①", 2: "②", 3: "③", 4: "④", 5: "⑤" };

function normItems(list, e) {
  return (Array.isArray(list) ? list : [])
    .filter((x) => x && x.q && x.a)
    .slice(0, 12)
    .map((x) => {
      const t =
        QUESTION_TYPES.find((k) => String(x.t || "").includes(k)) || (Array.isArray(x.c) && x.c.length ? "객관식" : "서술");
      const c =
        t === "객관식" && Array.isArray(x.c)
          ? x.c.slice(0, 5).map((v) =>
              String(v)
                .replace(/^\s*[①②③④⑤1-5A-Ea-e][.)]\s*/, "")
                .slice(0, 200),
            )
          : null;
      let a = String(x.a).trim().slice(0, 600);
      if (t === "객관식") {
        const m = a.match(/^([A-Ea-e1-5①-⑤])(?:[.)\s]|$)/);
        if (m) a = CHOICE_MARK[m[1].toUpperCase()] || m[1];
      }
      if (t === "OX") a = /^\s*(O|o|맞|참|true)/i.test(a) ? "O" : /^\s*(X|x|틀|거짓|false)/i.test(a) ? "X" : a;
      return {
        w: e.week + "주차",
        t,
        d: DIFFICULTIES.includes(x.d) ? x.d : "중간",
        q: String(x.q).slice(0, 1200),
        ...(c && c.length >= 2 ? { c } : {}),
        a,
        e: String(x.e || "").slice(0, 1500),
      };
    })
    .filter(
      (x) =>
        (x.t !== "객관식" || x.c) &&
        (x.t !== "빈칸" || /\(\s*[①-⑩]\s*\)/.test(x.q)) &&
        ![x.q, x.a, ...(x.c || [])].some((v) => String(v).split(/\s+/).some(isGarbled)) &&
        !(x.c && new Set(x.c).size < x.c.length),
    );
}

function examMarkdown(title, weeks, items) {
  const out = [`# ${title}`];
  weeks.forEach((wk) => {
    const qs = items.filter((x) => x.w === wk.w);
    if (!qs.length) return;
    out.push(`## ${wk.w} · ${wk.title}`);
    qs.forEach((x, i) => {
      out.push(`**${i + 1}. [${x.t}·${x.d}]** ${x.q}`);
      if (x.c) out.push(x.c.map((c, j) => `- ${"①②③④⑤"[j]} ${c}`).join("\n"));
      out.push(`- **정답** ${x.a}\n- **해설** ${x.e}`);
    });
  });
  return out.join("\n\n");
}

// One week of lecture = one call, so even a small local model gets a short, focused job.
export async function launchExam({ goal, material, agent, lib, revisionOf, sos = null, again = 0, retried = false }) {
  const entries = lib
    .map((id) => store.lib.get(id))
    .filter(Boolean)
    .sort((a, b) => a.agent.localeCompare(b.agent) || a.week - b.week);
  if (!entries.length) return;
  const ownerOf = (e) => (CREW[e.agent] ? e.agent : "manager");
  const crews = [...new Set(entries.map(ownerOf))];
  const m = {
    id: newId(),
    goal,
    material,
    createdAt: nowIso(),
    chat: agent,
    status: "running",
    exam: true,
    lib,
    ...(sos ? { sos } : {}),
    ...(again ? { again } : {}),
    ...(revisionOf ? { rev: true, revSrc: revisionInfo(revisionOf) } : {}),
    summary: `교안 ${entries.length}개 주차로 예상문제를 만듭니다.`,
    tasks: crews.map((a) => ({
      agent: a,
      task: `${entries
        .filter((e) => ownerOf(e) === a)
        .map((e) => `${e.subject} ${e.week}주차`)
        .join(", ")} 예상문제`,
      status: "queued",
      steps: [],
      scrollIds: [],
    })),
    log: [{ t: nowIso(), text: `시험지 모드: ${entries.map(libName).join(", ")}` }],
  };
  const run = { m, ctl: new AbortController(), revisionOf };
  store.live.set(m.id, run);
  sync(run);
  if (agent === "manager") scene.say("manager", "교안별로 문제 출제 지시!", "ok");
  const items = [];
  let errText = "",
    bad = null;
  try {
    for (const t of m.tasks) {
      t.status = "running";
      t.startedAt = nowIso();
      t.steps.push({ t: nowIso(), text: "교안 읽는 중" });
      sync(run);
      for (const e of entries.filter((x) => ownerOf(x) === t.agent)) {
        if (run.ctl.signal.aborted) throw { code: "cancelled" };
        let got = [];
        for (let attempt = 0; attempt < 2 && got.length < 4; attempt++) {
          try {
            got = normItems(
              (
                await runtime.sample.json(
                  examPrompt(
                    e,
                    sos?.how ? `${goalHead(goal).slice(0, 200)} (지난번 문제의 해결 방법: ${sos.how.slice(0, 180)})` : goal,
                    material,
                    attempt,
                  ),
                  { signal: run.ctl.signal, cache: false },
                )
              )?.items,
              e,
            );
          } catch (err) {
            if (
              err?.code === "cancelled" ||
              run.ctl.signal.aborted ||
              err?.code === "not_granted" ||
              err?.code === "rate_limited" ||
              err?.code === "unavailable"
            )
              throw err;
          }
          if (got.length < 4 && !attempt) t.steps.push({ t: nowIso(), text: `Nova 검토: ${e.week}주차 문항이 부족해 다시 요청` });
        }
        items.push(...got);
        t.steps.push({ t: nowIso(), text: `${e.week}주차 ${got.length}문항 완료` });
        sync(run);
        scene.say(t.agent, `${e.week}주차 ${got.length}문항!`, "ok");
      }
      t.status = "done";
      t.reviewNote = "Nova 형식 검토 통과";
      sync(run);
    }
    if (!items.length) throw { code: "no_output" };
    const subj = [...new Set(entries.map((e) => e.subject))].join("·");
    const weeks = entries.map((e) => ({ w: e.week + "주차", title: e.title }));
    const title = `${subj} 예상문제 (${weeks.map((x) => x.w).join("·")})`.slice(0, 110);
    const s = {
      id: newId(),
      missionId: m.id,
      agent: agent === "manager" ? "manager" : agent,
      title,
      kind: "시험지",
      ext: "pdf",
      isFile: true,
      filename: `${safeName(title)}.pdf`,
      exam: { subject: subj, weeks, items },
      content: examMarkdown(title, weeks, items),
      createdAt: nowIso(),
      review: "pending",
      note: `${weeks.length}개 주차 · ${items.length}문항. 승인한 뒤 '문제지'와 '정답·해설지' PDF를 따로 받을 수 있어요. 정답은 교안으로 한 번 더 확인하세요.`,
    };
    store.scrolls.set(s.id, s);
    saveCapsule(s.id, s);
    m.status = "done";
    m.log.push({ t: nowIso(), text: `시험지 캡슐 결재 요청 (${items.length}문항)` });
  } catch (e) {
    const stopped = e?.code === "cancelled" || run.ctl.signal.aborted;
    m.status = stopped ? "stopped" : "error";
    m.tasks.forEach((t) => {
      if (t.status === "queued" || t.status === "running") t.status = stopped ? "stopped" : "error";
    });
    errText = stopped ? "" : ERROR_TEXT[e?.code] || "시험지를 만들지 못했습니다. 잠시 뒤 다시 보내 주세요.";
    if (!stopped) bad = e;
  } finally {
    store.live.delete(m.id);
    store.missions.set(m.id, m);
    sync(run);
    const caps = missionCapsules(run).map((x) => x.id);
    if (m.status === "done")
      postMessage({
        agent,
        role: "agent",
        text: `교안 ${entries.length}개 주차로 예상문제 ${items.length}문항을 만들었어요. StarCapsule에서 승인하면 문제지와 정답·해설지를 PDF로 받을 수 있어요.`,
        capsuleIds: caps,
        missionId: m.id,
      });
    else if (m.status === "stopped") postMessage({ agent, role: "system", text: "임무를 멈췄습니다", missionId: m.id });
    if (errText) postMessage({ agent, role: "system", text: errText, missionId: m.id });
    if (m.sos && m.status !== "stopped") sosDone(run, errText);
  }
  if (!bad || m.sos) return;
  if (!retried && !["not_granted", "rate_limited"].includes(bad?.code)) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[🚨 오류 보고] 시험지를 만들다 오류가 났어요.\n원인: ${errorReason(bad)}\n제가 한 번 다시 시켜 볼게요.`,
    });
    return launchExam({ goal, material, agent, lib, revisionOf, again, retried: true });
  }
  await sosAsk(sosJob(m, null), `${bad?.code || errorReason(bad)}`, errorReason(bad));
}

// Same layout as the printed exam sets: per week A. 개념 빈칸 → B. 객관식·계산·서술 (쉬움 → 중간 → 어려움).
function examHtml(s, answer) {
  const ex = s.exam,
    NUM = "①②③④⑤",
    ORD = { 쉬움: 0, 중간: 1, 어려움: 2 };
  const qtext = (q) => (answer ? escapeHtml(q) : escapeHtml(q).replace(/\(\s*[①-⑩]\s*\)/g, '<span class="blank w"></span>'));
  let n = 0;
  const quick = [],
    parts = [];
  ex.weeks.forEach((wk) => {
    const qs = ex.items.filter((x) => x.w === wk.w);
    if (!qs.length) return;
    const con = qs.filter((x) => x.t === "빈칸"),
      mc = qs.filter((x) => x.t !== "빈칸").sort((a, b) => ORD[a.d] - ORD[b.d]);
    const h = [`<div class="part${parts.length ? " pb" : ""}">${escapeHtml(wk.w)} · ${escapeHtml(wk.title)}</div>`];
    [
      ["A. 개념 빈칸 체크", "핵심 용어와 공식을 직접 써 보기", con, false],
      ["B. 객관식·계산·서술 문제", "쉬움 → 중간 → 어려움", mc, true],
    ].forEach(([g, desc, list, byD]) => {
      if (!list.length) return;
      h.push(`<div class="sec">${g}<small>${desc} · ${list.length}문항</small></div>`);
      let last = null;
      list.forEach((q) => {
        if (byD && q.d !== last) {
          h.push(`<div class="lvl d${ORD[q.d]}">${q.d}</div>`);
          last = q.d;
        }
        n++;
        let x = `<div class="q${q.t === "빈칸" ? " concept" : ""}"><div class="qh"><span class="qn">${n}.</span><span class="qt">${qtext(q.q)}</span><span class="kind">${escapeHtml(q.t)}</span>${q.t !== "빈칸" ? `<span class="diff d${ORD[q.d]}">${q.d}</span>` : ""}<span class="tag">${escapeHtml(q.w)}</span></div>`;
        if (q.c) x += `<ol class="ch">${q.c.map((c, i) => `<li>${NUM[i]} ${escapeHtml(c)}</li>`).join("")}</ol>`;
        if (!answer)
          x +=
            q.t === "OX"
              ? `<div class="ans">답: (　O　/　X　)</div>`
              : q.c
                ? `<div class="ans">답: ________</div>`
                : q.t === "빈칸"
                  ? ""
                  : `<div class="lines">${"<div></div>".repeat(q.t === "서술" ? 4 : 3)}</div>`;
        else {
          x += `<div class="a"><p><span class="lab">정답</span>${escapeHtml(q.a)}</p>${q.e ? `<p><span class="lab e">해설</span>${escapeHtml(q.e)}</p>` : ""}</div>`;
          quick.push([n, q.w, q.a.length <= 60 ? q.a : q.a.slice(0, 56) + "… (해설 참고)"]);
        }
        h.push(x + "</div>");
      });
    });
    parts.push(h.join(""));
  });
  const title = escapeHtml(ex.subject);
  let head;
  if (!answer)
    head = `<h1>${title} ${escapeHtml(ex.label || "예상문제")}</h1><div class="info"><div>이름</div><div>응시일</div><div>소요시간</div></div><div class="box"><b>출제 범위</b> — 교안 ${escapeHtml(ex.weeks.map((w) => w.w).join("·"))}, 총 ${n}문항.${ex.note ? ` ${escapeHtml(ex.note)}` : ""}<br><b>구성</b> — 주차마다 <b>A. 개념 빈칸 → B. 객관식·계산·서술(쉬움 → 중간 → 어려움)</b>. 개념 빈칸은 밑줄에 직접 쓰세요.</div>`;
  else {
    const rows = [];
    for (let i = 0; i < quick.length; i += 2)
      rows.push(
        "<tr>" +
          quick
            .slice(i, i + 2)
            .map(([a, b, c]) => `<td class="n">${a}</td><td class="w">${escapeHtml(b)}</td><td>${escapeHtml(c)}</td>`)
            .join("") +
          "</tr>",
      );
    head = `<h1>${title} ${escapeHtml(ex.label || "예상문제")} · 정답 및 해설</h1><div class="sub">총 ${n}문항 · 개념 빈칸은 문제지의 밑줄 순서대로 ①②③… 번호를 붙여 답을 적었습니다.</div><div class="sec">빠른 정답표</div><table class="quick">${rows.join("")}</table><div class="pb"></div>`;
  }
  const foot = answer ? "" : `<div class="foot">정답과 해설은 별도 파일 「정답및해설」 PDF에 있습니다.</div>`;
  return `${head}${parts.join("")}${foot}`;
}

export async function toExamPdf(s, answer) {
  await loadScript(HTML2PDF);
  const doc = document.createElement("div");
  doc.className = "examdoc";
  doc.innerHTML = examHtml(s, answer);
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-10000px;top:0;";
  holder.appendChild(doc);
  document.body.appendChild(holder);
  try {
    return await pdfFrom(doc, {
      margin: [14, 13, 14, 13],
      html2canvas: { scale: 2, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4" },
      pagebreak: { mode: ["css", "legacy"], before: ".pb", avoid: [".q", ".sec", ".lvl", "tr", ".box"] },
    });
  } finally {
    holder.remove();
  }
}
