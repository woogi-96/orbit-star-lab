import { newId } from "../../../core/ids.js";
import { notify } from "../../../core/store.js";
import { runtime } from "../../../platform/runtime.js";
import { asNotebook, readAttached } from "../../files/service/attach.js";
import { linkPrompt } from "../prompts.js";
import { keep, room } from "./meetings.js";

// 우기 지시(2026-12-30): 회의실에서 첨부 파일과 하이퍼링크도 읽는다.
const MAX_FILES = 3; // 한 번에 붙이는 파일
const MAX_FILE = 20_000; // 파일 하나에서 읽는 글자
const MAX_MEETING = 60_000; // 한 회의에 보관하는 파일 글자(저장 공간이 넘치지 않게)
const MAX_LINKS = 3;

/** 회의 입력칸에 파일을 붙이고 글자를 읽는다. */
export function attachFiles(list) {
  [...list].forEach((file) => {
    if (room.files.length >= MAX_FILES) return;
    const f = { id: newId(), name: file.name, busy: true, text: "", err: "" };
    room.files = [...room.files, f];
    asNotebook(file)
      .then(readAttached)
      .then(
        ({ text, picture }) => {
          if (picture) f.err = "그림이라 글자를 읽지 못해요";
          else if (!text.trim()) f.err = "글자가 없어요";
          else Object.assign(f, { text: text.slice(0, MAX_FILE), cut: text.length > MAX_FILE });
        },
        (e) => (f.err = e?.msg || "읽지 못했어요"),
      )
      .finally(() => {
        f.busy = false;
        notify();
      });
  });
  notify();
}

export function dropAttached(f) {
  room.files = room.files.filter((x) => x !== f);
  notify();
}

export const attachBusy = () => room.files.some((f) => f.busy);
export const attachReady = () => room.files.some((f) => f.text);

/** 붙인 파일을 말 한 줄에 옮기고 입력칸을 비운다. */
export function takeAttached(m) {
  let left = MAX_MEETING - m.lines.flatMap((l) => l.files || []).reduce((n, f) => n + f.text.length, 0);
  const files = [];
  for (const f of room.files.filter((x) => x.text)) {
    const text = f.text.slice(0, Math.max(0, left));
    left -= text.length;
    if (text) files.push({ name: f.name, text, cut: !!f.cut || text.length < f.text.length });
  }
  room.files = [];
  return files;
}

const SECRET = /token|key|auth|sig|secret|passw|session|code/i;
/** 글에 든 주소들. 열쇠처럼 보이는 값은 검색에 보내지 않는다. */
export function linksIn(text) {
  const found = String(text).match(/https?:\/\/[^\s<>"'`]+/g) || [];
  const urls = found.flatMap((raw) => {
    try {
      const url = new URL(raw.replace(/[),.!?\]}]+$/, ""));
      url.username = url.password = url.hash = "";
      [...url.searchParams.keys()].filter((k) => SECRET.test(k)).forEach((k) => url.searchParams.delete(k));
      return [url.href];
    } catch {
      return [];
    }
  });
  return [...new Set(urls)].slice(0, MAX_LINKS);
}

/** 말에 든 주소의 내용을 웹 검색으로 찾아 둔다. 페이지는 주소를 직접 열 수 없어서, 못 찾으면 못 찾았다고 적는다. */
export async function readLinks(m, line) {
  const urls = linksIn(line.text);
  if (!urls.length) return;
  line.links = urls.map((url) => ({ url, busy: true }));
  notify();
  const canSearch = (await runtime.sample?.limits?.().catch(() => null))?.webSearch;
  await Promise.all(
    line.links.map(async (link) => {
      try {
        if (!canSearch) throw new Error("no search");
        const got = await runtime.sample(linkPrompt(link.url), { cache: false, webSearch: true });
        const text = String(got.text || "").trim();
        if (text && !/^못 찾음/.test(text)) link.text = text.slice(0, 3000);
      } catch (e) {
        console.warn("링크 읽기", e);
      }
      delete link.busy;
      notify();
    }),
  );
  keep(m);
}
