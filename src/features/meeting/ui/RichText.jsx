import { OutLink } from "../../../design-system/components/Button.jsx";

/** AI가 쓴 글: 문단, "- " 목록, **굵게**만 모양을 낸다. 나머지는 글자 그대로 보여 준다. */
export function RichText({ text }) {
  const blocks = [];
  for (const raw of String(text).split("\n")) {
    const line = raw.trim().replace(/^#+\s*/, "");
    const item = line.match(/^[-*•]\s+(.*)/);
    if (!line) blocks.push(null);
    else if (!item) blocks.push(line);
    else if (Array.isArray(blocks.at(-1))) blocks.at(-1).push(item[1]);
    else blocks.push([item[1]]);
  }
  return (
    <div className="mt-text">
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <ul key={i}>
            {b.map((x, j) => (
              <li key={j}>{bold(x)}</li>
            ))}
          </ul>
        ) : (
          b && <p key={i}>{bold(b)}</p>
        ),
      )}
    </div>
  );
}

const bold = (text) =>
  text.split("**").map((part, i) => (i % 2 ? <strong key={i}>{linked(part)}</strong> : <span key={i}>{linked(part)}</span>));

/** 주소는 누를 수 있는 링크로 보여 준다. */
const linked = (text) =>
  text.split(/(https?:\/\/[^\s<>"'`]*[^\s<>"'`),.!?\]}])/g).map((part, i) =>
    i % 2 ? (
      <OutLink key={i} href={part}>
        {part}
      </OutLink>
    ) : (
      part
    ),
  );
