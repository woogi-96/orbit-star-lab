import { CREW } from "../../../core/crew.js";
import { base64ToBytes, toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { gmail } from "../../../platform/gmail.js";
import { runtime } from "../../../platform/runtime.js";
import { readAny } from "../../files/service/read.js";
import { saveNews } from "../../kyorong/repository.js";
import { mailAttDownload } from "../../kyorong/service/inbox.js";
import { museAsk, museReqOf } from "../../kyorong/service/requests.js";
import { CENTER } from "../../library/service/center.js";
import { postMessage, setHandUp } from "../../talk/service/talk.js";
import { originalStudyPrompt, paperStudyPrompt } from "../prompts.js";
import { writePaperText } from "../repository.js";
import { ANALYSIS_FIELDS } from "./analysis.js";
import { linkSafe, updatePaper } from "./papers.js";

// 우기 지시(2026-12-27): 우기가 읽음 완료를 누르면 Scout도 그 논문을 찾아 읽고 자료를 쌓아 둔다. 우기의 분석은 이 자료와 대조한다.
// 페이지는 검색만 할 수 있고 논문 사이트를 직접 열지 못한다. 그래서 초록까지는 Scout가 찾고, 원문은 크요롱이나 우기가 준 파일로 읽는다.
// 문서: papers/{id}.study = { level: "full"|"abstract"|"none", facts: { 칸: { text, from } }, numbers, sources, missing, from, asked, at }
//       papertext/{id} = { text, from, at }
const READ_LIMIT = 120000; // 원문에서 읽는 글자 수
const KEEP_LIMIT = 60000; // 저장하는 글자 수(문서 하나는 256KB까지)
const REQUEST_FILE = "논문 원문 요청.md";
export const STUDY_LEVEL = { full: "원문까지 읽음", abstract: "초록까지 확인", none: "아직 내용을 확인하지 못함" };
export const studyView = { err: {} };
const running = new Map();
export const isStudying = (id) => running.has(id);

const line = (x, max) =>
  String(x || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function cleanStudy(res) {
  const facts = {};
  ANALYSIS_FIELDS.forEach(([key]) => {
    const text = line(res?.facts?.[key]?.text, 1500);
    if (text) facts[key] = { text, from: line(res.facts[key].from, 120) };
  });
  return {
    facts,
    numbers: (Array.isArray(res?.numbers) ? res.numbers : [])
      .map((n) => ({ what: line(n?.what, 160), value: line(n?.value, 120), from: line(n?.from, 80) }))
      .filter((n) => n.what && n.value)
      .slice(0, 40),
    missing: (Array.isArray(res?.missing) ? res.missing : [])
      .map((x) => line(x, 200))
      .filter(Boolean)
      .slice(0, 8),
  };
}

function saveStudy(id, part) {
  const p = store.papers.get(id);
  if (!p) return; // 그사이 우기가 서재에서 뺐다
  p.study = { ...p.study, ...part };
  updatePaper(p);
  notify();
}

const tell = (text) => {
  postMessage({ agent: "paper", role: "agent", text });
  setHandUp("paper", true);
};

/** 한 논문을 한 번에 한 번만 읽는다. 이미 읽는 중이면 그 일이 끝나기를 기다린다. */
function once(id, work) {
  const job = (running.get(id) || Promise.resolve()).then(work).catch((e) => {
    studyView.err[id] = `Scout가 논문을 읽지 못했어요 (${e?.msg || e?.message || e?.code || e}).`;
  });
  running.set(id, job);
  delete studyView.err[id];
  notify();
  return job.finally(() => {
    if (running.get(id) === job) running.delete(id);
    notify();
  });
}

/** 읽음 완료를 누른 논문: 초록과 상세 페이지를 찾아 정리하고, 원문은 크요롱에게 부탁한다. */
export const studyPaper = (id) =>
  once(id, async () => {
    const study = () => store.papers.get(id)?.study;
    if (!store.papers.has(id) || study()?.level === "full") return;
    let failed = null;
    if (!study()?.level || study().level === "none") await searchPaper(id).catch((e) => (failed = e));
    if (study()?.level !== "full" && !study()?.asked) await askOriginal(id);
    if (failed) throw failed;
  });

async function searchPaper(id) {
  const p = store.papers.get(id);
  const limits = await runtime.sample?.limits?.().catch(() => null);
  if (!limits?.webSearch) return saveStudy(id, { level: "none", at: nowIso() });
  scene.say("paper", "저도 논문 찾아 읽는 중…", null);
  const res = await runtime.sample.json(paperStudyPrompt({ p }), { cache: false, webSearch: true });
  const found = cleanStudy(res),
    known = res?.found === true && Object.keys(found.facts).length > 0;
  saveStudy(id, {
    ...(known ? found : { facts: {}, numbers: [], missing: found.missing }),
    level: known ? "abstract" : "none",
    sources: (Array.isArray(res?.sources) ? res.sources : [])
      .map((s) => ({ title: line(s?.title, 120) || "논문 페이지", url: linkSafe(s?.url) }))
      .filter((s) => s.url)
      .slice(0, 5),
    at: nowIso(),
  });
  scene.say("paper", known ? "초록까지 정리했어요" : "원문이 필요해요", known ? "ok" : null);
}

const originalRequest = (p) =>
  `[논문 원문 요청]
제목: ${p.title}
${[p.authors, p.year, p.venue].filter(Boolean).join(" · ")}
주소: ${p.link || "(없음. 제목으로 찾아 줘)"}

[할 일]
1. 위 주소의 논문 사이트에 들어가 이 논문이 맞는지 제목과 저자로 확인한다.
2. 무료로 공개된 원문 PDF를 받아 답장에 첨부한다.
3. 글자를 복사할 수 없는 PDF이면 본문을 글자로 옮긴 txt 파일도 첨부한다. 쪽 번호를 함께 적는다.
4. 원문을 받을 수 없으면(유료, 로그인 필요 등) 그 까닭을 답장에 적는다. 결제하거나 우회하지 않는다.
5. 내용을 요약하거나 짐작해서 채우지 않는다.
`;

async function askOriginal(id) {
  const p = store.papers.get(id);
  if (!gmail.gm || !CENTER.museTo) return;
  const text = originalRequest(p);
  const [status] = await museAsk(
    [{ name: `논문 원문: ${p.title}`.slice(0, 40), crew: "paper", task: text, format: "원문 PDF 첨부", to: "muse", paper: id }],
    { id: "", goal: "" },
    { files: [{ filename: REQUEST_FILE, blob: new Blob([text]), text, title: REQUEST_FILE }] },
  );
  if (status !== "failed") saveStudy(id, { asked: nowIso() });
}

/** 원문 글을 읽고 정리해 저장한다. 다른 논문의 글이면 저장하지 않는다. */
async function learnOriginal(id, text, from) {
  const p = store.papers.get(id);
  if (!p) return;
  if (text.trim().length < 300) throw { msg: `「${from}」에 글자가 거의 없어요` };
  scene.say("paper", "원문 읽는 중…", null);
  const res = await runtime.sample.json(originalStudyPrompt({ p, text: text.slice(0, READ_LIMIT) }), { cache: false });
  if (res?.same === false) throw { msg: `「${from}」은 이 논문이 아닌 것 같아요. ${line(res.why, 160)}` };
  const study = cleanStudy(res);
  if (!Object.keys(study.facts).length) throw { msg: `「${from}」에서 내용을 정리하지 못했어요` };
  writePaperText(id, { text: text.slice(0, KEEP_LIMIT), from, at: nowIso() });
  saveStudy(id, { ...study, level: "full", from: line(from, 160), cut: text.length >= READ_LIMIT, at: nowIso() });
  const { review, approved, title } = store.papers.get(id) || p;
  tell(
    `[Lunaria 원문 자료] 「${title}」 원문을 읽고 여섯 칸으로 정리해 두었어요.${
      review && !approved
        ? " 앞서 한 검토는 원문을 보기 전이라, 「고쳐서 다시 제출」을 누르면 원문과 대조해 다시 볼게요."
        : " 분석을 제출하면 원문과 대조해서 볼게요."
    }`,
  );
  scene.say("paper", "원문 정리 완료!", "ok");
}

/** 우기가 가진 원문 파일을 넣는다. */
export const addOriginal = (id, file) =>
  once(id, async () => {
    if (!runtime.sample) throw { msg: "Claude 연결이 필요해요" };
    await learnOriginal(id, String(await readAny(file, READ_LIMIT)), file.name);
  });

/** 크요롱이 보내 준 원문: 캡슐로 올리지 않고 Scout가 읽는다. */
export async function paperMails(items, marks) {
  for (const m of items) {
    const q = museReqOf(m);
    if (!q?.paper || m.capped) continue;
    const files = (m.files || []).filter((f) => f.name !== REQUEST_FILE && /\.(pdf|docx|txt|md)$/i.test(f.name));
    const doing = (Array.isArray(marks) ? marks : []).some((x) => String(x?.id) === q.id && x.state === "doing");
    if (!files.length && doing) continue; // 아직 찾는 중이라는 답
    m.capped = true;
    const { id: mailId, ...doc } = m;
    saveNews(mailId, toPlain(doc));
    const p = store.papers.get(q.paper);
    if (!p || p.study?.level === "full") continue;
    await once(p.id, async () => {
      let best = { text: "", name: "" },
        why = "";
      for (const f of files) {
        try {
          const got = await mailAttDownload(m.id, f.name);
          const bytes = base64ToBytes(String(got?.content || "").replace(/\s+/g, ""));
          const text = String(await readAny(new File([bytes], f.name, { type: got?.mimeType || "" }), READ_LIMIT));
          if (text.length > best.text.length) best = { text, name: f.name };
        } catch (e) {
          why = String(e?.msg || e?.message || e?.code || "읽기 실패");
        }
      }
      try {
        if (!best.text) throw { msg: files.length ? why : "답장에 원문 파일이 없어요" };
        await learnOriginal(p.id, best.text, best.name);
      } catch (e) {
        tell(
          `[Lunaria 원문 자료] 「${p.title}」 원문을 아직 읽지 못했어요 (${e?.msg || e?.message || e?.code}).${
            files.length ? "" : `\n크요롱의 답: ${line(m.body, 300)}`
          }\n${CREW.manager.name}가 다시 부탁하지는 않을게요. 가지고 있는 PDF를 Lunaria의 「원문 파일 넣기」로 주시면 바로 읽을게요.`,
        );
      }
    });
  }
}
