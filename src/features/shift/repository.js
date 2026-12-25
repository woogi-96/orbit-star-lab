import { docRef, readDoc } from "../../platform/database.js";

export const readShift = () =>
  readDoc("shift/state").then((d) => {
    if (d) delete d.id;
    return d;
  });
export const saveShift = (doc) => docRef("shift/state").set(doc);
