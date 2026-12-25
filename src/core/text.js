export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const escapeRegExp = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const goalHead = (g) => String(g).split("\n\n[")[0];
export const goalExtra = (g) => {
  const i = String(g).indexOf("\n\n[");
  return i < 0
    ? ""
    : String(g)
        .slice(i + 2)
        .replace(/\n/g, " · ");
};
export const safeName = (t) =>
  String(t || "")
    .replace(/[\\/:*?"<>|\n\r\t]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "capsule";
