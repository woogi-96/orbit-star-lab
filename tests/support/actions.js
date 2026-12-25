// 시나리오에서 되풀이하는 우기의 행동
export const MINUTE = 60_000;
export const button = (lab, root, text) => {
  const found = lab.all(`${root} button`).find((b) => b.textContent.includes(text));
  if (!found) throw new Error(`'${text}' 버튼이 없어요: ${root}`);
  return found;
};
// 사무실 그림은 960×560을 1400×760에 맞춰 그리고, 남는 폭은 오른쪽 구역(x > 764) 앞 복도에 넣는다.
const SCALE = 760 / 560;
const CORRIDOR = 1400 - 960 * SCALE - 1;
export const clickOffice = async (lab, x, y) => {
  lab.fire(lab.$("office"), "click", { clientX: x * SCALE + (x > 764 ? CORRIDOR : 0), clientY: y * SCALE });
  await lab.wait(800);
};
export const openTalk = async (lab, name) => {
  await lab.click(button(lab, ".bar-right", "조직도"));
  const leaf = lab.all("#orgBody [role=button]").find((g) => g.getAttribute("aria-label").startsWith(name));
  lab.fire(leaf, "click");
  await lab.wait(800);
};
export const say = async (lab, text) => {
  await lab.type("#msg", text);
  await lab.submit("#composer");
};
/** 글자가 보이는 것을 찾아 누른다. 두 번 눌러야 하는 버튼은 times를 2로 준다. */
export const tap = async (lab, root, text, times = 1) => {
  for (let i = 0; i < times; i++) await lab.click(i ? button(lab, root, "한 번 더") : button(lab, root, text));
};
export const attach = async (lab, sel, ...files) => {
  const input = lab.q(sel);
  Object.defineProperty(input, "files", { value: files.map(([name, text]) => new lab.w.File([text], name)), configurable: true });
  lab.fire(input, "change");
  await lab.wait(1500);
};
