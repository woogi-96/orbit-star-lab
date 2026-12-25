import { useEffect, useState } from "react";

/**
 * 모든 버튼. kind로 모양을 고른다.
 * ghost 테두리 버튼 · tiny 작은 버튼 · send 보내기 · approve 승인 · reject 반려 · primary 확인 · pick/chip 고르기
 */
export function Button({ kind = "ghost", className = "", ...rest }) {
  const cls = [kind, className].filter(Boolean).join(" ");
  return <button type="button" className={cls || undefined} {...rest} />;
}

const FORGET_AFTER = 6000;

/** 되돌릴 수 없는 일에 쓰는 버튼. 한 번 누르면 확인을 묻고, 6초 안에 한 번 더 눌러야 실행한다. */
export function ConfirmButton({ children, ask, onConfirm, armedClass = "", className = "", ...rest }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const timer = setTimeout(() => setArmed(false), FORGET_AFTER);
    return () => clearTimeout(timer);
  }, [armed]);
  const press = () => {
    setArmed(!armed);
    if (armed) onConfirm();
  };
  return (
    <Button className={[className, armed && armedClass].filter(Boolean).join(" ")} onClick={press} {...rest}>
      {armed ? ask : children}
    </Button>
  );
}

/** 새 탭으로 여는 바깥 링크 */
export const OutLink = (props) => <a target="_blank" rel="noopener noreferrer" {...props} />;
