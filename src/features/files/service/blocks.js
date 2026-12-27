export const plainText = (t) =>
  String(t || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2");

export function mdBlocks(src) {
  const out = [];
  let code = null,
    table = null;
  const flushT = () => {
    if (table) {
      out.push({ t: "table", rows: table });
      table = null;
    }
  };
  for (const raw of String(src || "").split("\n")) {
    if (code) {
      if (/^\s*```/.test(raw)) {
        out.push({ t: "code", text: code.join("\n") });
        code = null;
      } else code.push(raw);
      continue;
    }
    const t = raw.trim();
    let m;
    if (/^```/.test(t)) {
      flushT();
      code = [];
      continue;
    }
    if (/^\|.*\|$/.test(t)) {
      if (!/^\|[\s:|-]+\|$/.test(t))
        (table = table || []).push(
          t
            .slice(1, -1)
            .split("|")
            .map((c) => c.trim()),
        );
      continue;
    }
    flushT();
    if (!t) continue;
    if ((m = t.match(/^(#{1,6})\s+(.*)/))) out.push({ t: "h", level: m[1].length, text: m[2] });
    else if ((m = t.match(/^[-*•]\s+(.*)/))) out.push({ t: "li", text: m[1] });
    else if ((m = t.match(/^(\d+)[.)]\s+(.*)/))) out.push({ t: "li", n: m[1], text: m[2] });
    else if (/^-{3,}$/.test(t)) out.push({ t: "hr" });
    else out.push({ t: "p", text: t });
  }
  if (code) out.push({ t: "code", text: code.join("\n") });
  flushT();
  return out;
}

/** 제목마다 슬라이드 한 장: [{ title, items }] */
export function slidesOf(s) {
  const slides = [];
  mdBlocks(s.content).forEach((b) => {
    if (b.t === "hr") return;
    const isTitle = b.t === "h" && b.level <= 3;
    if (isTitle || !slides.length) slides.push({ title: plainText(isTitle ? b.text : s.title), items: [] });
    if (!isTitle) slides.at(-1).items.push(b);
  });
  return slides;
}

export function csvLine(l) {
  const out = [];
  let cur = "",
    q = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (q) {
      if (c === '"' && l[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}
