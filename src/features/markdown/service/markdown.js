import { figureId } from "../../../core/ids.js";
import { store } from "../../../core/store.js";
import { escapeHtml } from "../../../core/text.js";

export const FIG_RE = /```(svg|gemini)[^\n]*\n([\s\S]*?)```/gi;

function cleanSvg(t) {
  let v = String(t).trim();
  const a = v.search(/<svg[\s>]/i),
    b = v.toLowerCase().lastIndexOf("</svg>");
  if (a < 0 || b < a) return "";
  v = v
    .slice(a, b + 6)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  if (!/xmlns=/.test(v.slice(0, 200))) v = v.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const head = v.slice(0, v.indexOf(">") + 1),
    vb = head.match(/viewBox\s*=\s*["'][\d.\s-]*?([\d.]+)[\s,]+([\d.]+)\s*["']/i);
  if (vb && !/\swidth\s*=/.test(head)) {
    const w = Math.min(+vb[1], 640) || 640,
      h = Math.round((w * +vb[2]) / +vb[1]) || 400;
    v = v.replace(/<svg/i, `<svg width="${w}" height="${h}"`);
  }
  return v;
}
const svgUrl = (v) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(v);

function figureHtml(f, n) {
  if (f.k === "svg") {
    const v = cleanSvg(f.c);
    return v
      ? `<figure class="fig"><img src="${svgUrl(v)}" alt="그림 ${n + 1}"><figcaption>그림 ${n + 1}<button type="button" class="figsave">PNG 저장</button></figcaption></figure>`
      : "";
  }
  const id = figureId(f.c),
    r = store.imgs?.get(id),
    url = String(r?.url || "");
  if (r?.status === "done" && /^(https:\/\/|\/)/.test(url))
    return `<figure class="fig"><img src="${escapeHtml(url)}" alt="${escapeHtml(f.c.slice(0, 120))}"><figcaption>그림 ${n + 1} · Gemini<button type="button" class="figsave">그림 저장</button></figcaption></figure>`;
  const st =
    r?.status === "failed"
      ? `Gemini가 그리지 못했어요${r.error ? ": " + r.error : ""}`
      : "Gemini 그림 대기 중 · 근무 시간에 우기 맥북에서 20분마다 그려서 이 자리에 붙여요";
  return `<figure class="fig gwait">🎨 ${escapeHtml(st)}<small>${escapeHtml(f.c.slice(0, 400))}</small></figure>`;
}

export function markdownToHtml(src) {
  const blocks = [],
    figs = [];
  src = String(src ?? "").replace(FIG_RE, (_, k, c) => {
    figs.push({ k: k.toLowerCase(), c });
    return `\n\u0001${figs.length - 1}\u0001\n`;
  });
  const s = escapeHtml(src).replace(/```[^\n]*\n([\s\S]*?)```/g, (_, c) => {
    blocks.push(c);
    return "\u0000" + (blocks.length - 1) + "\u0000";
  });
  const inline = (t) =>
    t
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  const out = [];
  let list = null,
    table = null;
  const flush = () => {
    if (list) {
      out.push(`<${list.t}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.t}>`);
      list = null;
    }
    if (table) {
      out.push(
        "<table>" +
          table
            .map((r, i) => "<tr>" + r.map((c) => (i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join("") + "</tr>")
            .join("") +
          "</table>",
      );
      table = null;
    }
  };
  for (const line of s.split("\n")) {
    const t = line.trim();
    let m;
    if (/^\u0000\d+\u0000$/.test(t)) {
      flush();
      out.push(`<pre><code>${blocks[+t.slice(1, -1)]}</code></pre>`);
      continue;
    }
    if (/^\u0001\d+\u0001$/.test(t)) {
      flush();
      const n = +t.slice(1, -1);
      out.push(figureHtml(figs[n], n));
      continue;
    }
    if (/^\|.*\|$/.test(t)) {
      if (/^\|[\s:|-]+\|$/.test(t)) continue;
      if (list) flush();
      table = table || [];
      table.push(
        t
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim()),
      );
      continue;
    }
    if ((m = t.match(/^(#{1,4})\s+(.*)/))) {
      flush();
      out.push(m[1].length <= 2 ? `<h3>${inline(m[2])}</h3>` : `<h4>${inline(m[2])}</h4>`);
      continue;
    }
    if ((m = t.match(/^[-*•]\s+(.*)/))) {
      if (!list || list.t !== "ul") {
        flush();
        list = { t: "ul", items: [] };
      }
      list.items.push(m[1]);
      continue;
    }
    if ((m = t.match(/^\d+[.)]\s+(.*)/))) {
      if (!list || list.t !== "ol") {
        flush();
        list = { t: "ol", items: [] };
      }
      list.items.push(m[1]);
      continue;
    }
    if (/^-{3,}$/.test(t)) {
      flush();
      out.push("<hr>");
      continue;
    }
    if (!t) {
      flush();
      continue;
    }
    flush();
    out.push(`<p>${inline(t)}</p>`);
  }
  flush();
  return out.join("");
}
