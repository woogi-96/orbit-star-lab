import { notify, store } from "../core/store.js";

// Crew가 일하는 동안 맥북 화면이 잠들지 않게 한다. 덮개를 닫거나 잠자기를 누르면 막을 수 없고, 페이지가 가려지면 브라우저가 푼다.
// 설치한 맥 앱(app)에서는 Claude가 이 기능을 막아 두어서 부탁하지 않는다. 그때는 맥이 화면을 켜 둔다.
export const wake = { lock: null, on: true, busy: false, denied: false, app: false };

export function restoreWake() {
  try {
    wake.on = localStorage.getItem("orbit:wake") !== "off";
  } catch {} // 저장 공간을 못 쓰는 브라우저: 기본값(켜짐)
}

export async function syncWake() {
  if (wake.busy) return;
  const need =
    wake.on &&
    !wake.app &&
    !wake.denied &&
    store.live.size > 0 &&
    document.visibilityState === "visible" &&
    "wakeLock" in navigator;
  wake.busy = true;
  try {
    if (need && !wake.lock) {
      wake.lock = await navigator.wakeLock.request("screen");
      wake.lock.addEventListener("release", () => {
        wake.lock = null;
        notify();
      });
    } else if (!need && wake.lock) {
      const old = wake.lock;
      wake.lock = null;
      await old.release();
    }
  } catch (e) {
    wake.lock = null;
    if (e?.name === "NotAllowedError") wake.denied = true;
  }
  wake.busy = false;
  notify();
}

export function toggleWake() {
  // 거절당한 뒤 다시 누르면 한 번 더 해 본다.
  if (wake.on && wake.denied) wake.denied = false;
  else {
    wake.on = !wake.on;
    try {
      localStorage.setItem("orbit:wake", wake.on ? "on" : "off");
    } catch {}
  }
  syncWake();
}
