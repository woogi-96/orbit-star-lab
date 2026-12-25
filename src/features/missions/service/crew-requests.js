import { CREW } from "../../../core/crew.js";
import { toPlain } from "../../../core/files.js";
import { newId } from "../../../core/ids.js";
import { scene } from "../../../core/scene.js";
import { store } from "../../../core/store.js";
import { nowIso } from "../../../core/time.js";
import { runtime } from "../../../platform/runtime.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { saveCrewRequest } from "../repository.js";
import { launch } from "./launch.js";
import { busy } from "./missions.js";

// 우기 지시(2026-12-21): Crew끼리 부탁할 때는 부탁하는 Crew가 직접 상대 자리로 걸어가 말한다.
// 상대가 자리에 없으면 책상에 메모지를 두고 오고, 상대는 자리에 돌아와 메모를 보면 그 일을 한다.
export const crewNoteCount = (id) => [...store.creqs.values()].filter((r) => r.to === id && r.status === "note").length;
export const CREQ_FROM_RE = /^\[[^\]]+의 부탁\]/;

function saveCreq(r) {
  store.creqs.set(r.id, r);
  const { id, ...d } = r;
  saveCrewRequest(id, toPlain(d));
}

export function crewAsk(run, task, list) {
  const from = task.agent;
  let n = 0;
  (Array.isArray(list) ? list : []).slice(0, 2).forEach((x) => {
    const to = String(x?.to || "").trim(),
      what = String(x?.task || "")
        .trim()
        .slice(0, 600);
    if (!CREW[to] || to === "manager" || to === from || !what) return;
    const r = { id: newId(), type: "creq", from, to, task: what, missionId: run.m.id, at: nowIso(), status: "walking" };
    saveCreq(r);
    n++;
    const F = CREW[from].name,
      Tn = CREW[to].name;
    postMessage({ agent: from, role: "agent", text: `[${Tn}에게 부탁] ${Tn} 자리로 가서 직접 부탁할게요: ${what}` });
    scene.visitCrew(
      from,
      to,
      `${Tn}, 부탁이 있어요!`,
      () => {
        r.status = "accepted";
        r.metAt = nowIso();
        saveCreq(r);
        postMessage({ agent: to, role: "system", text: `🙋 ${F}가 자리로 와서 직접 부탁했어요: ${what}` });
      },
      () => {
        r.status = "note";
        r.noteAt = nowIso();
        saveCreq(r);
        postMessage({
          agent: from,
          role: "agent",
          text: `[${Tn}에게 부탁] ${Tn}가 자리에 없어서 책상에 메모지를 두고 왔어요. 돌아오면 메모를 보고 해 줄 거예요.`,
        });
        postMessage({ agent: to, role: "system", text: `📝 ${F}가 책상에 메모를 남겼어요: ${what}` });
      },
    );
  });
  return n;
}

export function crewReqTick() {
  if (!store.loaded || !runtime.sample) return;
  const open = [...store.creqs.values()]
    .filter((r) => r.status === "accepted" || r.status === "note")
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const started = new Set();
  for (const r of open) {
    if (started.has(r.to) || busy(r.to) || offDuty() || !scene.atDesk(r.to)) continue;
    started.add(r.to);
    const viaNote = r.status === "note",
      F = CREW[r.from]?.name || "Crew";
    r.status = "started";
    r.startAt = nowIso();
    saveCreq(r);
    if (viaNote) scene.readNote(r.to, `📝 ${F} 메모 확인! 바로 할게요`);
    else scene.say(r.to, `${F} 부탁 시작!`, "ok");
    setTimeout(() => launch({ goal: `[${F}의 부탁] ${r.task}`, agent: r.to }), viaNote ? 2200 : 800);
  }
}
