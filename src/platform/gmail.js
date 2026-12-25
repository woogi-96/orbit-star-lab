// 메일은 페이지를 연 사람 본인의 Gmail 연결로만 읽는다. 읽기만 하고 보내거나 지우지 않는다.
export const gmail = { gm: null };

export function mailPayload(r) {
  let p = r?.payload;
  if (typeof p === "string") {
    try {
      p = JSON.parse(p);
    } catch {
      p = null;
    }
  }
  if ((!p || typeof p !== "object") && Array.isArray(r?.content))
    for (const c of r.content) {
      if (c?.type === "text") {
        try {
          p = JSON.parse(c.text);
          break;
        } catch {}
      }
    }
  return p && typeof p === "object" ? p : {};
}

export async function gmailArgs(tool, f) {
  let props = {};
  try {
    props = (await gmail.gm.describeTool("Gmail", tool))?.inputSchema?.properties || {};
  } catch {}
  const keys = Object.keys(props);
  if (!keys.length)
    return f.draftId
      ? { draftId: f.draftId }
      : { to: [f.to], subject: f.subject, body: f.body, ...(f.attachments ? { attachments: f.attachments } : {}) };
  const out = {};
  let body = false;
  for (const k of keys) {
    const lk = k.toLowerCase().replace(/[_-]/g, ""),
      arr = props[k]?.type === "array";
    if (f.draftId) {
      if (/draft|^id$/.test(lk)) out[k] = f.draftId;
      continue;
    }
    if (/^(to|recipient|recipients|torecipients|toaddresses|toaddress|toemails)$/.test(lk)) out[k] = arr ? [f.to] : f.to;
    else if (lk === "subject") out[k] = f.subject;
    else if (lk === "attachments" && f.attachments) out[k] = f.attachments;
    else if (!body && /^(body|plaintextbody|textbody|text|content|messagebody|plaintext|bodytext)$/.test(lk)) {
      out[k] = f.body;
      body = true;
    }
  }
  return out;
}
