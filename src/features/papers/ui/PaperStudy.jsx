import { Button, OutLink } from "../../../design-system/components/Button.jsx";
import { FileInput } from "../../../design-system/components/fields.jsx";
import { runtime } from "../../../platform/runtime.js";
import { ANALYSIS_FIELDS } from "../service/analysis.js";
import { STUDY_LEVEL, addOriginal, isStudying, studyPaper, studyView } from "../service/study.js";

/** Scout가 이 논문을 읽고 쌓은 자료. 우기의 분석을 검토할 때 이것과 대조한다. */
export function PaperStudy({ paper: p }) {
  const study = p.study;
  const busy = isStudying(p.id);
  const facts = ANALYSIS_FIELDS.filter(([key]) => study?.facts?.[key]);
  const pickId = `pl-original-${p.id}`;
  const state = busy ? "읽는 중…" : study ? STUDY_LEVEL[study.level] : "아직 읽지 않음";
  return (
    <div className={`pl-study${study?.level === "full" ? " full" : ""}`}>
      <div className="pl-study-head">
        <b>📚 Scout가 쌓은 원문 자료</b>
        <span className="pl-study-level">{state}</span>
      </div>
      {study?.from && <p className="muted">읽은 파일: {study.from}</p>}
      {study && study.level !== "full" && (
        <p className="muted">
          {study.asked ? "크요롱에게 원문을 부탁했어요. " : ""}가지고 있는 PDF를 넣으면 Scout가 바로 원문을 읽어요.
        </p>
      )}
      {facts.length > 0 && (
        <details>
          <summary>정리한 내용 보기 ({facts.length}칸)</summary>
          <dl>
            {facts.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {study.facts[key].text} <small>{study.facts[key].from}</small>
                </dd>
              </div>
            ))}
            {study.numbers?.length > 0 && (
              <div>
                <dt>숫자</dt>
                <dd>{study.numbers.map((n) => `${n.what} ${n.value}${n.from ? ` (${n.from})` : ""}`).join(" · ")}</dd>
              </div>
            )}
          </dl>
        </details>
      )}
      {study?.sources?.length > 0 && (
        <p className="muted">
          확인한 곳:{" "}
          {study.sources.map((s) => (
            <OutLink key={s.url} href={s.url}>
              {s.title} ↗
            </OutLink>
          ))}
        </p>
      )}
      {studyView.err[p.id] && <p className="pl-an-err">{studyView.err[p.id]}</p>}
      {study?.level !== "full" && (
        <div className="pl-an-acts">
          <Button className="tiny" disabled={busy || !runtime.sample} onClick={() => document.getElementById(pickId).click()}>
            원문 파일 넣기
          </Button>
          <FileInput id={pickId} accept=".pdf,.docx,.txt,.md" onFiles={([file]) => file && addOriginal(p.id, file)} />
          {!study?.asked && (
            <Button className="tiny" disabled={busy || !runtime.sample} onClick={() => studyPaper(p.id)}>
              Scout에게 찾아 읽게 하기
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
