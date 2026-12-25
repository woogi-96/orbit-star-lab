import { store } from "../../core/store.js";
import { showSaveState } from "../../platform/database.js";

// 우기의 설정과 공지 게시판, 결재 기록이 담긴 문서 하나(users/<id>/profile)
const profileRef = () => store.db.doc(`${store.root}/profile`);

export async function readProfile() {
  const d = await profileRef().get();
  return d.exists ? d.data() || {} : null;
}

export function saveProfile() {
  if (store.db && store.root)
    return profileRef()
      .set(store.profile)
      .catch(() => showSaveState("저장 실패: 다음 변경 때 다시 저장합니다"));
}
