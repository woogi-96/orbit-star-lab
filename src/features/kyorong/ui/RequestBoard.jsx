import { useRef } from "react";
import { notify } from "../../../core/store.js";
import { isSafeUrl } from "../../../core/text.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { Empty, Pill } from "../../../design-system/components/Labels.jsx";
import { capsuleList, fileNameOf, openCapsule } from "../../capsules/service/capsules.js";
import { REQUEST_STATUS, krLine, kyoReqs, requestView } from "../service/requests.js";

const NOTHING = {
  go: "지금 기다리는 작업이 없어요.",
  done: "아직 끝난 작업이 없어요.",
  all: "아직 크요롱에게 부탁한 작업이 없어요.",
};

/** 크요롱에게 부탁한 작업 현황판 */
export function RequestBoard({ open }) {
  const listRef = useRef(null);
  return (
    <section className="ms-board" aria-label="크요롱에게 부탁한 작업">
      <div className="ms-bhead">
        <div>
          <b>크요롱에게 부탁한 작업</b>
          <div className="kr-meta">진행 중·완료는 Nova가 답장을 읽고 표시해요</div>
        </div>
        <div className="ms-tabs" id="kyoTabs">
          {open && <Tabs onChange={() => (listRef.current.scrollTop = 0)} />}
        </div>
      </div>
      <div className="ms-reqs" id="kyoReqs" tabIndex={0} ref={listRef}>
        {open && <RequestList />}
      </div>
    </section>
  );
}

function sortedRequests() {
  const all = kyoReqs();
  const bad = all.filter((x) => x.st === "draft" || x.st === "failed");
  const done = all.filter((x) => x.st === "done");
  const go = all.filter((x) => x.st !== "done" && x.st !== "again" && !bad.includes(x));
  return { all, go, done, bad };
}

function Tabs({ onChange }) {
  const { all, go, done, bad } = sortedRequests();
  if (requestView.tab === "bad" && !bad.length) requestView.tab = "all";
  const tabs = [
    ["all", "전체", all],
    ["go", "진행 중", go],
    ["done", "완료", done],
    ...(bad.length ? [["bad", "확인 필요", bad]] : []),
  ];
  return tabs.map(([key, name, list]) => (
    <button
      key={key}
      type="button"
      aria-pressed={requestView.tab === key}
      onClick={() => {
        requestView.tab = key;
        onChange();
        notify();
      }}
    >
      {name} {list.length}
    </button>
  ));
}

function RequestList() {
  const list = sortedRequests()[requestView.tab].slice(0, 60);
  if (!list.length) return <Empty>{NOTHING[requestView.tab] || NOTHING.all}</Empty>;
  return list.map((x) => <Request key={x.id} request={x} />);
}

const shorten = (text, max) => (text.length > max ? text.slice(0, max) + "…" : text);

function Request({ request: x }) {
  const [pill, label] = REQUEST_STATUS[x.st] || ["", x.st];
  const results = capsuleList().filter((s) => s.fromMuse === x.id);
  const asked = String(x.task || "")
    .split(/\n+\[(?:확인할 결과물|반려된 결과물|함께 보낸 자료)/)[0]
    .trim();
  const hasLink = isSafeUrl(x.mail?.url);
  const remember = (e) => (e.currentTarget.open ? requestView.open.add(x.id) : requestView.open.delete(x.id));
  return (
    <details
      className={`kr${x.st === "done" ? " done" : pill === "error" ? " bad" : ""}`}
      open={requestView.open.has(x.id)}
      onToggle={remember}
    >
      <summary>
        <div className="kr-top">
          <b>
            {x.urgent ? "📞 " : ""}
            {x.name}
          </b>
          <Pill state={pill}>{label}</Pill>
        </div>
        <div className="kr-meta">{krLine(x)}</div>
        {x.nova?.note && <div className="kr-nova">Nova: {x.nova.note}</div>}
      </summary>
      <div className="kr-more">
        <Detail title="부탁한 내용">{shorten(asked, 700)}</Detail>
        <Detail title="받고 싶은 형식">{x.format}</Detail>
        <Detail title="함께 보낸 파일">{x.files}</Detail>
        {x.mail && <Detail title="크요롱의 답장">{shorten(String(x.mail.body || "").trim(), 500)}</Detail>}
        {(results.length > 0 || hasLink) && (
          <div className="kr-acts">
            {results.map((c) => (
              <Button key={c.id} className="tiny" onClick={() => openCapsule(c.id)}>
                📦 {fileNameOf(c)} 열기
              </Button>
            ))}
            {hasLink && (
              <OutLink className="ghost tiny" href={x.mail.url}>
                답장 메일 열기 ↗
              </OutLink>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

const Detail = ({ title, children }) =>
  children ? (
    <p>
      <b>
        {title}
        {"  "}
      </b>
      {children}
    </p>
  ) : null;
