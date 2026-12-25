import { notify, ui } from "../../../core/store.js";

// Command Deck, 일정, 서재 같은 큰 창은 사무실 위에 한 번에 하나만 열린다. 이름은 화면의 id와 같다.
export function openDialog(id) {
  ui.dialog = id;
  notify();
}

export function closeDialogs() {
  ui.dialog = null;
  requestFocus("office");
  notify();
}

export function openCommand() {
  openDialog("cmdPanel");
  if (!isTouch()) requestFocus("cmdText");
}

export function openDrawer(id) {
  ui.drawer = id;
  notify();
}

export function closeDrawers() {
  ui.drawer = null;
  ui.openCapsule = null;
  notify();
}

export function closeTalk() {
  ui.talkOpen = false;
  requestFocus("office");
  notify();
}

/** 화면을 다시 그린 뒤 이 id에 커서를 둔다. */
export function requestFocus(id) {
  ui.focus = id;
}

/** 손가락으로 쓰는 기기에서는 자판이 갑자기 올라오지 않게 커서를 옮기지 않는다. */
export const isTouch = () => matchMedia("(pointer: coarse)").matches;

/** Escape: 맨 위에 열린 것부터 하나씩 닫는다. */
export function closeTopmost() {
  if (ui.drawer) closeDrawers();
  else if (ui.talkOpen) {
    ui.talkOpen = false;
    notify();
  } else if (ui.capsulesOpen) {
    ui.capsulesOpen = false;
    notify();
  } else closeDialogs();
}

export function openTalk() {
  closeDialogs();
  ui.focus = null;
  ui.talkOpen = true;
  notify();
}
