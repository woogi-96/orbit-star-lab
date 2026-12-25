/** 글을 복사한다. 브라우저가 막으면 false */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
