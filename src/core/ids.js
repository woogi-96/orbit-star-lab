export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Safe markdown: escape, then format.
// Drawings: ```svg blocks are drawn by the crew; ```gemini blocks are pictures Gemini draws on 우기's Mac.
export const figureId = (t) => {
  let h = 2166136261;
  for (const c of String(t).trim()) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return "g" + h.toString(36);
};
export const strHash = (t) => {
  let h = 0;
  for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
};
