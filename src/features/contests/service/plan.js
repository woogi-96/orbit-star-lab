import { CREW, SUBJECT_CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { isDate, nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { ERROR_TEXT } from "../../missions/service/launch.js";
import { sync } from "../../missions/service/missions.js";
import { postMessage } from "../../talk/service/talk.js";
import { contestPlanPrompt } from "../prompts.js";
import { saveJoin } from "../repository.js";
import { checkDeadlines } from "./deadlines.js";
import { daysLeft } from "./joins.js";

export const PLANNING = new Set();

// Joining a contest is an order to Nova: she asks the crew what each field needs and files one prep plan (one AI call).
export async function contestPlan(c, j) {
  const dd = daysLeft(c.end),
    when = dd <= 0 ? "오늘" : `D-${dd}`;
  const head = `「${c.name}」 참여 확인! 접수 마감은 ${c.end.replaceAll("-", ".")}(${when})예요.`;
  if (!runtime.sample) {
    postMessage({
      agent: "manager",
      role: "agent",
      text: `${head} 이 화면에서는 직원들에게 물어볼 수 없어서 준비 계획은 Claude 안에서 열었을 때 만들 수 있어요.`,
    });
    checkDeadlines();
    return;
  }
  const m = {
    id: newId(),
    goal: `「${c.name}」 대회 참여 준비 계획`,
    material: "",
    createdAt: nowIso(),
    chat: "manager",
    status: "running",
    contest: c.id,
    summary: `「${c.name}」 준비에 필요한 것을 직원들에게 물어 일정과 역량을 정리합니다.`,
    tasks: [
      {
        agent: "manager",
        task: "직원별 필요 역량 수집 · 준비 일정 작성",
        status: "running",
        steps: [{ t: nowIso(), text: "직원들에게 준비사항 묻는 중" }],
        scrollIds: [],
        startedAt: nowIso(),
      },
    ],
    log: [{ t: nowIso(), text: `대회 참여: ${c.name}` }],
  };
  const run = { m, ctl: new AbortController() };
  PLANNING.add(c.id);
  store.live.set(m.id, run);
  sync(run);
  scene.say("manager", "대회 준비, 다들 필요한 것 말해 줘요!", "ok");
  const t = m.tasks[0];
  const roster = SUBJECT_CREW.map((a) => `- ${a.id}: ${a.name} (${a.subj})`).join("\n");
  const info = [
    ["이름", c.name],
    ["종류", c.kind],
    ["주최", c.host],
    ["기간", `${c.start || "?"} ~ ${c.end}`],
    ["참가 자격", c.individual],
    ["방식", c.online],
    ["상금", c.prize],
    ["메모", c.note],
    ["공고", c.url],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  const prompt = contestPlanPrompt({ c, when, info, roster });
  let errText = "";
  try {
    const r = await runtime.sample.json(prompt, { signal: run.ctl.signal, cache: false });
    const crew = (Array.isArray(r?.crew) ? r.crew : []).filter((x) => CREW[x?.agent]).slice(0, 6);
    const tl = (Array.isArray(r?.timeline) ? r.timeline : [])
      .filter((x) => x?.todo && (!isDate(x.when) || !isDate(c.end) || x.when <= c.end))
      .slice(0, 16);
    const skills = (Array.isArray(r?.skills) ? r.skills : []).map(String).slice(0, 8);
    const check = (Array.isArray(r?.check) ? r.check : []).map(String).slice(0, 6);
    if (!crew.length && !tl.length) throw { code: "no_output" };
    crew.forEach((x, i) =>
      setTimeout(() => scene.say(x.agent, String(x.needs || "준비할게요").slice(0, 26), "ok"), 900 * (i + 1)),
    );
    const nm = (id) => (CREW[id] ? CREW[id].name : id || "-");
    j.plan = {
      summary: String(r?.summary || "").slice(0, 400),
      skills,
      check,
      crew: crew.map((x) => ({
        agent: x.agent,
        needs: String(x.needs || "").slice(0, 200),
        prep: (Array.isArray(x.prep) ? x.prep : []).map((v) => String(v).slice(0, 160)).slice(0, 4),
      })),
      timeline: tl.map((x) => ({
        when: String(x.when || "").slice(0, 10),
        todo: String(x.todo).slice(0, 160),
        owner: CREW[x.owner] ? x.owner : "",
      })),
      madeAt: nowIso(),
    };
    if (store.joins.has(j.id)) {
      store.joins.set(j.id, j);
      saveJoin(j.id, toPlain(j));
    }
    t.status = "done";
    t.steps.push({ t: nowIso(), text: `직원 ${crew.length}명 의견 수집 · 일정 ${tl.length}단계` });
    m.status = "done";
    m.log.push({ t: nowIso(), text: "대회 준비 일정을 Astra C에 저장" });
    postMessage({
      agent: "manager",
      role: "agent",
      text: `${head}\n${crew.map((x) => nm(x.agent)).join(", ")}에게 필요한 것을 물어서 준비 일정 ${tl.length}단계와 필요한 역량을 벽의 ✦ Astra C(별자리 책)에 넣었어요. ${String(r?.summary || "").slice(0, 200)}\n마감 7일 전·2일 전·당일과 준비 할 일 날짜에 알려 드릴게요.`,
      missionId: m.id,
    });
  } catch (e) {
    const stopped = e?.code === "cancelled" || run.ctl.signal.aborted;
    m.status = stopped ? "stopped" : "error";
    t.status = m.status;
    errText = stopped ? "" : ERROR_TEXT[e?.code] || "준비 계획을 만들지 못했어요. 참여를 취소했다가 다시 눌러 주세요.";
    postMessage({ agent: "manager", role: "agent", text: `${head} 마감 7일 전·2일 전·당일에 알려 드릴게요.` });
  } finally {
    PLANNING.delete(c.id);
    store.live.delete(m.id);
    store.missions.set(m.id, m);
    sync(run);
    if (errText) postMessage({ agent: "manager", role: "system", text: errText, missionId: m.id });
    checkDeadlines();
  }
}
