import { PPTXJS, loadScript } from "../../../platform/cdn.js";
import { plainText, slidesOf } from "./blocks.js";

// 우기 지시(2026-12-27): Scout의 논문 분석 PPT는 심플하면서도 깔끔하게 디자인한다.
// 흰 바탕, 강조색 하나, 얇은 가로줄만 쓴다. 한 장에 한 가지만 말하고 쪽 번호는 오른쪽에 작게 모은다.
export const PAPER_DECK = "논문 PPT";

const FONT = "Malgun Gothic";
const INK = "1F2433";
const SOFT = "6B7280";
const LINE = "E3E6EC";
const ACCENT = "1F7A8C";
const LEFT = 0.9;
const WIDTH = 11.53;
const BOTTOM = 6.65;

const NONE = { type: "none" };
const RULE = { type: "solid", pt: 0.75, color: LINE };
const ruled = (last) => [NONE, NONE, last ? NONE : RULE, NONE];

/** "표본 100명 (3쪽)"은 글과 쪽 번호로, "사례: 국내 3곳"은 이름과 글로 나눈다. */
export function pointOf(text) {
  const [, body, page = ""] = plainText(text).match(/^(.*?)(?:\s*\((\d[\d\s,~–-]*쪽)\))?$/s);
  const [, label = "", rest] = body.match(/^(?:([^:：]{1,10})[:：]\s+)?(.*)$/s);
  return { label, text: rest, page };
}

// 한글은 넓고 영어·숫자·빈칸은 좁다. 글꼴이 달라도 넘치지 않게 조금 넉넉히 잡는다.
const widthOf = (text, size) => [...text].reduce((sum, c) => sum + (c > "\u2e80" ? 0.95 : 0.58), 0) * (size / 72);
const linesOf = (text, size, width) => Math.ceil(widthOf(text, size) / width) || 1;

/** 글자 크기를 정하고, 한 장에 넘치면 여러 장으로 나눈다. */
export function pagesOf(points, height, width) {
  const rowOf = (p, size) => linesOf(p.label + p.text, size, width) * size * 0.02 + 0.3;
  const fits = (size) => points.reduce((sum, p) => sum + rowOf(p, size), 0) <= height;
  const size = [22, 20, 18, 16].find(fits) || 16;
  const left = height - points.reduce((sum, p) => sum + rowOf(p, size), 0);
  const air = Math.min(0.3, Math.max(0, left / (points.length || 1))); // 자리가 남으면 줄 사이를 넓힌다
  const pages = [[]];
  let used = 0;
  points.forEach((p) => {
    const h = rowOf(p, size) + air;
    if (used + h > height && pages.at(-1).length) {
      pages.push([]);
      used = 0;
    }
    pages.at(-1).push({ ...p, h });
    used += h;
  });
  return { size, pages };
}

// 표로 그리면 휴대폰·미리보기에서 줄 높이가 무시되어 촘촘해진다. 글상자와 선으로 그려 어디서나 같은 간격으로 보인다.
function drawPoints(slide, page, { y, size, labelWidth, numbered }) {
  const pageWidth = page.some((p) => p.page) ? 1.1 : 0;
  const nameWidth = numbered ? 0.7 : labelWidth;
  let before = "";
  page.forEach((p, i) => {
    const box = { y, h: p.h, margin: 0, valign: "middle", fontFace: FONT };
    const name = numbered ? String(p.no) : p.label === before ? "" : p.label;
    before = p.label;
    if (nameWidth && name)
      slide.addText(name, {
        ...box,
        x: LEFT,
        w: nameWidth - 0.1,
        fontSize: numbered ? size : size - 4,
        bold: true,
        color: ACCENT,
      });
    const inline = p.label && (numbered || !nameWidth) ? [{ text: `${p.label}  `, options: { bold: true } }] : [];
    slide.addText([...inline, { text: p.text }], {
      ...box,
      x: LEFT + nameWidth,
      w: WIDTH - nameWidth - pageWidth,
      fontSize: size,
      color: INK,
    });
    if (p.page)
      slide.addText(p.page, { ...box, x: LEFT + WIDTH - pageWidth, w: pageWidth, fontSize: 12, color: SOFT, align: "right" });
    y += p.h;
    if (i < page.length - 1) slide.addShape("line", { x: LEFT, y, w: WIDTH, h: 0, line: { color: LINE, width: 0.75 } });
  });
  return y;
}

const tableSize = (rows) => (rows.length <= 7 ? 15 : 13);
const tableRow = (rows) => (rows.length <= 7 ? 0.58 : 0.5);

function drawTable(slide, rows, y) {
  const longest = rows[0].map((_, i) => Math.min(30, Math.max(6, ...rows.map((r) => plainText(r[i]).length))));
  const total = longest.reduce((a, b) => a + b, 0);
  slide.addTable(
    rows.map((r, i) =>
      r.map((c, j) => ({
        text: plainText(c),
        options: {
          border: i ? ruled(i === rows.length - 1) : [NONE, NONE, { type: "solid", pt: 1.5, color: ACCENT }, NONE],
          bold: !i || !j,
          color: i ? INK : ACCENT,
          fontFace: FONT,
          fontSize: i ? tableSize(rows) : 13,
          valign: "middle",
        },
      })),
    ),
    {
      x: LEFT,
      y,
      w: WIDTH,
      colW: longest.map((n) => (WIDTH * n) / total),
      rowH: rows.map(() => tableRow(rows)),
      margin: [0.04, 0.12, 0.04, 0],
    },
  );
}

export async function toPaperPptx(s) {
  await loadScript(PPTXJS);
  const deck = new window.PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  const name = plainText(s.title).replace(/^논문 정리\s*-\s*/, "");
  const slides = slidesOf(s);
  const text = (slide, value, options) => slide.addText(value, { margin: 0, fontFace: FONT, color: INK, ...options });

  const cover = deck.addSlide();
  const about = (slides[0]?.items || []).filter((b) => b.t === "li").map((b) => pointOf(b.text));
  const intro = (label) => about.find((p) => p.label === label)?.text || "";
  text(cover, "논문 정리", { x: LEFT, y: 1.75, w: WIDTH, h: 0.4, fontSize: 16, bold: true, color: ACCENT });
  text(cover, name, {
    x: LEFT,
    y: 2.3,
    w: 10.6,
    h: 1.9,
    fontSize: name.length > 40 ? 32 : 38,
    bold: true,
    valign: "top",
    lineSpacingMultiple: 1.15,
  });
  cover.addShape("line", { x: LEFT, y: 4.6, w: WIDTH, h: 0, line: { color: LINE, width: 1 } });
  text(cover, [intro("저자"), intro("발표")].filter(Boolean).join("\n"), {
    x: LEFT,
    y: 4.8,
    w: WIDTH,
    h: 0.9,
    fontSize: 14,
    color: SOFT,
    valign: "top",
    lineSpacingMultiple: 1.3,
  });
  text(cover, "Orbit Star Lab · Scout", { x: LEFT, y: 6.85, w: 6, h: 0.3, fontSize: 11, color: SOFT });

  let no = 1;
  const open = (title, lead) => {
    const slide = deck.addSlide();
    no += 1;
    text(slide, title, { x: LEFT, y: 0.6, w: WIDTH, h: 0.6, fontSize: 28, bold: true, valign: "middle" });
    if (lead) text(slide, lead, { x: LEFT, y: 1.25, w: WIDTH, h: 0.45, fontSize: 16, color: ACCENT, valign: "middle" });
    text(slide, name, { x: LEFT, y: 6.95, w: 10, h: 0.25, fontSize: 10, color: SOFT });
    text(slide, String(no), { x: LEFT + WIDTH - 1, y: 6.95, w: 1, h: 0.25, fontSize: 10, color: SOFT, align: "right" });
    return slide;
  };

  slides.forEach(({ title, items }) => {
    const lead = items[0]?.t === "p" ? plainText(items[0].text) : "";
    const top = lead ? 2 : 1.6;
    const rest = lead ? items.slice(1) : items;
    const tables = rest.filter((b) => b.t === "table");
    const numbered = /한눈에/.test(title);
    const points = rest.filter((b) => b.t !== "table").map((b, i) => ({ ...pointOf(b.text), no: i + 1 }));
    const labelWidth = points.every((p) => p.label) ? 2.1 : 0; // 이름 없는 줄이 섞이면 이름을 글 앞에 붙인다
    const textWidth = WIDTH - (numbered ? 0.7 : labelWidth) - (points.some((p) => p.page) ? 1.1 : 0);
    const { size, pages } = pagesOf(points, BOTTOM - top, textWidth);
    let slide = null;
    let y = top;
    pages
      .filter((page) => page.length)
      .forEach((page, i) => {
        slide = open(title + (i ? " (계속)" : ""), i ? "" : lead);
        y = drawPoints(slide, page, { y: i ? 1.6 : top, size, labelWidth, numbered });
      });
    tables.forEach(({ rows }) => {
      const room = slide && y + 0.3 + rows.length * tableRow(rows) <= BOTTOM;
      if (!room) {
        slide = open(title, slide ? "" : lead);
        y = slide && lead && !points.length ? top : 1.6;
      } else y += 0.3;
      drawTable(slide, rows, y);
      y += rows.length * tableRow(rows);
    });
    if (!slide) open(title, lead);
  });
  return deck.write({ outputType: "blob" });
}
