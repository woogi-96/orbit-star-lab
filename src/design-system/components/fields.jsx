import { useLayoutEffect, useRef } from "react";

/** 내용에 맞춰 키가 자라는 입력칸 */
export function GrowingTextarea({ max, value, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const box = ref.current;
    box.style.height = "auto";
    box.style.height = value ? `${Math.min(box.scrollHeight, max)}px` : "";
  }, [value, max]);
  return <textarea ref={ref} value={value} {...rest} />;
}

/** 쓰는 즉시 다른 곳(퀴즈 답안 등)에 적어 두는 입력칸. 다시 그려도 쓰던 글이 그대로 남는다. */
export const DraftField = ({ as: Tag = "textarea", value, onDraft, ...rest }) => (
  <Tag defaultValue={value} onInput={(e) => onDraft(e.currentTarget.value)} {...rest} />
);

/** Ctrl(⌘)+Enter로 보낸다. 한글을 조합하는 중에는 보내지 않는다. */
export const submitOnModEnter = (e) => {
  if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing) return;
  e.preventDefault();
  e.currentTarget.form.requestSubmit();
};

export const READABLE_FILES =
  ".pdf,.docx,.txt,.md,.markdown,.csv,.tsv,.py,.sql,.r,.json,.ipynb,.html,.xml,.yaml,.yml,.tex,.log,text/plain";

/** 숨은 파일 고르기. 고른 뒤 비워서 같은 파일을 다시 고를 수 있게 한다. */
export const FileInput = ({ id, onFiles, ...rest }) => (
  <input
    type="file"
    id={id}
    hidden
    onChange={(e) => {
      onFiles([...e.target.files]);
      e.target.value = "";
    }}
    {...rest}
  />
);

/** 접어 두는 학습 자료 칸 */
export const MaterialBox = ({ id, countId, open, onToggle, text, children }) => (
  <details className="material" id={id} open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
    <summary>
      학습 자료 첨부 <b id={countId}>{text ? `· ${text.length.toLocaleString()}자` : ""}</b>
    </summary>
    <div className="mat-body">{children}</div>
  </details>
);

/** 붙인 파일이나 교안 한 개 */
export const Attachment = ({ className = "", name, size, title, onRemove, removeLabel }) => (
  <span className={`att ${className}`.trim()} title={title}>
    <span className="n">{name}</span>
    <span className="z">{size}</span>
    <button type="button" aria-label={removeLabel} onClick={onRemove}>
      ×
    </button>
  </span>
);
