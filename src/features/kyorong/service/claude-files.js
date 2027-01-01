import { CREW } from "../../../core/crew.js";
import { figureId, strHash } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { isSafeUrl } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { gmail, mailPayload } from "../../../platform/gmail.js";
import { readCapsule } from "../../capsules/repository.js";
import { saveCapsuleRecord } from "../../capsules/service/capsules.js";
import { CENTER } from "../../library/service/center.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { readClaudeRequest } from "../repository.js";
import { saveClaude } from "./claude-code.js";
import { boxFile, boxFiles } from "./box.js";
import { kyoText } from "./files.js";
import { mailAttDownload, mailAttNames } from "./inbox.js";
import { KYO_DOC_RE } from "./requests.js";

// 우기 지시(2026-12-27): 클로드의 답장에 붙은 PDF·DOCX·XLSX·PPTX는 원본 그대로 StarCapsule에 올린다.
// 크요롱의 파일(fromMuse, 크요롱 학습)과 섞지 않는다. 문서: ccreq/{id}.filesUp = "wait"(올릴 차례) → "done", fileTry = 해 본 횟수
const TRIES = 3;
const MAX_B64 = 2400000; // 크요롱 파일과 같은 한도
let running = false;

const hash = (text) => figureId(text) + strHash(text);

/** 다시 보낸 메일이면 그 메일에 적힌 요청 번호의 부탁, 아니면 자기 자신 */
const askOf = (q) =>
  (q.fromMail && [...store.ccreq.values()].find((x) => !x.fromMail && String(q.reply || "").includes(x.id))) || q;

const sameLink = (name) =>
  [...store.scrolls.values()].some(
    (c) => c.fromClaude && c.mailUrl && c.filename === name && Date.parse(c.createdAt) > Date.now() - 864e5,
  );

/** 파일 하나를 올린다. 캡슐 번호를 파일 내용으로 정해서, 다시 보낸 메일이나 다른 탭이 올려도 하나만 남는다. */
async function putFile(q, name, url, last) {
  let b64 = "";
  try {
    b64 = String((await (q.mailId ? mailAttDownload(q.mailId, name) : boxFile(q.id, name)))?.content || "").replace(/\s+/g, "");
  } catch {}
  if (!b64 && !last) return false;
  if (!b64 && sameLink(name)) return true;
  const id = "cf-" + hash(b64 || `${q.mailId || q.id}/${name}`);
  if (store.scrolls.has(id) || (await readCapsule(id))) return true;
  const fits = b64 && b64.length <= MAX_B64;
  const asked = askOf(q);
  const text = await kyoText(b64, name);
  const capsule = {
    id,
    missionId: asked.missionId || "",
    agent: CREW[asked.crew] ? asked.crew : "manager",
    title: name.replace(/\.[^.]+$/, ""),
    kind: "클로드 결과물",
    ext: name.split(".").pop().toLowerCase(),
    isFile: true,
    filename: name,
    fromClaude: asked.id,
    srcUrl: url,
    createdAt: nowIso(),
    review: "pending",
    note: `클로드가 만들어 보낸 파일이에요 · 부탁: ${asked.name}`,
    ...(text ? { src: text.slice(0, 25000) } : {}),
    ...(fits
      ? { b64, content: `클로드가 보낸 ${name} 파일이에요. 승인하면 원본 그대로 다운로드할 수 있어요.` }
      : !q.mailId
        ? { content: `요청함에서 「${name}」을 받지 못했어요. 클로드에게 다시 올려 달라고 해 주세요.` }
        : {
            content: `파일이 커서(또는 받지 못해서) 캡슐에 직접 담지 못했어요. 아래 링크로 메일을 열어 「${name}」을 받아 주세요.`,
            mailUrl: url,
          }),
  };
  saveCapsuleRecord(capsule);
  postMessage({
    id: `up-${id}`,
    agent: "manager",
    role: "agent",
    text: `[StarCapsule] 클로드가 보낸 「${name}」을 그대로 StarCapsule에 올렸어요.${fits ? " 승인하면 다운로드할 수 있어요." : q.mailId ? " (파일이 커서 메일 링크로 받아야 해요)" : " (파일 내용은 받지 못했어요)"}`,
    capsuleIds: [id],
  });
  scene.say("manager", `「${name}」 캡슐에 올렸어요`, "ok");
  return true;
}

/** 답장 메일에 붙은 파일. 우기의 주소에서 온 것만 믿는다. */
async function mailFiles(q) {
  const r = mailPayload(await gmail.gm.callTool("Gmail", "get_message", { messageId: q.mailId, messageFormat: "PLAIN_TEXT" }));
  const trusted = String(r.sender || "").toLowerCase() === CENTER.museTo;
  return {
    trusted,
    names: trusted ? mailAttNames(r).map((f) => f.filename) : [],
    url: isSafeUrl(r.viewUrl) ? r.viewUrl : "https://mail.google.com/",
  };
}

async function putMail(id) {
  const saved = await readClaudeRequest(id);
  if (saved?.filesUp === "done") return; // 다른 탭이 이미 올렸다
  const q = { ...store.ccreq.get(id), id };
  const tried = (q.fileTry || 0) + 1,
    last = tried >= TRIES;
  let left = true;
  try {
    const mail = q.mailId ? await mailFiles(q) : { trusted: true, url: "", names: q.boxNames || (await boxFiles(id)).names };
    left = !mail.trusted;
    for (const name of mail.names.filter((x) => KYO_DOC_RE.test(x))) if (!(await putFile(q, name, mail.url, last))) left = true;
  } catch {} // 메일이나 저장소를 못 읽었으면 다음에 다시 한다
  if (left && last)
    postMessage({
      id: `upfail-${id}`,
      agent: "manager",
      role: "agent",
      text: `[StarCapsule] 클로드가 「${q.name}」 답과 함께 보낸 파일을 캡슐에 올리지 못했어요. ${q.mailId ? "Gmail 전체보관함에서 그 메일을 열어 받아 주세요." : "클로드에게 다시 올려 달라고 해 주세요."}`,
    });
  saveClaude(id, { fileTry: tried, ...(left && !last ? {} : { filesUp: "done" }) });
}

/** 올릴 차례인 클로드의 파일을 올린다. 메일을 읽은 직후와 1분마다 부른다(Claude 사용량 없음). */
export async function claudeFilesTick() {
  if (running || !store.loaded || !store.db || !gmail.gm || !CENTER.museTo || offDuty()) return;
  const waiting = [...store.ccreq.entries()]
    .filter(([, q]) => q.filesUp === "wait" && (q.mailId || q.uploadUrl || q.boxNames))
    .map(([id]) => id);
  if (!waiting.length) return;
  running = true;
  const work = async () => {
    for (const id of waiting) await putMail(id).catch(() => {});
  };
  try {
    if (navigator.locks) await navigator.locks.request("orbit-claude-files", { ifAvailable: true }, (l) => (l ? work() : null));
    else await work();
  } finally {
    running = false;
    notify();
  }
}
