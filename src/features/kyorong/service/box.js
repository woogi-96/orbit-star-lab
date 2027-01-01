import { callMailbox, mailboxReady } from "../../../platform/mailbox.js";

// 우기 지시(2026-12-30): Nova의 부탁은 메일이 아니라 Meeting Station 요청함(우체통 서버)에 직접 넣는다. 뮤즈는 [muse], 클로드는 [claude].
// 여기서는 넣고 꺼내기만 한다. 서버만 부르므로 Claude 사용량은 들지 않는다.
const PIECE = 450_000; // 3의 배수라서 조각의 base64를 그대로 이어 붙일 수 있다
const MAX_FILE = 4_000_000;
const MAX_FILES = 20;
const MAX_BODY = 99_000;
const WAITS = [1500, 5000];

const toBase64 = (blob) =>
  new Promise((ok, no) => {
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result).split(",")[1] || "");
    reader.onerror = () => no(reader.error);
    reader.readAsDataURL(blob);
  });

async function dropFile(id, { filename, blob }) {
  const parts = Math.ceil(blob.size / PIECE);
  let url = "";
  for (let part = 0; part < parts; part++) {
    const data = await toBase64(blob.slice(part * PIECE, (part + 1) * PIECE));
    ({ url } = await callMailbox("add_file", {
      request_id: id,
      name: filename.slice(0, 150),
      part,
      parts,
      size: blob.size,
      data,
    }));
  }
  return { name: filename, url: url || "" };
}

/** 부탁에 붙일 파일을 올린다. links = 올라간 파일, left = 올리지 못한 파일(글로 대신 넣는다) */
export async function dropFiles(id, files) {
  const links = [],
    left = [];
  for (const f of files) {
    try {
      if (!f.blob.size || f.blob.size > MAX_FILE || links.length >= MAX_FILES) throw new Error("올릴 수 없는 크기");
      links.push(await dropFile(id, f));
    } catch {
      left.push(f);
    }
  }
  return { links, left };
}

/** 올리지 못한 파일의 글을 부탁 끝에 붙인다. */
export const withText = (body, files) =>
  files.length
    ? `${body}\n\n■ 파일 내용 (파일을 올릴 수 없어서 글로 넣었어)\n${files
        .map((x) => `「${x.filename}」\n${String(x.text || "").slice(0, 60000) || "(글로 옮길 수 없는 파일)"}`)
        .join("\n\n---\n\n")}`
    : body;

/** 부탁 하나를 넣는다. 번호가 cc-로 시작하면 클로드 듀엣, 아니면 뮤즈가 가져간다. 번호가 같으면 서버가 한 번만 받으므로 다시 해 봐도 두 번 들어가지 않는다. */
export async function dropTask({ id, title, body, crew }) {
  if (!mailboxReady()) throw new Error("요청함에 연결되지 않았어요");
  const task = { request_id: id, title: title.slice(0, 200), body: body.slice(0, MAX_BODY), crew };
  for (let i = 0; ; i++) {
    try {
      return await callMailbox("send_task", task);
    } catch (e) {
      if (i >= WAITS.length) throw e;
      await new Promise((ok) => setTimeout(ok, WAITS[i]));
    }
  }
}

/** 클로드 듀엣이 아직 가져가지 않은 부탁을 뺀다. 이미 가져갔으면 false */
export const cancelTask = async (id) =>
  (await callMailbox("send_task", { request_id: `cancel-${id}`, title: "취소", body: "취소" })).cancelled === true;

/** 답과 함께 온 파일의 이름들과, 받는 쪽이 결과 파일을 올릴 주소 */
export async function boxFiles(id) {
  const r = await callMailbox("list_files", { request_id: id });
  return { names: (r.files || []).map((f) => String(f.name)), uploadUrl: String(r.upload_url || "") };
}

/** 답과 함께 온 파일 하나를 통째로 받는다. */
export async function boxFile(id, name) {
  let content = "";
  for (let part = 0, parts = 1; part < parts; part++) {
    const got = await callMailbox("get_file", { request_id: id, name, part });
    parts = Number(got.parts) || 1;
    content += got.data || "";
  }
  return { filename: name, content };
}
