import { beforeEach, expect, test } from "vitest";
import { store } from "../../src/core/store.js";
import { inbox, museCheck, museList, museLit } from "../../src/features/kyorong/service/inbox.js";
import { isMeetingMail } from "../../src/features/kyorong/service/subjects.js";
import { gmail } from "../../src/platform/gmail.js";

const mail = (id, subject, plaintextBody, snippet = "") => ({
  id,
  subject,
  plaintextBody,
  snippet,
  sender: "friend@example.test",
  date: "2026-12-28T10:22:00+09:00",
  labelIds: ["INBOX", "UNREAD"],
});
const MAILS = [
  mail("m1", "[Muse] 작업 결과: 회의: 방학 공부 (MSABCDEFGH)", "섞는 게 좋아."),
  mail("m2", "[Muse] 작업 결과: 회의", "회의 번호: MSABCDEFGH\n\n섞는 게 좋아."),
  mail("m3", "[Muse] 작업 결과: 회의록 정리", "회의록을 정리했어."),
];
let calls;

beforeEach(() => {
  calls = [];
  store.muse.clear();
  store.loaded = true;
  store.db = { collection: () => ({}), doc: () => ({ get: async () => ({ exists: false }), set: async () => {} }) };
  inbox.busy = false;
  gmail.gm = {
    callTool: async (_server, tool, args) => {
      calls.push([tool, args.messageId]);
      if (tool === "search_threads")
        return { payload: { threads: MAILS.map((m) => ({ id: m.id, messages: [{ ...m, plaintextBody: undefined }] })) } };
      return { payload: MAILS.find((m) => m.id === args.messageId) || {} };
    },
  };
});

test("회의 번호가 든 메일만 회의 메일이다", () => {
  expect(MAILS.map((m) => isMeetingMail(m.subject, m.plaintextBody))).toEqual([true, true, false]);
  expect(isMeetingMail("[NOVA_Muse] 회의: 방학 공부 (MSABCDEFGH)")).toBe(true);
  expect(isMeetingMail("[Muse] 작업 결과: MS워드 노트", "MS 워드로 만들었어")).toBe(false);
});

test("Nova는 회의 답장을 가져오지 않고 보통 답장만 가져온다", async () => {
  await museCheck(false);
  expect([...store.muse.keys()]).toEqual(["m3"]);
  await museCheck(false);
  expect(calls.filter(([, id]) => id === "m1")).toEqual([]);
  expect(calls.filter(([, id]) => id === "m2")).toHaveLength(1);
  expect(calls.some(([tool]) => /label|trash/.test(tool))).toBe(false);
});

test("예전에 받아 둔 회의 답장으로는 불이 켜지지 않는다", () => {
  store.muse.set("old", { id: "old", subject: "작업 결과: 회의: 방학 (MSABCDEFGH)", body: "", status: "new" });
  expect([museList(), museLit()]).toEqual([[], false]);
});
