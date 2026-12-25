import { CREW } from "../../../core/crew.js";
import { notify, store } from "../../../core/store.js";
import { readCenter, readLibrary, readReferences } from "../repository.js";

// 교안(library·refs)과 개인 설정(메일 주소·학교·Crew의 교안 지식)은 이 코드에 넣지 않는다.
// 센터 주인의 개인 저장소(arcana/library, arcana/refs, arcana/private/center)에서만 읽고, 내 컴퓨터에서 열 때는 옆에 둔 json 파일을 읽는다.
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+)$/.test(location.hostname);
export const CENTER = {
  grad: "대학원",
  gradFull: "대학원",
  museTo: "", // 크요롱(Muse)의 메일 주소
  acadUrl: "", // 학사일정 주소
  scout:
    '[Scout의 논문 분석법]\n논문을 분석해 달라고 하면 연구 질문·자료·변수와 척도·분석 방법·결과·해석과 한계를 차례로 정리하고, 마지막에 논문 점검표를 붙인다. 자료에 없는 숫자는 지어내지 않고 "논문에서 확인 필요"라고 적는다.',
};

// 개인 설정(메일 주소·학교)을 다 읽을 때까지 메일 보내기가 기다린다. 10초가 지나면 그냥 간다.
let settle;
export const centerReady = new Promise((ok) => {
  settle = ok;
  setTimeout(ok, 10000);
});

export function centerSet(v) {
  if (v) {
    CENTER.museTo = String(v.museTo || "").toLowerCase();
    CENTER.acadUrl = String(v.acadUrl || "");
    ["grad", "gradFull", "scout"].forEach((k) => {
      if (v[k]) CENTER[k] = String(v[k]);
    });
    Object.entries(v.roles || {}).forEach(([k, t]) => {
      if (CREW[k] && t) CREW[k].role = String(t);
    });
  }
  settle();
}

export function libDone(state) {
  store.libState = store.lib.size ? "ready" : state;
  notify();
}

const readJson = (file) =>
  fetch(file)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
const addAll = (map, list) => (Array.isArray(list) ? list : []).forEach((e) => e?.id && map.set(e.id, e));

/** 내 컴퓨터에서 열었을 때 옆에 둔 교안·설정 파일을 읽는다. K-MOOC 강좌 목록은 어디서나 읽는다(맥북이 매주 새로 만든다). */
export function loadLocalFiles() {
  readJson("kmooc.json").then((d) => {
    if (Array.isArray(d?.courses)) store.kmooc = d;
  });
  if (!LOCAL) return;
  readJson("library.json").then((list) => {
    addAll(
      store.lib,
      (Array.isArray(list) ? list : []).filter((e) => e?.text),
    );
    if (store.lib.size) libDone("ready");
  });
  readJson("refs.json").then((list) => addAll(store.ref, list));
  readJson("private.json").then((v) => v && centerSet(v));
}

/** 로그인한 주인의 저장소에서 교안·참고 자료·개인 설정을 읽는다. */
export function loadCenter() {
  readCenter()
    .then((v) => {
      if (v || !LOCAL) centerSet(v);
      notify();
    })
    .catch(() => {}); // 못 읽으면 centerReady가 10초 뒤 저절로 풀린다
  const keepLocal = (map) => (docs) => docs.forEach((e, id) => map.has(id) || map.set(id, e));
  readReferences()
    .then(keepLocal(store.ref))
    .catch(() => {}); // 참고 자료 없이도 일할 수 있다
  readLibrary()
    .then(keepLocal(store.lib))
    .then(() => libDone("locked"))
    .catch(() => libDone("error"));
}
