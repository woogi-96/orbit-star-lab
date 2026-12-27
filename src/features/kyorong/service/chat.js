import { CREW } from "../../../core/crew.js";
import { openDialog } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { copyText } from "../../../platform/clipboard.js";
import { gmail } from "../../../platform/gmail.js";
import { offDuty } from "../../shift/service/hours.js";
import { postMessage } from "../../talk/service/talk.js";
import { claudeTalk } from "./claude-code.js";
import { inbox, museCheck } from "./inbox.js";
import { museAsk } from "./requests.js";
import { TO_MUSE, plainSubject } from "./subjects.js";

// 우기 지시(2026-12-22): Meeting Station을 누르면 Nova와 크요롱의 대화가 보인다.
// 대화는 실제 메일 기록(S.museReq·S.grades 요청·S.muse)에서만 만든다. 크요롱이 읽었는지 모를 때 읽었다고 쓰지 않는다. Claude 사용량 없음.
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
        ? add(id + ":sending", x.at, "nova", "크요롱, 지금 메일 쓰고 있어. 잠깐만!")
        : x.status === "done"
          ? add(id + ":sent", x.at, "nova", ok)
          : x.status === "draft"
            ? add(id + ":draft", x.at, "sys", `「${x.subject}」 메일이 임시보관함에 있어요. Gmail에서 보내기를 눌러 주세요.`)
            : x.status === "again"
              ? add(id + ":sent", x.at, "nova", ok)
              : add(id + ":failed", x.at, "sys", `「${x.subject}」 메일을 보내지 못했어요.`);
  store.museReq.forEach((r, id) =>
    r.by === "claude"
      ? 0
      : mailLine(
          id,
          r,
          `${r.urgent ? "📞 크요롱, 급한 일이야! " : "크요롱! "}「${r.name}」 부탁하는 메일 보냈어. 메일 확인해 줘!`,
        ),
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
        x.kind === "in" ? "클로드야, 나 출근했어! 부탁은 1시간마다 확인해 줘." : "클로드야, 나 퇴근할게. 오늘도 고마워!",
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
        ? `크요롱! 「${name}」 메일 보냈어. 메일 확인하고 분석 부탁해!`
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
      /결과/.test(m.subject || "")
        ? `Nova, 부탁한 메일 확인했어! 「${m.subject}」 메일로 보냈으니 확인해 줘.`
        : `Nova, 새 소식이야! 「${m.subject}」 메일 보냈어. 확인해 줘.`,
    );
    add(id + ":got", m.receivedAt, "nova", "뮤즈가 보낸 메일 왔다! 바로 확인할게.");
    if (m.status === "read") {
      const to = [...new Set((m.tasks || []).map((x) => CREW[x.agent]?.name || x.agent))].join(", ");
      add(
        id + ":read",
        m.readAt,
        m.failed ? "sys" : "nova",
        m.failed
          ? `「${m.subject}」 메일을 처리하지 못했어요. 받은편지함에 그대로 두었어요.`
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

// 크요롱 바로 부르기: 사이트에서 Muse를 직접 깨울 수 없어서, 부탁 글을 복사하고 muse.ai를 연다. 붙여넣기는 우기가 한다.
export const callView = { note: "", timer: 0 };

export function museCallMsg() {
  const names = [
    ...new Set(
      museWaiting()
        .map((x) => String(x.subject || x.name || ""))
        .filter(Boolean),
    ),
  ].slice(-3);
  return names.length
    ? `방금 내 Gmail로 ${names.map((n) => `"${n}"`).join(", ")} 메일을 보냈어. 지금 바로 확인하고, 결과를 제목이 [Muse]로 시작하는 메일로 보내 줘.`
    : `내 Gmail에서 제목이 ${TO_MUSE}로 시작하는 새 메일을 지금 바로 확인하고, 결과를 제목이 [Muse]로 시작하는 메일로 보내 줘.`;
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

// Nova가 메일을 보낸 뒤 30분 동안은 1분마다 답장을 확인한다(근무 중에만, Gmail 검색만 하므로 Claude 사용량 없음).
export function replyTick() {
  pumpMuseTalk();
  if (!gmail.gm || !store.loaded || offDuty() || inbox.busy || Date.now() - (inbox.last || 0) < 55e3) return;
  if (museWaiting().some((x) => Date.now() - Date.parse(x.at) < 30 * 60e3)) museCheck(false);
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

export function sendTestMail() {
  if (!gmail.gm) {
    postMessage({ agent: "manager", role: "agent", text: "[크요롱에게 요청] Gmail에 연결되지 않아서 메일을 보낼 수 없어요." });
    return;
  }
  museAsk(
    [
      {
        name: "연결 테스트",
        crew: "manager",
        task: "Nova → 크요롱 메일 연결 테스트야. 이 메일을 받았으면 제목을 \"[Muse] 작업 결과: 연결 테스트\"로 해서 '테스트 메일 잘 받았어요' 한 줄만 답장해 줘.",
        format: "한 줄 답장",
      },
    ],
    null,
  );
}
