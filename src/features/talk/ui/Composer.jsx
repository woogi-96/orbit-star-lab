import { useState } from "react";
import { CREW } from "../../../core/crew.js";
import { requestFocus } from "../../../core/navigation.js";
import { ui } from "../../../core/store.js";
import { Button } from "../../../design-system/components/Button.jsx";
import {
  Attachment,
  FileInput,
  GrowingTextarea,
  MaterialBox,
  READABLE_FILES,
} from "../../../design-system/components/fields.jsx";
import { IMAGES } from "../../../design-system/images.js";
import { dropFile, liveIn, sendFromTalk, openKyoMenu, pickKyorong, stopTalkMission } from "../service/composer.js";
import { addFiles } from "../service/talk.js";

/** 부탁할 수 있는 두 크요롱 */
const KYORONGS = {
  muse: { name: "크요롱", color: "초록", img: IMAGES.kyorong },
  claude: { name: "클로드", color: "주황", img: IMAGES.kyorongClaude },
};

/** 채팅 입력칸과 첨부 */
export function Composer({ text, setText }) {
  const [material, setMaterial] = useState("");
  const [materialOpen, setMaterialOpen] = useState(false);
  const isNova = ui.agent === "manager";
  const kyorong = isNova ? KYORONGS[ui.kyoMode] : null;
  const live = liveIn(ui.agent);

  const submit = (e) => {
    e.preventDefault();
    if (live) {
      stopTalkMission(ui.agent);
      return;
    }
    if (!sendFromTalk({ text, material })) return;
    setText("");
    setMaterial("");
    setMaterialOpen(false);
  };
  const sendOnEnter = (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.currentTarget.form.requestSubmit();
  };
  return (
    <form className={`composer${kyorong ? ` kyo-mode ${ui.kyoMode}` : ""}`} id="composer" onSubmit={submit}>
      <Attachments />
      <div className="compose-row">
        <label className="attach" htmlFor="chatFile" title="파일 첨부 (PDF, Word, 텍스트·코드 파일)" aria-label="파일 첨부">
          <ClipIcon />
        </label>
        {isNova && <KyorongPicker />}
        <FileInput
          id="chatFile"
          multiple
          accept={READABLE_FILES}
          onFiles={(files) => {
            requestFocus("msg");
            addFiles(files);
          }}
        />
        <GrowingTextarea
          id="msg"
          max={160}
          rows={1}
          placeholder={
            kyorong ? `${kyorong.name}에게 부탁할 작업` : `${CREW[ui.agent].name}에게 임무를 적어 보내세요 (Shift+Enter 줄바꿈)`
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={sendOnEnter}
        />
        <Button kind="send" className={live ? "stop" : ""} id="sendBtn" type="submit">
          {live ? "멈추기" : "보내기"}
        </Button>
      </div>
      <MaterialBox id="matBox" countId="matCount" open={materialOpen} onToggle={setMaterialOpen} text={material}>
        <textarea
          id="material"
          placeholder="강의 요약, 교안 텍스트, 기출 문제, 논문 초록, 내가 짠 코드나 SQL 등을 붙여 넣으면 이 메시지와 함께 보냅니다."
          value={material}
          onChange={(e) => setMaterial(e.target.value)}
        />
        <div className="mat-tools">
          <label className="ghost" htmlFor="matFile">
            파일 불러오기 (PDF·Word·텍스트)
          </label>
          <FileInput id="matFile" accept={READABLE_FILES} onFiles={addFiles} />
          <span>파일은 입력창 왼쪽 클립 버튼으로 첨부하거나 채팅창에 끌어다 놓아도 돼요.</span>
        </div>
      </MaterialBox>
      <div className="notice" id="notice">
        {ui.notice}
      </div>
    </form>
  );
}

/** 우기 지시(2026-12-27): 회색 크요롱을 누르면 초록(크요롱)과 주황(클로드)을 골라 부탁한다. */
function KyorongPicker() {
  const picked = KYORONGS[ui.kyoMode];
  return (
    <span
      className="kyo-pick"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && openKyoMenu(false)}
      onKeyDown={(e) => e.key === "Escape" && ui.kyoMenu && (e.stopPropagation(), openKyoMenu(false))}
    >
      <button
        type="button"
        className={`attach kyo-btn${picked ? ` on ${ui.kyoMode}` : ""}`}
        id="kyoBtn"
        aria-expanded={ui.kyoMenu}
        aria-label={picked ? `${picked.name}에게 요청하는 중. 바꾸거나 취소하기` : "작업을 요청할 크요롱 고르기"}
        title={
          picked ? `${picked.name}에게 요청해요. 누르면 바꾸거나 취소할 수 있어요` : "초록은 크요롱, 주황은 클로드에게 요청해요"
        }
        onClick={() => openKyoMenu(!ui.kyoMenu)}
      >
        <img id="kyoBtnImg" alt="" src={(picked || KYORONGS.muse).img} />
      </button>
      {ui.kyoMenu && (
        <span className="kyo-menu" id="kyoMenu" role="group" aria-label="누구에게 요청할까요?">
          {Object.entries(KYORONGS).map(([who, k]) => (
            <button
              key={who}
              type="button"
              className={who}
              aria-pressed={ui.kyoMode === who}
              aria-label={`${k.color} ${k.name}에게 요청하기`}
              onClick={() => pickKyorong(who)}
            >
              <img alt="" src={k.img} />
              {k.name}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

const Attachments = () => (
  <div className="att-list" id="attList">
    {ui.files.length > 2 && <span className="att-n">첨부 {ui.files.length}개</span>}
    {ui.files.map((f) => (
      <Attachment
        key={f.id}
        className={f.busy ? "busy" : f.err ? "bad" : ""}
        title={f.err || f.name}
        name={f.name}
        size={f.busy ? "읽는 중…" : f.err || (f.picture ? "그림 파일 · 원본으로 보내요" : `${f.text.length.toLocaleString()}자`)}
        removeLabel={`${f.name} 첨부 취소`}
        onRemove={() => dropFile(f)}
      />
    ))}
  </div>
);

const ClipIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.4 11.1l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8" />
  </svg>
);
