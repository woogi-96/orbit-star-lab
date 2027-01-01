import { CREW } from "../../../core/crew.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { doneCount, downloadData, downloadStarter, openWeek, practiceState, practiceWeeks } from "../service/practice.js";
import "./practice.css";

/** Pyro 채팅에 보이는 오늘의 연습. 낸 연습이 없으면 아무것도 보이지 않는다. */
export function PracticeCard() {
  const week = openWeek();
  if (!week) return null;
  return (
    <section className="practice" id="practiceCard" style={tone(CREW.python.tone)}>
      <h4>
        오늘의 연습 · {week.label}
        <span>
          {doneCount()}/{practiceWeeks().length} 완료
        </span>
      </h4>
      <b>{week.title}</b>
      <details>
        <summary>할 일 {week.tasks.length}개 보기</summary>
        <ol>
          {week.tasks.map((t) => (
            <li key={t.do}>
              {t.do}
              <code>{t.use}</code>
            </li>
          ))}
        </ol>
      </details>
      <div className="practice-go">
        <Button kind="rv-round" id="practiceBook" onClick={() => downloadStarter(week)}>
          빈 노트북 받기
        </Button>
        <Button kind="rv-round" id="practiceData" onClick={downloadData}>
          가상 데이터 받기
        </Button>
      </div>
      <p>{practiceState.err || "실습파일을 보며 만든 노트북(.ipynb)을 이 채팅에 붙여 주세요."}</p>
    </section>
  );
}
