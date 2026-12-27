import { PPTXJS, loadScript } from "../../../platform/cdn.js";
import { mdBlocks, plainText } from "./blocks.js";

export async function toPptx(s) {
  await loadScript(PPTXJS);
  const p = new window.PptxGenJS();
  p.layout = "LAYOUT_WIDE";
  const FONT = "Malgun Gothic";
  const head = (sl, t) => {
    sl.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.12, fill: { color: "6FD6E0" } });
    sl.addText(t, { x: 0.6, y: 0.35, w: 12.1, h: 0.8, fontSize: 26, bold: true, color: "1B1F3B", fontFace: FONT });
  };
  const cover = p.addSlide();
  cover.background = { color: "1B1F3B" };
  cover.addText(plainText(s.title), {
    x: 0.7,
    y: 2.3,
    w: 12,
    h: 1.5,
    fontSize: s.title.length > 40 ? 28 : 36,
    bold: true,
    color: "FFFFFF",
    fontFace: FONT,
  });
  cover.addText("Orbit Star Lab", { x: 0.7, y: 3.9, w: 12, h: 0.5, fontSize: 16, color: "8FD3E0", fontFace: FONT });
  const slides = [];
  let cur = null;
  mdBlocks(s.content).forEach((b) => {
    if (b.t === "h" && b.level <= 3) {
      cur = { title: plainText(b.text), items: [] };
      slides.push(cur);
      return;
    }
    if (b.t === "hr") return;
    if (!cur) {
      cur = { title: plainText(s.title), items: [] };
      slides.push(cur);
    }
    cur.items.push(b);
  });
  for (const sd of slides) {
    const texts = sd.items.filter((b) => b.t !== "table"),
      tables = sd.items.filter((b) => b.t === "table");
    for (let i = 0; i < texts.length || (i === 0 && !tables.length); i += 7) {
      const sl = p.addSlide();
      head(sl, sd.title + (i ? " (계속)" : ""));
      const chunk = texts.slice(i, i + 7);
      const size = chunk.length <= 6 && chunk.every((b) => b.t !== "code" && b.text.length <= 90) ? 24 : 18; // 글이 적으면 크게
      if (chunk.length)
        sl.addText(
          chunk.map((b) => ({
            text: b.t === "code" ? b.text : plainText(b.text),
            options: {
              bullet: b.t === "li" ? (b.n ? { type: "number" } : true) : false,
              fontFace: b.t === "code" ? "Consolas" : FONT,
              fontSize: b.t === "code" ? 12 : b.t === "h" ? size + 2 : size,
              bold: b.t === "h",
              breakLine: true,
            },
          })),
          { x: 0.7, y: 1.35, w: 11.9, h: 5.6, valign: "top", color: "222222", paraSpaceAfter: size > 18 ? 14 : 8 },
        );
    }
    tables.forEach((t) => {
      const sl = p.addSlide();
      head(sl, sd.title);
      sl.addTable(
        t.rows.map((r, i) => r.map((c) => ({ text: plainText(c), options: i ? {} : { bold: true, fill: { color: "DCE6F2" } } }))),
        {
          x: 0.6,
          y: 1.35,
          w: 12.1,
          fontFace: FONT,
          fontSize: t.rows.length <= 9 ? 16 : 13,
          border: { type: "solid", pt: 0.5, color: "999999" },
          autoPage: true,
        },
      );
    });
  }
  return p.write({ outputType: "blob" });
}
