import { useLayoutEffect, useRef } from "react";

/**
 * 채팅처럼 아래로 자라는 목록의 스크롤.
 * 맨 아래 근처를 보고 있거나, 다른 대화로 바뀌었거나(resetKey), wantsBottom이 true면 맨 아래로 내린다.
 */
export function useStickToBottom(near, resetKey, wantsBottom = () => false) {
  const ref = useRef(null);
  const following = useRef(true);
  const shown = useRef(null);
  useLayoutEffect(() => {
    const box = ref.current;
    const force = wantsBottom();
    if (force || following.current || shown.current !== resetKey) {
      box.scrollTop = box.scrollHeight;
      following.current = true;
    }
    shown.current = resetKey;
  });
  const onScroll = (e) => {
    const box = e.currentTarget;
    following.current = box.scrollHeight - box.scrollTop - box.clientHeight < near;
  };
  return { ref, onScroll };
}
