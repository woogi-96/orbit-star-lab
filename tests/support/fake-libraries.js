// 인터넷에서 받아 쓰는 도구(엑셀, 워드, PDF…)의 대역. 무엇을 시켰는지만 trace.saves에 적는다.
const NAMES = {
  JSZip: "JSZip",
  XLSX: "XLSX",
  PptxGenJS: "PptxGenJS",
  html2pdf: "html2pdf",
  mammoth: "mammoth",
  pdfjsLib: "pdfjsLib",
};
const FILE_CALLS = /generateAsync$|\.write$|outputPdf$/;

export function loadFakeLibraries(w, trace) {
  const plain = (key, value) =>
    typeof value === "function"
      ? "(도구)"
      : value instanceof w.Element
        ? value.outerHTML.slice(0, 4000)
        : value instanceof w.Blob
          ? `(파일 ${value.size})`
          : value;
  const record = (call, args) => trace.saves.push({ call, args: JSON.stringify(args, plain) });
  const stand = (path) => {
    const answer = (args) => {
      record(path, args);
      if (FILE_CALLS.test(path)) return Promise.resolve(new w.Blob(["만든 파일"]));
      return stand(path.replace(/\(\)$/, "") + "()");
    };
    return new Proxy(function () {}, {
      get: (_, key) =>
        typeof key === "symbol" || key === "then" || key === "toJSON"
          ? undefined
          : key === "SheetNames"
            ? ["첫 시트"]
            : stand(`${path}.${String(key)}`),
      set: () => true,
      apply: (_, __, args) => (/sheet_to_csv$/.test(path) ? "이름,점수\n가,10" : answer(args)),
      construct: (_, args) => answer(args),
    });
  };
  w.document.head.appendChild = function (node) {
    if (node.tagName !== "SCRIPT") return w.Node.prototype.appendChild.call(this, node);
    Object.keys(NAMES).forEach((name) => (w[name] ??= stand(name)));
    w.mammoth = { extractRawText: async () => ({ value: "워드에서 꺼낸 글" }) };
    w.setTimeout(() => node.onload?.(), 5);
    return node;
  };
}
