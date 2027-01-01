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
const FULL = 10; // 서버는 확인하지 않은 답을 오래된 것부터 열 건까지만 준다
// 우기 지시(2027-01-01): 센터가 넣은 부탁(nr-), 성적 분석(gr-), 출퇴근 안내(shift-)의 답만 가져온다.
// 요청함은 다른 곳의 Claude도 함께 쓴다. 남의 답을 꺼내 확인했다고 하면 정작 부탁한 쪽이 그 답을 못 받는다.
const OURS = /^(nr|gr|shift)-/;
const isOurs = (r) => OURS.test(String(r.request_id));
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
  await confirm(r).catch(() => callMailbox("confirm_result", { request_id: box }));
  return !known;
}

const confirm = (r) => callMailbox("confirm_result", { request_id: String(r.request_id), done_at: r.done_at });

/** 아무도 꺼내 가지 않은 남의 답이 자리를 다 차지하면 센터의 답이 오지 못한다. 그때만 가장 오래된 것 하나를 치운다. */
async function makeRoom(list) {
  const oldest = list.length >= FULL && list.find((r) => !isOurs(r));
  if (oldest) await confirm(oldest).catch(() => {});
}

async function checkOnce() {
  await duetCheck().catch(() => {}); // 클로드 듀엣의 답을 못 받아도 뮤즈의 답은 받는다
  const { results } = await callMailbox("check_results", {});
  const list = (Array.isArray(results) ? results : []).filter((r) => r?.request_id);
  let got = 0;
  for (const r of list.filter(isOurs)) {
    try {
      if (await takeResult(r)) got++;
    } catch {} // 한 건을 못 받아도 나머지는 받는다. 확인했다고 하지 않았으므로 다음에 다시 온다
  }
  await makeRoom(list);
  if (got) notify();
  return got;
}

/** 요청함에 온 뮤즈와 클로드 듀엣의 답을 모두 꺼낸다. 새로 받은 뮤즈의 답 건수를 돌려준다(Claude 사용량 없음). */
export function boxCheck() {
  if (!mailboxReady() || !store.loaded || !store.db) return Promise.resolve(0);
  checking ||= checkOnce().finally(() => (checking = null));
  return checking;
}
