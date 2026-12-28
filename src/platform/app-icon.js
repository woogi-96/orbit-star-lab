// Claude 데스크톱 앱에서 「앱으로 설치」하면 아이콘은 페이지가 직접 알려 줘야 한다. 없으면 이름 첫 글자(O)가 나온다.
const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** 설치한 앱의 창에서만 dock이 있다. 브라우저에서는 아무 일도 하지 않는다. */
export async function setAppIcon(desktop, url) {
  const dock = desktop?.app?.dock;
  if (!dock) return;
  const file = await fetch(url);
  if (!file.ok) throw new Error(`아이콘 파일을 읽지 못했어요 (${file.status})`);
  await dock.setIcon(await toDataUrl(new Blob([await file.arrayBuffer()], { type: "image/png" })));
}
