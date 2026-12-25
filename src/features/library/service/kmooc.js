import { store } from "../../../core/store.js";
import { ymd } from "../../../core/time.js";

export const KMOOC_RE = /k\s*-?\s*mooc|케이\s*무크|케이\s*묵|무크|mooc|온라인\s*(강의|강좌|공개\s*강좌)/i;

function kmoocFind(q, limit = 40) {
  const d = store.kmooc;
  if (!d) return { head: "", list: [] };
  const today = ymd(new Date());
  const words = String(q)
    .toLowerCase()
    .replace(
      /k\s*-?\s*mooc|케이\s*무크|mooc|무크|에서|관련|강의|강좌|추천|들으면|좋은|거|해\s*줘|해줘|알려|찾아|좀|수업|있는|뭐|어떤/g,
      " ",
    )
    .split(/[^0-9a-z가-힣+#]+/)
    .filter((w) => w.length >= 2);
  const live = d.courses.filter((c) => !c.studyEnd || c.studyEnd >= today);
  const score = (c) => {
    const hay = [c.title, c.eng, c.org, ...(c.tags || []), ...(c.kw || [])].join(" ").toLowerCase();
    return (
      words.reduce((n, w) => n + (hay.includes(w) ? (String(c.title).toLowerCase().includes(w) ? 3 : 1) : 0), 0) +
      (c.kw || []).length * 0.2 +
      (c.enrolEnd && c.enrolEnd < today ? -2 : 0)
    );
  };
  const list = live
    .map((c) => ({ c, n: score(c) }))
    .filter((x) => !words.length || x.n >= 1)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
    .map((x) => x.c);
  return {
    head: `[K-MOOC 강좌 목록 · 기준 ${d.updatedAt} · K-MOOC 통합검색에서 가져온 실제 강좌 ${live.length}개 중 '${words.join(" ") || "데이터·통계·AI"}' 관련 ${list.length}개]`,
    list,
    today,
  };
}

function kmoocLine(c, today) {
  const mins = c.minutes ? ` (영상 ${c.minutes >= 60 ? Math.round(c.minutes / 60) + "시간" : c.minutes + "분"})` : "";
  const enrol = c.enrolEnd ? (c.enrolEnd < today ? "신청 마감됨" : `신청 ~${c.enrolEnd}`) : "";
  return `- [${c.title}](${c.url}) · ${c.org}${c.profs?.length ? " " + c.profs.slice(0, 2).join("·") : ""} · ${c.weeks}주${mins} · ${[c.status, enrol, c.studyEnd ? "학습 ~" + c.studyEnd : "", c.cert ? "이수증" : ""].filter(Boolean).join(" · ")} · 태그: ${(c.tags || []).slice(0, 6).join(", ")}`;
}

export function kmoocText(q, limit = 40) {
  const { head, list, today } = kmoocFind(q, limit);
  return head ? `${head}\n${list.map((c) => kmoocLine(c, today)).join("\n") || "- (맞는 강좌 없음: 다른 말로 다시 찾는다)"}` : "";
}
