import { useEffect, useState } from "react";
import { Button } from "../../../design-system/components/Button.jsx";
import { clockText, shiftButtonLabel, toggleShift } from "../service/clock.js";
import "./shift.css";

/** 시계와 출근·퇴근 버튼. 1초마다 저절로 다시 그린다. */
export function Clock() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const [plain, bold] = clockText();
  const shift = shiftButtonLabel();
  return (
    <>
      <span className="clock" id="clock" aria-live="off">
        {plain}
        {bold && <b>{bold}</b>}
      </span>
      <Button className="shift" id="shiftBtn" hidden={!shift} onClick={toggleShift}>
        {shift}
      </Button>
    </>
  );
}
