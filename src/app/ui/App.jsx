import { useEffect } from "react";
import { ui } from "../../core/store.js";
import { useStore } from "../../core/use-store.js";
import { Veil } from "../../design-system/components/Drawer.jsx";
import { DocBox } from "../../features/activities/ui/DocBox.jsx";
import { CapsuleDrawer } from "../../features/capsules/ui/CapsuleDrawer.jsx";
import { CapsulePanel } from "../../features/capsules/ui/CapsulePanel.jsx";
import { CommandDeck } from "../../features/command-deck/ui/CommandDeck.jsx";
import { AstraCalendar } from "../../features/contests/ui/AstraCalendar.jsx";
import { ContestAlert } from "../../features/contests/ui/ContestAlert.jsx";
import { ContestCalendar } from "../../features/contests/ui/ContestCalendar.jsx";
import { OrgChart } from "../../features/crew/ui/OrgChart.jsx";
import { MissionControl } from "../../features/grades/ui/MissionControl.jsx";
import { MeetingStation } from "../../features/kyorong/ui/MeetingStation.jsx";
import { LectureLibrary } from "../../features/library/ui/LectureLibrary.jsx";
import { closeTopmost } from "../../features/navigation/service/navigation.js";
import { NoticeBoard } from "../../features/notices/ui/NoticeBoard.jsx";
import { OfficePanel } from "../../features/office/ui/OfficePanel.jsx";
import { Lunaria } from "../../features/papers/ui/Lunaria.jsx";
import { ReviewDb } from "../../features/quizzes/ui/ReviewDb.jsx";
import { TalkPanel } from "../../features/talk/ui/TalkPanel.jsx";
import { Header } from "./Header.jsx";
import { Sky } from "./Sky.jsx";

/** 화면 전체. 상태가 바뀌면 여기부터 다시 그린다. 창과 서랍은 늘 있고, 열린 것만 보인다. */
export function App() {
  useStore();
  useRequestedFocus();
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && closeTopmost();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <Sky />
      <div className="wrap">
        <Header />
        <OfficePanel />
        <div className="work">
          <CommandDeck />
          <TalkPanel />
          <ContestCalendar />
          <ReviewDb />
          <MeetingStation />
          <MissionControl />
          <DocBox />
          <NoticeBoard />
          <LectureLibrary />
          <Lunaria />
          <AstraCalendar />
          <CapsulePanel />
        </div>
      </div>
      <Veil />
      <CapsuleDrawer />
      <OrgChart />
      <ContestAlert />
    </>
  );
}

/** 로직 층이 부탁한 곳에 커서를 옮긴다. */
function useRequestedFocus() {
  useEffect(() => {
    if (!ui.focus) return;
    document.getElementById(ui.focus)?.focus({ preventScroll: true });
    ui.focus = null;
  });
}
