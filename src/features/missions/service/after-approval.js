import { CREW, STATE_LABEL } from "../../../core/crew.js";
import { DOCS, isMarkdownExt, toPlain } from "../../../core/files.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { safeName } from "../../../core/text.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsule } from "../../capsules/repository.js";
import { capsuleList, fileNameOf, reviewOf } from "../../capsules/service/capsules.js";
import { buildFile } from "../../files/service/build.js";
import { KYO_BACK_RULE } from "../../kyorong/prompts.js";
import { kyoCheckOf, kyoRelease } from "../../kyorong/service/files.js";
import { CC_ASK } from "../../kyorong/service/claude-code.js";
import { KYO_ASK, museAsk } from "../../kyorong/service/requests.js";
import { kyoSaid } from "../../kyorong/service/verify.js";
import { postMessage } from "../../talk/service/talk.js";
import { novaOrderPrompt } from "../prompts.js";
import { CREW_WORD } from "./context.js";
import { sync } from "./missions.js";
import { briefParts, crewNames, filedParts, partsOf } from "./parts.js";

export const recentCaps = () =>
  capsuleList()
    .filter((x) => x.content || x.b64 || x.exam)
    .slice(0, 12)
    .map(
      (x) =>
        `- ${x.id} · ${fileNameOf(x)} · ${CREW[x.agent]?.name || x.agent} · ${{ approved: "우기 승인", rejected: "우기 반려" }[reviewOf(x)] || "우기 승인 전"}`,
    )
    .join("\n") || "(없음)";

// 우기가 크요롱이나 클로드를 말하지 않았으면 결재 뒤에 밖으로 보내지 않는다. 클로드만 말했으면 클로드에게 보낸다.
const toWhom = (x) => (x.to === "claude" ? "클로드 코드" : "크요롱");
export function afterList(raw, m, said) {
  const kyo = KYO_ASK.test(String(said || "")),
    claude = CC_ASK.test(String(said || ""));
  if (!kyo && !claude) return [];
  const crew = m.tasks.filter((t) => t.agent !== "manager").map((t) => t.agent);
  return (Array.isArray(raw) ? raw : [])
    .slice(0, 6)
    .map((x) => {
      const files = (Array.isArray(x?.files) ? x.files : [])
        .map(String)
        .filter((id) => store.scrolls.has(id))
        .slice(0, 5);
      let from = [...new Set((Array.isArray(x?.from) ? x.from : []).filter((a) => crew.includes(a)))];
      if (!from.length && !files.length) from = [...new Set(crew)];
      if (!from.length && !files.length) return null;
      return {
        from,
        files,
        name: String(x.name || "결과물 전달")
          .replace(/[\r\n]+/g, " ")
          .trim()
          .slice(0, 40),
        task: String(x.task || "첨부한 파일을 받아 줘. 따로 할 작업은 없어.").slice(0, 1500),
        format: String(x.format || "짧은 답").slice(0, 200),
        as: DOCS.includes(x.as) ? x.as : "",
        ...(claude && (!kyo || x.to === "claude") ? { to: "claude" } : {}),
        state: "wait",
      };
    })
    .filter(Boolean);
}
export const afterWho = (x) =>
  [
    ...x.from.map((a) => CREW[a].name + " 결과물"),
    ...x.files
      .map((id) => store.scrolls.get(id))
      .filter(Boolean)
      .map((c) => `「${fileNameOf(c)}」`),
  ].join(" · ");
export const afterLine = (x) =>
  `${afterWho(x)} → ${toWhom(x)}에게 "${x.name}" · ${{ wait: x.from.length ? "Nova 결재를 기다리는 중" : "보낼 준비 중", sending: "요청함에 넣는 중", sent: "요청함에 넣음 ✓", draft: "Gmail 임시보관함에 초안으로 있음", failed: "메일을 보내지 못함", skipped: "결재가 나지 않아 보내지 않음", stopped: "중단돼서 보내지 않음" }[x.state] || x.state}`;

/** Command Deck에서 크요롱 버튼을 고르면 요청이 이 말로 시작한다. */
export const DECK_SEND = "결재가 나면 결과물 파일을 바로 ";

// Command Deck의 "Nova에게 요청"을 읽고, 크요롱에게 보낼 일과 Nova가 직접 할 일로 나눈다(첫 차례 Crew는 기다리지 않고 바로 시작).
export async function readNovaOrder(run, text) {
  const m = run.m;
  let res = null;
  try {
    res = await runtime.sample.json(novaOrderPrompt({ m, text }), { signal: run.ctl.signal, cache: false, modelTier: "quick" });
  } catch (e) {
    if (e?.code === "cancelled" || run.ctl.signal.aborted) return;
  }
  const kyo = KYO_ASK.test(text) || CC_ASK.test(text);
  const picked = text.startsWith(DECK_SEND); // 우기가 크요롱 버튼을 골랐으면 Nova의 답과 상관없이 꼭 보낸다
  const asked = picked ? text.split("부탁해 줘: ").slice(1).join("부탁해 줘: ") : `우기의 요청: ${text}`;
  m.after = afterList(
    res?.after?.length ? res.after : kyo && (!res || picked) ? [{ name: "결과물 전달", task: asked }] : [],
    m,
    text,
  );
  const self = String(res?.self || (!res && !kyo ? text : ""))
    .trim()
    .slice(0, 1000);
  if (self) m.tasks.push({ agent: "manager", task: self, after: true, status: "queued", steps: [], scrollIds: [] });
  tellAfter(run, res?.say, self);
  sync(run);
}

export function tellAfter(run, say, self) {
  const m = run.m;
  if (!m.after?.length && !self) return;
  const crew = m.tasks.filter((t) => t.agent !== "manager"),
    L = [];
  if (crew.length)
    L.push(
      crew.length > 1 ? `${crewNames(crew)}: 정한 순서대로 한 명씩 업무` : `${crewNames(crew)}: 업무 시작`,
      "Nova: 결과물 결재",
    );
  (m.after || []).forEach((x) =>
    L.push(`${x.from.length ? "결재가 나면 바로 " : ""}${toWhom(x)}에게 부탁: ${afterWho(x)} 첨부 · "${x.name}"`),
  );
  if (self) L.push(`Nova: ${self}`);
  postMessage({
    agent: "manager",
    role: "agent",
    missionId: m.id,
    text: `[지시 확인] ${(kyoSaid(say) ? "" : String(say || "").slice(0, 300)) || "이 순서로 진행할게요."}\n${L.map((x, i) => `${i + 1}. ${x}`).join("\n")}`,
  });
}

// 기다리던 Crew가 모두 끝난 일부터 보낸다. 결재가 난 결과물만 보낸다.
export function afterTick(run) {
  (run.m.after || [])
    .filter((x) => x.state === "wait")
    .forEach((x) => {
      const ts = run.m.tasks.filter((t) => x.from.includes(t.agent));
      if (run.ctl.signal.aborted || !ts.every((t) => run.settled.has(t))) return;
      x.state = "sending";
      run.sends.push(
        novaSend(run, x, ts).catch(() => {
          x.state = "failed";
          sync(run);
        }),
      );
    });
}

export async function capFiles(caps, as = "") {
  const files = [];
  for (const c of caps) {
    if (c.exam) {
      // 시험지는 문제지와 정답·해설 PDF 두 개로 보낸다
      for (const k of ["exam-q", "exam-a"]) {
        const f = await buildFile(c, k).catch(() => null);
        if (f) files.push({ filename: f.filename, blob: f.data, text: "", title: c.title });
      }
      continue;
    }
    const fmt = c.raw || c.b64 ? "" : as && isMarkdownExt(c.ext || "md") ? as : c.ext || "md";
    const file = await Promise.race([
      buildFile(c, fmt),
      new Promise((_, no) => setTimeout(() => no(new Error("시간 초과")), 90000)),
    ]).catch(() => null);
    const f = file || { filename: `${safeName(c.title)}.md`, data: String(c.content || "") };
    files.push({
      filename: f.filename,
      blob: f.data instanceof Blob ? f.data : new Blob([f.data]),
      text: c.b64 ? "" : String(c.content || ""),
      title: c.title,
    });
  }
  return files;
}

// 우기 지시(2026-12-24): 크요롱에게 부탁할 때 Crew가 만든 파일이 있으면 Nova가 항상 함께 첨부한다.
// 이번 일에서 만든 것 → 요청에 이름이 나온 캡슐 → "만든 것을 고쳐/확인/변환해 달라"면 그 Crew의 최근 결과물 순서로 찾는다.
const MADE_RE = /만든|만들어\s*둔|완성(한|된|본)|작성(한|된)|정리(한|된|본)|정리\s*(노트|파일|자료)|결과물|수정본|초안|원본/,
  FIXASK_RE = /수정|고쳐|고칠|고친|확인|검토|점검|검수|변환|바꿔|바꾸|반영|보완|다듬|피드백/;

export function kyoMade(q, m, task) {
  if (briefParts.has(task)) return briefParts.get(task);
  const own = (a) => q.crew === "manager" || a === q.crew,
    has = (c) => c && (c.content || c.b64 || c.raw || c.exam),
    pick = (l) => l.filter(has).slice(0, 5);
  const part = (p) => ({ title: p.title, ext: p.ext, content: p.content, agent: p.agent, createdAt: nowIso() });
  const ts = task ? [task] : (m?.tasks || []).filter((t) => own(t.agent));
  let l = pick(ts.flatMap((t) => (filedParts.get(t)?.length ? filedParts.get(t) : partsOf(t).map(part))));
  if (l.length) return l;
  if (m?.id) {
    l = pick(capsuleList().filter((c) => c.missionId === m.id && own(c.agent)));
    if (l.length) return l;
  }
  const n = (x) =>
      String(x || "")
        .replace(/[\s_「」·]/g, "")
        .toLowerCase(),
    ask = `${q.name} ${q.task}`,
    text = n(`${ask} ${m?.goal || ""}`);
  l = pick(
    capsuleList().filter((c) =>
      [c.title, String(fileNameOf(c)).replace(/\.[^.]+$/, "")].some((x) => n(x).length > 5 && text.includes(n(x))),
    ),
  );
  if (l.length) return l.slice(0, 3);
  if (!MADE_RE.test(ask) || !FIXASK_RE.test(ask)) return [];
  const who = q.crew !== "manager" ? q.crew : Object.keys(CREW_WORD).find((a) => a !== "manager" && CREW_WORD[a].test(ask));
  if (!who) return [];
  const fresh = (x) => Date.parse(x) > Date.now() - 864e5,
    cap = capsuleList().find((c) => c.agent === who && has(c) && fresh(c.createdAt));
  if (String(task?.reply || "").length > 800)
    return [part({ title: `${CREW[who].name} 답변`, ext: "md", content: task.reply, agent: who })];
  const say = [...store.talk.values()]
    .filter((x) => x.agent === who && x.role === "agent" && String(x.text || "").length > 800 && fresh(x.at || x.createdAt))
    .sort((x, y) => String(y.at || y.createdAt).localeCompare(String(x.at || x.createdAt)))[0];
  if (say && (!cap || String(say.at || say.createdAt) > String(cap.createdAt)))
    return [part({ title: `${CREW[who].name} 채팅 답변`, ext: "md", content: say.text, agent: who })];
  return cap ? [cap] : [];
}

async function novaSend(run, x, ts) {
  const m = run.m,
    ok = ts.filter((t) => t.status === "done" && !t.held && t.novaReview?.ok),
    miss = ts.filter((t) => !ok.includes(t));
  const caps = [
    ...x.files.map((id) => store.scrolls.get(id)).filter(Boolean),
    ...ok.flatMap((t) =>
      filedParts.get(t)?.length
        ? filedParts.get(t)
        : partsOf(t).map((p) => ({ title: p.title, ext: p.ext, content: p.content, agent: t.agent })),
    ),
  ];
  const missed = miss
    .map(
      (t) => `${CREW[t.agent].name}(${t.held ? "Nova 반려" : t.status === "done" ? "결재할 파일 없음" : STATE_LABEL[t.status]})`,
    )
    .join(", ");
  if (!caps.length) {
    x.state = "skipped";
    sync(run);
    postMessage({
      agent: "manager",
      role: "agent",
      missionId: m.id,
      text: `[${toWhom(x)}에게 보내기] "${x.name}"은(는) 보내지 않았어요. 결재가 난 결과물이 없어요: ${missed}.`,
    });
    return;
  }
  scene.say("manager", `결재 끝! ${toWhom(x)}에게 바로 보낼게`, "ok");
  sync(run);
  const files = await capFiles(caps, x.as);
  if (!files.length) {
    x.state = "failed";
    sync(run);
    postMessage({
      agent: "manager",
      role: "agent",
      missionId: m.id,
      text: `[${toWhom(x)}에게 보내기] "${x.name}"에 붙일 파일을 만들지 못해서 보내지 않았어요. 다시 말해 주시면 한 번 더 해 볼게요.`,
    });
    return;
  }
  const to = ok[0]?.agent || store.scrolls.get(x.files[0])?.agent || "manager";
  const chk = kyoCheckOf(x),
    exam = chk && /^방금 만든/.test(String(m.goal)) ? caps.filter((c) => c.id && c.exam && reviewOf(c) === "pending") : [];
  exam.forEach((c) => {
    Object.assign(c, { review: "draft", kyo: { state: "wait", at: nowIso(), name: x.name } });
    saveCapsule(c.id, toPlain(c));
  });
  const wait = caps.filter((c) => c.id && c.review === "draft" && c.kyo);
  const [st] = await museAsk(
    [
      {
        name: x.name,
        crew: CREW[to] ? to : "manager",
        task: chk ? `${x.task}\n${KYO_BACK_RULE}` : x.task,
        format: x.format,
        ...(x.to ? { to: x.to } : {}),
      },
    ],
    m,
    { files, missed, ...(wait.length ? { caps: wait.map((c) => c.id) } : {}) },
  );
  x.state = st || "failed";
  x.at = nowIso();
  sync(run);
  if (st !== "sent" && st !== "draft")
    wait.forEach((c) => kyoRelease(c, "크요롱의 요청함에 넣지 못해 크요롱 확인 없이 올렸어요."));
}
