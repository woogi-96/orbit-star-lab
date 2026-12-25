import { readDoc, readDocs } from "../../platform/database.js";

export const readCenter = () => readDoc("private/center");
export const readReferences = () => readDocs("refs", 100);
export const readLibrary = () => readDocs("library", 300);
