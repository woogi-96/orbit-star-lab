import { strHash } from "../../../core/ids.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { callMailbox, mailboxReady } from "../../../platform/mailbox.js";
import { claimNews } from "../repository.js";
import { boxFile, boxFiles } from "./box.js";
import { duetCheck } from "./duet.js";
import { museFresh, readFiles } from "./inbox.js";
import { plainSubject } from "./subjects.js";

// 뮤즈가 요청함에 넣은 답을 꺼내 Nova의 소식함(muse)에 넣는다. 그다음은 메일로 온 답과 똑같이 Nova가 읽고 담당 Crew에게 전한다.
const FILE_TRIES = 3;
const tries = new Map();
let checking = null;

function subjectOf(id, title) {
  const asked = store.museReq.get(id);
  if (asked) return `작업 결과: ${asked.name}`;
  const grades = [...store.grades.values()].find((g) => g.type === "req" && g.box === id);
  return grades ? `성적 분석 결과: ${grades.day} ${grades.gcount}과목` : `작업 결과: ${plainSubject(title)}`;
}

async function filesOf(id, key) {
  try {
    const { names } = await boxFiles(id);
    return await readFiles(
      names.map((filename) => ({ filename })),
      (name) => boxFile(id, name),
    );
  } catch (e) {
    tries.set(key, (tries.get(key) || 0) + 1);
    if (tries.get(key) < FILE_TRIES) throw e; // 다음 확인 때 다시 받아 본다
    return { files: [], attText: "" };
  }
}

async function takeResult(r) {
  const box = String(r.request_id),
    id = `ms-${box}-${strHash(String(r.done_at))}`;
  const known = await museFresh(id);
  if (known === undefined) return false; // 저장소를 못 읽었으면 다음에
  if (known) store.muse.set(id, known);
  else {
    const doc = {
      box,
      subject: subjectOf(box, r.title),
      from: "Meeting Station 요청함",
      date: String(r.done_at),
      url: "",
      body: `${String(r.result || "").slice(0, 40000)}\n\n(요청 번호: ${box})`,
      status: "new",
      receivedAt: nowIso(),
      attChecked: true,
      filed: true, // 메일이 아니라서 Gmail에서 치울 것이 없다
      trashed: true,
      ...(await filesOf(box, id)),
    };
    await claimNews(id, doc); // 저장이 끝난 다음에만 서버에 확인했다고 알린다
    store.muse.set(id, { ...doc, id });
  }
  await callMailbox("confirm_result", { request_id: box, done_at: r.done_at }).catch(() =>
    callMailbox("confirm_result", { request_id: box }),
  );
  return !known;
}

async function checkOnce() {
  await duetCheck().catch(() => {}); // 클로드 듀엣의 답을 못 받아도 뮤즈의 답은 받는다
  const { results } = await callMailbox("check_results", {});
  let got = 0;
  for (const r of Array.isArray(results) ? results : []) {
    try {
      if (r?.request_id && (await takeResult(r))) got++;
    } catch {} // 한 건을 못 받아도 나머지는 받는다. 확인했다고 하지 않았으므로 다음에 다시 온다
  }
  if (got) notify();
  return got;
}

/** 요청함에 온 뮤즈와 클로드 듀엣의 답을 모두 꺼낸다. 새로 받은 뮤즈의 답 건수를 돌려준다(Claude 사용량 없음). */
export function boxCheck() {
  if (!mailboxReady() || !store.loaded || !store.db) return Promise.resolve(0);
  checking ||= checkOnce().finally(() => (checking = null));
  return checking;
}
