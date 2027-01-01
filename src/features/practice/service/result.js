const line = (x, n = 300) =>
  String(x || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const cell = (x) => x.replace(/\|/g, "\\|");

const CODE_MARK = { did: "✅ 연습함", wrong: "✏️ 고쳤어요", missing: "➕ 빠져서 채웠어요" };
// 계산하지 않은 값은 틀린 값이 아니다. 빠진 분석은 codes에서 따로 알려 준다.
const NOT_DONE = /않았|않음|안 함|안 했|없어요|없음|없다|빠졌|빠져/;

/** 오늘의 연습이면 할 일마다 했는지, 분석한 값이 맞는지를 답에서 골라 둔다. */
export function practiceResult(practice, res) {
  if (!practice) return null;
  const list = (x) => (Array.isArray(x) ? x : []);
  const codes = practice.week.tasks.flatMap((t, i) => {
    const c = list(res.codes).find((x) => Number(x?.n) === i + 1);
    return CODE_MARK[c?.state] ? [{ ...t, state: c.state, note: line(c.note) }] : [];
  });
  const facts = list(res.facts)
    .map((f) => ({ what: line(f?.what, 80), mine: line(f?.mine, 80), right: line(f?.right, 120), ok: f?.ok === true }))
    .filter((f) => f.what && f.right && (f.ok || (f.mine && !NOT_DONE.test(f.mine))))
    .slice(0, 8);
  return { ...practice, codes, facts };
}
/** 캡슐과 노트북에 넣는 표 두 개 */
export const practiceLines = (p) =>
  p
    ? [
        ...(p.codes.length
          ? [
              `### 실습파일 코드 연습 (${p.week.label})`,
              "| 할 일 | 결과 | 한마디 |",
              "|---|---|---|",
              ...p.codes.map((c) => `| ${cell(c.do)} | ${CODE_MARK[c.state]} | ${cell(c.note) || "-"} |`),
              "",
            ]
          : []),
        ...(p.facts.length
          ? [
              "### 데이터 분석 확인",
              "| 무엇 | 내 값 | 정답 | 결과 |",
              "|---|---|---|---|",
              ...p.facts.map((f) => `| ${cell(f.what)} | ${cell(f.mine) || "-"} | ${cell(f.right)} | ${f.ok ? "✅" : "❌"} |`),
              "",
            ]
          : []),
      ]
    : [];

/** 채팅에는 몇 개를 했고 몇 개가 맞았는지만 짧게 */
export function practiceTalk(p) {
  if (!p) return "";
  const did = p.codes.filter((c) => c.state === "did").length;
  const ok = p.facts.filter((f) => f.ok).length;
  return [
    p.codes.length ? `\n\n**실습파일 코드** ${p.codes.length}개 중 ${did}개를 맞게 연습했어요.` : "",
    p.facts.length ? `\n**데이터 분석** 값 ${p.facts.length}개 중 ${ok}개가 정확해요.` : "",
    ...p.facts.filter((f) => !f.ok).map((f) => `\n- ${f.what}: ${f.mine || "-"} → ${f.right}`),
  ].join("");
}
