import { CREW } from "../../../core/crew.js";
import { openDialog } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { copyText } from "../../../platform/clipboard.js";
import { gmail } from "../../../platform/gmail.js";
import { offDuty } from "../../shift/service/hours.js";
import { claudeTalk, duetWaiting } from "./claude-code.js";
import { boxCheck } from "./box-results.js";
import { inbox, museCheck } from "./inbox.js";
import { museNovaGo } from "./news.js";
import { museAsk } from "./requests.js";
import { FOR_MUSE, plainSubject } from "./subjects.js";

// 우기 지시(2026-12-22): Meeting Station을 누르면 Nova와 크요롱의 대화가 보인다.
// 대화는 실제 부탁과 답의 기록(S.museReq·S.grades 요청·S.muse)에서만 만든다. 크요롱이 읽었는지 모를 때 읽었다고 쓰지 않는다. Claude 사용량 없음.
export const chatView = { shown: new Set(), timer: 0, toBottom: false };
export const museWaiting = () =>
  [...store.museReq.values()]
    .filter((r) => r.status === "sent")
    .concat([...store.grades.values()].filter((g) => g.type === "req" && g.status === "sent" && !g.doneAt))
    .filter((x) => Date.now() - Date.parse(x.at) < 864e5)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));

export function museTalk() {
  const ev = [],
    add = (id, t, who, text) => {
      const d = Date.parse(t);
      if (d) ev.push({ id, t: d, who, text });
    };
  const mailLine = (id, x, ok) =>
    x.status === "sent"
      ? add(id + ":sent", x.at, "nova", ok)
      : x.status === "sending"
        ? add(id + ":sending", x.at, "nova", "크요롱, 지금 부탁 쓰고 있어. 잠깐만!")
        : x.status === "done"
          ? add(id + ":sent", x.at, "nova", ok)
          : x.status === "draft"
            ? add(id + ":draft", x.at, "sys", `「${x.subject}」 메일이 임시보관함에 있어요. Gmail에서 보내기를 눌러 주세요.`)
            : x.status === "again"
              ? add(id + ":sent", x.at, "nova", ok)
              : add(id + ":failed", x.at, "sys", `「${plainSubject(x.subject)}」 부탁을 요청함에 넣지 못했어요.`);
  store.museReq.forEach((r, id) =>
    r.by === "claude"
      ? 0
      : mailLine(id, r, `${r.urgent ? "📞 크요롱, 급한 일이야! " : "크요롱! "}「${r.name}」 부탁을 요청함에 넣었어. 확인해 줘!`),
  );
  store.museReq.forEach((q, id) => {
    if (q.nova && q.by !== "claude")
      add(
        `${id}:mark:${q.nova.at}`,
        q.nova.at,
        "nova",
        q.nova.state === "done"
          ? `「${q.name}」 현황판에 완료로 표시했어!`
          : `「${q.name}」 아직 진행 중으로 표시해 둘게.${q.nova.note ? ` (${q.nova.note})` : ""}`,
      );
  });
  (store.shift?.log || []).forEach((x) => {
    add(
      `shift:${x.at}`,
      x.at,
      x.status === "draft" ? "sys" : "nova",
      x.status === "draft" ? `「${x.subject}」 메일이 임시보관함에 있어요. Gmail에서 보내기를 눌러 주세요.` : x.body,
    );
    if (x.claude === "sent")
      add(
        `shift:${x.at}:cc`,
        x.at,
        "nova",
        x.kind === "in" ? "클로드야, 나 출근했어! 요청함의 [claude] 부탁을 확인해 줘." : "클로드야, 나 퇴근할게. 오늘도 고마워!",
      );
  });
  const seen = new Set();
  store.grades.forEach((g, id) => {
    if (g.type !== "req" && g.type !== "mcdone") return;
    const k = `${g.type}|${g.subject}|${String(g.at).slice(0, 16)}`;
    if (seen.has(k)) return;
    seen.add(k);
    const name = plainSubject(g.subject);
    mailLine(
      g.type + (g.group || id) + g.at,
      g,
      g.type === "req"
        ? `크요롱! 「${name}」 요청함에 넣었어. 확인하고 분석 부탁해!`
        : `크요롱, 보내 준 분석을 Mission Control에 다 올렸어. 「${name}」 메일 보냈으니 확인해 줘. 고마워!`,
    );
  });
  store.muse.forEach((m, id) => {
    if (m.by === "claude") return;
    if (m.status === "ignored") return;
    if (m.status === "held") {
      add(
        id + ":held",
        m.receivedAt || m.date,
        "sys",
        "처음 보는 주소에서 온 [Muse] 메일을 보류했어요. 아래 메일 목록에서 확인해 주세요.",
      );
      return;
    }
    add(
      id + ":kyo",
      m.date,
      "kyo",
      m.box
        ? `Nova, 부탁한 일 다 했어! 「${m.subject}」 요청함에 넣어 뒀어. 확인해 줘.`
        : /결과/.test(m.subject || "")
          ? `Nova, 부탁한 메일 확인했어! 「${m.subject}」 메일로 보냈으니 확인해 줘.`
          : `Nova, 새 소식이야! 「${m.subject}」 메일 보냈어. 확인해 줘.`,
    );
    add(id + ":got", m.receivedAt, "nova", m.box ? "뮤즈의 답이 왔다! 바로 확인할게." : "뮤즈가 보낸 메일 왔다! 바로 확인할게.");
    if (m.status === "read") {
      const to = [...new Set((m.tasks || []).map((x) => CREW[x.agent]?.name || x.agent))].join(", ");
      add(
        id + ":read",
        m.readAt,
        m.failed ? "sys" : "nova",
        m.failed
          ? `「${m.subject}」 ${m.box ? "답을 처리하지 못했어요. 요청함에서 확인해 주세요." : "메일을 처리하지 못했어요. 받은편지함에 그대로 두었어요."}`
          : (m.gradeSaved || []).length
            ? `「${m.subject}」 다 읽고 Mission Control에 올렸어. 뮤즈야 고마워!`
            : to
              ? `다 읽었어. ${to}에게 전달했어. 뮤즈야 고마워!`
              : "다 읽었어. 뮤즈야 고마워!",
      );
    }
  });
  claudeTalk(add);
  const ord = { sys: 0, nova: 1, kyo: 0, cc: 0 };
  return ev.sort((a, b) => a.t - b.t || ord[a.who] - ord[b.who]).slice(-60);
}

// 우기 지시(2026-12-30): 뮤즈는 요청함의 글만 보고는 일을 시작하지 않고 우기의 허락을 기다린다. 그래서 우기가 부탁을 읽고 고르면
// 허락하는 글을 복사하고 muse.ai를 연다. 보내기는 꼭 우기가 직접 한다(Nova나 센터가 우기 대신 허락하지 않는다).
export const callView = { note: "", timer: 0, off: new Set() };

/** 뮤즈가 우기의 허락을 기다리는 부탁. on = 이번에 허락할 것 */
export const approvals = () => {
  const idOf = new Map([...store.museReq, ...store.grades].map(([id, x]) => [x, id]));
  const byBox = new Map(); // 여러 과목의 성적 분석은 부탁 하나로 들어가므로 한 줄로 모은다
  museWaiting().forEach((x) => {
    const box = x.box || idOf.get(x);
    byBox.set(box, {
      id: box,
      name: plainSubject(x.subject || x.name) || "이름 없는 부탁",
      task: String(x.task || (x.type === "req" ? "퀴즈 성적을 보고 잘하는 것과 약한 것을 분석해 달라는 부탁이에요." : "")).trim(),
      files: x.files || "",
      on: !callView.off.has(box),
    });
  });
  return [...byBox.values()];
};

export function pickApproval(id, on) {
  if (on) callView.off.delete(id);
  else callView.off.add(id);
  notify();
}

export function museCallMsg() {
  const list = approvals().filter((x) => x.on);
  if (!list.length) return "";
  return [
    `요청함에 있는 ${FOR_MUSE} 부탁을 내가 직접 확인했어. 아래 ${list.length}개는 해도 돼.`,
    ...list.map((x, i) => `${i + 1}. ${x.name} (요청 번호: ${x.id})`),
    "check_mailbox로 내용을 보고, 하나씩 끝낼 때마다 send_result로 결과를 보내 줘. 여기 없는 부탁은 나한테 먼저 물어봐 줘.",
  ].join("\n");
}

// 새 말풍선은 하나씩 차례로 나타난다(입력 중 "…" → 말풍선).
export function pumpMuseTalk() {
  if (chatView.timer || ui.dialog !== "musePanel") return;
  notify();
  if (!museTalk().some((e) => !chatView.shown.has(e.id))) return;
  chatView.timer = setTimeout(() => {
    chatView.timer = 0;
    const next = museTalk().find((e) => !chatView.shown.has(e.id));
    if (next) chatView.shown.add(next.id);
    pumpMuseTalk();
  }, 900);
}

export function openMuse() {
  openDialog("musePanel");
  const all = museTalk(),
    calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  chatView.shown = new Set(all.slice(0, calm ? all.length : -4).map((e) => e.id));
  chatView.toBottom = true;
  pumpMuseTalk();
  if (gmail.gm && Date.now() - (inbox.last || 0) > 60e3) museCheck(false);
}

// 부탁의 답을 기다리는 동안은 1분마다 요청함을 확인한다(근무 중에만, 서버만 확인하므로 Claude 사용량 없음).
let boxAt = 0;

export async function replyTick() {
  pumpMuseTalk();
  if (!store.loaded || offDuty() || inbox.busy || Date.now() - boxAt < 55e3 || !(museWaiting().length || duetWaiting().length))
    return;
  boxAt = Date.now();
  if (await boxCheck().catch(() => 0)) museNovaGo();
}

/** 부탁 글을 복사한다. muse.ai는 링크가 연다. */
export function copyMuseCall() {
  const show = (note) => {
    callView.note = note;
    notify();
    clearTimeout(callView.timer);
    callView.timer = setTimeout(() => {
      callView.note = "";
      notify();
    }, 12000);
  };
  copyText(museCallMsg()).then((ok) =>
    show(ok ? "복사했어요 ✓ 열린 Muse에 붙여넣고 보내 주세요." : "복사가 안 됐어요. 아래 글을 직접 선택해서 복사해 주세요."),
  );
}

export function sendTest() {
  museAsk(
    [
      {
        name: "연결 테스트",
        crew: "manager",
        task: "Nova와 크요롱을 잇는 요청함 테스트야. 이 부탁이 보이면 '테스트 부탁 잘 받았어요' 한 줄만 결과로 보내 줘.",
        format: "한 줄",
      },
    ],
    null,
  );
}
