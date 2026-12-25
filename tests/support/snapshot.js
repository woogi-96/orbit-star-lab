// 화면과 기록을 비교하기 쉬운 글로 바꾼다. 실행할 때마다 달라지는 값(무작위 id, 그림 주소)은 이름표로 바꾼다.

const DROP_ATTRIBUTES = new Set([
  "type",
  "src",
  "href",
  "xlink:href",
  "data-arm",
  "data-dlg-close",
  "data-close",
  "data-open",
  "data-nova",
  "value",
  "checked",
  "open",
  "style",
  "class",
  "id",
  "autocomplete",
  "rel",
  "target",
  "xmlns",
  "alt",
  "accept",
  "autocapitalize",
  "spellcheck",
]);
// 옛 화면에서는 인라인 스타일이던 것에 새로 붙인 이름. 비교할 때는 없는 셈 친다.
const NEW_CLASSES = new Set(["msg-col", "left-out", "still"]);
const SECONDS = /(오전|오후) (\d+:\d\d):\d\d/g;

/** 무작위 id를 나온 순서대로 #1, #2…로 바꾸고, 시각은 분까지만 남긴다. */
export function createNamer() {
  const names = new Map();
  const name = (id) => {
    if (!names.has(id)) names.set(id, `#${names.size + 1}`);
    return names.get(id);
  };
  return (text) =>
    String(text)
      .replace(/(T\d\d:\d\d):\d\d\.\d{3}Z/g, "$1Z")
      .replace(/\bm[a-z0-9]{7}d[a-z0-9]{3,4}\b/g, name)
      .replace(/("tab": ?)"[a-z0-9]+"/g, '$1"이 창"');
}

/** 지금 보이는 화면을 한 줄에 하나씩 적는다. */
export function screenText(document, clean = (t) => t) {
  const lines = [];
  const visit = (node, depth) => {
    if (node.nodeType === 3) {
      const text = node.data.replace(/\s+/g, " ").trim();
      if (text) lines.push("  ".repeat(depth) + "“" + clean(text).replace(SECONDS, "$1 $2") + "”");
      return;
    }
    if (node.nodeType !== 1 || isHidden(node)) return;
    if (/^(SCRIPT|STYLE|LINK|META|TITLE)$/.test(node.tagName)) return;
    const bare = node.tagName === "DIV" && !node.attributes.length;
    const isWrapper =
      node.className === "work" || (bare && node.parentElement.closest(".sheet, .sheet-lite") === node.parentElement);
    if (!isWrapper) lines.push("  ".repeat(depth) + clean(describe(node)));
    if (node.tagName === "CANVAS" || node.tagName === "TEXTAREA") return;
    mergeText(node).forEach((child) => visit(child, isWrapper ? depth : depth + 1));
  };
  [...document.body.children].flatMap((el) => (el.id === "app" ? [...el.children] : [el])).forEach((el) => visit(el, 0));
  if (!lines.length) throw new Error("화면이 비어 있어요. 비교하는 도구가 화면을 읽지 못한 것일 수 있어요.");
  return lines.join("\n");
}

/** 안 보이는 것. #contacts는 옛 채팅 창에서 CSS로 늘 숨겨 두던 Crew 목록이라 새 화면에는 없다. */
const isHidden = (el) =>
  el.hidden ||
  el.id === "sky" ||
  el.id === "contacts" ||
  (el.id === "capPanel" && !el.classList.contains("open")) ||
  (el.tagName === "INPUT" && el.type === "file");

/** React가 나눠 놓은 글자 조각을 하나로 잇는다. */
function mergeText(node) {
  const out = [];
  node.childNodes.forEach((child) => {
    const last = out.at(-1);
    if (child.nodeType === 3 && last?.nodeType === 3) out[out.length - 1] = { nodeType: 3, data: last.data + child.data };
    else out.push(child);
  });
  return out;
}

function describe(el) {
  const classes = [...el.classList]
    .filter((c) => !NEW_CLASSES.has(c))
    .sort()
    .map((c) => "." + c)
    .join("");
  const parts = [el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + classes];
  [...el.attributes]
    .filter((a) => !DROP_ATTRIBUTES.has(a.name.toLowerCase()) && a.value !== "")
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .forEach((a) => parts.push(`${a.name}=${JSON.stringify(a.value)}`));
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) {
    if (/^(checkbox|radio)$/.test(el.type)) parts.push(el.checked ? "[v]" : "[ ]");
    else if (el.value) parts.push(`= ${JSON.stringify(el.value)}`);
  }
  if (el.tagName === "DETAILS") parts.push(el.open ? "(펼침)" : "(접힘)");
  const color = el.style?.getPropertyValue("--tone");
  if (color) parts.push(color.trim());
  if (el.style?.width && el.tagName !== "CANVAS") parts.push("width " + el.style.width);
  return parts.join(" ");
}

/** 저장, Claude에게 한 질문, 보낸 메일, 내려받은 파일을 일어난 순서대로 적는다. full이면 질문을 통째로 적는다. */
export function traceText(trace, clean = (t) => t, full = !!process.env.FULL_TRACE) {
  const show = (value) => clean(JSON.stringify(value));
  const prompt = (text) => (full ? "\n" + text : ` ${text.length}자 #${hash(text)} ${text.replace(/\s+/g, " ").slice(0, 120)}`);
  return [
    ...trace.writes.map((w) => `저장 ${w.op} ${clean(w.path)} ${w.data ? show(w.data) : ""}`),
    ...trace.prompts.map((p) => `질문 ${show(p.opts)}${prompt(clean(p.prompt))}`),
    ...trace.mails.map((m) => `메일 ${m.tool} ${show(m.args)}`),
    ...trace.saves.map((s) => `파일 ${show(s)}`),
    ...trace.notes.map((n) => `알림 ${show(n)}`),
    ...trace.errors.map((e) => `오류 ${clean(e)}`),
  ].join("\n");
}

const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7).toString(36);
