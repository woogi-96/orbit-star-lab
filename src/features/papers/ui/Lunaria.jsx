import { Fragment, useState } from "react";
import { notify, store } from "../../../core/store.js";
import { isSafeUrl } from "../../../core/text.js";
import { formatDay } from "../../../core/time.js";
import { Button, ConfirmButton, OutLink } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { Markdown } from "../../../design-system/components/Html.jsx";
import { Disclaimer, Empty } from "../../../design-system/components/Labels.jsx";
import { selectAgent } from "../../talk/service/talk.js";
import { analysisView } from "../service/analysis.js";
import {
  PAPER_STAGES,
  STAGE,
  addPaper,
  deletePaper,
  finishReading,
  paperUrl,
  paperView,
  setPaperLink,
  stageOf,
  startReading,
  stepBack,
} from "../service/papers.js";
import { PaperAnalysis } from "./PaperAnalysis.jsx";
import { PaperStudy } from "./PaperStudy.jsx";
import "./papers.css";

/** LUNARIA: Scout가 정리한 논문 서재 */
export function Lunaria() {
  return (
    <Dialog
      id="paperPanel"
      label="Lunaria 논문 서재"
      title="LUNA"
      accent="RIA"
      sub="Scout가 정리한 논문 서재 · 읽기 → 분석 → 정리"
      actions={
        <Button id="paperAsk" onClick={() => selectAgent("paper", true)}>
          Scout에게 맡기기
        </Button>
      }
    >
      <div className="pl-tools">
        <div className="chips" id="paperFilters">
          <PaperFilters />
        </div>
        <div className="pl-row">
          <input
            id="paperSearch"
            type="search"
            placeholder="제목·저자·키워드 검색"
            aria-label="논문 검색"
            defaultValue={paperView.q}
            onChange={(e) => {
              paperView.q = e.target.value;
              notify();
            }}
          />
          <AddPaper />
        </div>
      </div>
      <div className="pl-list" id="paperList">
        {isDialogOpen("paperPanel") && <PaperList />}
      </div>
      <Disclaimer>
        Scout가 논문 사이트에서 찾은 논문과 우기가 준 자료를 정리해요. 「읽기」를 누르면 읽는 중, 「읽음 완료」를 누르면 분석
        중(여섯 칸 작성 · Scout도 원문 자료를 쌓음), Scout에게 제출하면 분석 완료, 승인하면 정리 완료예요. 서지 정보는 원문에서 꼭
        확인하세요.
      </Disclaimer>
    </Dialog>
  );
}

const isMemo = (p) => p.kind === "memo";
const newestFirst = () => [...store.papers.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

function PaperFilters() {
  const papers = newestFirst().filter((p) => !isMemo(p));
  const count = (step) => papers.filter((p) => stageOf(p) === step).length;
  const filters = [["all", "전체", papers.length], ...PAPER_STAGES.map((name, i) => [String(i), name, count(i)])];
  return filters.map(([key, name, n]) => (
    <Button
      key={key}
      kind="pick"
      aria-pressed={paperView.filter === key}
      onClick={() => {
        paperView.filter = key;
        notify();
      }}
    >
      {name}
      <b>{n}</b>
    </Button>
  ));
}

function AddPaper() {
  const [title, setTitle] = useState("");
  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    addPaper(title.trim());
    setTitle("");
  };
  return (
    <form id="paperAdd" className="pl-add" onSubmit={submit}>
      <input
        id="paperAddTitle"
        placeholder="논문 제목 직접 추가"
        aria-label="논문 제목"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Button type="submit">추가</Button>
    </form>
  );
}

function PaperList() {
  const all = newestFirst();
  const papers = all.filter((p) => !isMemo(p));
  const query = paperView.q.trim().toLowerCase();
  const matches = (p) =>
    !query ||
    [p.title, p.authors, p.venue, p.year, (p.keywords || []).join(" "), p.content].join(" ").toLowerCase().includes(query);
  const shown = papers.filter((p) => (paperView.filter === "all" || String(stageOf(p)) === paperView.filter) && matches(p));
  const memos = paperView.filter === "all" ? all.filter(isMemo) : [];
  return (
    <>
      {!papers.length && (
        <Empty>
          아직 Lunaria에 논문이 없어요. Scout에게 논문 초록이나 PDF를 주고 정리를 맡기면 여기에 꽂혀요. 제목만 직접 추가해도 돼요.
        </Empty>
      )}
      {papers.length > 0 && !shown.length && <Empty>조건에 맞는 논문이 없어요.</Empty>}
      {shown.map((p) => (
        <Paper key={p.id} paper={p} />
      ))}
      {memos.length > 0 && <div className="my-sec">Scout 메모 (검색 전략·비교)</div>}
      {memos.filter(matches).map((m) => (
        <Memo key={m.id} memo={m} />
      ))}
    </>
  );
}

function Paper({ paper: p }) {
  const open = paperView.open.has(p.id);
  const isPdf = /\.pdf(\?|#|$)/i.test(p.link || "");
  const meta = [p.authors, p.year, p.venue].filter(Boolean).join(" · ");
  const toggle = () => {
    if (open) paperView.open.delete(p.id);
    else paperView.open.add(p.id);
    notify();
  };
  return (
    <div className={`pl-item${p.status === 3 ? " done" : ""}`}>
      <div className="pl-head">
        <OutLink
          className="pl-title"
          href={paperUrl(p)}
          title={p.link ? `${isPdf ? "PDF" : "논문 사이트"} 열기` : "링크가 없어 Google Scholar에서 찾아요"}
        >
          {p.title}
          <span className="pl-go">{p.link ? (isPdf ? " PDF ↗" : " ↗") : " 🔎"}</span>
        </OutLink>
        <button type="button" className="pl-more" aria-expanded={open} onClick={toggle}>
          {open ? "접기 ▴" : "자세히 ▾"}
        </button>
        <Steps paper={p} />
      </div>
      {meta && <div className="pl-meta">{meta}</div>}
      {open && <PaperDetail paper={p} />}
    </div>
  );
}

/** 지금 단계와, 다음 단계로 가는 버튼 하나. 「읽기」는 새 탭이 열린 다음에 바뀐다(먼저 바꾸면 링크가 사라진다). */
function Steps({ paper: p }) {
  const stage = stageOf(p);
  const open = paperView.open.has(p.id);
  const show = () => {
    paperView.open.add(p.id);
    notify();
  };
  return (
    <div className="pl-steps">
      <span className={`pl-stage s${stage}`}>{PAPER_STAGES[stage]}</span>
      {stage === STAGE.unread && (
        <OutLink
          className="pl-step"
          href={paperUrl(p)}
          title="논문을 열고 읽는 중으로 바꿔요"
          onClick={() => setTimeout(() => startReading(p))}
        >
          📖 읽기
        </OutLink>
      )}
      {stage === STAGE.reading && (
        <button
          type="button"
          className="pl-step"
          title="다 읽었으면 눌러 주세요. 분석 칸이 열려요"
          onClick={() => finishReading(p)}
        >
          ✓ 읽음 완료
        </button>
      )}
      {stage === STAGE.writing && !open && (
        <button type="button" className="pl-step" onClick={show}>
          ✏️ 분석 쓰기
        </button>
      )}
      {stage === STAGE.submitted && !open && (
        <button type="button" className="pl-step" onClick={show}>
          {analysisView.busy.has(p.id) ? "Scout가 검토 중…" : "검토 보기"}
        </button>
      )}
    </div>
  );
}

const BACK = {
  [STAGE.reading]: "읽는 중 취소",
  [STAGE.writing]: "읽는 중으로 돌아가기",
  [STAGE.settled]: "승인 취소",
};

function PaperDetail({ paper: p }) {
  const facts = [
    ["요약", p.summary],
    ["연구방법", p.method],
    ["주요 결과", p.findings],
  ].filter(([, text]) => text);
  return (
    <div className="pl-body">
      {facts.map(([name, text]) => (
        <Fragment key={name}>
          <h4>{name}</h4>
          <p>{text}</p>
        </Fragment>
      ))}
      {p.keywords?.length > 0 && (
        <div className="pl-kw">
          {p.keywords.map((k) => (
            <span key={k}>{k}</span>
          ))}
        </div>
      )}
      <LinkForm paper={p} />
      {((p.status || 0) >= 1 || p.study) && <PaperStudy paper={p} />}
      {((p.status || 0) >= 1 || p.review) && <PaperAnalysis paper={p} />}
      {analysisView.err[p.id] && <p className="pl-an-err">{analysisView.err[p.id]}</p>}
      <div className="pl-acts">
        <span className="muted">
          {p.by === "me" ? "직접 추가" : "Scout 정리"} · {formatDay(p.createdAt)}
        </span>
        {BACK[stageOf(p)] && (
          <Button className="tiny" onClick={() => stepBack(p)}>
            {BACK[stageOf(p)]}
          </Button>
        )}
        <DeletePaper id={p.id} />
      </div>
    </div>
  );
}

const DeletePaper = ({ id }) => (
  <ConfirmButton className="tiny" ask="한 번 더 누르면 삭제" onConfirm={() => deletePaper(id)}>
    삭제
  </ConfirmButton>
);

/** PDF나 논문 사이트 주소. 저장하면 제목을 눌러 바로 열 수 있다. */
function LinkForm({ paper }) {
  const submit = (e) => {
    e.preventDefault();
    const box = e.currentTarget.elements[0];
    const link = box.value.trim();
    const valid = !link || isSafeUrl(link);
    box.setCustomValidity(valid ? "" : "https:// 로 시작하는 주소를 넣어 주세요");
    if (valid) setPaperLink(paper, link);
    else box.reportValidity();
  };
  return (
    <form className="pl-link" onSubmit={submit}>
      <input
        type="url"
        placeholder="PDF 또는 논문 사이트 주소 (https://…)"
        defaultValue={paper.link || ""}
        aria-label="논문 링크"
      />
      <Button className="tiny" type="submit">
        링크 저장
      </Button>
    </form>
  );
}

function Memo({ memo: m }) {
  const remember = (e) => (e.currentTarget.open ? paperView.open.add(m.id) : paperView.open.delete(m.id));
  return (
    <details className="pl-memo" open={paperView.open.has(m.id)} onToggle={remember}>
      <summary>
        <b>{m.title}</b>
        <span className="muted"> · {formatDay(m.createdAt)}</span>
      </summary>
      <div className="pl-body sheet-lite">
        <Markdown text={m.content} />
        <DeletePaper id={m.id} />
      </div>
    </details>
  );
}
