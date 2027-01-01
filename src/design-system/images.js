import nova from "./images/crew-nova.webp";
import novaBack from "./images/crew-nova-back.webp";
import orbit from "./images/crew-orbit.webp";
import quanty from "./images/crew-quanty.webp";
import query from "./images/crew-query.webp";
import pyro from "./images/crew-pyro.webp";
import scout from "./images/crew-scout.webp";
import finder from "./images/crew-finder.webp";
import kyorong from "./images/kyorong.webp";
import kyorongClaude from "./images/kyorong-claude.webp";
import kyorongSpace from "./images/kyorong-space.webp";
import wallPaper from "./images/wall-paper.webp";
import wallLectures from "./images/wall-lec.webp";
import wallAstra from "./images/wall-astra.webp";
import capsuleArt from "./images/capsule-art.webp";
import capsuleName from "./images/capsule-name.webp";
import train from "./images/train.webp";
import meetingRoom from "./images/meeting-room.webp";
import meetingEmpty from "./images/meeting-empty.webp";
import meetingNova from "./images/meeting-nova.webp";
import meetingClaude from "./images/meeting-claude.webp";
import meetingMuse from "./images/meeting-muse.webp";
import titleLogo from "./images/title-logo.webp";
import fortunePlanet from "./images/fortune-planet.webp";
import crestLogo from "./images/crest-logo.webp";

// 크루 미니미 얼굴(우기가 준 그림). w·h 크기, cx 얼굴 중심, fit 옷 색, back Nova의 뒷머리
export const MINI = {
  manager: { w: 219, h: 180, cx: 131.9, fit: "#6d42b5", src: nova, back: { w: 272, h: 146, x: -16.8, y: 99.2, src: novaBack } },
  predict: { w: 201, h: 178, cx: 102.7, fit: "#24367f", src: orbit },
  stats: { w: 179, h: 169, cx: 94.5, fit: "#2ba39c", src: quanty },
  sqld: { w: 178, h: 176, cx: 90.2, fit: "#2f6fdc", src: query },
  python: { w: 197, h: 177, cx: 99.8, fit: "#2f7a43", src: pyro },
  paper: { w: 198, h: 178, cx: 99.8, fit: "#8a5230", src: scout },
  finder: { w: 199, h: 178, cx: 100.9, fit: "#d8401f", src: finder },
};

/** 우기가 준 그림들. kyorong: Muse 소식을 배달하는 초록 공룡, kyorongClaude: 클로드의 메일을 배달하는 주황 공룡 */
export const IMAGES = {
  kyorong,
  kyorongClaude,
  kyorongSpace,
  wallPaper,
  wallLectures,
  wallAstra,
  capsuleArt,
  capsuleName,
  train,
  titleLogo,
  crestLogo,
  fortunePlanet,
  meetingRoom,
  meetingEmpty,
  meetingNova,
  meetingClaude,
  meetingMuse,
};
