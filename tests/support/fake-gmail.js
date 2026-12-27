/** 크요롱의 답장이 한 통 와 있는 가짜 Gmail. 실제 메일함과는 관계가 없다. */
export function fakeGmail(tool) {
  const mail = {
    id: "mail1",
    subject: "[Muse] 작업 결과: 봄 그림",
    sender: "friend@example.test",
    date: "2026-12-28T10:35:00+09:00",
    labelIds: ["INBOX", "UNREAD"],
    snippet: "그림을 완성했어",
  };
  const answers = {
    search_threads: { threads: [{ id: "thread1", messages: [mail] }] },
    get_message: { ...mail, plaintextBody: "그림을 완성했어. 확인해 줘!" },
    get_thread: { messages: [{ ...mail, plaintextBody: "그림을 완성했어. 확인해 줘!" }] },
    list_labels: { labels: [{ id: "L1", name: "Muse" }] },
    create_label: { id: "L1" },
    send_message: { id: "sent1", threadId: "sent1" },
  };
  return answers[tool] || {};
}

/** 세 과목의 성적 분석 결과를 보낸 크요롱 */
export function gmailWithGrades(day) {
  const subjects = ["데이터기반 예측", "통계와 데이터분석", "통계 실습"];
  const mails = subjects.map((name, i) => ({
    id: `grade${i}`,
    subject: `[Muse] 성적 분석 결과: ${name} 1주차 (${day})`,
    sender: "friend@example.test",
    date: `${day}T23:3${i}:00+09:00`,
    labelIds: ["INBOX", "UNREAD"],
    snippet: "분석을 마쳤어",
    plaintextBody: `${name} 분석 결과를 보낼게.`,
  }));
  return (tool, args) => {
    const mail = mails.find((m) => JSON.stringify(args || {}).includes(m.id));
    if (tool === "search_threads") return { threads: mails.map((m, i) => ({ id: `gradeThread${i}`, messages: [m] })) };
    if (tool === "get_message" && mail) return mail;
    if (tool === "get_thread") return { messages: [mails[+String(JSON.stringify(args)).match(/gradeThread(\d)/)?.[1] || 0]] };
    return fakeGmail(tool, args);
  };
}

/** 센터 주인의 메일함. 클로드의 답장 한 통과, 할 일이 없는 클로드 출근 메일이 와 있다. */
export function gmailWithClaude(tool, args) {
  const mail = (id, subject, plaintextBody) => ({
    id,
    subject,
    sender: "friend@example.test",
    date: "2026-12-28T17:40:00+09:00",
    labelIds: ["INBOX", "UNREAD"],
    plaintextBody,
  });
  const answer = mail("claude1", "[Nova_Claude] 작업 결과: 강좌 찾기", "강좌 두 개를 찾았어요.");
  const asked = mail("claude2", "[Nova_Claude] 출근", "Nova 출근했어.");
  if (tool === "search_threads")
    return {
      threads: [answer, asked].map((m) => ({
        id: `t-${m.id}`,
        viewUrl: "https://mail.example.test/?authuser=friend@example.test",
        messages: [m],
      })),
    };
  if (tool === "get_message") return args.messageId === "claude1" ? answer : asked;
  return fakeGmail(tool);
}

/** 클로드의 답장에 PDF 하나와 그림 하나가 붙어 있는 메일함 */
export function gmailWithClaudeFiles(tool, args) {
  if (tool === "download_gmail_attachment") return { content: btoa(`${args.filename.length}번 파일`.replace(/[^ -~]/g, "x")) };
  const answer = gmailWithClaude(tool, args);
  if (tool !== "get_message" || args.messageId !== "claude1") return answer;
  const attachments = ["강좌 정리.pdf", "그림.png"].map((filename) => ({ filename, mimeType: "" }));
  return { ...answer, viewUrl: "https://mail.example.test/claude1", attachments };
}

/** 클로드의 답장과, 그 답장을 부른 Nova의 부탁 메일이 함께 남아 있는 메일함 */
export function gmailWithAnswered(tool, args) {
  const answer = gmailWithClaude(tool, args);
  if (tool !== "search_threads") return answer;
  const [first] = answer.threads;
  const asked = { ...first.messages[0], id: "asked1", subject: "[Nova_Claude] 강좌 찾기", plaintextBody: "담당 Crew: Nova" };
  return { threads: [first, { ...first, id: "t-asked1", messages: [asked] }] };
}

/** 클로드의 답장과 뮤즈의 메일이 같이 온 메일함. 목록에는 클로드가 먼저 나온다. */
export function gmailWithBoth(tool, args) {
  const muse = {
    id: "muse1",
    subject: "[Muse] 표지 그림 소식",
    sender: "friend@example.test",
    date: "2026-12-28T10:20:00+09:00",
    labelIds: ["INBOX", "UNREAD"],
    plaintextBody: "표지 그림은 내일 보낼게.",
  };
  if (tool === "search_threads") {
    const { threads } = gmailWithClaude(tool, args);
    return { threads: [...threads, { ...threads[0], id: "t-muse1", messages: [muse] }] };
  }
  if (tool === "get_message" && args.messageId === "muse1") return muse;
  return gmailWithClaude(tool, args);
}
