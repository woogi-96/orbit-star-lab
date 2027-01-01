import { CREW_LIST } from "../../core/crew.js";
import { openCommand, openDrawer } from "../../core/navigation.js";
import { ReservedIcon } from "../../design-system/components/Avatar.jsx";
import { Button } from "../../design-system/components/Button.jsx";
import { Count } from "../../design-system/components/Labels.jsx";
import { IMAGES } from "../../design-system/images.js";
import { activeContests, openCalendar } from "../../features/contests/service/contests.js";
import { agentState } from "../../features/missions/service/missions.js";
import { heldMessages } from "../../features/missions/service/queue.js";
import { noticeList, openNotices } from "../../features/notices/service/board.js";
import { Clock } from "../../features/shift/ui/Clock.jsx";
import { toggleWake, wake } from "../../platform/wake-lock.js";

/** 맨 위: 이름, 시계, 지금 상태, 창을 여는 버튼들 */
export function Header() {
  const reserved = heldMessages().length;
  return (
    <header className="bar">
      <div className="crest">
        <img className="title-logo" alt="" aria-hidden="true" src={IMAGES.titleLogo} />
        <div>
          <div className="eyebrow">One Crew, Infinite Knowledge</div>
          <h1>
            Orbit <span className="st">Star</span> <span className="lb">Lab</span>
          </h1>
        </div>
      </div>
      <div className="bar-right">
        <Clock />
        <WakeButton />
        <CrewStatus />
        <Button onClick={() => openDrawer("orgDrawer")}>조직도</Button>
        <Button id="toCmd" onClick={openCommand}>
          업무 지시
          <span id="resvCount" className="resv-badge">
            {reserved > 0 && (
              <>
                <ReservedIcon />
                예약 {reserved}
              </>
            )}
          </span>
        </Button>
        <Button id="openNotice" onClick={() => openNotices("note")}>
          공지
          <Count id="noticeCount" n={noticeList().length} />
        </Button>
        <Button id="openCal" onClick={() => openCalendar("all")}>
          일정
          <Count id="calCount" n={activeContests().length} />
        </Button>
      </div>
    </header>
  );
}

function CrewStatus() {
  const states = CREW_LIST.map((a) => agentState(a.id).state);
  const count = (state) => states.filter((s) => s === state).length;
  const running = count("running");
  const queued = count("queued");
  return (
    <span className="status" id="status">
      Crew {CREW_LIST.length}명 ·{" "}
      {running || queued ? (
        <>
          <b>{running}명 작업 중</b>
          {queued ? ` · ${queued}명 대기열` : ""}
        </>
      ) : (
        "모두 대기"
      )}
    </span>
  );
}

/** 임무 중에 화면을 켜 두는 스위치 */
function WakeButton() {
  if (wake.app) return null; // 설치한 앱에서는 쓸 수 없는 버튼이다
  const supported = "wakeLock" in navigator;
  const label = !wake.on
    ? "화면 유지 꺼짐"
    : !supported
      ? "화면 유지 안 됨"
      : wake.lock
        ? "화면 유지 중"
        : wake.denied
          ? "화면 유지 거부됨"
          : "화면 유지 켜짐";
  const title = !supported
    ? "이 브라우저는 화면 유지를 지원하지 않습니다"
    : wake.denied
      ? "브라우저가 화면 유지를 허락하지 않았습니다. 임무 중에 이 버튼을 눌러 다시 요청할 수 있습니다."
      : wake.on
        ? "Crew가 일하는 동안 화면을 켜 두어 맥북이 잠들지 않게 합니다. 누르면 끕니다."
        : "누르면 Crew가 일하는 동안 화면을 켜 둡니다.";
  return (
    <Button
      className={`wake${wake.lock ? " holding" : ""}`}
      id="wakeBtn"
      aria-pressed={wake.on}
      title={title}
      onClick={toggleWake}
    >
      {label}
    </Button>
  );
}
