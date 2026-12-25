export const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
export const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
export const MAMMOTH = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js";
const loadedScripts = {};
export const loadScript = (src) =>
  loadedScripts[src] ||
  (loadedScripts[src] = new Promise((ok, no) => {
    const sc = document.createElement("script");
    sc.src = src;
    sc.onload = ok;
    sc.onerror = () => {
      delete loadedScripts[src];
      no({ msg: "읽기 도구를 불러오지 못했어요(인터넷 연결 확인)" });
    };
    document.head.appendChild(sc);
  }));
export const JSZIP = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
export const XLSXJS = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
export const PPTXJS = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";
export const HTML2PDF = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
