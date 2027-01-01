import { capsuleList, fileNameOf } from "../../capsules/service/capsules.js";
import { NOTEBOOK_RE, parseNotebook } from "./notebook.js";
import { readAny } from "./read.js";

// 우기 지시(2026-12-27): 글자를 읽을 수 없는 파일도 버리지 않는다. 센터가 만든 파일이면 StarCapsule의 원본 글을 쓰고,
// 아니면 그림 파일이라고 Crew에게 알린다. 그러면 Nova가 부탁 메일에 원본을 붙여 보낸다.
export const PICTURE_MARK = "그림으로 된 파일";
const PICTURE_NOTE = `(${PICTURE_MARK}이라 페이지가 글자를 읽지 못했다. 내용을 짐작해 지어내지 않는다. 내용을 봐야 하는 일이면 이 파일을 볼 수 있는 크요롱에게 부탁한다. 부탁에는 페이지가 이 파일을 붙인다.)`;

// 맥의 파일 이름은 한글이 풀려 있고, 두 번 받으면 뒤에 (1)이 붙는다.
const plainName = (name) =>
  String(name)
    .normalize("NFC")
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/\s*\(\d+\)$/, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();

/** 센터가 만든 파일을 우기가 다시 붙였으면 그 캡슐 */
export function capsuleOfFile(fileName) {
  const name = plainName(fileName);
  return name.length < 4
    ? undefined
    : capsuleList().find((c) => c.content && !c.b64 && [fileNameOf(c), `${c.title}.md`].some((x) => plainName(x) === name));
}

// 노트북은 이름 끝에 .ipynb가 빠지거나(Colab에서 이름을 바꿨을 때) "이름.ipynb.txt"로 받아지기도 한다(Safari).
// 그럴 때는 속을 보고 노트북이면 이름을 고쳐 준다. 다른 파일은 그대로 돌려준다.
export async function asNotebook(file) {
  const name = file.name.replace(/(\.ipynb)\.(txt|json)$/i, "$1");
  const known = name === file.name && /\.[a-z][a-z0-9]{0,8}$/i.test(name);
  if (known || file.size > 20e6) return file;
  try {
    parseNotebook(await file.text());
    return new File([file], NOTEBOOK_RE.test(name) ? name : `${name}.ipynb`, { type: file.type });
  } catch {
    return file;
  }
}

/** 우기가 붙인 파일을 읽는다. 글자가 없는 그림 파일이면 { picture: true } */
export async function readAttached(file) {
  try {
    return { text: String(await readAny(file)) };
  } catch (error) {
    if (!error?.picture) throw error;
    const made = capsuleOfFile(file.name);
    return made ? { text: String(made.content) } : { text: PICTURE_NOTE, picture: true };
  }
}
