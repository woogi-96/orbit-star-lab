import { gmail, mailPayload } from "./gmail.js";

// 뮤즈와 바로 이야기하는 우체통 서버. 페이지를 연 사람의 Claude 커넥터로만 부르고, 서버 주소와 열쇠는 여기에 없다.
const SERVER = "Orbit-star-lab MCP";

export const mailboxReady = () => !!gmail.gm;
export const callMailbox = async (tool, args) => mailPayload(await gmail.gm.callTool(SERVER, tool, args));
