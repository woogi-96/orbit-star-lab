import { MAMMOTH, PDFJS, PDFJS_WORKER, XLSXJS, loadScript } from "../../../platform/cdn.js";
import { MAT_LIMIT } from "../../missions/service/context.js";
import { NOTEBOOK_RE, notebookText, parseNotebook } from "./notebook.js";
import { unpackSource } from "./pdf-source.js";

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|py|sql|r|json|js|ts|html?|xml|ya?ml|log|tex)$/i;

export async function readAny(f, limit = MAT_LIMIT) {
  const n = f.name.toLowerCase();
  const image = /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|heic|bmp)$/.test(n);
  if (/\.(pdf|docx|ipynb)$/.test(n) ? f.size > 20e6 : f.size > (image ? 9e6 : 2e6)) throw { msg: "파일이 너무 커요" };
  if (n.endsWith(".pdf")) {
    await loadScript(PDFJS);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    const out = [];
    let len = 0;
    for (let p = 1; p <= doc.numPages && len < limit; p++) {
      const tc = await (await doc.getPage(p)).getTextContent();
      // Rebuild lines from glyph positions: a space only where there is a real gap.
      const lines = [];
      let line = "",
        lastY = null,
        lastEnd = null;
      for (const it of tc.items) {
        if (typeof it.str !== "string") continue;
        const x = it.transform[4],
          y = it.transform[5],
          h = Math.abs(it.transform[3]) || 10;
        if (lastY !== null && Math.abs(y - lastY) > h * 0.5) {
          lines.push(line);
          line = "";
          lastEnd = null;
        } else if (lastEnd !== null && x - lastEnd > h * 0.25) line += " ";
        line += it.str.replace(/[\u0000-\u001f]/g, " ");
        lastY = y;
        lastEnd = x + (it.width || 0);
        if (it.hasEOL) {
          lines.push(line);
          line = "";
          lastY = null;
          lastEnd = null;
        }
      }
      lines.push(line);
      const t = lines
        .map((l) => l.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n");
      if (t) {
        out.push(`--- ${p}쪽 ---\n${t}`);
        len += t.length;
      }
    }
    if (!out.length) {
      const meta = await doc.getMetadata?.().catch(() => null);
      const source = unpackSource(meta?.info?.Keywords);
      if (source) return source;
      throw { msg: "글자가 없는 PDF예요(그림으로 된 파일)", picture: true };
    }
    return out.join("\n\n");
  }
  if (n.endsWith(".docx")) {
    await loadScript(MAMMOTH);
    const r = await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
    if (!r.value.trim()) throw { msg: "글자가 없는 문서예요" };
    return r.value.trim();
  }
  if (NOTEBOOK_RE.test(n)) return notebookText(parseNotebook(await f.text()));
  if (/\.(xlsx|xlsm|xls)$/.test(n)) {
    await loadScript(XLSXJS);
    const wb = window.XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: "array" });
    const out = wb.SheetNames.map((sn) => {
      const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[sn], { blankrows: false }).trim();
      return csv ? `### 시트: ${sn}\n${csv}` : "";
    }).filter(Boolean);
    if (!out.length) throw { msg: "빈 엑셀 파일이에요" };
    return out.join("\n\n");
  }
  if (TEXT_EXT.test(n) || (f.type || "").startsWith("text/")) {
    const buf = new Uint8Array(await f.arrayBuffer());
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, "");
    } catch {
      try {
        return new TextDecoder("euc-kr").decode(buf);
      } catch {
        return await f.text();
      }
    }
  }
  if (n.endsWith(".zip")) throw { msg: "압축을 풀어서 안에 든 파일을 올려 주세요" };
  if (/\.(hwp|hwpx|pptx?|doc)$/.test(n)) throw { msg: "이 형식은 못 읽어요. PDF로 저장해서 올려 주세요" };
  throw image ? { msg: "사진은 아직 못 읽어요", picture: true } : { msg: "읽을 수 없는 형식이에요" };
}
