// 사무실을 그리는 캔버스와 붓. 화면(React)이 캔버스를 만든 뒤 attachCanvas로 넘겨준다.
export let cv = null;
export let cx = null;

export function attachCanvas(canvas) {
  cv = canvas;
  cx = canvas.getContext("2d");
}
