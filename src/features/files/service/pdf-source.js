// 센터의 PDF는 화면을 그림으로 찍어 만들어서 글자가 없다. 다시 붙였을 때 읽을 수 있게 원본 글을 PDF 정보에 넣어 둔다.
// 한글이 깨지지 않게 영문자로 바꿔(base64) 넣는다.
const MARK = "OrbitStarLab:";

export function packSource(text) {
  let bytes = "";
  new TextEncoder().encode(String(text)).forEach((b) => {
    bytes += String.fromCharCode(b);
  });
  return MARK + btoa(bytes);
}

export function unpackSource(keywords) {
  const packed = String(keywords || "");
  if (!packed.startsWith(MARK)) return "";
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(packed.slice(MARK.length)), (c) => c.charCodeAt(0)));
  } catch {
    return "";
  }
}
