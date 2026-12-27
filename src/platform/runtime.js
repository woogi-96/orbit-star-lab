// Claude 아티팩트가 주는 기능. 연결되기 전이거나 쓸 수 없는 화면이면 null이다.
export const runtime = {
  sample: null, // Claude에게 묻기
  downloads: null, // 파일 내려받기
  comments: null, // 댓글로 Claude Code 부르기
  toolsOK: false,
};
