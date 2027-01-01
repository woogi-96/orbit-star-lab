import { CREW } from "../../../core/crew.js";
import { newId } from "../../../core/ids.js";
import { closeDialogs, isTouch, requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { readAttached } from "../../files/service/attach.js";
import { MAT_LIMIT } from "../../missions/service/context.js";
import { saveMessage } from "../repository.js";

// 답장한 Crew는 우기가 그 대화를 열 때까지 모니터가 반짝인다(우기 지시 2026-12-23: 손 흔들기 대신).
export const handsUp = new Set(
  (() => {
    try {
      return JSON.parse(localStorage.getItem("orbit:hands") || "[]");
    } catch {
      return [];
    }
  })(),
);

export function setHandUp(id, on) {
  if (on && ui.agent === id && ui.talkOpen && !document.hidden) return;
  if (on) handsUp.add(id);
  else handsUp.delete(id);
  try {
    localStorage.setItem("orbit:hands", JSON.stringify([...handsUp]));
  } catch {}
}

export function postMessage(msg) {
  const m = { id: newId(), createdAt: nowIso(), ...msg };
  store.talk.set(m.id, m);
  saveMessage(m.id, m);
  notify();
  return m;
}

export function selectAgent(id, fromScene) {
  ui.agent = id;
  if (handsUp.has(id)) setHandUp(id, false);
  try {
    localStorage.setItem("orbit:agent", id);
  } catch {}
  ui.notice = "";
  if (fromScene) {
    closeDialogs();
    ui.talkOpen = true;
    if (!isTouch()) requestFocus("msg");
  }
  notify();
}

// 우기가 첨부한 원본 파일: Nova가 크요롱에게 수정을 맡길 때 함께 보낸다(저장하지 않고 페이지가 열려 있는 동안만).
const originalFiles = new Map();
export const keepOriginal = (f) => {
  originalFiles.delete(f.name);
  originalFiles.set(f.name, f);
  while (originalFiles.size > 12) originalFiles.delete(originalFiles.keys().next().value);
};

// Safari는 노트북을 "이름.ipynb.txt"나 "이름.ipynb.json"으로 받기도 한다. 그때는 노트북으로 본다.
const asNotebook = (file) =>
  /\.ipynb\.(txt|json)$/i.test(file.name) ? new File([file], file.name.replace(/\.\w+$/, ""), { type: file.type }) : file;

export function addFiles(list) {
  [...list].slice(0, 8).forEach((picked) => {
    if (ui.files.length >= 8) return;
    const file = asNotebook(picked);
    const f = { id: newId(), name: file.name, size: file.size, busy: true, text: "", err: "" };
    ui.files.push(f);
    notify();
    keepOriginal(file);
    readAttached(file)
      .then(
        ({ text, picture }) => {
          f.text = text.slice(0, MAT_LIMIT);
          f.cut = text.length > MAT_LIMIT;
          f.picture = !!picture;
        },
        (e) => {
          f.err = e?.msg || "읽지 못했어요";
        },
      )
      .finally(() => {
        f.busy = false;
        notify();
      });
  });
}

/** 이름으로 찾은 원본 파일 */
export const originalsOf = (list) =>
  list
    .filter((f) => originalFiles.has(f.name))
    .map((f) => ({ filename: f.name, blob: originalFiles.get(f.name), text: f.picture ? "" : f.text, title: f.name }));

export const originalNotebook = (name) => originalFiles.get(name);

// 우기가 이 일에 붙인 원본 파일(반려 뒤 다시 하는 일이면 처음 요청의 파일도)
export function originalFilesFor(run) {
  const mats = [run.m.material, store.missions.get(run.revisionOf?.missionId)?.material].filter(Boolean).join("\n"),
    files = [],
    big = [];
  let room = 9e6;
  originalFiles.forEach((f, n) => {
    if (!mats.includes(`[${n}]`)) return;
    if (f.size > room) {
      big.push(n);
      return;
    }
    room -= f.size;
    files.push({ filename: n, blob: f, text: "", title: n });
  });
  const text = !files.length && mats && !/^\[K-MOOC 강좌 목록/.test(mats) ? mats.slice(0, 6000) : "";
  return { files, big, text };
}

/** 지난번에 보던 Crew의 채팅에서 시작한다. */
export function restoreAgent() {
  try {
    const last = localStorage.getItem("orbit:agent");
    if (last && CREW[last]) ui.agent = last;
  } catch {} // 저장 공간을 못 쓰는 브라우저: Nova부터 시작
}
