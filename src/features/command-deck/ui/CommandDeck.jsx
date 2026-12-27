import { useRef, useState } from "react";
import { SUBJECT_CREW } from "../../../core/crew.js";
import { ui } from "../../../core/store.js";
import { Button } from "../../../design-system/components/Button.jsx";
import { Dialog } from "../../../design-system/components/Dialog.jsx";
import {
  Attachment,
  FileInput,
  GrowingTextarea,
  MaterialBox,
  READABLE_FILES,
  submitOnModEnter,
} from "../../../design-system/components/fields.jsx";
import { tone } from "../../../design-system/components/tone.js";
import { MINI } from "../../../design-system/images.js";
import { useFileDrop } from "../../files/ui/useFileDrop.js";
import { KYORONGS } from "../../kyorong/ui/kyorongs.js";
import { libName, openLectures } from "../../library/service/library.js";
import { agentState, busy } from "../../missions/service/missions.js";
import { currentPause, offDuty } from "../../shift/service/hours.js";
import {
  OUTS,
  commandDeck,
  dropDeckLecture,
  pickAllCrew,
  pickDeckKyorong,
  pickedCrew,
  readDeckFiles,
  sendOrder,
  setDeckRow,
  toggleOutput,
} from "../service/command-deck.js";
import { Orders } from "./Orders.jsx";
import "./command-deck.css";

const BLANK = { common: "", nova: "", material: "", urgent: false };

/** COMMAND DECK: Nova에게 큰 업무를 지시하고 진행 상황을 본다. */
export function CommandDeck() {
  return (
    <Dialog
      id="cmdPanel"
      label="Nova 업무 지시"
      title="COMMAND "
      accent="DECK"
      sub="학습 총괄 매니저 Nova에게 업무 지시"
      actions={
        <span className="muted" id="cmdState">
          Nova · {novaStatus()}
        </span>
      }
    >
      <div className="cmd">
        <OrderForm />
        <Orders />
      </div>
    </Dialog>
  );
}

function novaStatus() {
  const { planning, state } = agentState("manager");
  if (currentPause() && !busy("manager")) return offDuty() ? "퇴근" : "휴게 중";
  if (planning) return "업무 배정 중";
  if (state === "running") return "보고서 작성 중";
  return busy("manager") ? "작업 중" : "지시 대기";
}

function OrderForm() {
  const [form, setForm] = useState(BLANK);
  const [materialOpen, setMaterialOpen] = useState(false);
  const novaRef = useRef(null);
  const change = (part) => setForm((old) => ({ ...old, ...part }));

  const submit = (e) => {
    e.preventDefault();
    if (!sendOrder(form)) return;
    setForm(BLANK);
    setMaterialOpen(false);
  };
  const addFiles = (files) =>
    readDeckFiles(files, (text) => {
      setForm((old) => ({ ...old, material: (old.material ? old.material + "\n\n" : "") + text }));
      setMaterialOpen(true);
    });
  useFileDrop("cmdPanel", addFiles);

  const picked = pickedCrew().length;
  return (
    <form className="cmd-form" id="cmdForm" onSubmit={submit}>
      <div className="cmd-group">
        <span className="cmd-label">
          ① 직원별 업무 지시 <small>· 업무를 적은 직원에게 Nova가 그대로 전달해요</small>
        </span>
        <div className="crew-rows" id="cmdRows">
          {SUBJECT_CREW.map((a) => (
            <CrewRow key={a.id} crew={a} />
          ))}
        </div>
      </div>
      <div className="cmd-group">
        <label className="cmd-label" htmlFor="cmdNova">
          ② Nova에게 요청 <small>· Crew 결과를 결재한 뒤 Nova가 이어서 해요. ①과 함께 한 번에 보내세요</small>
        </label>
        <div className={`nova-row ${commandDeck.to}`.trim()}>
          <textarea
            id="cmdNova"
            ref={novaRef}
            rows={2}
            placeholder={
              commandDeck.to
                ? `${KYORONGS[commandDeck.to].name}에게 부탁할 일. 비워 두면 결재한 결과물만 보내요`
                : "예: 결과를 모아 짧게 보고해 줘. 크요롱을 누르면 그 크요롱에게 부탁해요"
            }
            value={form.nova}
            onChange={(e) => change({ nova: e.target.value })}
            onKeyDown={submitOnModEnter}
          />
          {Object.entries(KYORONGS).map(([who, k]) => (
            <button
              key={who}
              type="button"
              className={`deck-kyo ${who}`}
              aria-pressed={commandDeck.to === who}
              aria-label={`${k.color} ${k.name}에게 부탁하기`}
              title={`${k.name}에게 부탁하기`}
              onClick={() => {
                pickDeckKyorong(who);
                novaRef.current.focus();
              }}
            >
              <img alt="" src={k.img} />
            </button>
          ))}
        </div>
      </div>
      <div className="cmd-batch">
        <div className="row-tools">
          <span className="cmd-label">일괄 지시</span>
          <Button className="tiny" id="cmdAll" onClick={() => pickAllCrew(true)}>
            전체 선택
          </Button>
          <Button className="tiny" id="cmdNone" onClick={() => pickAllCrew(false)}>
            선택 해제
          </Button>
          <span id="cmdPicked">{picked ? `${picked}명 선택` : "선택 없음 · Nova가 정해요"}</span>
        </div>
        <label className="field" htmlFor="cmdText">
          <textarea
            id="cmdText"
            rows={2}
            placeholder="체크한 직원 모두에게 함께 전달할 업무 (예: 다음 주 중간고사 대비로 맞춰 줘). 아무도 체크하지 않으면 Nova가 알맞은 직원을 정해요. Ctrl+Enter로 지시"
            value={form.common}
            onChange={(e) => change({ common: e.target.value })}
            onKeyDown={submitOnModEnter}
          />
        </label>
        <div className="cmd-group">
          <span className="cmd-label">원하는 결과물 (여러 개 고를 수 있어요)</span>
          <div className="chips" id="cmdOut">
            {OUTS.map((name) => (
              <Button key={name} kind="pick" aria-pressed={commandDeck.out.has(name)} onClick={() => toggleOutput(name)}>
                {name}
              </Button>
            ))}
          </div>
        </div>
        <div className="att-list" id="cmdLibList">
          {commandDeck.lib.map((e) => (
            <Attachment
              key={e.id}
              name={"📚 " + libName(e)}
              size={`${e.text.length.toLocaleString()}자`}
              removeLabel={`${libName(e)} 빼기`}
              onRemove={() => dropDeckLecture(e)}
            />
          ))}
        </div>
        <MaterialBox id="cmdMatBox" countId="cmdMatCount" open={materialOpen} onToggle={setMaterialOpen} text={form.material}>
          <textarea
            id="cmdMat"
            placeholder="강의 요약, 교안 텍스트, 기출 문제, 논문 초록 등을 붙여 넣으면 Nova가 Crew에게 함께 넘깁니다."
            value={form.material}
            onChange={(e) => change({ material: e.target.value })}
          />
          <div className="mat-tools">
            <label className="ghost" htmlFor="cmdFile">
              파일 불러오기 (PDF·Word·텍스트)
            </label>
            <FileInput id="cmdFile" multiple accept={READABLE_FILES} onFiles={addFiles} />
            <Button id="cmdLibBtn" onClick={() => openLectures("cmd")}>
              📚 교안 서재 열기
            </Button>
            <span>교안을 고르고 '시험지'를 요청하면 주차별 문제지·해설지가 만들어져요.</span>
          </div>
        </MaterialBox>
        <div className="cmd-actions">
          <label className="toggle" htmlFor="cmdUrgent">
            <input type="checkbox" id="cmdUrgent" checked={form.urgent} onChange={(e) => change({ urgent: e.target.checked })} />{" "}
            급한 업무 (휴게·퇴근 시간에도 바로 처리)
          </label>
          <Button kind="send" type="submit" id="cmdSend">
            일괄 지시
          </Button>
        </div>
      </div>
      <div className="notice" id="cmdNotice">
        {ui.commandNotice}
      </div>
    </form>
  );
}

/** Crew 한 명: 일괄 지시에 넣을지 고르고, 따로 시킬 업무를 적는다. */
function CrewRow({ crew }) {
  const { on, text } = commandDeck.rows[crew.id] || { on: false, text: "" };
  const [draft, setDraft] = useState(text);
  if (!text && draft && !commandDeck.rows[crew.id]) setDraft(""); // 지시를 보내면 칸을 비운다
  const write = (value) => {
    setDraft(value);
    setDeckRow(crew.id, { text: value, on: on || !!value.trim() });
  };
  return (
    <div className="crew-row" style={tone(crew.tone)}>
      <label className={`crew-pick${on ? " on" : ""}`}>
        <input
          type="checkbox"
          checked={on}
          aria-label={`${crew.name} 선택`}
          onChange={(e) => setDeckRow(crew.id, { on: e.target.checked })}
        />
        <span className="crew-face">
          <img src={MINI[crew.id].src} alt="" />
        </span>
        <span className="nm">
          <b>{crew.name}</b>
          <small>{crew.subj}</small>
        </span>
      </label>
      <GrowingTextarea
        max={120}
        rows={1}
        value={draft}
        placeholder={`${crew.name}에게 시킬 업무`}
        aria-label={`${crew.name}에게 시킬 업무`}
        onChange={(e) => write(e.target.value)}
        onKeyDown={submitOnModEnter}
      />
    </div>
  );
}
