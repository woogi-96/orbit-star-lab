import { useState } from "react";
import { CREW, REVIEW } from "../../../core/crew.js";
import { DOCS, DOC_LABEL, isMarkdownExt } from "../../../core/files.js";
import { requestFocus } from "../../../core/navigation.js";
import { notify, store, ui } from "../../../core/store.js";
import { formatDay } from "../../../core/time.js";
import { Button, ConfirmButton, OutLink } from "../../../design-system/components/Button.jsx";
import { Drawer } from "../../../design-system/components/Drawer.jsx";
import { Markdown } from "../../../design-system/components/Html.jsx";
import { Stamp } from "../../../design-system/components/Labels.jsx";
import { copyText } from "../../../platform/clipboard.js";
import { runtime } from "../../../platform/runtime.js";
import {
  approveCapsule,
  capsuleFormats,
  deleteCapsule,
  downloadCapsule,
  downloadHint,
  formatLabel,
  isStoredFile,
  redoCapsule,
  rejectCapsule,
  reviewLabel,
  saveFigure,
} from "../service/approval.js";
import { codeBody, fileDataOf, fileNameOf, reviewOf } from "../service/capsules.js";
import "./capsules.css";

/** 캡슐 하나를 열어 읽고 결재하는 서랍 */
export function CapsuleDrawer() {
  const capsule = store.scrolls.get(ui.openCapsule);
  return (
    <Drawer id="scrollDrawer" label="캡슐 결재" className="wide" head={capsule && <Heading capsule={capsule} />}>
      {capsule && <CapsuleSheet key={capsule.id} capsule={capsule} />}
    </Drawer>
  );
}

function Heading({ capsule: s }) {
  const review = reviewOf(s);
  const facts = [
    CREW[s.agent]?.name || "",
    formatDay(s.createdAt),
    s.reviewedAt && `${REVIEW[review]} ${formatDay(s.reviewedAt)}`,
    s.novaReview
      ? `Nova 검토: ${s.novaReview.ok ? "통과" : "메모"} (${s.novaReview.reason})`
      : review === "draft" && "Nova가 검토하는 중이에요",
  ];
  return (
    <>
      <div className="eyebrow" id="sdKind">
        {s.isFile ? "파일 · " : ""}
        {s.kind || "캡슐"}
        {s.parts?.length > 1 ? ` · ${s.parts.length}개 결과물 통합` : ""}
        {s.version > 1 ? ` · v${s.version}` : ""}
      </div>
      <h3 id="sdTitle">{s.title}</h3>
      <div className="muted" id="sdBy">
        {facts.filter((x) => x || x === "").join(" · ")}
      </div>
    </>
  );
}

function CapsuleSheet({ capsule: s }) {
  const [rejecting, setRejecting] = useState(false);
  const [problem, setProblem] = useState("");
  const review = reviewOf(s);
  return (
    <>
      <div className="drawer-actions">
        <Stamp review={review} id="sdStamp">
          {reviewLabel(s)}
        </Stamp>
        <Button
          kind="approve"
          id="sdApprove"
          hidden={review === "approved" || review === "draft"}
          onClick={() => approveCapsule(s)}
        >
          승인
        </Button>
        <Button
          kind="reject"
          id="sdReject"
          hidden={review === "rejected" || review === "draft"}
          onClick={() => {
            setRejecting(true);
            requestFocus("rvText");
            notify();
          }}
        >
          반려
        </Button>
        <CopyBody text={s.content} />
        <Download capsule={s} onProblem={setProblem} />
        <ConfirmButton id="sdDel" ask="한 번 더 누르면 삭제됩니다" onConfirm={() => deleteCapsule(s)}>
          삭제
        </ConfirmButton>
      </div>
      <div className="feedback-note" id="sdFeedback" hidden={!problem}>
        {problem}
      </div>
      {rejecting && <RejectBox capsule={s} onProblem={setProblem} onClose={() => setRejecting(false)} />}
      <CapsuleBody capsule={s} />
    </>
  );
}

function CopyBody({ text }) {
  const [label, setLabel] = useState("본문 복사");
  const copy = async () => setLabel((await copyText(text)) ? "복사됨" : "복사 안 됨: 본문을 직접 선택해 주세요");
  return (
    <Button id="sdCopy" onClick={copy}>
      {label}
    </Button>
  );
}

function Download({ capsule: s, onProblem }) {
  const formats = capsuleFormats(s);
  const [format, setFormat] = useState(formats[0]);
  const [step, setStep] = useState("");
  const ready = !!runtime.downloads && reviewOf(s) === "approved";
  const save = async () => {
    onProblem("");
    setStep("파일 만드는 중…");
    onProblem(await downloadCapsule(s, format, setStep));
    setStep("");
  };
  return (
    <>
      <select
        id="sdFmt"
        aria-label="받을 파일 형식"
        hidden={!ready || formats.length < 2}
        value={format}
        onChange={(e) => setFormat(e.target.value)}
      >
        {formats.map((f) => (
          <option key={f} value={f}>
            {formatLabel(f)}
          </option>
        ))}
      </select>
      <Button kind="approve" id="sdSave" hidden={!ready || !!s.mailUrl} disabled={!!step} onClick={save}>
        {step || (formats.length < 2 ? `다운로드 · ${fileNameOf(s)}` : "다운로드")}
      </Button>
      <span id="sdHint" hidden={reviewOf(s) === "approved"}>
        {downloadHint(s)}
      </span>
    </>
  );
}

function RejectBox({ capsule, onProblem, onClose }) {
  const [reason, setReason] = useState("");
  const [placeholder, setPlaceholder] = useState("예: 정답 해설이 너무 짧아요. 오답 선택지가 왜 틀렸는지도 적어 주세요.");
  const redo = () => {
    if (reason.trim()) {
      onProblem(redoCapsule(capsule, reason.trim()));
      return;
    }
    setPlaceholder("다시 시키려면 무엇을 고칠지 적어 주세요.");
    requestFocus("rvText");
    notify();
  };
  return (
    <div className="review" id="reviewBox">
      <label className="field" htmlFor="rvText">
        반려 사유 (Crew에게 그대로 전달됩니다 · 반려한 캡슐은 기록에 남기지 않고 지워져요)
        <textarea id="rvText" placeholder={placeholder} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="drawer-actions">
        <Button kind="reject" id="rvRedo" onClick={redo}>
          반려하고 다시 시키기
        </Button>
        <Button id="rvOnly" onClick={() => rejectCapsule(capsule, reason)}>
          반려하고 지우기
        </Button>
        <Button id="rvCancel" onClick={onClose}>
          취소
        </Button>
      </div>
    </div>
  );
}

/** 본문. 파일이면 위에 파일 카드를 붙이고, 그림에는 저장 버튼이 있다. */
function CapsuleBody({ capsule: s }) {
  const saveOnClick = async (e) => {
    const button = e.target.closest(".figsave");
    if (!button) return;
    const label = button.textContent;
    if (!runtime.downloads) {
      button.textContent = "Claude 안에서 저장할 수 있어요";
      return;
    }
    button.textContent = "저장 중…";
    button.textContent = await saveFigure(button.closest("figure"), s.title).then(
      () => "저장했어요",
      () => "저장 못 했어요",
    );
    setTimeout(() => {
      button.textContent = label;
    }, 2500);
  };
  return (
    <div className="sheet" id="sdBody" onClick={saveOnClick}>
      {s.isFile && <FileCard capsule={s} />}
      {s.note && <div className="capnote">{s.note}</div>}
      <Content capsule={s} />
    </div>
  );
}

const sizeText = (bytes) => (bytes < 1024 ? bytes + " B" : (bytes / 1024).toFixed(1) + " KB");

function FileCard({ capsule: s }) {
  const ext = s.ext || "md";
  const size = () => {
    if (s.mailUrl) return "메일에서 받기";
    if (!isStoredFile(s) && DOCS.includes(ext)) return `${DOC_LABEL[ext]} · 다운로드할 때 만들어요`;
    const bytes = sizeText(new Blob([fileDataOf(s)]).size);
    return ext === "ipynb" ? `${bytes} · .zip으로 받아져요(압축을 풀면 .ipynb)` : bytes;
  };
  return (
    <div className="filecard">
      <span className="fx">{ext}</span>
      <b>{fileNameOf(s)}</b>
      <span className="sz">{size()}</span>
    </div>
  );
}

function Content({ capsule: s }) {
  const ext = s.ext || "md";
  if (s.notebook) return <Markdown text={s.content} />;
  if ((isStoredFile(s) && !s.raw) || s.mailUrl)
    return (
      <>
        <p className="muted">{s.content || ""}</p>
        {s.mailUrl && (
          <p>
            <OutLink href={s.mailUrl}>Gmail에서 원본 메일 열기 ↗</OutLink>
          </p>
        )}
      </>
    );
  if (s.raw && ext === "ipynb") return <Code text={String(s.content).slice(0, 4000)} />;
  return isMarkdownExt(ext) ? <Markdown text={s.content} /> : <Code text={codeBody(s)} />;
}

const Code = ({ text }) => (
  <pre className="filecode">
    <code>{text}</code>
  </pre>
);
