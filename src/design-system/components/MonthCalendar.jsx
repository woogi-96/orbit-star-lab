import { ymd } from "../../core/time.js";
import { tone } from "./tone.js";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 달을 고르는 탭. months: [{ key, label, count }] */
export const MonthTabs = ({ id, months, selected, onSelect }) => (
  <div className="cal-months" id={id} role="tablist" aria-label="월 선택">
    {months.map((m) => (
      <button
        key={m.key}
        type="button"
        className="cal-month"
        role="tab"
        aria-selected={m.key === selected}
        onClick={() => onSelect(m.key)}
      >
        {m.label}
        <b>{m.count}</b>
      </button>
    ))}
  </div>
);

/** 한 달 달력. dayInfo(날짜) → { title, label, dots: [{ tone, className }] } 또는 null(누를 수 없는 날) */
export function MonthGrid({ id, month, caption, dayInfo, selected, onSelect }) {
  const [year, mon] = month.split("-").map(Number);
  const blanks = new Date(year, mon - 1, 1).getDay();
  const today = ymd(new Date());
  const days = Array.from({ length: new Date(year, mon, 0).getDate() }, (_, i) => i + 1);
  return (
    <div className="cal-grid" id={id}>
      {caption && <div className="cal-cap">{caption}</div>}
      {WEEKDAYS.map((d) => (
        <div key={d} className="cal-dow">
          {d}
        </div>
      ))}
      {Array.from({ length: blanks }, (_, i) => (
        <div key={"blank" + i} />
      ))}
      {days.map((d) => {
        const key = `${month}-${String(d).padStart(2, "0")}`;
        const info = dayInfo(key);
        return (
          <button
            key={key}
            type="button"
            className={`cal-day${key === today ? " today" : ""}${info ? " has" : ""}`}
            disabled={!info}
            aria-pressed={selected === key}
            title={info?.title}
            aria-label={info ? `${mon}월 ${d}일 · ${info.label}` : undefined}
            onClick={() => onSelect(selected === key ? null : key)}
          >
            <span>{d}</span>
            {info && (
              <span className="dots">
                {info.dots.map((dot, i) => (
                  <i key={i} className={dot.className || undefined} style={tone(dot.tone)} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const monthLabel = (key) => `${key.slice(0, 4)}년 ${+key.slice(5)}월`;
export const dotDate = (day) => String(day).replaceAll("-", ".");
