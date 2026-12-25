import { JSZIP, loadScript } from "../../../platform/cdn.js";
import { mdBlocks, plainText } from "./blocks.js";

export async function toDocx(s) {
  await loadScript(JSZIP);
  const x = (t) =>
    String(t)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const F = '<w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="Malgun Gothic"/>';
  const runs = (t, rp = "") =>
    String(t)
      .split(/(\*\*[^*]+\*\*)/)
      .filter(Boolean)
      .map((seg) => {
        const bold = /^\*\*[\s\S]*\*\*$/.test(seg);
        return `<w:r><w:rPr>${F}${bold ? "<w:b/>" : ""}${rp}</w:rPr><w:t xml:space="preserve">${x(plainText(bold ? seg.slice(2, -2) : seg))}</w:t></w:r>`;
      })
      .join("");
  const para = (inner, pp = "") => `<w:p><w:pPr>${pp}</w:pPr>${inner}</w:p>`;
  const SZ = { 1: 36, 2: 32, 3: 28, 4: 24 };
  let body = para(runs(s.title, '<w:b/><w:sz w:val="40"/>'), '<w:spacing w:after="240"/>');
  for (const b of mdBlocks(s.content)) {
    if (b.t === "h")
      body += para(
        runs(b.text, `<w:b/><w:sz w:val="${SZ[b.level] || 22}"/><w:color w:val="1F3864"/>`),
        '<w:keepNext/><w:spacing w:before="240" w:after="120"/>',
      );
    else if (b.t === "li")
      body += para(runs((b.n ? b.n + ". " : "• ") + b.text), '<w:spacing w:after="60"/><w:ind w:left="360" w:hanging="240"/>');
    else if (b.t === "p") body += para(runs(b.text), '<w:spacing w:after="120"/>');
    else if (b.t === "hr") body += para("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>');
    else if (b.t === "code")
      body +=
        b.text
          .split("\n")
          .map((l) =>
            para(
              `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Malgun Gothic"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${x(l)}</w:t></w:r>`,
              '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0"/>',
            ),
          )
          .join("") + para("");
    else if (b.t === "table") {
      const cols = Math.max(...b.rows.map((r) => r.length)),
        cw = Math.floor(9300 / cols);
      body +=
        `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${cw}"/>`.repeat(cols)}</w:tblGrid>` +
        b.rows
          .map(
            (r, i) =>
              `<w:tr>${Array.from({ length: cols }, (_, c) => `<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/>${i ? "" : '<w:shd w:val="clear" w:color="auto" w:fill="DCE6F2"/>'}</w:tcPr>${para(runs(r[c] || "", i ? "" : "<w:b/>"), '<w:spacing w:after="0"/>')}</w:tc>`).join("")}</w:tr>`,
          )
          .join("") +
        "</w:tbl>" +
        para("");
    }
  }
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const z = new window.JSZip();
  z.file(
    "[Content_Types].xml",
    H +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  z.file(
    "_rels/.rels",
    H +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  z.file(
    "word/document.xml",
    H +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1260" w:bottom="1440" w:left="1260" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  return z.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
