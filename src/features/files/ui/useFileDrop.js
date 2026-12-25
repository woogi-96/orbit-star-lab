import { useEffect, useRef } from "react";
import { ui } from "../../../core/store.js";

const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");

/** 창 어디에 떨어뜨려도 파일을 받는다. Command Deck이 열려 있으면 거기로, 아니면 채팅으로 간다. */
export function useFileDrop(target, onFiles) {
  const latest = useRef(onFiles);
  latest.current = onFiles;
  useEffect(() => {
    const mine = () => (target === "cmdPanel") === (ui.dialog === "cmdPanel");
    const over = (e) => hasFiles(e) && e.preventDefault();
    const drop = (e) => {
      if (!hasFiles(e) || !mine()) return;
      e.preventDefault();
      if (e.dataTransfer.files.length) latest.current([...e.dataTransfer.files]);
    };
    document.addEventListener("dragover", over);
    document.addEventListener("drop", drop);
    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("drop", drop);
    };
  }, [target]);
}
