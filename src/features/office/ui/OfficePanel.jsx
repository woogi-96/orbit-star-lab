import { useEffect, useRef } from "react";
import { startOffice } from "./scene/index.js";
import "./office.css";

/** 사무실. 그림과 움직임은 scene 폴더가 캔버스에 직접 그리고, React는 자리만 마련한다. */
export function OfficePanel() {
  const ref = useRef(null);
  useEffect(() => startOffice(ref.current), []);
  return (
    <section className="office-panel" aria-label="Orbit Star Lab">
      <div className="office-scroll">
        <canvas
          id="office"
          ref={ref}
          tabIndex={0}
          aria-label="학습 매니저와 과목·논문 Crew 여섯 명이 일하는 Orbit Star Lab. Crew를 누르면 그 Crew와의 Orbit Talk가 열리고, 오른쪽 보관고를 누르면 StarCapsule로 이동합니다. 좌우 화살표로 Crew를 고르고 Enter로 대화를 엽니다."
        />
      </div>
      <p className="scene-hint">
        캐릭터를 누르면 그 Crew와 <b>채팅 창</b>이 떠요. 창문 옆 <b>COMMAND DECK</b>은 Nova에게 큰 업무 지시, 결과는 위{" "}
        <b>캡슐</b> 버튼이나 휴게실 위 보관함을 누르면 옆에서 열려요. Nova 책상 옆 <b>사내 공지 게시판</b>에 공지를 올리면 모든
        Crew가 매일 아침 확인해요. 근무 10:00–19:00 · 휴게 점심 12:00–12:30 · 저녁 18:00–18:30
      </p>
    </section>
  );
}
