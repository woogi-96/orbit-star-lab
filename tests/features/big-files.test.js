import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { store } from "../../src/core/store.js";
import { forgetBigFile, loadBigFile, readCapsule, removeCapsule, saveCapsule } from "../../src/features/capsules/repository.js";
import { createFakeDb } from "../support/fake-db.js";

const base = "data/users/tester/arcana";
const b64 = "가나다라마바사아자차".repeat(25_000); // 25만 자: 조각 두 개
/** 저장이 끝날 때까지: 새로 쓰는 것이 한동안 없으면 끝난 것으로 본다(컴퓨터가 바빠도 맞게). */
const settle = async () => {
  for (let quiet = 0, seen = writes.length; quiet < 6; quiet++) {
    await new Promise((done) => setTimeout(done, 20));
    if (writes.length !== seen) [quiet, seen] = [0, writes.length];
  }
};
let writes;

beforeEach(() => {
  writes = [];
  store.db = createFakeDb({ later: (fn) => setTimeout(fn, 0), log: (w) => writes.push(w) }).api;
  store.base = base;
});
afterEach(() => {
  forgetBigFile("c1");
  store.db = null;
});
const written = () => writes.map((w) => `${w.op} ${w.path.slice(base.length + 1)}`);

describe("큰 파일", () => {
  it("20만 자씩 나눠 capfile에 두고, 캡슐에는 조각 수만 적는다", async () => {
    saveCapsule("c1", { id: "c1", title: "표", b64 });
    await settle();
    expect(written()).toEqual(["set capfile/c1-0", "set capfile/c1-1", "set scrolls/c1"]);
    expect(writes.at(-1).data).toEqual({ id: "c1", title: "표", nparts: 2 });
  });

  it("같은 파일이면 조각을 다시 쓰지 않는다", async () => {
    saveCapsule("c1", { id: "c1", b64 });
    await settle();
    saveCapsule("c1", { id: "c1", b64, review: "approved" });
    await settle();
    expect(written().slice(3)).toEqual(["set scrolls/c1"]);
  });

  it("열 때 다시 붙인다", async () => {
    saveCapsule("c1", { id: "c1", b64 });
    await settle();
    forgetBigFile("c1");
    const capsule = (await readCapsule("c1")) ?? {};
    expect((await loadBigFile({ ...capsule, id: "c1" })).b64).toBe(b64);
  });

  it("조각이 없으면 불러오지 못했다고 알린다", async () => {
    await expect(loadBigFile({ id: "c9", nparts: 2 })).rejects.toThrow("파일을 불러오지 못했어요");
  });

  it("지우면 조각도 지운다", async () => {
    saveCapsule("c1", { id: "c1", b64 });
    await settle();
    await removeCapsule("c1");
    await settle();
    expect(written().slice(3).sort()).toEqual(["delete capfile/c1-0", "delete capfile/c1-1", "delete scrolls/c1"]);
  });

  it("작은 파일은 캡슐에 그대로 둔다", async () => {
    saveCapsule("c1", { id: "c1", b64: "abc" });
    await settle();
    expect(writes).toHaveLength(1);
    expect(writes[0].data.b64).toBe("abc");
  });
});
