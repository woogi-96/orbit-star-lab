export const formatTime = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
};
export const formatDay = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("ko-KR", { month: "short", day: "numeric" }) + " " + formatTime(iso);
};
export const nowIso = () => new Date().toISOString();
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
export const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// 우기 지시(2026-12-23): 특별 휴일 전날에 크요롱에게 한 번 알린다. 휴일이 이어지면 첫날 전에 한 통으로 알린다.
export const dayPlus = (k, n) => {
  const d = new Date(`${k}T12:00:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const mdOf = (k) => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;
