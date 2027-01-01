import { noteWrong, quizCode } from "./quizzes.js";

// Same question = same wording, or the same answer (the same concept asked again in other words).
const qNorm = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s"'`.,·:;!?()\[\]{}<>~\-_]/g, "");
export const qKeys = (q) => [
  `t:${qNorm(q.q).slice(0, 120)}`,
  ...(qNorm(q.answer) ? [`a:${q.kind === "write" ? "w" : "c"}:${qNorm(q.answer).slice(0, 200)}`] : []),
];

export function dedupeQs(list, get = (x) => x, seen = new Set()) {
  return list.filter((x) => {
    const k = qKeys(get(x));
    if (k.some((y) => seen.has(y))) return false;
    k.forEach((y) => seen.add(y));
    return true;
  });
}
/** 빈칸 표시를 ____로 맞춘다. 밑줄이 있으면 그것만 빈칸이고, ttest_rel()처럼 함수 이름에 붙은 괄호는 빈칸이 아니다. */
const blankOf = (text) =>
  /_{2,}/.test(text) ? text.replace(/_{2,}/, "____") : text.replace(/(?<![\w\]])\(\s*\)|\[\s*빈칸\s*\]/, "____");

export const parseQuizQs = (res) =>
  dedupeQs(
    (Array.isArray(res?.questions) ? res.questions : [])
      .map((q) => {
        if (!q || !q.q) return null;
        const code = quizCode(q.code),
          fn = String(q.fn || "")
            .replace(/\s+/g, "")
            .slice(0, 60),
          level = ["쉬움", "중간"].includes(q.level) && q.kind !== "choice" ? q.level : "",
          withCode = (o) => (o ? { ...o, ...(level ? { level } : {}), ...(code ? { code } : {}), ...(fn ? { fn } : {}) } : o);
        if (q.kind === "choice" || Array.isArray(q.options)) {
          const options = (q.options || [])
              .map((o) =>
                String(o)
                  .replace(/^\s*([①②③④]|[1-4][.)](?!\d))\s*/, "")
                  .trim(),
              )
              .filter(Boolean)
              .slice(0, 4),
            ans = Number(q.ans);
          if (options.length !== 4 || !(ans >= 0 && ans <= 3)) return null;
          return withCode({
            kind: "choice",
            level: ["쉬움", "보통", "어려움"].includes(q.level) ? q.level : "보통",
            q: String(q.q),
            options,
            ans,
            answer: options[ans],
            point: String(q.point || ""),
          });
        }
        if (q.kind === "write")
          return q.answer
            ? withCode({
                kind: "write",
                q: String(q.q),
                answer: String(q.answer)
                  .replace(/^\s*```[a-z]*\s*\n?/i, "")
                  .replace(/\n?\s*```\s*$/, ""),
                point: String(q.point || ""),
              })
            : null;
        const t = blankOf(String(q.q));
        return q.answer && t.split("____").length === 2
          ? withCode({ kind: "blank", q: t, answer: String(q.answer).trim(), point: String(q.point || "") })
          : null;
      })
      .filter(Boolean),
  );

export function parsePlan(round, res, prev) {
  if (round === 1) {
    const all = (Array.isArray(res?.sections) ? res.sections : []).flatMap((x, k) =>
      (x?.items || [])
        .map((it) => {
          const q = parseQuizQs({ questions: [{ ...it, kind: "blank", options: undefined }] })[0];
          return q
            ? {
                ...q,
                sec:
                  String(x.title || "")
                    .trim()
                    .slice(0, 60) || `정리 ${k + 1}`,
                lead: String(x.lead || "")
                  .trim()
                  .slice(0, 200),
                sk: k,
              }
            : null;
        })
        .filter(Boolean),
    );
    const qs = dedupeQs(all).slice(0, 10),
      ans = qs.map((q) => qNorm(q.answer)).filter((t) => t.length > 1),
      leak = (t) => ans.some((x) => qNorm(t).includes(x));
    return qs.map(({ sk, ...q }) => ({ ...q, sec: leak(q.sec) ? `정리 ${sk + 1}` : q.sec, lead: leak(q.lead) ? "" : q.lead }));
  }
  const ord = { 쉬움: 0, 보통: 1, 어려움: 2 };
  if (round === 2)
    return parseQuizQs({
      questions: (res?.questions || []).map((q) => ({ ...q, level: q?.level === "중간" ? "보통" : q?.level })),
    })
      .filter((q) => q.kind === "choice")
      .slice(0, 10)
      .sort((x, y) => ord[x.level] - ord[y.level]);
  const T = (x, n) =>
      String(x || "")
        .trim()
        .slice(0, n),
    L = (x) => (Array.isArray(x) ? x.filter(Boolean) : []),
    why = new Map(L(res?.wrong).map((x) => [Number(x.n), T(x.why, 400)]));
  const note = {
    summary: T(res?.summary, 900),
    concepts: L(res?.concepts)
      .map((c) => ({ term: T(c.term, 60), desc: T(c.desc, 400), ex: T(c.ex, 300) }))
      .filter((c) => c.term && c.desc)
      .slice(0, 8),
    compare: L(res?.compare)
      .map((c) => ({ a: T(c.a, 60), b: T(c.b, 60), diff: T(c.diff, 300) }))
      .filter((c) => c.a && c.b && c.diff)
      .slice(0, 4),
    wrong: noteWrong(prev).map((x, i) => ({ ...x, why: why.get(i + 1) || "" })),
    asks: L(res?.asks)
      .map((x) => T(x, 160))
      .slice(0, 3),
  };
  if (!note.summary || note.concepts.length < 3) throw new Error("정리 노트를 만들지 못했어요");
  return note;
}
