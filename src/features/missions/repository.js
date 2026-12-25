import { deleteDoc, docRef, readDoc, writeDoc } from "../../platform/database.js";

export const saveMission = (id, doc) => writeDoc("missions", id, doc);
export const removeMission = (id) => deleteDoc("missions", id);
export const saveCrewRequest = (id, doc) => writeDoc("crewreqs", id, doc);
export const removeCrewRequest = (id) => deleteDoc("crewreqs", id);
export const readMission = (id) => readDoc(`missions/${id}`);

// 일하는 페이지는 1분마다 신호(beats)를 남긴다. 다른 기기에서 하고 있는 일인지 알아볼 때 쓴다.
export const readBeat = (id) => readDoc(`beats/${id}`);
export const sendBeat = (id, tab) => docRef(`beats/${id}`).set({ at: Date.now(), by: tab });
