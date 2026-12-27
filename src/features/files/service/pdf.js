import { markdownToHtml } from "../../../core/markdown.js";
import { escapeHtml } from "../../../core/text.js";
import { HTML2PDF, loadScript } from "../../../platform/cdn.js";
import "../pdf-paper.css";
import { packSource } from "./pdf-source.js";

// Lay a capsule out exactly as the PDF export does (A4 content width 703px) and report anything wider than the page.
export function pdfCheck(s) {
  const doc = document.createElement("div");
  doc.className = "pdfdoc";
  doc.innerHTML = `<h1>${escapeHtml(s.title)}</h1>${markdownToHtml(s.content)}`;
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-10000px;top:0;width:703px;";
  holder.appendChild(doc);
  document.body.appendChild(holder);
  try {
    const W = doc.clientWidth,
      left = doc.getBoundingClientRect().left;
    const over = [...doc.querySelectorAll("table, pre, code, p, li, img")].filter(
      (n) => n.getBoundingClientRect().right - left > W + 1 || (n.tagName !== "CODE" && n.scrollWidth > n.clientWidth + 1),
    );
    const pages = Math.max(1, Math.ceil(doc.scrollHeight / 1031)),
      tables = doc.querySelectorAll("table").length;
    return over.length
      ? `[PDF 검사 · ${s.title}] 페이지가 이 캡슐을 A4 PDF와 같은 폭(703px)으로 그려 재 보니 ${over.length}곳이 폭을 넘어 잘릴 수 있음: ${over
          .slice(0, 5)
          .map((n) => `「${n.textContent.trim().slice(0, 40)}」`)
          .join(", ")}. 약 ${pages}쪽, 표 ${tables}개.`
      : `[PDF 검사 · ${s.title}] 페이지가 이 캡슐을 A4 PDF와 같은 폭(703px)으로 그려 직접 재 봄: 폭을 넘는 곳 0곳(표 ${tables}개와 코드 모두 A4 폭 안, 긴 코드는 칸 안에서 줄바꿈). 약 ${pages}쪽.`;
  } finally {
    holder.remove();
  }
}

// 브라우저가 한 번에 그릴 수 있는 높이를 넘으면 PDF가 전부 빈 종이가 된다 → 약 8쪽씩 나눠 그린다.
const PDF_PART = 8200;

function pdfParts(doc) {
  const kids = [...doc.children],
    fits = doc.scrollHeight <= PDF_PART * 1.4;
  if (fits || !kids.length) return [doc];
  const list = [];
  kids.forEach((k) => {
    const hh = k.getBoundingClientRect().height;
    if (hh <= PDF_PART) {
      list.push([k, hh]);
      return;
    }
    if (k.tagName === "TABLE") {
      // 아주 긴 표는 제목 줄을 되풀이하며 나눈다
      const rows = [...k.querySelectorAll("tr")],
        head = rows[0]?.querySelector("th") ? rows[0] : null;
      let cur = null,
        h = 0;
      rows.forEach((row) => {
        if (row === head) return;
        const rh = row.getBoundingClientRect().height;
        if (!cur || h + rh > PDF_PART * 0.8) {
          cur = k.cloneNode(false);
          if (head) cur.appendChild(head.cloneNode(true));
          list.push([cur, 0]);
          h = 0;
        }
        cur.appendChild(row.cloneNode(true));
        h += rh;
        list[list.length - 1][1] = h;
      });
    } else if (k.tagName === "PRE") {
      const ls = k.textContent.split("\n"),
        n = Math.ceil(hh / (PDF_PART * 0.8)),
        per = Math.ceil(ls.length / n);
      for (let i = 0; i < ls.length; i += per) {
        const c = k.cloneNode(false);
        c.textContent = ls.slice(i, i + per).join("\n");
        list.push([c, hh / n]);
      }
    } else if (k.children.length > 1)
      [...k.children].forEach((c) => {
        const w = k.cloneNode(false),
          ch = c.getBoundingClientRect().height;
        w.appendChild(c.cloneNode(true));
        list.push([w, ch]);
      });
    else list.push([k, hh]);
  });
  const out = [];
  let part = null,
    h = 0;
  list.forEach(([k, hh], i) => {
    const headK = /^H[1-4]$/.test(k.tagName) || k.classList.contains("part");
    if (!part || h + hh > PDF_PART || (headK && h > PDF_PART * 0.75) || (headK && h + hh + (list[i + 1]?.[1] || 0) > PDF_PART)) {
      part = doc.cloneNode(false);
      out.push(part);
      h = 0;
    }
    part.appendChild(k.cloneNode(true));
    h += hh;
  });
  out.forEach((p) => p.firstElementChild?.classList.remove("pb"));
  return out;
}

export async function pdfFrom(doc, opt, source = "") {
  const parts = pdfParts(doc);
  opt = { ...opt, image: { type: "jpeg", quality: parts.length > 1 ? 0.72 : 0.92 } };
  let w = window.html2pdf().set(opt).from(parts[0]).toPdf();
  for (const p of parts.slice(1))
    w = w
      .get("pdf")
      .then((pdf) => {
        pdf.addPage();
      })
      .from(p)
      .toContainer()
      .toCanvas()
      .toPdf();
  if (source)
    w = w.get("pdf").then((pdf) => {
      pdf.setProperties({ keywords: packSource(source) });
    });
  return await w.outputPdf("blob");
}

export async function toPdf(s) {
  await loadScript(HTML2PDF);
  const doc = document.createElement("div");
  doc.className = "pdfdoc";
  doc.innerHTML = `<h1>${escapeHtml(s.title)}</h1>${markdownToHtml(s.content)}`;
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-10000px;top:0;";
  holder.appendChild(doc);
  document.body.appendChild(holder);
  try {
    return await pdfFrom(
      doc,
      {
        margin: [12, 12, 14, 12],
        html2canvas: { scale: 2, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4" },
        pagebreak: { mode: ["css", "legacy"], avoid: ["tr", "pre", "li", "h3", "h4"] },
      },
      `# ${s.title}\n\n${s.content}`,
    );
  } finally {
    holder.remove();
  }
}
