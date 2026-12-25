import { toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store, ui } from "../../../core/store.js";
import { isDate, nowIso, ymd } from "../../../core/time.js";
import { saveJoin } from "../../contests/repository.js";
import { saveFile } from "../../files/service/build.js";
import { toDocx } from "../../files/service/docx.js";
import { deskWork } from "../../missions/service/missions.js";
import { openDialog } from "../../navigation/service/navigation.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { removeActivity, removeActivityDoc, saveActivity, saveActivityDoc } from "../repository.js";

export const activityState = { loaded: false, docsLoaded: false, busy: false };
export const ymText = (d) => {
  const t = String(d || "");
  return /^\d{4}-\d{2}/.test(t) ? t.slice(0, 7).replace("-", ".") : /^\d{4}$/.test(t) ? t : "";
};

function joinStatus(j) {
  if (j.resultStatus === "won") return "수상";
  if (j.submittedAt)
    return j.resultStatus === "notwon"
      ? "출품"
      : j.resultStatus === "announced" || j.resultStatus === "found"
        ? "출품 · 결과 발표"
        : "출품 · 결과 대기";
  return isDate(j.end) && j.end >= ymd(new Date()) ? "참가 준비 중" : "참가";
}

export function actList() {
  const out = [];
  store.acts.forEach((x) => {
    if (String(x.name || "").trim()) {
      const st = x.status || "참가";
      out.push({
        key: `a:${x.id}`,
        src: x.src === "resume" ? "이력서" : "직접 추가",
        name: String(x.name).trim(),
        host: x.host || "",
        when: String(x.when || ""),
        status: st,
        won: st === "수상",
        inDoc: !/예정|준비/.test(st),
        work: x.work || "",
        desc: x.desc || "",
        repo: x.repo || "",
        descBy: x.descBy || "",
      });
    }
  });
  store.joins.forEach((j) => {
    const c = store.contests.get(j.id);
    out.push({
      key: `j:${j.id}`,
      src: "일정에서 참여",
      name: String(j.name || c?.name || "").trim(),
      host: j.host || c?.host || "",
      when: String(j.submittedAt || j.joinedAt || "").slice(0, 7),
      status: joinStatus(j),
      won: j.resultStatus === "won",
      inDoc: !!j.submittedAt,
      work: j.work || "",
      desc: j.workDesc || "",
      repo: j.repo || "",
      descBy: j.descBy || "",
    });
  });
  return out.filter((x) => x.name).sort((a, b) => String(b.when).localeCompare(String(a.when)) || a.name.localeCompare(b.name));
}

// 우기 지시(2026-12-22): 이력서 대외활동 문서에는 실제로 참가한 대회만, '참가 준비 중'·'결과 대기' 같은 진행 상태 문구 없이 쓴다(수상만 표시).
const docItems = () => actList().filter((x) => x.inDoc);
export const wonTag = (x) => (x.won ? " · 수상" : "");
const actSig = (l) => JSON.stringify(l.map((x) => [x.name, x.host, x.when, !!x.won, x.work, x.desc]));
const latestDoc = () => [...store.docs.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] || null;

function actMarkdown(l) {
  return [
    "## 대외활동 (공모전 · 대회)",
    "",
    ...l.flatMap((x) => [
      `- **${ymText(x.when) || "-"}** ${x.name}${x.host ? ` · ${x.host}` : ""}${wonTag(x)}`,
      ...(x.work || x.desc ? [`- 　${x.work ? `출품작: ${x.work}` : ""}${x.work && x.desc ? " — " : ""}${x.desc}`] : []),
    ]),
  ].join("\n");
}

function actPlain(l) {
  return [
    "대외활동 (공모전 · 대회)",
    ...l.flatMap((x) => [
      `${(ymText(x.when) || "-").padEnd(8)} ${x.name}${x.host ? ` · ${x.host}` : ""}${wonTag(x)}`,
      ...(x.work || x.desc ? [`         ${x.work ? `출품작: ${x.work}` : ""}${x.work && x.desc ? " — " : ""}${x.desc}`] : []),
    ]),
  ].join("\n");
}

// 문서 만들기: 바뀐 게 있을 때만(수동은 바뀐 게 없으면 알려만 준다)
export async function makeActDoc(manual) {
  if (activityState.busy || !store.loaded || !activityState.loaded || !activityState.docsLoaded) return null;
  const l = docItems(),
    sig = actSig(l),
    last = latestDoc();
  if (!l.length) {
    if (manual)
      postMessage({
        agent: "finder",
        role: "agent",
        text: "[대외활동 정리] 아직 참가(제출)를 마친 대회가 없어요. 대회에 접수하고 Astra C에서 '참가 완료'를 누르면 정리해 드릴게요.",
      });
    return null;
  }
  if (last && last.sig === sig) {
    if (manual) {
      postMessage({
        agent: "finder",
        role: "agent",
        text: `[대외활동 정리] 지난 문서(${String(last.at).slice(0, 10)}) 이후로 바뀐 대회가 없어서 새로 만들지 않았어요. 서류함의 최신 문서를 쓰면 돼요.`,
      });
      notify();
    }
    return null;
  }
  activityState.busy = true;
  try {
    deskWork("finder", "이력서 대외활동 정리 중", 6000);
    const prev = last ? last.items || [] : [],
      keyOf = (x) => `${x.name}|${x.host}`;
    const changes = l
      .map((x) => {
        const o = prev.find((p) => keyOf(p) === keyOf(x));
        return !o
          ? `추가: ${x.name}`
          : x.won && !o.won
            ? `수상: ${x.name}`
            : o.work !== x.work || o.desc !== x.desc || o.when !== x.when
              ? `내용 수정: ${x.name}`
              : "";
      })
      .filter(Boolean)
      .concat(prev.filter((p) => !l.some((x) => keyOf(x) === keyOf(p))).map((p) => `빠짐: ${p.name}`));
    const day = ymd(new Date()),
      id = `act-${Date.now().toString(36)}`;
    const doc = {
      type: "activities",
      title: `이력서 대외활동 업데이트 (${day})`,
      at: nowIso(),
      sig,
      items: l.map((x) => ({ name: x.name, host: x.host, when: x.when, won: !!x.won, work: x.work, desc: x.desc, src: x.src })),
      md: actMarkdown(l),
      text: actPlain(l),
      changes: last ? changes : ["처음 정리"],
    };
    store.docs.set(id, { ...doc, id });
    saveActivityDoc(id, doc);
    postMessage({
      agent: "finder",
      role: "agent",
      text: `[대외활동 업데이트] 우기가 참가한 대회 ${l.length}건을 이력서 대외활동 형식으로 정리해서 서류함에 저장했어요.${
        last && changes.length
          ? `\n${changes
              .slice(0, 8)
              .map((c) => `- ${c}`)
              .join("\n")}`
          : ""
      }\nFinder 채팅 위 '🗂 서류함'에서 복사하거나 Word로 내려받을 수 있어요.`,
    });
    scene.say("finder", "대외활동 문서 서류함에 저장!", "ok");
    if (ui.agent === "finder") notify();
    return id;
  } finally {
    activityState.busy = false;
  }
}

export function actDocTick() {
  if (!offDuty() && store.loaded && activityState.loaded && activityState.docsLoaded) makeActDoc(false);
}

export function openDocs() {
  ui.talkOpen = false;
  openDialog("docsPanel");
  notify();
}

/** 우기가 직접 적은 대외활동을 목록에 넣는다. */
export function addActivity({ name, host, when, status }) {
  const id = `m-${Date.now().toString(36)}`;
  const activity = {
    name,
    host,
    when: /^\d{4}(-\d{2})?$/.test(when) ? when : ymd(new Date()).slice(0, 7),
    status,
    src: "manual",
    at: nowIso(),
  };
  store.acts.set(id, { ...activity, id });
  saveActivity(id, activity);
  notify();
}

export function dropActivity(id) {
  store.acts.delete(id);
  removeActivity(id);
  notify();
}

export function dropActivityDoc(id) {
  store.docs.delete(id);
  removeActivityDoc(id);
  notify();
}

const GITHUB_REPO = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/;

/** 출품작·설명·저장소를 고친다. 저장소 주소가 잘못됐으면 false를 돌려준다. */
export function updateActivity(item, { work, desc, repo: typed }) {
  const repo = GITHUB_REPO.test(typed) ? typed.replace(/\/+$/, "") : "";
  const valid = !typed || !!repo;
  if (work === item.work && desc === item.desc && repo === item.repo) return valid;
  // 설명을 직접 고치면 Finder가 덮어쓰지 않고, 비우면 다시 README로 채운다. 저장소가 바뀌면 README를 다시 읽는다.
  const descBy = desc !== item.desc ? (desc ? "user" : "") : item.descBy;
  const change = { work, repo, descBy, ...(repo !== item.repo && descBy !== "user" ? { readmeHash: "" } : {}) };
  const [kind, id] = [item.key.slice(0, 1), item.key.slice(2)];
  if (kind === "j") {
    const join = store.joins.get(id);
    if (!join) return valid;
    Object.assign(join, change, { workDesc: desc });
    saveJoin(id, toPlain(join));
  } else {
    const activity = store.acts.get(id);
    if (!activity) return valid;
    Object.assign(activity, change, { desc });
    const { id: _id, ...doc } = activity;
    saveActivity(id, toPlain(doc));
  }
  notify();
  return valid;
}

/** 서류함 문서를 Word 파일로 내려받는다. */
export async function downloadActivityDoc(d) {
  try {
    await saveFile({
      filename: `대외활동_${String(d.at).slice(0, 10)}.docx`,
      data: await toDocx({ title: d.title, content: d.md || "" }),
    });
  } catch (e) {
    postMessage({ agent: "finder", role: "agent", text: `[서류함] Word 파일을 만들지 못했어요 (${e?.message || e}).` });
  }
}
