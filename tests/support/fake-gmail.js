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
