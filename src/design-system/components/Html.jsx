import { markdownToHtml } from "../../features/markdown/service/markdown.js";

/** Crew가 쓴 마크다운. markdownToHtml이 위험한 태그를 모두 지운 뒤에만 넣는다. */
export const Markdown = ({ text, ...rest }) => <div {...rest} dangerouslySetInnerHTML={{ __html: markdownToHtml(text) }} />;
