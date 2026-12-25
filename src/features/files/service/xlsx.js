import { XLSXJS, loadScript } from "../../../platform/cdn.js";
import { csvLine, mdBlocks, plainText } from "./blocks.js";

export async function toXlsx(s) {
  await loadScript(XLSXJS);
  const X = window.XLSX,
    wb = X.utils.book_new(),
    used = new Set();
  const cell = (v) => {
    const t = plainText(v),
      n = t.replace(/,/g, "");
    return /^-?\d+(\.\d+)?$/.test(n) && n.length < 15 && !/^0\d/.test(n) ? Number(n) : t;
  };
  const add = (rows, name) => {
    let sn =
      String(name || `Sheet${used.size + 1}`)
        .replace(/[\\/?*[\]:]/g, " ")
        .trim()
        .slice(0, 31) || `Sheet${used.size + 1}`;
    for (let k = 2; used.has(sn); k++) sn = sn.slice(0, 28) + "_" + k;
    used.add(sn);
    const aoa = rows.map((r) => r.map(cell)),
      ws = X.utils.aoa_to_sheet(aoa);
    const w = [];
    rows.forEach((r) =>
      r.forEach((v, i) => {
        w[i] = Math.max(
          w[i] || 0,
          [...plainText(v)].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 2 : 1), 0),
        );
      }),
    );
    ws["!cols"] = w.map((n) => ({ wch: Math.min(60, Math.max(8, n + 2)) }));
    X.utils.book_append_sheet(wb, ws, sn);
  };
  let name = null;
  mdBlocks(s.content).forEach((b) => {
    if (b.t === "h") name = plainText(b.text);
    else if (b.t === "table") {
      add(b.rows, name);
      name = null;
    }
  });
  if (!used.size) {
    const lines = String(s.content)
      .split("\n")
      .filter((l) => l.trim());
    const csv = lines.length > 1 && lines.every((l) => l.includes(","));
    add(csv ? lines.map(csvLine) : lines.map((l) => [plainText(l.replace(/^#+\s*|^[-*•]\s+/, ""))]), s.title);
  }
  return new Blob([X.write(wb, { bookType: "xlsx", type: "array" })], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
