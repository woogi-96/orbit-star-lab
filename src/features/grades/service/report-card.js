import { CREW } from "../../../core/crew.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso, ymd } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsule } from "../../capsules/repository.js";
import { withNotices } from "../../notices/service/board.js";
import {
  CODE_QUIZ,
  NUM4,
  QZ_AGENTS,
  gradedOn,
  isExam,
  isNote,
  isSide,
  lecOf,
  mineText,
  nextLecture,
  quizLecs,
  quizStarted,
  quizState,
  rightText,
  scoreText,
  wrongOn,
} from "../../quizzes/service/quizzes.js";
import { leaveDay } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { reportCardPrompt } from "../prompts.js";

export const reportState = { busy: new Set(), failAt: {} };
const tableCell = (t) =>
  String(t ?? "")
    .replace(/\|/g, "/")
    .replace(/\n/g, " ");

async function reportCard(a, day) {
  const A = CREW[a],
    gs = gradedOn(a, day);
  if (!gs.length) return;
  const wr = wrongOn(a, day).slice(0, 25);
  const late = false;
  reportState.busy.add(a);
  scene.say(a, late ? "야근 · 성적표 만드는 중" : "성적표 만드는 중", null);
  if (late) scene.say("manager", `야근 · ${A.name}와 성적표 마무리`, null);
  try {
    // history of the last 14 days, for "계속 틀리는 부분"
    const hist = [];
    for (let k = 1; k <= 14; k++) {
      const d = new Date();
      d.setDate(d.getDate() - k);
      hist.push(...wrongOn(a, ymd(d)));
    }
    const tot = gs.reduce((t, q) => t + q.questions.length, 0),
      ok = gs.reduce((t, q) => t + q.score, 0);
    const rate = (f) => {
      let n = 0,
        c = 0;
      gs.forEach((qz) =>
        qz.questions.forEach((q, i) => {
          if (f(q)) {
            n++;
            if (qz.results?.[i]?.ok) c++;
          }
        }),
      );
      return n ? `${c}/${n} (${Math.round((100 * c) / n)}%)` : "-";
    };
    let ai = { summary: "", weak: [], lacking: [], plan: "", items: [], concepts: [], mustKnow: [], funcs: [], round3: [] };
    if (wr.length && runtime.sample) {
      const lecs = [...new Map(wr.filter((x) => !isSide(x.qz)).map((x) => [x.qz.week, lecOf(x.qz)])).values()].filter(Boolean);
      const per = Math.floor(10000 / Math.max(1, lecs.length));
      const prompt = reportCardPrompt({ A, day, a, wr, hist, lecs, per });
      const res = await runtime.sample.json(withNotices(prompt), { cache: false });
      const uniq = (arr, key) => {
        const seen = new Set();
        return (Array.isArray(arr) ? arr : []).filter((x) => {
          const k = String(key(x) || "")
            .toLowerCase()
            .replace(/\s+/g, "");
          if (!k || seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      };
      ai = {
        summary: String(res?.summary || ""),
        weak: (res?.weak || []).map(String).slice(0, 5),
        lacking: (res?.lacking || []).map(String).slice(0, 5),
        plan: String(res?.plan || ""),
        items: Array.isArray(res?.items) ? res.items : [],
        concepts: uniq(res?.concepts, (x) => x?.name).slice(0, 15),
        mustKnow: uniq(res?.mustKnow, (x) => x?.src)
          .filter((x) => wr[Number(x.src) - 1])
          .slice(0, 10),
        funcs: uniq(res?.funcs, (x) => String(x?.code || "").replace(/\(.*$/, "")).slice(0, 15),
        round3: uniq(res?.round3, (x) => x?.src)
          .filter((x) => wr[Number(x.src) - 1])
          .slice(0, 10),
      };
    }
    const expl = (k) => ai.items.find((x) => Number(x?.src) === k + 1) || ai.items[k] || {};
    const title = `${A.subj} 성적표 (${day.slice(5).replace("-", "/")})`;
    const md_ = [
      `# ${title}`,
      `${A.name} · ${day} · Review DB 퀴즈`,
      "",
      "## 1. 오늘 성적",
      "| 퀴즈 | 점수 | 결과 |",
      "|---|---|---|",
      ...gs.map(
        (q) =>
          `| ${tableCell(isSide(q) ? (isExam(q) ? q.title : "전날 오답 복습") : `${q.week}주차 「${q.title}」 ${q.round}회차`)} | ${scoreText(q)} | ${isNote(q) ? "오늘 내용 정리" : q.mastered ? "모두 정답" : `${q.questions.length - q.score}문제 틀림`} |`,
      ),
      "",
      `**합계 ${ok}/${tot} (정답률 ${tot ? Math.round((100 * ok) / tot) : 0}%)**`,
      "",
      "| 유형 | 정답률 |",
      "|---|---|",
      `| 빈칸(개념) | ${rate((q) => q.kind !== "choice")} |`,
      `| 객관식 · 쉬움 | ${rate((q) => q.kind === "choice" && q.level === "쉬움")} |`,
      `| 객관식 · 보통 | ${rate((q) => q.kind === "choice" && q.level === "보통")} |`,
      `| 객관식 · 어려움 | ${rate((q) => q.kind === "choice" && q.level === "어려움")} |`,
      "",
    ];
    if (ai.summary) md_.push("## 2. 총평", ai.summary, "");
    md_.push(
      "## 3. 계속 틀리는 부분",
      ...(ai.weak.length
        ? ai.weak.map((x) => `- ${x}`)
        : [wr.length ? "- 최근 기록이 더 쌓이면 반복되는 부분을 짚어 드릴게요." : "- 오늘은 틀린 문제가 없어요."]),
      "",
    );
    md_.push("## 4. 부족한 점과 보완 방법", ...(ai.lacking.length ? ai.lacking.map((x) => `- ${x}`) : ["- 없음"]), "");
    md_.push(
      "## 5. 오늘 틀린 문제",
      ...(wr.length
        ? [
            "| 번호 | 출처 | 개념 | 내 답 | 정답 |",
            "|---|---|---|---|---|",
            ...wr.map(
              (x, k) =>
                `| ${k + 1} | ${tableCell(isSide(x.qz) ? (isExam(x.qz) ? x.qz.title : "오답 복습") : x.qz.week + "주차")} | ${tableCell(expl(k).concept || (x.q.kind === "choice" ? "객관식" : x.q.kind === "write" ? "코드 작성" : "빈칸"))} | ${tableCell(mineText(x))} | ${tableCell(rightText(x.q))} |`,
            ),
          ]
        : ["모두 맞혔어요!"]),
      "",
    );
    if (wr.length) {
      md_.push(
        "## 개념 정리 (틀린 문제)",
        ...(ai.concepts.length
          ? ai.concepts.flatMap((c) => [`### ${c.name}`, String(c.desc || ""), ""])
          : ["- 정리할 개념이 없어요.", ""]),
      );
      md_.push(
        `## ${A.name}가 꼽은 꼭 알아야 할 문제`,
        ...(ai.mustKnow.length
          ? ai.mustKnow.flatMap((m) => {
              const x = wr[Number(m.src) - 1];
              return [
                `- **${m.src}번** ${x.q.q}`,
                `  - 정답: ${rightText(x.q).replace(/\n/g, " ⏎ ")}`,
                `  - 왜 꼭 알아야 하나: ${m.why || ""}`,
              ];
            })
          : ["- 없음"]),
        "",
      );
      if (CODE_QUIZ(a)) {
        md_.push(
          "## Pyro · 틀린 파이썬 함수·코드 개념",
          ...(ai.funcs.length
            ? ai.funcs.flatMap((f) => ["```python", String(f.code || ""), "```", String(f.desc || ""), ""])
            : ["- 없음", ""]),
        );
        const w3 = wr.map((x, k) => ({ x, k })).filter(({ x }) => !isSide(x.qz) && +x.qz.round === 3);
        md_.push("## Pyro · 3회차(코드 작성)에서 틀린 코드 정리");
        if (!w3.length) md_.push("- 3회차에서 틀린 코드가 없어요.", "");
        w3.forEach(({ x, k }) => {
          const f = ai.round3.find((r) => Number(r.src) === k + 1) || {};
          md_.push(
            `### ${k + 1}. ${x.q.q}`,
            "**내 코드**",
            "```python",
            x.mine || "(입력 안 함)",
            "```",
            ...(f.fix ? [`**틀린 점** ${f.fix}`] : []),
            "**바른 코드**",
            "```python",
            String(f.code || x.q.answer || ""),
            "```",
            "",
          );
        });
      }
      md_.push("## 6. 문제별 자세한 해설");
      wr.forEach((x, k) => {
        md_.push(
          `### ${k + 1}. ${isSide(x.qz) ? (isExam(x.qz) ? x.qz.title : "전날 오답 복습") : `${x.qz.week}주차 ${x.qz.round}회차`} · ${x.q.kind === "choice" ? `객관식(${x.q.level || "보통"})` : x.q.kind === "write" ? "코드 작성" : "빈칸"}`,
          `**문제** ${x.q.q}`,
        );
        if (x.q.code) md_.push("```python", x.q.code, "```");
        if (x.q.kind === "choice") md_.push(...x.q.options.map((o, n) => `- ${NUM4[n]} ${o}`));
        md_.push(
          `**내 답** ${mineText(x)}  ·  **정답** ${rightText(x.q)}`,
          "",
          `**해설** ${expl(k).e || x.fb || x.q.point || ""}`,
          "",
        );
      });
    }
    md_.push(
      "## 7. 내일 계획",
      ai.plan ||
        (wr.length
          ? `내일 첫 퀴즈로 오늘 틀린 ${wr.length}문제를 다시 복습하고, 다 풀면 다음 주차 퀴즈를 내요.`
          : "내일은 다음 주차 퀴즈로 이어 가요."),
    );
    const sc = {
      id: newId(),
      agent: a,
      title,
      kind: "성적표",
      ext: "pdf",
      isFile: true,
      filename: `${safeName(title)}.pdf`,
      content: md_.join("\n"),
      createdAt: nowIso(),
      review: "pending",
      wrongNote: { date: day, agent: a },
      note: `오늘 ${gs.length}개 퀴즈 ${ok}/${tot} · 틀린 ${wr.length}문제의 자세한 해설. 승인하면 PDF로 받을 수 있어요.`,
    };
    store.scrolls.set(sc.id, sc);
    saveCapsule(sc.id, sc);
    postMessage({
      agent: a,
      role: "agent",
      text: `[성적표] ${A.subj} ${day.slice(5).replace("-", "/")} 성적표(${ok}/${tot})를 만들어 StarCapsule에 올렸어요. 승인하면 PDF로 받을 수 있어요.`,
      capsuleIds: [sc.id],
    });
    scene.say(a, `성적표 보고 ${ok}/${tot}`, "ok");
    try {
      if (window.Notification && Notification.permission === "granted")
        new Notification("Nova · 오늘 성적표", { body: `${A.subj} ${ok}/${tot} · 틀린 ${wr.length}문제 해설` });
    } catch {}
    notify();
  } catch (e) {
    reportState.failAt[a] = Date.now();
    scene.say(a, "성적표 만들기 실패", "err");
  } finally {
    reportState.busy.delete(a);
  }
}

// 퀴즈를 하나도 풀지 않은 날: 성적표 대신 Crew가 Nova에게 보고한다(하루 한 번).
function noQuizReport(a) {
  const d = new Date(),
    day = ymd(d);
  if (d.getHours() < 18 || leaveDay(d) || !quizStarted(a) || !quizLecs(a).length || gradedOn(a, day).length) return;
  if ([...store.talk.values()].some((m) => m.noQuiz === a + "|" + day)) return;
  const A = CREW[a],
    nx = nextLecture(a);
  postMessage({
    agent: "manager",
    role: "agent",
    noQuiz: a + "|" + day,
    text: `[보고] ${A.name} → Nova: 오늘은 우기가 ${A.subj} 퀴즈를 풀지 않아서 성적표로 보고드릴 게 없습니다.${nx ? ` 내일도 ${nx.week}주차 「${nx.title}」 퀴즈를 1회차부터 다시 내겠습니다.` : ""}`,
  });
  scene.say(a, "Nova에게 보고: 오늘 퀴즈 미제출", null);
}

export function reportTick() {
  if (!runtime.sample || !quizState.loaded || !store.loaded) return;
  QZ_AGENTS.forEach(noQuizReport);
}

// 우기 지시(2026-12-23): 성적은 Mission Control에서 본다. 성적표 PDF는 "성적표 PDF 만들어줘"라고 부탁할 때만 만들어 StarCapsule에 올린다.
export const REPORT_ASK = (t) =>
  /성적표/.test(t) &&
  /pdf|피디에프|만들|뽑아|출력/i.test(t) &&
  !/왜|(만들|올리)지\s*(마|말|않)|안\s*(만들|올)/.test(t) &&
  String(t).trim().length <= 80;

function reportDay(t, a) {
  const d = new Date(),
    back = (n) => {
      const x = new Date(d);
      x.setDate(x.getDate() - n);
      return ymd(x);
    };
  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})/);
  if (m) {
    const md = `${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`,
      y = d.getFullYear(),
      k = `${y}-${md}`;
    return k > ymd(d) ? `${y - 1}-${md}` : k;
  }
  if (/그제|그저께/.test(t)) return back(2);
  if (/어제/.test(t)) return back(1);
  if (/오늘/.test(t)) return back(0);
  for (let k = 0; k <= 60; k++) if (gradedOn(a, back(k)).length) return back(k);
  return back(0);
}

export async function reportAsk(agent, text) {
  const named = QZ_AGENTS.filter((a) =>
      ({ predict: /예측|orbit/i, stats: /통계|quanty/i, python: /파이썬|python|pyro/i })[a]?.test(text),
    ),
    who = QZ_AGENTS.includes(agent) ? [agent] : named.length ? named : QZ_AGENTS;
  postMessage({ agent, role: "user", text });
  const todo = who.map((a) => ({ a, day: reportDay(text, a) })),
    none = todo.filter((x) => !gradedOn(x.a, x.day).length),
    go = todo.filter((x) => gradedOn(x.a, x.day).length && !reportState.busy.has(x.a));
  if (none.length)
    postMessage({
      agent,
      role: "agent",
      text: `[성적표] ${none.map((x) => `${CREW[x.a].subj}(${x.day.slice(5).replace("-", "/")})`).join(", ")}에는 채점한 퀴즈가 없어서 성적표를 만들 수 없어요.`,
    });
  if (go.length)
    postMessage({
      agent,
      role: "agent",
      text: `[성적표] ${go.map((x) => `${CREW[x.a].subj}(${x.day.slice(5).replace("-", "/")})`).join(", ")} 성적표를 PDF로 만들게요. 다 되면 StarCapsule에 올릴게요.`,
    });
  for (const x of go) {
    reportState.failAt[x.a] = 0;
    await reportCard(x.a, x.day);
    if (reportState.failAt[x.a])
      postMessage({
        agent,
        role: "agent",
        text: `[성적표] ${CREW[x.a].subj} 성적표를 만들지 못했어요. 잠시 뒤 다시 부탁해 주세요.`,
      });
  }
}
