import { IMAGES, MINI } from "../images.js";
import { tone } from "./tone.js";

const FACE_HEIGHT = 33;

/** Crew 얼굴. state가 running·queued면 상태 점이 붙는다. */
export function Avatar({ crew, state }) {
  const face = MINI[crew.id];
  const k = FACE_HEIGHT / face.h;
  return (
    <span className="avatar mini" style={tone(crew.tone)} title={`${crew.name} · ${crew.subj}`}>
      <span
        className="face"
        style={{
          "--fit": face.fit,
          backgroundImage: `url("${face.src}"), radial-gradient(ellipse 16px 11px at 50% 100%, var(--fit) 96%, transparent)`,
          backgroundSize: `${face.w * k}px ${FACE_HEIGHT}px, 100% 100%`,
          backgroundPosition: `${20 - face.cx * k}px 2px, 0 0`,
        }}
      />
      {state && <span className={`dot ${state}`} />}
    </span>
  );
}

/** 센터 로고. 예약한 업무에 붙는다. */
export const ReservedIcon = () => <img className="resv-ico" alt="" src={IMAGES.crestLogo} />;
