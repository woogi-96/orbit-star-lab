import { isSafeUrl } from "../../../core/text.js";
import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { Empty, Pill } from "../../../design-system/components/Labels.jsx";
import { capsuleList, fileNameOf, openCapsule } from "../../capsules/service/capsules.js";
import { cancelClaude } from "../service/claude-code.js";
import { REQUEST_STATUS, krLine, kyoReqs, requestView } from "../service/requests.js";

const BAD = ["draft", "failed", "ccfail", "ccask"];
const OVER = ["done", "again", "cancelled"];

/**
 * 크요롱과 클로드에게 부탁한 작업 현황판.
 * 우기 지시(2026-12-27): 끝난 작업은 목록에서 빼고 진행 중인 것만 보인다(기록은 남는다). 보내지 못했거나 우기의 확인이 필요한 일은 놓치지 않게 맨 위에 둔다.
 */
export function RequestBoard({ open }) {
  const list = open ? openRequests() : [];
  return (
    <section className="ms-board" aria-label="진행 중인 작업">
      <div className="ms-bhead">
        <div>
          <b>진행 중인 작업 {open && list.length}</b>
          <div className="kr-meta">끝난 작업은 여기서 사라져요. 결과는 Nova 채팅과 StarCapsule에 있어요</div>
        </div>
      </div>
      <div className="ms-reqs" id="kyoReqs" tabIndex={0}>
        {list.map((x) => (
          <Request key={x.id} request={x} />
        ))}
        {open && !list.length && <Empty>지금 기다리는 작업이 없어요.</Empty>}
      </div>
    </section>
  );
}

function openRequests() {
  const all = kyoReqs().filter((x) => !OVER.includes(x.st));
  const bad = (x) => BAD.includes(x.st);
  return [...all.filter(bad), ...all.filter((x) => !bad(x))].slice(0, 60);
}

const shorten = (text, max) => (text.length > max ? text.slice(0, max) + "…" : text);

function Request({ request: x }) {
  const [pill, label] = REQUEST_STATUS[x.st] || ["", x.st];
  const results = capsuleList().filter((s) => (s.fromMuse || s.fromClaude) === x.id);
  const asked = String(x.task || "")
    .split(/\n+\[(?:확인할 결과물|반려된 결과물|함께 보낸 자료)/)[0]
    .trim();
  const hasLink = isSafeUrl(x.mail?.url);
  const remember = (e) => (e.currentTarget.open ? requestView.open.add(x.id) : requestView.open.delete(x.id));
  return (
    <details
      className={`kr${x.who === "claude" ? " cc" : ""}${pill === "error" ? " bad" : ""}`}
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
        <Detail title={`${x.by}의 답`}>{x.reply && shorten(x.reply, 1500)}</Detail>
        {x.st === "ccwait" && (
          <div className="kr-acts">
            <Button className="tiny" onClick={() => cancelClaude(x.id)}>
              부탁 취소
            </Button>
          </div>
        )}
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
