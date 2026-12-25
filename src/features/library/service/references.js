import { store } from "../../../core/store.js";
import { escapeRegExp } from "../../../core/text.js";
import { libHead, libList } from "./library.js";

const PY_RE =
  /파이썬|python|코드|함수|에러|오류|error|exception|pandas|판다스|numpy|넘파이|matplotlib|seaborn|sklearn|scipy|statsmodels|그래프|시각화|import|문법|코랩|colab|데이터프레임|dataframe|리스트|딕셔너리|반복문|조건문|\b[a-z_]+\.[a-z_]+\(|\b[a-z_]{3,}\(/i;
const SQL_RE =
  /sql|쿼리|query|select|join|조인|테이블|where\b|group\s*by|having|order\s*by|서브\s*쿼리|sub-?query|insert|update|delete|create|alter|drop\b|제약\s*조건|기본\s*키|외래\s*키|primary|foreign|정규화|관계\s*대수|릴레이션|데이터베이스|\bdb\b|스키마|집계|윈도우\s*함수|union|sqld|ddl|dml|dcl|tcl|null|distinct|like\b|between/i;

// Pick the study references a question needs: the index always, plus the matching sections / lecture weeks.
export function expertRefs(text, agents, material) {
  const low = String(text).toLowerCase(),
    out = [];
  if (agents.includes("python") && PY_RE.test(text)) {
    const idx = store.ref.get("pyref-index");
    if (idx) out.push(idx);
    const secs = [...store.ref.values()]
      .filter((e) => e.source === "pyref" && e.id !== "pyref-index")
      .map((e) => ({
        e,
        n:
          (e.kws || []).filter((k) => low.includes(String(k).toLowerCase())).length * 2 +
          (e.names || []).filter((k) => k.length >= 3 && new RegExp(`\\b${escapeRegExp(k)}\\b`, "i").test(text)).length * 3,
      }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, 3)
      .map((x) => x.e);
    if (material.length < 60000) out.push(...(secs.length ? secs : [store.ref.get("pyref-basic")].filter(Boolean)));
  }
  // Subject crew check their lectures first: their study notes always, plus the lectures / practice files that best match the question.
  const NOTE = { predict: "predictref-notes", stats: "statsref-notes", python: "pyref-notes" };
  const words = [
    ...new Set(
      (low.match(/[a-z]{3,}|[가-힣]{2,}/g) || []).filter(
        (w) =>
          !/^(해줘|알려|알려줘|설명|설명해줘|뭐야|어떻게|무엇|차이|그리고|에서|하는|있는|교안|주차|문제|정리|내용|관련|대해|대한|좀|이거|그거)$/.test(
            w,
          ),
      ),
    ),
  ];
  const best = (list, n) =>
    list
      .map((e) => {
        const t = String(e.text).toLowerCase(),
          ti = String(e.title).toLowerCase();
        return { e, n: words.reduce((a, w) => a + Math.min(8, t.split(w).length - 1) + (ti.includes(w) ? 25 : 0), 0) };
      })
      .filter((x) => x.n > 2)
      .sort((a, b) => b.n - a.n)
      .slice(0, n)
      .map((x) => x.e);
  for (const a of ["predict", "stats", "python"]) {
    if (!agents.includes(a)) continue;
    const nt = store.ref.get(NOTE[a]);
    if (nt) out.push(nt);
    const pool = a === "stats" ? libList("stats").concat(libList("python")) : libList(a);
    out.push(...best(pool, 2).filter((e) => !material.includes(libHead(e)) && !out.includes(e)));
  }
  // Query always studies with its notes on all SQL lectures.
  if (agents.includes("sqld")) {
    const nt = store.ref.get("sqlref-notes");
    if (nt) out.push(nt);
    if (!SQL_RE.test(text)) out.push(...best(libList("sqld"), 2).filter((e) => !material.includes(libHead(e))));
  }
  if (agents.includes("sqld") && SQL_RE.test(text)) {
    const idx = store.ref.get("sqlref-index");
    if (idx) out.push(idx);
    if (!/\[굿노트 교안 · SQL/.test(material)) {
      const words = [
        ...new Set(
          (low.match(/[a-z]{3,}|[가-힣]{2,}/g) || []).filter(
            (w) => !/^(해줘|알려|알려줘|설명|설명해줘|뭐야|어떻게|무엇|차이|그리고|에서|하는|있는|query|쿼리|sql)$/.test(w),
          ),
        ),
      ];
      const secOf = {};
      String(idx?.text || "")
        .split(/\n## /)
        .forEach((sec) => {
          const m = sec.match(/^(\d+)주차/);
          if (m) secOf[m[1]] = sec.toLowerCase();
        });
      const lec = libList("sqld")
        .map((e) => {
          const t = String(e.text).toLowerCase(),
            sec = secOf[String(e.week)] || "";
          return {
            e,
            n: words.reduce(
              (a, w) =>
                a +
                Math.min(8, t.split(w).length - 1) +
                (sec.includes(w) ? 30 : 0) +
                (String(e.title).toLowerCase().includes(w) ? 15 : 0),
              0,
            ),
          };
        })
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, 2)
        .map((x) => x.e);
      out.push(...lec);
    }
  }
  return out;
}
