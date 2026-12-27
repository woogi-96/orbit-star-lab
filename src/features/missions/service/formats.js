import { ANY_EXT, OUR_EXTS } from "../../../core/files.js";
import { safeName } from "../../../core/text.js";

const FMT_KEYS = {
  pdf: "pdf|피디에프",
  docx: "docx|word|워드|doc",
  xlsx: "xlsx|excel|엑셀|스프레드\\s*시트",
  pptx: "pptx|ppt|파워\\s*포인트|슬라이드|발표\\s*자료",
};

function docFormat(g) {
  for (const [ext, k] of Object.entries(FMT_KEYS)) {
    const re = new RegExp(
      `(?:${k})(?:\\s*(?:파일|문서|한\\s*장|\\d+\\s*(?:장|쪽|페이지)))?\\s*(?:로|으로|형식|형태|버전)|(?:${k})\\s*(?:파일|문서)\\s*(?:을|를|하나|로)?\\s*(?:만들|작성|생성|줘|주|부탁|원해)|\\[원하는 결과물\\][^\\n]*(?:${k})`,
      "gi",
    );
    let m;
    while ((m = re.exec(g))) {
      // "첨부한 pdf로 …" means the material, not the output.
      if (!/(첨부|올린|올려준|보낸|붙인|붙여준|준|이|그)(한|된|했던|해준)?\s*$/.test(g.slice(Math.max(0, m.index - 8), m.index)))
        return ext;
    }
  }
  return null;
}

// Colab notebook: "ipynb로", "코랩 파일", "노트북 파일로", "실습 노트북 만들어줘".
const NB_RE =
  /\.ipynb\b|(ipynb|코랩|colab|주피터|jupyter)\s*(실습\s*)?(파일|노트북|로|으로|형식|버전)|노트북\s*(파일|형식|으로|로\s*(만들|줘|주|작성))|(실습|연습)\s*노트북\s*(을|를|하나|으로|로)?\s*(만들|작성|줘|주|부탁)/i;
export const NB_HINT =
  "content는 마크다운으로 쓴다. 설명은 마크다운 문단(### 제목, 목록, 표)이 되고, ```python 코드 블록 하나가 코랩 코드 셀 하나가 된다. 맨 앞은 '# 제목'과 실습 목표·순서 안내, 첫 코드 셀은 import와 예제 데이터 준비(코랩에 없는 패키지만 !pip install). 실습은 단계마다 설명 셀 → 우기가 채울 빈칸(___ 또는 # TODO)이 있는 코드 셀 → 결과 확인 셀(예상 출력은 주석) 순서로 둔다. 외부 파일이 없어도 돌아가게 데이터는 코드 안에서 만들거나 seaborn·sklearn 내장 데이터를 쓴다. 해답은 맨 뒤 '### 해답' 아래 코드 셀로 모은다(우기가 해답을 따로 원하면 해답 노트북을 별도 캡슐로).";
const CAP_RE = /(스타\s*)?캡슐(에|로|에다)?\s*(올려|저장|넣어|담아|업로드|올리|보관)|starcapsule|star\s*capsule/i;

function wantName(goal) {
  const g = String(goal || "").replace(/\r/g, "");
  const m = g.match(
    /(?:파일\s*(?:명|이름)|filename)\s*(?:은|는|을|를|:|=)?\s*["'“‘「『]?([^"'”’」』\n]{1,80}?)["'”’」』]?(?=\s*(?:으로|로)(?:\s|$|[,.]|해|만들|저장|올려|캡슐|줘)|\s*(?:이라고|라고)|\s*$|\s*[,.](?:\s|$)|\n)/i,
  );
  let name = m ? m[1].trim() : "";
  if (!name) {
    const t = g.match(new RegExp(`([^\\s"'“”‘’「」『』<>()]{1,80}\\.(?:${ANY_EXT}))(?![\\w.])`, "i"));
    name = t ? t[1] : "";
  }
  name = safeName(name).replace(/^[.\s]+/, "");
  if (!name || name === "capsule" || name.length < 2) return null;
  const e = ((name.match(new RegExp(`\\.(${ANY_EXT})$`, "i")) || [])[1] || "").toLowerCase().replace("jpeg", "jpg");
  return { name, ext: e };
}
// 마인드맵처럼 그려야 하는 것. "마인드맵이 뭐야", "만든 마인드맵 확인해 줘", "마인드맵 말고 표로"는 그려 달라는 말이 아니다.
const DRAW_RE =
  /(?:마인드\s*맵|mind\s*map|인포그래픽|infographic|포스터|일러스트|삽화)(?:\s*(?:pdf|이미지|그림|파일|형식|형태|버전|한\s*장|하나|한\s*개))*(?:\s*(?:으로|로|을|를|좀)[^\n.!?]{0,60}?|\s*)(?:만들|그려|그리|제작|정리|작성|뽑아|바꿔|부탁|해\s*(?:줘|주))/i;
const NOT_DRAW_RE =
  /(?:만든|그린|정리한|받은|올린|첨부한)\s*(?:마인드\s*맵|인포그래픽|포스터)|(?:마인드\s*맵|인포그래픽|포스터)\s*(?:말고|대신|없이)|(?:그리는|만드는)\s*(?:법|방법)|왜\s[^\n.?!]*[?？]?\s*$/;
export const drawingAsk = (text) => DRAW_RE.test(String(text || "")) && !NOT_DRAW_RE.test(String(text));

export const NOVA_LINE = "\n- Nova(결재 후): ";
export const crewGoal = (m) =>
  m.novaOrder
    ? String(m.goal)
        .split(NOVA_LINE + m.novaOrder)
        .join("")
    : m.goal;

export function wantFile(goal, rev) {
  const nm = wantName(goal),
    r = wantFile0(goal, rev);
  if (nm?.ext) return { file: true, ext: nm.ext, name: nm.name, kyo: !OUR_EXTS.includes(nm.ext) };
  if (nm) return { ...r, file: true, name: nm.name };
  if (!r.file && CAP_RE.test(String(goal || ""))) return { file: true, ext: null };
  return r;
}

function wantFile0(goal, rev) {
  const g = String(goal || "");
  const doc = docFormat(g);
  if (doc) return { file: true, ext: doc };
  if (NB_RE.test(g)) return { file: true, ext: "ipynb" };
  const ext = /\.sql\b|sql\s*(실습\s*|정답\s*)?파일/i.test(g)
    ? "sql"
    : /\.py\b|(파이썬|python|py)\s*(실습\s*|해답\s*)?파일/i.test(g)
      ? "py"
      : /\.csv\b|csv\s*파일/i.test(g)
        ? "csv"
        : /\.txt\b|텍스트\s*파일/i.test(g)
          ? "txt"
          : /\.md\b|마크다운\s*파일/i.test(g)
            ? "md"
            : null;
  if (ext) return { file: true, ext };
  if (/파일/.test(g.replace(/「[^」]*」/g, ""))) return { file: true, ext: null };
  if (rev?.isFile) return { file: true, ext: rev.ext || null };
  return { file: false, ext: null };
}
