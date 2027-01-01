import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { base64ToBytes, toPlain, withExt } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { notify, store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { saveCapsule } from "../../capsules/repository.js";
import { gradeAnalysisRead } from "../../grades/service/analysis.js";
import { GA_RES_RE } from "../../grades/service/periods.js";
import { sendTask } from "../../missions/service/send-task.js";
import { offDuty } from "../../shift/service/hours.js";
import { shiftState } from "../../shift/service/shift-mail.js";
import { paperMails } from "../../papers/service/study.js";
import { postMessage } from "../../talk/service/talk.js";
import { readNewsPrompt, requestStatusPrompt } from "../prompts.js";
import { claimNews, saveKyoRequest, saveNews } from "../repository.js";
import { bigFileHelp, kyoAnswers, kyoCaps, kyoFileUp } from "./files.js";
import { claudeNovaGo, claudeTurn } from "./claude-mail.js";
import { inbox, mailAttDownload, museFile, museFresh, museList, museLit } from "./inbox.js";
import { kyoFinal, mailFits, museAsk, museOpenReqs, museReqOf } from "./requests.js";
import { sosAnswers } from "./sos.js";

// 불이 켜져 있으면 Nova가 Meeting Station에 들어가 읽는다(근무 시간에만, 한 번에 한 번).

// 탭을 여러 개 열어 두면 같은 메일을 두 번 읽던 문제 방지: 한 탭만 읽는다(잠금을 못 쓰는 환경이면 예전처럼 읽는다).
async function museReadOnce() {
  let ran = false;
  const go = async () => {
    ran = true;
    await museRead();
  };
  try {
    await navigator.locks.request("orbit-muse-read", { ifAvailable: true }, (l) => (l ? go() : null));
  } catch (e) {
    if (!ran) await go();
  }
}

export function museNovaGo() {
  if (inbox.walking || !museLit() || offDuty() || !runtime.sample) return;
  inbox.walking = "muse";
  // 크요롱이 Nova 옆에 나타나 "새 소식 가져왔어!" → Nova가 고맙다고 하고 Meeting Station에서 읽은 뒤 Crew에게 나눠 준다 → 끝나면 크요롱은 사라진다.
  scene.kyoIn("새 소식 가져왔어!");
  setTimeout(
    () =>
      scene.meeting(() =>
        museReadOnce()
          .finally(claudeTurn)
          .finally(() => {
            inbox.walking = false;
            notify();
            setTimeout(() => {
              if (inbox.walking !== "muse") scene.kyoOut();
            }, 2200);
            claudeNovaGo();
          }),
      ),
    4200,
  );
}
export const museAttNote = (m) =>
  (m.files || []).length
    ? `\n(첨부 파일: ${m.files.map((f) => (f.ok ? `${f.name} 읽음 ${(f.chars || 0).toLocaleString()}자` : `${f.name} ${f.media ? "받음" : "못 읽음"} — ${f.why}`)).join(", ")})`
    : "";

// 읽기 전에 "내가 읽는 중" 표시를 남긴다. 이미 처리했거나 다른 기기가 읽는 중이면 건너뛴다.
async function museClaim() {
  const mine = new Set(),
    l = museList().filter((m) => m.status === "new");
  for (const m of l) {
    const f = await museFresh(m.id);
    if (f === undefined) {
      mine.add(m.id);
      continue;
    }
    if (f && f.status !== "new") {
      store.muse.set(m.id, f);
      continue;
    }
    if (f?.claim && f.claim.tab !== shiftState.tab && Date.now() - Date.parse(f.claim.at) < 5 * 60e3) continue;
    m.claim = { tab: shiftState.tab, at: nowIso() };
    const { id, ...d } = m;
    try {
      await claimNews(id, toPlain(d));
    } catch {
      // 적지 못해도 이 페이지에서 읽는다. 아래에서 다른 탭이 맡았는지 한 번 더 확인한다.
    }
    mine.add(id);
  }
  if (mine.size) {
    await new Promise((ok) => setTimeout(ok, 1500));
    for (const id of [...mine]) {
      const f = await museFresh(id);
      if (f && (f.status !== "new" || (f.claim && f.claim.tab !== shiftState.tab))) {
        mine.delete(id);
        store.muse.set(id, f);
      }
    }
  }
  return mine;
}

async function museRead() {
  const mine = await museClaim();
  if (!mine.size) return;
  await museReadNews(mine);
  for (const g of museList().filter((m) => mine.has(m.id) && m.status === "new" && GA_RES_RE.test(String(m.subject || "")))) {
    try {
      await gradeAnalysisRead(g);
    } catch (e) {
      g.gaTries = (g.gaTries || 0) + 1;
      if (g.gaTries >= 2) {
        g.status = "read";
        g.failed = true;
        postMessage({
          agent: "manager",
          role: "agent",
          text: `[성적 분석 등록] "${g.subject}" 답을 읽지 못했어요 (${e?.message || e}). Meeting Station에서 확인해 주세요.`,
        });
      }
      const { id, ...d } = g;
      saveNews(id, toPlain(d));
    }
  }
}

function novaMark(list, items, doneIds) {
  const got = new Map(),
    out = [];
  (Array.isArray(doneIds) ? doneIds : []).forEach((id) => got.set(String(id), { state: "done", note: "" }));
  (Array.isArray(list) ? list : []).forEach((x) => {
    if (x && /^(done|doing)$/.test(String(x.state)))
      got.set(String(x.id), { state: x.state, note: String(x.note || "").slice(0, 160) });
  });
  // Nova가 빠뜨린 요청은 제목이나 요청 번호가 정확히 맞을 때만 완료로 본다
  store.museReq.forEach((q, id) => {
    if (!got.has(id) && (q.status === "sent" || q.status === "draft") && items.some((m) => mailFits(m, { ...q, id })))
      got.set(id, { state: "done", note: "" });
  });
  got.forEach((v, id) => {
    const q = store.museReq.get(id);
    if (!q || (q.status !== "sent" && q.status !== "draft")) return;
    const m = items.find((x) => mailFits(x, { ...q, id })) || (items.length === 1 ? items[0] : null);
    q.nova = { state: v.state, note: v.note, at: nowIso(), mail: m?.id || "" };
    if (v.state === "done") {
      q.status = "done";
      q.doneAt = nowIso();
      out.push(q);
    } else q.status = "sent";
    const { id: _i, ...d } = q;
    saveKyoRequest(id, toPlain(d));
  });
  return out;
}

// 이미 읽은 답장인데 상태를 판단하지 않은 것이 있으면 Nova가 한 번만 다시 본다(답장 한 통에 한 번).
let judging = false;

export async function museJudge() {
  if (judging || inbox.busy || inbox.walking || !store.loaded || !store.db || offDuty() || !runtime.sample) return;
  const open = museOpenReqs();
  if (!open.length) return;
  const from = Math.min(...open.map((q) => Date.parse(q.at)));
  const l = museList()
    .filter(
      (m) =>
        m.status === "read" &&
        !m.failed &&
        !m.judged &&
        !GA_RES_RE.test(String(m.subject || "")) &&
        Date.parse(m.receivedAt || m.date) >= from,
    )
    .slice(0, 6);
  if (!l.length) return;
  judging = true;
  const mine = [];
  try {
    for (const m of l) {
      const f = await museFresh(m.id);
      if (f?.judged) {
        store.muse.set(m.id, f);
        continue;
      }
      m.judged = true;
      const { id, ...d } = m;
      saveNews(id, toPlain(d));
      mine.push(m);
    }
    if (!mine.length) return;
    const res = await runtime.sample.json(requestStatusPrompt({ open, mine }), { cache: false });
    const done = novaMark(res?.reqs, mine);
    await kyoAnswers(mine, res?.reqs);
    await sosAnswers(mine, res?.reqs);
    await paperMails(mine, res?.reqs);
    try {
      await museToCapsules(mine, done);
    } catch {}
    notify();
  } catch {
    mine.forEach((m) => {
      m.judgeTries = (m.judgeTries || 0) + 1;
      if (m.judgeTries < 2) m.judged = false;
      const { id, ...d } = m;
      saveNews(id, toPlain(d));
    });
  } finally {
    judging = false;
  }
}

async function museReadNews(mine) {
  const items = museList()
    .filter((m) => mine.has(m.id) && m.status === "new" && !GA_RES_RE.test(String(m.subject || "")))
    .slice(0, 6);
  if (!items.length) return;
  scene.say("manager", "Muse 소식 확인 중", null);
  try {
    const crew = SUBJECT_CREW.map((a) => `- ${a.id}: ${a.name} (${a.subj})`).join("\n");
    const res = await runtime.sample.json(readNewsPrompt({ crew, items }), { cache: false });
    const ends = items.map((m) => ({ m, q: museReqOf(m) })),
      closed = new Set(
        ends
          .filter((x) => kyoFinal(x.m, x.q) || x.q?.sos || x.q?.paper || kyoCaps(x.q).length)
          .map((x) => x.q.crew)
          .filter(
            (a) => !ends.some((y) => y.q?.crew === a && !kyoFinal(y.m, y.q) && !y.q?.sos && !y.q?.paper && !kyoCaps(y.q).length),
          ),
      );
    const tasks = (Array.isArray(res?.tasks) ? res.tasks : [])
      .filter((t) => CREW[t?.agent] && t.agent !== "manager" && String(t.task || "").trim())
      .slice(0, 6)
      .map((t) => ({ agent: t.agent, task: String(t.task).slice(0, 600) }))
      .filter((t) => !closed.has(t.agent));
    items.forEach((m) => {
      Object.assign(m, { status: "read", readAt: nowIso(), tasks });
      const { id, ...d } = m;
      saveNews(id, toPlain(d));
    });
    const doneReqs = novaMark(res?.reqs, items, res?.done);
    await kyoAnswers(items, res?.reqs);
    await sosAnswers(items, res?.reqs);
    await paperMails(items, res?.reqs);
    items.forEach((m) => {
      m.judged = true;
      const { id, ...d } = m;
      saveNews(id, toPlain(d));
    });
    try {
      await museToCapsules(items, doneReqs);
    } catch {}
    for (const m of items) await kyoFileUp(m).catch(() => {});
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[Meeting Station] Muse 소식 ${items.length}건을 확인했어요.\n${String(res?.brief || items.map((m) => `- ${m.subject}`).join("\n"))}${tasks.length ? `\n\n**Crew에게 전달**\n${tasks.map((t) => `- ${CREW[t.agent].name}: ${t.task}`).join("\n")}` : "\n\n따로 맡길 일은 없어요."}`,
    });
    if (tasks.length) {
      const text = `[Muse 전달] ${items
        .map((m) => m.subject)
        .join(" · ")
        .slice(
          0,
          80,
        )}\n\n[Crew별 지시]\n${tasks.map((t) => `- ${CREW[t.agent].name}(${CREW[t.agent].subj}): ${t.task}`).join("\n")}`;
      const material = items
        .map((m) => `[Muse 소식 · ${m.subject}]\n${m.body}${museAttNote(m)}${m.attText ? `\n\n${m.attText}` : ""}`)
        .join("\n\n")
        .slice(0, 60000);
      const err = sendTask("manager", text, material, false, ["📨 Muse"], tasks);
      if (err) {
        postMessage({ agent: "manager", role: "agent", text: `[Meeting Station] Crew에게 전달하지 못했어요: ${err}` });
        items.forEach((m) => {
          m.failed = true;
          const { id, ...d } = m;
          saveNews(id, toPlain(d));
        });
      }
    }
    museFile(items.filter((m) => !m.failed));
    scene.say(
      "manager",
      tasks.length ? `Muse 소식 → ${tasks.map((t) => CREW[t.agent].name).join(", ")}에게 전달` : "Muse 소식 확인 완료",
      "ok",
    );
  } catch (e) {
    scene.say("manager", "Muse 소식 읽기 실패 · 다시 시도", "err");
  }
}
export const RAW_TEXT = ["md", "py", "sql", "csv", "txt", "json", "ipynb", "html", "r", "tex"];

async function museToCapsules(items, reqs) {
  const used = new Set();
  for (const r of reqs.filter((x) => x.filename || x.crew)) {
    const want = String(r.filename || ""),
      wext = (want.match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || "";
    const cands = [];
    items.forEach((m) =>
      (m.files || []).forEach((f) => {
        if (!used.has(m.id + "|" + f.name))
          cands.push({ m, f, ext: (f.name.match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || "" });
      }),
    );
    const hit = cands.find((c) => wext && c.ext === wext) || (want ? cands[0] : null);
    if (!hit) {
      if (!want) continue;
      const again = !r.reasked;
      r.status = again ? "again" : "sent";
      delete r.doneAt;
      r.nova = {
        ...(r.nova || {}),
        state: "doing",
        at: nowIso(),
        note: again ? `답장에 「${want}」 파일이 없어서 크요롱에게 다시 부탁했어요` : `답장에 「${want}」 파일이 없어요`,
      };
      {
        const { id, ...d } = r;
        saveKyoRequest(id, toPlain(d));
      }
      postMessage({
        agent: "manager",
        role: "agent",
        text: `[Meeting Station] 크요롱의 「${r.name}」 답에 파일이 없어서 「${want}」 캡슐을 만들지 못했어요.${again ? " 크요롱에게 파일을 올려 다시 보내 달라고 부탁할게요." : " 이미 한 번 다시 부탁했으니, Meeting Station에서 크요롱의 답을 확인해 주세요."}`,
      });
      if (again) {
        r.reasked = true;
        const { id, ...d } = r;
        saveKyoRequest(id, toPlain(d));
        museAsk(
          [
            {
              name: r.name,
              crew: r.crew,
              task: `「${want}」 파일이 오지 않았어. ${String(r.task || "").slice(0, 600)}\n이 파일을 「${want}」 이름으로 올리고 결과를 다시 보내 줘.`,
              format: want,
              filename: want,
            },
          ],
          { id: r.missionId || "" },
        ).catch(() => {});
      }
      continue;
    }
    used.add(hit.m.id + "|" + hit.f.name);
    const fname = want ? (wext ? want : withExt(want, hit.ext || "md")) : hit.f.name,
      ext = (fname.match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || hit.ext || "md";
    const s = {
      id: newId(),
      missionId: r.missionId || "",
      agent: CREW[r.crew] ? r.crew : "manager",
      title: fname.replace(/\.[^.]+$/, ""),
      kind: "크요롱 결과물",
      ext,
      isFile: true,
      filename: fname,
      fromMuse: r.id,
      createdAt: nowIso(),
      review: "pending",
      note: `크요롱(Muse)이 만들어 보낸 파일이에요 · ${hit.m.box ? "요청함의 답" : "원본 메일"}: ${hit.m.subject}`,
    };
    try {
      const p = await mailAttDownload(hit.m.id, hit.f.name);
      if (!p?.content) throw new Error("빈 파일");
      const b64 = String(p.content).replace(/\s+/g, "");
      if (RAW_TEXT.includes(ext)) {
        const text = new TextDecoder().decode(base64ToBytes(b64));
        if (text.length > 600000) throw new Error("big");
        Object.assign(s, { raw: true, content: text });
      } else if (b64.length <= 2400000)
        Object.assign(s, { b64, content: `크요롱이 보낸 ${fname} 파일이에요. 승인하면 원본 그대로 다운로드할 수 있어요.` });
      else throw new Error("big");
    } catch (e) {
      Object.assign(s, {
        content: `파일이 커서(또는 받지 못해서) 캡슐에 직접 담지 못했어요. ${bigFileHelp(hit.m, hit.f.name)}`,
        mailUrl: hit.m.url || "",
        ext,
      });
    }
    store.scrolls.set(s.id, s);
    saveCapsule(s.id, s);
    postMessage({
      agent: "manager",
      role: "agent",
      text: `[StarCapsule] 크요롱이 만들어 보낸 「${fname}」을 StarCapsule에 올렸어요.${s.mailUrl ? " (파일이 커서 메일 링크로 받아야 해요)" : " 승인하면 다운로드할 수 있어요."}`,
    });
    scene.say("manager", `「${fname}」 캡슐에 올렸어요`, "ok");
  }
  notify();
}
