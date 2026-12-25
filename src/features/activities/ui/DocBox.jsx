import { useRef, useState } from "react";
import { requestFocus } from "../../../core/navigation.js";
import { notify, store } from "../../../core/store.js";
import { Button, ConfirmButton } from "../../../design-system/components/Button.jsx";
import { Dialog, isDialogOpen } from "../../../design-system/components/Dialog.jsx";
import { copyText } from "../../../platform/clipboard.js";
import { runtime } from "../../../platform/runtime.js";
import {
  actList,
  addActivity,
  downloadActivityDoc,
  dropActivity,
  dropActivityDoc,
  makeActDoc,
  updateActivity,
  wonTag,
  ymText,
} from "../service/activities.js";
import "./activities.css";

/** DOC BOX: Finder가 정리한 이력서 대외활동 문서와 대회 목록 */
export function DocBox() {
  const open = isDialogOpen("docsPanel");
  return (
    <Dialog
      id="docsPanel"
      label="Finder 서류함"
      title="DOC "
      accent="BOX"
      sub="Finder 서류함 · 우기가 참여한 대회를 이력서 대외활동 형식으로 정리해 저장해요"
      actions={
        <Button id="dbMake" title="Finder에게 지금 대외활동을 정리해 달라고 요청" onClick={() => makeActDoc(true)}>
          요청
        </Button>
      }
    >
      <div className="db-body">
        <section>
          <h3>저장된 대외활동 문서</h3>
          <p className="db-note">
            참여한 대회가 늘거나 제출·결과가 바뀌면 Finder가 대외활동을 다시 정리해 새 문서로 저장해요. 문서를 열어 복사하거나
            Word로 내려받아 이력서의 대외활동(공모전) 칸에 넣으면 돼요.
          </p>
          <div className="db-docs" id="dbDocs">
            {open && <SavedDocs />}
          </div>
        </section>
        <section>
          <h3>대외활동 목록</h3>
          <p className="db-note">
            일정에서 '참여하기'를 누른 대회와 이력서에 원래 있던 공모전이에요. 문서에는 참가(제출)를 마친 대회만 들어가고,
            출품작과 한 줄 설명을 적어 두면 함께 들어가요. GitHub 저장소가 있으면 Finder가 README를 보고 한 줄 설명을 간략하게 써
            줘요.
          </p>
          <div className="db-acts" id="dbActs">
            {open && <Activities />}
          </div>
          <AddActivity />
        </section>
      </div>
    </Dialog>
  );
}

function SavedDocs() {
  const docs = [...store.docs.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!docs.length) return <p className="db-note">아직 저장된 문서가 없어요. '요청'을 누르면 Finder가 바로 만들어요.</p>;
  return docs.map((d, i) => <SavedDoc key={d.id} doc={d} newest={i === 0} />);
}

function SavedDoc({ doc: d, newest }) {
  const [copied, setCopied] = useState("");
  const copy = async () => {
    setCopied((await copyText(d.text || "")) ? "복사했어요 ✓" : "복사 안 됨");
    setTimeout(() => setCopied(""), 1800);
  };
  return (
    <details className="db-doc" open={newest}>
      <summary>
        <span>📄 {d.title}</span>
        <small>
          {(d.items || []).length}건 · {String(d.at).slice(0, 16).replace("T", " ")}
          {newest ? " · 최신" : ""}
        </small>
      </summary>
      <Paper doc={d} />
      <div className="db-acts2">
        <Button className="tiny" onClick={copy}>
          {copied || "텍스트 복사"}
        </Button>
        <Button
          className="tiny"
          disabled={!runtime.downloads}
          title={runtime.downloads ? "" : "이 화면에서는 내려받기를 쓸 수 없어요"}
          onClick={() => downloadActivityDoc(d)}
        >
          Word로 내려받기
        </Button>
        <ConfirmButton className="tiny" ask="한 번 더 누르면 삭제" onConfirm={() => dropActivityDoc(d.id)}>
          삭제
        </ConfirmButton>
      </div>
    </details>
  );
}

/** 문서 미리보기 */
const Paper = ({ doc }) => (
  <div className="db-paper">
    <h4>대외활동 (공모전 · 대회)</h4>
    {(doc.items || []).map((x, i) => (
      <div key={i} className="dp-item">
        <span className="dp-when">{ymText(x.when) || "-"}</span>
        <span>
          {x.name}
          {x.host ? ` · ${x.host}` : ""}
          {wonTag(x)}
        </span>
        {(x.work || x.desc) && (
          <span className="dp-sub">{[x.work && `출품작: ${x.work}`, x.desc].filter(Boolean).join(" — ")}</span>
        )}
      </div>
    ))}
    {doc.changes?.length > 0 && <div className="dp-chg">이번에 바뀐 것: {doc.changes.join(" · ")}</div>}
  </div>
);

function Activities() {
  const list = actList();
  if (!list.length) return <p className="db-note">아직 참여한 대회가 없어요.</p>;
  return list.map((x) => <Activity key={x.key} item={x} />);
}

const readmeNote = (x) => {
  if (x.descBy === "finder" && x.desc) return "🔗 한 줄 설명은 Finder가 GitHub README를 보고 썼어요";
  if (x.repo && !x.desc) return "🔗 Finder가 다음 근무 때 README를 보고 한 줄 설명을 채워요";
  return "";
};

function Activity({ item: x }) {
  const fields = useRef(null);
  const save = () => {
    const [work, desc, repo] = [...fields.current.querySelectorAll("input")];
    const valid = updateActivity(x, { work: work.value.trim(), desc: desc.value.trim(), repo: repo.value.trim() });
    repo.setCustomValidity(valid ? "" : "https://github.com/아이디/저장소 형식으로 적어 주세요");
    if (!valid) repo.reportValidity();
  };
  const note = readmeNote(x);
  return (
    <div className={`db-act${x.inDoc ? "" : " left-out"}`}>
      <div className="db-row1">
        <span className="db-when">{ymText(x.when) || "-"}</span>
        <b>{x.name}</b>
        <span className="db-st">{x.inDoc ? (x.won ? "수상" : "참가 완료") : "문서 제외 · 아직 참가 전"}</span>
        <span className="db-src">{x.src}</span>
      </div>
      <div className="db-fields" ref={fields} onBlur={save}>
        <input
          type="text"
          maxLength={60}
          placeholder="출품작 이름"
          key={"w" + x.work}
          defaultValue={x.work}
          aria-label={`${x.name} 출품작`}
        />
        <input
          type="text"
          maxLength={120}
          placeholder="한 줄 설명 (무엇을 만들었는지)"
          key={"d" + x.desc}
          defaultValue={x.desc}
          aria-label={`${x.name} 한 줄 설명`}
        />
        <input
          type="text"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={160}
          className="db-repo"
          placeholder="GitHub 저장소 주소 (넣어 두면 Finder가 README를 보고 한 줄 설명을 써요)"
          key={"r" + x.repo}
          defaultValue={x.repo}
          aria-label={`${x.name} GitHub 저장소`}
        />
      </div>
      {note && <p className="db-by">{note}</p>}
      {x.key.startsWith("a:") && (
        <ConfirmButton className="tiny" ask="한 번 더 누르면 빼기" onConfirm={() => dropActivity(x.key.slice(2))}>
          목록에서 빼기
        </ConfirmButton>
      )}
    </div>
  );
}

const BLANK = { name: "", host: "", when: "", status: "참가" };

function AddActivity() {
  const [form, setForm] = useState(BLANK);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const submit = (e) => {
    e.preventDefault();
    const activity = { ...form, name: form.name.trim(), host: form.host.trim(), when: form.when.trim() };
    if (!activity.name) {
      requestFocus("dbAddName");
      notify();
      return;
    }
    addActivity(activity);
    setForm({ ...BLANK, status: form.status });
  };
  return (
    <form className="db-add" id="dbAdd" onSubmit={submit}>
      <input
        type="text"
        id="dbAddName"
        maxLength={80}
        placeholder="대회 이름 (직접 추가)"
        aria-label="대회 이름"
        {...field("name")}
      />
      <input type="text" id="dbAddHost" maxLength={40} placeholder="주최" aria-label="주최" {...field("host")} />
      <input type="text" id="dbAddWhen" maxLength={7} placeholder="2026-12" aria-label="참여 시기 (연-월)" {...field("when")} />
      <select id="dbAddSt" aria-label="상태" {...field("status")}>
        {["참가", "출품", "수상", "출품 예정"].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <Button type="submit">추가</Button>
    </form>
  );
}
