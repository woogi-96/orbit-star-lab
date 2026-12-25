import { toPlain } from "../../../core/files.js";
import { saveJoin } from "../repository.js";

// 두 대회의 소식을 함께 알리면, 먼저 저장된 대회의 변경 소식이 오면서 다른 대회는 알림 표시가 없던 문서로 잠깐 되돌아간다.
// 그 사이에 같은 알림을 또 보내지 않도록, 이 페이지에서 알린 것을 저장소와 별도로 기억한다.
const told = new Map(); // 대회 id → 알린 것들

export const alertsOf = (id, j) => new Set([...(j.alerts || []), ...(told.get(id) || [])]);

export function saveAlerts(id, j, alerts) {
  j.alerts = [...alerts];
  told.set(id, j.alerts);
  saveJoin(id, toPlain(j));
}

/** 참여를 취소하면 잊는다. 다시 참여하면 처음부터 알린다. */
export const forgetAlerts = (id) => told.delete(id);
