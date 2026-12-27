import { CREW, KINDS, SUBJECT_CREW } from "../../../core/crew.js";
import { newId } from "../../../core/ids.js";
import { store } from "../../../core/store.js";
import { isDate, nowIso, ymd } from "../../../core/time.js";
import { reviewOf } from "../../capsules/service/capsules.js";
import { saveContest } from "../../contests/repository.js";
import { contestKey, contestList } from "../../contests/service/contests.js";
import { crewMuse } from "../../kyorong/service/requests.js";
import { kmoocText } from "../../library/service/kmooc.js";
import { CREQ_FROM_RE, crewAsk } from "./crew-requests.js";
import { sync } from "./missions.js";
import { addPart, partsOf } from "./parts.js";

export function addContestTool(run, task) {
  return {
    name: "add_contest",
    description: "학생이 붙여 준 대회 공고로 AI 대회 일정표에 대회를 추가한다. 공고에 있는 정보만 넣는다. 추가된 id를 돌려준다.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        kind: { type: "string", enum: ["공모전", "해커톤", "경진대회", "Kaggle"] },
        host: { type: "string" },
        start: { type: "string", description: "접수 시작 YYYY-MM-DD, 모르면 빈 문자열" },
        end: { type: "string", description: "마감 YYYY-MM-DD" },
        url: { type: "string", description: "공고 https 주소" },
        individual: { type: "string", description: "개인 참가 가능 여부" },
        online: { type: "string", description: "온라인/오프라인/혼합" },
        prize: { type: "string" },
        note: { type: "string" },
      },
      required: ["name", "end", "url"],
    },
    execute: (i) => {
      const url = String(i.url || ""),
        end = String(i.end || "");
      if (!/^https:\/\//.test(url)) throw new Error("https로 시작하는 공고 주소가 필요합니다");
      if (!isDate(end)) throw new Error("마감일은 YYYY-MM-DD 형식이어야 합니다");
      if (end < ymd(new Date())) throw new Error("이미 마감된 대회라 일정에 넣지 않습니다");
      const same = contestList().find((x) => contestKey(x) === contestKey({ name: String(i.name || "").slice(0, 120), end }));
      if (same) {
        task.steps.push({ t: nowIso(), text: `「${same.name}」은 이미 일정에 있어요` });
        sync(run);
        return { id: same.id };
      }
      const c = {
        id: "c" + newId(),
        name: String(i.name || "").slice(0, 120),
        kind: ["공모전", "해커톤", "경진대회", "Kaggle"].includes(i.kind) ? i.kind : "공모전",
        host: String(i.host || "").slice(0, 80),
        start: isDate(i.start) ? String(i.start) : "",
        end,
        url,
        individual: String(i.individual || "확인 필요").slice(0, 40),
        online: String(i.online || "").slice(0, 20),
        prize: String(i.prize || "").slice(0, 60),
        note: String(i.note || "").slice(0, 200),
        verified: false,
        source: "학생이 준 공고",
        updatedAt: nowIso(),
      };
      store.contests.set(c.id, c);
      saveContest(c.id, c);
      task.steps.push({ t: nowIso(), text: `「${c.name}」 일정 추가` });
      sync(run);
      return { id: c.id };
    },
  };
}

export function toolsFor(run, task) {
  const step = (text) => {
    task.steps.push({ t: nowIso(), text: String(text).slice(0, 200) });
    sync(run);
  };
  const tools = [
    {
      name: "report_progress",
      description: "오피스 화면과 채팅에 지금 하는 일을 한 줄로 보고한다. 'ok'를 돌려준다.",
      inputSchema: { type: "object", properties: { step: { type: "string", description: "한 줄 보고" } }, required: ["step"] },
      execute: (i) => {
        step(i.step || "작업 중");
        return "ok";
      },
    },
    {
      name: "read_capsule",
      description:
        "캡슐 본문을 id로 읽는다. 이번 임무에서 동료가 만든 캡슐과, StarCapsule에서 우기가 승인한 파일(프롬프트의 승인 파일 목록)을 열 수 있다. 제목과 본문을 돌려준다.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      execute: (i) => {
        const s = store.scrolls.get(String(i.id));
        if (!s || (s.missionId !== run.m.id && reviewOf(s) !== "approved"))
          throw new Error("그런 캡슐이 없습니다(이번 임무의 동료 캡슐이나 우기가 승인한 캡슐만 열 수 있습니다)");
        step(s.missionId === run.m.id ? `동료의 「${s.title}」 읽는 중` : `📦 승인 파일 「${s.title}」 여는 중`);
        return {
          title: s.title,
          ext: s.ext || "md",
          by: CREW[s.agent]?.name || s.agent,
          content: String(s.content).slice(0, 20000),
        };
      },
    },
    {
      name: "write_capsule",
      description: "결과물 캡슐을 결재 파일함 StarCapsule에 올린다. 저장된 id를 돌려준다.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          kind: { type: "string", enum: KINDS },
          file_type: {
            type: "string",
            enum: ["md", "sql", "py", "ipynb", "csv", "xlsx"],
            description:
              "csv: 머리글 줄이 있는 쉼표 구분 데이터, xlsx: 엑셀 파일(content는 마크다운 표, '### 시트이름' 줄 다음에 표), md: 마크다운 문서, sql: 그대로 실행하는 SQL 스크립트, py: 그대로 실행하는 파이썬 스크립트, ipynb: 구글 코랩에서 여는 실습 노트북(content는 마크다운 + ```python 코드 블록, 블록 하나가 코드 셀 하나)",
          },
          content: {
            type: "string",
            description: "md·ipynb면 마크다운(ipynb는 ```python 블록이 코드 셀), sql·py면 코드 펜스 없이 순수 코드",
          },
        },
        required: ["title", "kind", "content"],
      },
      execute: (i) => {
        if (partsOf(task).length >= 1) throw new Error("결과물은 하나만 만듭니다");
        const p = addPart(task, i);
        step(`「${p.title}」 작성 완료`);
        return { ok: true };
      },
    },
  ];
  if (run.talkOnly)
    tools.splice(
      tools.findIndex((x) => x.name === "write_capsule"),
      1,
    );
  if (store.kmooc)
    tools.push({
      name: "search_kmooc",
      description:
        "K-MOOC(kmooc.kr)에서 매주 가져온 신청 가능·개강 예정 강좌 목록을 키워드로 찾는다. 제목·링크·기관·주차·신청 마감·태그를 돌려준다.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "예: 데이터 분석 파이썬, 회귀 통계, SQL" } },
        required: ["query"],
      },
      execute: (i) => {
        step(`K-MOOC에서 「${String(i.query).slice(0, 30)}」 강좌 찾는 중`);
        return kmoocText(String(i.query || ""), 25);
      },
    });
  if (task.agent === "finder") tools.push(addContestTool(run, task));
  if (task.agent !== "manager" && !CREQ_FROM_RE.test(String(run.m.goal || "")))
    tools.push({
      name: "ask_crew",
      description:
        "다른 Crew의 전문 분야가 꼭 필요한 일을 그 Crew에게 부탁한다. 네가 직접 그 Crew 자리로 걸어가서 말하고, 자리에 없으면 책상에 메모지를 남긴다. 그 Crew는 자리에서(또는 메모를 보고) 그 일을 한다.",
      inputSchema: {
        type: "object",
        properties: {
          to: {
            type: "string",
            enum: SUBJECT_CREW.map((a) => a.id).filter((id) => id !== task.agent),
            description: "부탁받을 Crew id",
          },
          task: { type: "string", description: "부탁할 일(구체적으로 1~3문장)" },
        },
        required: ["to", "task"],
      },
      execute: (i) => {
        const n = crewAsk(run, task, [i]);
        step(n ? `${CREW[i.to]?.name || "Crew"}에게 부탁하러 가는 중` : "부탁을 보내지 못함");
        return n ? "ok: 그 Crew 자리로 가서 부탁합니다(없으면 메모)" : "부탁 내용이 비었거나 잘못된 Crew입니다";
      },
    });
  tools.push({
    name: "ask_nova_muse",
    description:
      "센터 안에서 절대 할 수 없는 작업(이미지·영상 만들기, 인터넷에서 실제 자료·데이터 찾기, 외부 사이트·앱 등)만 Nova에게 말해 크요롱(Muse, 우기의 비서)에게 메일로 요청하게 한다. 결과가 오면 Nova가 너에게 전달한다. 'ok'를 돌려준다.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "작업 이름(20자 이내)" },
        task: { type: "string", description: "크요롱이 할 작업 내용(구체적으로 2~4문장)" },
        format: { type: "string", description: "원하는 결과물 형식" },
        file_name: { type: "string", description: "우기가 정한 파일 이름(확장자 포함, 있으면)" },
      },
      required: ["name", "task"],
    },
    execute: (i) => {
      const n = crewMuse(run, task, [i]);
      step(n ? "Nova에게 외부 요청 부탁" : "크요롱 요청을 보내지 못함");
      if (n) return "ok: Nova가 크요롱이나 클로드 코드에게 요청합니다";
      return task.kyoSelf
        ? "보내지 않음: 센터 안에서 할 수 있는 일이라 크요롱에게 부탁하지 않는다. 네가 직접 끝까지 하고, 크요롱에게 부탁했다고 쓰지 않는다."
        : "요청 내용이 비어 있습니다";
    },
  });
  return tools;
}
