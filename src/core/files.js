export const toPlain = (m) => JSON.parse(JSON.stringify(m));

// Crew drafts stay in memory; each order files exactly one capsule.
export const FILE_EXTS = ["md", "sql", "py", "csv", "txt", "ipynb", "xlsx", "json"];

// Did 우기 ask for a file? Checks the words of the request (and keeps the format of a rejected file).
// Office formats: the crew writes markdown and the page turns it into the file at download time.
export const DOCS = ["pdf", "docx", "xlsx", "pptx"];
export const DOC_LABEL = {
  ipynb: "Colab 노트북",
  pdf: "PDF",
  docx: "Word",
  xlsx: "Excel",
  pptx: "PowerPoint",
  md: "Markdown",
  sql: "SQL",
  py: "Python",
  csv: "CSV",
  txt: "텍스트",
};

// 우기가 정한 파일 이름: "파일명은 5주차 회귀 실습으로", "week5_lab.ipynb로 만들어줘", "파일 이름: 과제1.hwp".
export const OUR_EXTS = ["md", "sql", "py", "csv", "txt", "ipynb", "xlsx", "json", "pdf", "docx", "pptx"];
export const ANY_EXT =
  "ipynb|py|sql|md|csv|txt|json|xlsx|xls|docx|doc|pdf|pptx|ppt|hwp|hwpx|png|jpe?g|gif|webp|svg|mp4|mp3|wav|zip|html|r|tex";
export const withExt = (name, ext) => `${String(name).replace(new RegExp(`\\.(${ANY_EXT})$`, "i"), "")}.${ext}`;
export const isMarkdownExt = (e) => e === "md" || e === "ipynb" || DOCS.includes(e);
export const base64ToBytes = (b) => {
  const bin = atob(String(b).replace(/\s+/g, "")),
    u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
};
