import { useSyncExternalStore } from "react";
import { currentVersion, subscribe } from "./store.js";

/** 상태(store·ui)가 바뀔 때마다 이 컴포넌트와 그 아래를 다시 그린다. 앱 맨 위에서 한 번만 쓴다. */
export const useStore = () => useSyncExternalStore(subscribe, currentVersion);
