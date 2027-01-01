/**
 * 우체통 서버와 똑같이 답하는 가짜 요청함. 진짜 서버에는 연결하지 않는다.
 * muse(task) → { result, files: { 이름: base64 } } 를 주면 다음 확인 때 그 답이 와 있다.
 */
export function fakeBox({ muse, gmail = () => ({}) } = {}) {
  const tasks = new Map(),
    given = {}, // 보낸 파일
    came = {}, // 받은 파일
    calls = [];
  const url = (id, name) => `https://box.example.test/file/${id}/${name}`;
  let n = 0;
  const box = {
    tasks,
    given,
    calls,
    /** 뮤즈나 클로드가 답을 넣는다. */
    answer(id, { result, files = {}, state }) {
      came[id] = { ...came[id], ...files };
      if (tasks.has(id))
        Object.assign(tasks.get(id), { result, state, done_at: `2026-12-28T0${3 + n++}:00:00.000Z`, read: false });
    },
    tool: {
      add_file: ({ request_id: id, name, part, data }) => {
        given[id] ||= {};
        given[id][name] = part ? given[id][name] + data : data;
        return { name, url: url(id, name) };
      },
      send_task: (a) => {
        if (a.request_id.startsWith("shift-")) return { created: true }; // 부탁이 아니라 Nova의 출근·퇴근
        if (a.request_id.startsWith("cancel-")) return { cancelled: tasks.delete(a.request_id.slice(7)) };
        if (tasks.has(a.request_id)) return { created: false };
        tasks.set(a.request_id, a);
        const said = muse?.(a);
        if (said) box.answer(a.request_id, said);
        return { created: true };
      },
      check_results: ({ who }) => ({
        results: [...tasks.values()]
          .filter((t) => t.done_at && !t.read && t.request_id.startsWith("cc-") === (who === "claude"))
          .map(({ request_id, title, result, done_at, state }) => ({
            request_id,
            title,
            result,
            done_at,
            ...(who === "claude" ? { state } : {}),
          })),
      }),
      list_files: ({ request_id: id }) => ({
        files: (tasks.get(id)?.read ? [] : Object.keys(came[id] || {})).map((name) => ({ name })),
        upload_url: url(id, ""),
      }),
      get_file: ({ request_id: id, name, part }) => {
        const all = came[id][name],
          half = Math.ceil(all.length / 8) * 4;
        return { data: part ? all.slice(half) : all.slice(0, half), parts: all.length > half ? 2 : 1 };
      },
      confirm_result: ({ request_id: id, done_at }) => {
        const t = tasks.get(id);
        if (t?.done_at !== done_at) return { confirmed: false };
        t.read = true;
        return { confirmed: true };
      },
    },
    /** tests/support/lab.js의 gmail 자리에 넣는다. 요청함 도구가 아니면 메일함이 답한다. */
    reply: (tool, args) => (box.tool[tool] ? box.tool[tool](args) : gmail(tool, args)),
  };
  box.gm = {
    listTools: async () => ({}),
    describeTool: async () => ({ inputSchema: { properties: {} } }),
    callTool: async (server, tool, args) => {
      calls.push({ server, tool, args });
      return { payload: structuredClone(box.reply(tool, args)) };
    },
  };
  return box;
}
