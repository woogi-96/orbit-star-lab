import { safeName } from "../../../core/text.js";
import { JSZIP, loadScript } from "../../../platform/cdn.js";
import { runtime } from "../../../platform/runtime.js";
import { loadBigFile } from "../../capsules/repository.js";
import { fileDataOf, fileNameOf } from "../../capsules/service/capsules.js";
import { toExamPdf } from "../../exams/service/exams.js";
import { toDocx } from "./docx.js";
import { PAPER_DECK, toPaperPptx } from "./paper-pptx.js";
import { toPdf } from "./pdf.js";
import { toPptx } from "./pptx.js";
import { toXlsx } from "./xlsx.js";

export async function buildFile(s, fmt) {
  await loadBigFile(s);
  const base = s.filename ? s.filename.replace(/\.[^.]+$/, "") : safeName(s.title);
  if (s.raw || s.b64) return { filename: fileNameOf(s), data: fileDataOf(s) };
  if (fmt === "exam-q" || fmt === "exam-a")
    return { filename: `${base} ${fmt === "exam-q" ? "문제지" : "정답및해설"}.pdf`, data: await toExamPdf(s, fmt === "exam-a") };
  if (fmt === "pdf") return { filename: base + ".pdf", data: await toPdf(s) };
  if (fmt === "docx") return { filename: base + ".docx", data: await toDocx(s) };
  if (fmt === "xlsx") return { filename: base + ".xlsx", data: await toXlsx(s) };
  if (fmt === "pptx") return { filename: base + ".pptx", data: await (s.kind === PAPER_DECK ? toPaperPptx(s) : toPptx(s)) };
  if (fmt === "md" && (s.ext || "md") !== "md")
    return { filename: base + ".md", data: (s.isFile ? String(s.content) : `# ${s.title}\n\n${s.content}`) + "\n" };
  return { filename: fileNameOf(s), data: fileDataOf(s) };
}

// Claude pages only save some file types (.sql and .py are not among them): those go out inside a .zip.
export async function saveFile(f) {
  try {
    return await runtime.downloads.save(f);
  } catch (e) {
    if (e?.code !== "rejected_extension") throw e;
    await loadScript(JSZIP);
    const z = new window.JSZip();
    z.file(f.filename, f.data);
    return runtime.downloads.save({
      filename: f.filename.replace(/\.[^.]+$/, "") + ".zip",
      data: await z.generateAsync({ type: "blob" }),
    });
  }
}
