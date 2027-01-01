import { IMAGES, MINI } from "../../../../design-system/images.js";
import { cx } from "./canvas.js";
import { ell, rr } from "./draw/shapes.js";
import { reduce } from "./state.js";

function pic(src) {
  const i = new Image();
  i.src = src;
  return i;
}

// 우기가 준 버튼 그림: 논문·달(LUNARIA), 책(교안 서재), 트로피·별(ASTRA)
const WALLART = { paper: pic(IMAGES.wallPaper), lec: pic(IMAGES.wallLectures), astra: pic(IMAGES.wallAstra) };
export const CAPART = { art: pic(IMAGES.capsuleArt), name: pic(IMAGES.capsuleName) };

export function wallBtn(B, id, name, edge, t) {
  const g = cx.createLinearGradient(0, B.y, 0, B.y + B.h);
  g.addColorStop(0, "#0b1034");
  g.addColorStop(1, "#070a24");
  cx.fillStyle = g;
  rr(B.x, B.y, B.w, B.h, 10);
  cx.fill();
  cx.strokeStyle = edge;
  cx.lineWidth = 1.5;
  rr(B.x, B.y, B.w, B.h, 10);
  cx.stroke();
  const d = name ? 54 : 57,
    x = B.x + (B.w - d) / 2,
    y = B.y + (name ? 2.5 : (B.h - d) / 2),
    im = WALLART[id];
  if (im.complete && im.naturalWidth) {
    cx.save();
    cx.imageSmoothingQuality = "high";
    cx.drawImage(im, x, y, d, d);
    cx.restore();
  }
  // 작은 별 반짝임
  cx.fillStyle = "#ffe9b0";
  [
    [0.2, 0.2],
    [0.82, 0.3],
    [0.74, 0.14],
  ].forEach(([u, v], k) => {
    cx.globalAlpha = reduce ? 0.5 : 0.45 + 0.45 * Math.sin(t / 700 + k * 2.1 + B.x);
    ell(x + d * u, y + d * v, 0.9, 0.9);
    cx.fill();
  });
  cx.globalAlpha = 1;
  if (name) {
    const ty = B.y + B.h - 8.5,
      f = cx.createLinearGradient(0, ty - 5, 0, ty + 5);
    f.addColorStop(0, "#ffffff");
    f.addColorStop(1, "#a9bdf5");
    cx.fillStyle = f;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.font = `10.6px Georgia, "Times New Roman", serif`;
    cx.fillText(name, B.x + B.w / 2, ty);
  }
  cx.textAlign = "center";
  cx.textBaseline = "middle";
}
export const FONT = '"Gowun Dodum", "Apple SD Gothic Neo", sans-serif';
export const DISPLAY = '"Black Han Sans", "Apple SD Gothic Neo", sans-serif';

// Side view of the spaceship monorail: navy-and-silver hull, angled cockpit glass, lit cabin windows, solar wing, rear thruster.
export const TRAIN_IMG = pic(IMAGES.train);

// 우기 지시(2027-01-01): 새해 첫날 하루만 창밖에 복주머니 행성이 뜬다. 그림은 그날만 읽는다.
let fortune = null;
export const fortunePlanet = (day) => (day === "2027-01-01" ? (fortune ||= pic(IMAGES.fortunePlanet)) : null);

// 크요롱: Muse 소식을 배달하는 초록 공룡(우기가 준 그림, 배경 제거). Meeting Station 탁자의 MUSE 화면 자리에 나타났다가 메일 처리가 끝나면 사라진다.
// 회의실 그림(우기가 준 그림)과 아무도 없는 회의실
export const ROOM_IMG = pic(IMAGES.meetingRoom);
export const EMPTY_IMG = pic(IMAGES.meetingEmpty);
export const KYO_IMG = pic(IMAGES.kyorong);
// 창밖을 떠다니는 두 크요롱(우기가 준 영상에서 오린 그림 60장)
export const SPACE_KYO = pic(IMAGES.kyorongSpace);
export const CLD_IMG = pic(IMAGES.kyorongClaude);
export const MINI_IMG = Object.fromEntries(
  Object.entries(MINI).map(([id, m]) => [id, { head: pic(m.src), back: m.back ? pic(m.back.src) : null }]),
);
