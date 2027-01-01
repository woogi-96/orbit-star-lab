<p align="center">
<img src="assets/cover-v162.gif" alt="A day at Orbit Star Lab: the crew arrives by monorail, badges in and works at their desks, monitors sparkle when a reply is waiting, and at 19:00 everyone heads home, with Nova leaving last" width="100%">
</p>
<p align="center"><a href="assets/orbit-star-lab-v162.mp4">Watch the full video (MP4, 42 seconds)</a></p>

# Orbit Star Lab

**One Crew, Infinite Knowledge**

Orbit Star Lab is a personal AI study center that looks and runs like a spaceship office. You give a task to Nova, the manager. Nova hands it to the right crew member, checks the result, and leaves it for your approval. The crew also gives daily review quizzes, keeps the calendar, looks for AI contests, and joins you in a live meeting room.

It runs as a Claude artifact and can be installed as a Mac app. The screens and commands are in Korean.

## Highlights

- **A crew with real jobs.** Seven AI crew members cover study notes, statistics, SQL, Python, papers and contests.
- **Work that gets checked.** Nova reviews every result and sends weak ones back before you see them.
- **Quizzes that adapt.** Three rounds a day, starting with yesterday's mistakes.
- **Real Python practice.** Work through one week in your own Colab notebook, and Pyro checks every cell.
- **A live meeting room.** Talk an agenda through with Nova, Claude and Muse in one chat.
- **An office that feels alive.** The crew commutes, works, takes breaks and goes home on time.
- **Private by design.** Each person's data stays in their own storage, and this repository holds none of it.

## Contents

- [Meet the crew](#meet-the-crew)
- [How work flows](#how-work-flows)
- [The Meeting Station](#the-meeting-station)
- [Quizzes and grades](#quizzes-and-grades)
- [Python practice with Pyro](#python-practice-with-pyro)
- [Daily routine and working hours](#daily-routine-and-working-hours)
- [Chat, notices and work logs](#chat-notices-and-work-logs)
- [Places in the office](#places-in-the-office)
- [Privacy](#privacy)
- [Runtime](#runtime)
- [Code](#code)
- [Build and test](#build-and-test)
- [Changelog](#changelog)

## Meet the crew

| Crew | Department | What they do |
|---|---|---|
| **Nova** | Head of Learning | Assigns tasks, reviews results, reports grades, updates the calendar, shares notices and remembers how you like your work |
| **Orbit** | Knowledge Base | Data-driven prediction: study notes, quizzes and grading |
| **Quanty** | Knowledge Base | Statistics and data analysis: study notes, quizzes and grading |
| **Query** | Extra Lab | SQL teacher. Explains concepts, syntax and example queries on request |
| **Pyro** | Tech Bay | Python expert. Explains functions and errors, gives one week of practice a day, checks your Colab notebooks and quizzes you on that code |
| **Scout** | Discovery Hub | Finds real papers on the web, reviews your analysis and builds data files that name their sources |
| **Finder** | Discovery Hub | Tracks AI contests and hackathons open to individuals, from opening to results |

Two green and orange dinosaurs, both called **Kyorong**, visit from outside. The green one stands for Muse, a separate personal AI assistant. The orange one stands for Claude: Claude Duet, which works in the cloud, and Claude Code, which works on the owner's Mac.

The crew answers from the lecture notes, function references, uploaded files and approved results they are given. Long material is read in batches to the end, then combined into one result. They are told not to make up papers, contests or courses they could not confirm.

## How work flows

1. **Ask.** Give Nova a task from the Command Deck, or click a crew member to chat.
2. **Assign.** Nova passes it to the right crew member. With several tasks, Nova sets the order and the others wait in a queue.
3. **Review.** Nova checks the result against the request. If it does not match, the crew member fixes it, up to two times.
4. **Get help.** Work the center cannot do, such as making images or video, goes to Muse, or to Claude when you name Claude. Claude Duet takes most of it, and Claude Code takes work on the owner's Mac or on GitHub.
5. **Approve.** The result waits in the StarCapsule until you approve or reject it. Nova remembers the reason for a rejection.

Files from Muse and Claude are placed in the StarCapsule unchanged. Approved files can be opened by the whole crew and downloaded as PDF, Word, Excel, PowerPoint, ipynb and more.

On the first day of each month, or the first time you open the center after that, capsules approved in earlier months are deleted to free storage. **Download the ones you want to keep before the month ends.** Capsules still waiting for approval stay.

When a crew member runs into an error, Nova has them try again. Only problems Nova cannot solve are sent outside.

## The Meeting Station

<p align="center">
<img src="src/design-system/images/meeting-room.webp" alt="The meeting room: an orange dragon for Claude, Nova, and a green dragon for Muse at a table in front of a space window" width="80%">
</p>

Pressing the Meeting Station in the office opens a meeting room. Write an agenda, one item per line, and Nova and Claude start talking about it right away.

**Inviting Muse.** Muse is made by another company, and the page cannot wake it. Write "뮤즈야" (Hey Muse) or "뮤즈는?" (Where is Muse?) in the chat, or press **뮤즈 부르기** (Call Muse), and the page copies an invitation. A small helper on the owner's Mac, which is not part of this repository, notices it and sends the meeting number to the Muse app. Without the helper, paste the invitation into Muse yourself. After that, Muse can listen and speak in the room through a small private server, without mail.

**In the office.** When a meeting starts, Nova tells the crew "잠시 회의 다녀오겠습니다" (I'm off to a meeting), they answer, and Nova walks into the Meeting Station. It shows the meeting while it lasts and an empty room the rest of the time. When the meeting ends, Nova posts the results in the **Meeting notes** tab of the notice board, and the crew walk over, read them and check them off. Work that you agreed to give a crew member is listed there too, and it is added to the work log when that crew member checks the notes. When Nova goes to ask Muse or Claude for something, or to read an answer, Nova says "잠시 자리를 비웁니다" (I'll be away for a moment) instead.

**In the room**

- An agenda you can tick off and add to
- Your own notes, together with the next steps from the conclusion
- A short AI summary and a conclusion that lists where opinions differed
- Attached files (PDF, Word, Excel, text and code) that everyone in the room can read
- Web addresses, which Claude looks up through web search. If it finds nothing, the room says so instead of guessing
- A choice of who to ask: everyone, Nova, Claude or Muse. Only the one you pick answers
- Nova's view of the whole center. Ask about notices, days off, today's quizzes, crew work, deadlines or papers and Nova answers from the records. When the talk turns to studying, Nova also sees your scores and missed questions, so Claude and Muse can plan with you
- Past meetings that you can search, reopen or delete

Pictures and pages that need a login cannot be read.

**Ground rules**

- Nova and Claude are told never to write Muse's words. If Muse has not spoken, the conclusion says so.
- After each message from you, Nova and Claude answer Muse at most twice, so the AIs do not talk on without you.
- The room checks for Muse's words only while it is open. This check uses no Claude usage.

**Requests** have their own tab. Nova puts each request, with its files, straight into a request box on the same private server, and the answer comes back the same way, without mail. The tab lists the requests still in progress.

- **Muse** starts a request only after its owner says yes. Tick the requests you agree to, press **뮤즈에게 허락하기** (Approve for Muse), and send the copied approval to Muse yourself.
- **Claude Duet** takes its requests from the box. Requests for Claude Code wait there until it checks the box on the Mac.
- The center takes only the answers to its own requests. Answers meant for other tools that share the box are left for them.

The meeting room began as a separate app, [AI Meeting Station](https://github.com/woogi-96/AI-meeting-station).

## Quizzes and grades

| Subject | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| **Orbit · Quanty** | 10 fill-in-the-blank questions | 10 multiple-choice questions, easy to hard | A written summary of the lesson, with a comment from the crew and no score |
| **Pyro** | Fill in the blanks in that week's code | Write the code yourself | Explain the code in your own words, with a comment from Pyro and no score |

- Orbit and Quanty cover one lecture week a day. The next week opens only after all three rounds are finished.
- Pyro's quiz appears when you approve a checked practice notebook, and covers that week's code. It has up to ten questions in each of the first two rounds, easy to medium.
- Each next round starts when you press its button, and the last one ends when you approve the crew's comment.
- Questions missed the day before come back first.
- Grading explains the right answers as well as the wrong ones. Any code that gives the same result is correct.
- Sunday is for review: variations on the week's weak concepts from Orbit and Quanty, and a code quiz from Pyro on the week's practice.
- Mission Control shows accuracy, mastery of each concept and what to study next.

## Python practice with Pyro

Pyro gives one week of practice a day, on a made-up dataset that stays in the owner's private storage.

1. **Practice.** Pyro lists what to do for that week. Download the starter notebook and work on it in Google Colab, with whichever columns you like.
2. **Hand it in.** Attach the finished notebook (`.ipynb`) to Pyro's chat.
3. **Get it checked.** Pyro compares it with that week's practice file, fixes mistakes and adds what is missing. Each change is marked with its reason and the original. Pyro reads the code but does not run it, and says so.
4. **Approve it.** The corrected notebook waits in the StarCapsule. Once you approve it, that week's quiz appears in Review DB.

If a week is not finished, Pyro reminds you once a day instead of giving a new one. Sunday is a day off from practice.

## Daily routine and working hours

| Time | What happens |
|---|---|
| 10:00 | The crew arrives by monorail, badges in and reads the notice board |
| 12:00–12:30 | Lunch |
| 18:00–18:30 | Dinner |
| 19:00 | Everyone heads home, with Nova leaving last. The crew stays if a task is still running |

- Tasks sent during breaks or after work wait until work starts again. Urgent tasks start right away.
- Finder checks for new contests every hour, and Nova checks the academic calendar every week. These checks run as scheduled jobs outside the page, which only shows the saved results.
- You can call overtime, a day off, a day without quizzes, or send everyone home early.

## Chat, notices and work logs

**Orbit Talk.** Every crew member has a chat. Their monitor sparkles when a reply is waiting. A file is made only when you ask for one.

**Work log.** Write tasks for each crew member in advance, by date. The log shows who has read it.

**Notice board.** The crew comes to the board one by one and checks off each notice. It takes effect when all seven have confirmed it. Overtime, day-off and quiz notices are read by fixed rules and use no Claude usage.

| Notice | Effect |
|---|---|
| Overtime | The crew stays until 24:00 that day |
| Day off | The whole center rests on that date |
| No quiz | No quizzes that day |
| Task | Nova assigns it, and the result goes to the StarCapsule |
| Information | The crew keeps it in mind for 30 days |

Overtime, days off and quiz breaks can be cancelled with another notice.

## Places in the office

| Place | What it does |
|---|---|
| Command Deck | Give tasks, attach files, mark work as urgent and follow progress |
| StarCapsule | Finished work waiting for approval, and approved work from this month |
| Meeting Station | The live meeting room, and requests to Muse and Claude |
| Orbit Mission Control | Progress and grade analysis by subject |
| Review DB | Quizzes by subject |
| Lunaria | Paper library. Each paper moves from reading to analysis to Scout's review |
| Lecture Library | Lecture notes and practice notebooks, with search |
| Calendar | Academic events and contests, grouped by month |
| Astra C | Opening, deadline and result dates of the contests you joined |
| D-Day | The next four academic events |
| Notice Board | Notices, work logs and meeting notes |
| Galaxy Lounge | Where the crew rests, snacks and lies down |
| Space window and monorail | The view changes with the time of day, and the monorail brings the crew to work |

## Privacy

This repository contains no lecture material, personal details, mail addresses, private server addresses or keys. The tests use made-up data.

- **Saved data.** Chats, grades, quizzes, files and meetings are saved separately for each signed-in user, and other users cannot read them.
- **Lecture material.** It belongs to its authors and is not included. The page reads it from the owner's private storage, and everyone else sees a locked library.
- **Mail.** Requests no longer go out by mail. The page still reads news that arrives by mail, and uses mail only through the viewer's own Gmail connection, with their permission. School mail is never deleted.
- **Meetings and requests.** What is said in a meeting that Muse is invited to, the text of files attached there, and requests to Muse and Claude with their files pass through a small private server. The page reaches it through the user's own Claude connector, so its address and keys are not in the code.

## Runtime

The page uses these features of the Claude artifact runtime:

| Feature | Used for |
|---|---|
| `sample` | Crew work, quizzes, grading and meetings, and web search for Scout |
| `db`, `user` | Saving each user's data |
| `downloads` | Saving files |
| `desktop` | The Mac app and its icon |
| `mcp` | Gmail, and the private server for meetings and requests |

The crew can only do real work when the page is open inside Claude. On ordinary web hosting the office is displayed, but a message to the crew returns a note asking to open it in Claude. The private server is not part of this repository. Without your own, meetings run with Nova and Claude only, and requests to Muse and Claude cannot be sent.

## Code

The screens are written in React. The office itself is drawn on a canvas, which React only holds in place.

```
src/
  main.jsx          starts the app
  app/              puts the features together: start-up, watching saved data, timers, page frame
  features/         one folder per feature, all with the same shape
    notices/
      ui/             screens and their styles (.jsx, .css)
      service/        rules and steps of the feature
      prompts.js      instructions sent to Claude
      repository.js   reading and writing saved data
  design-system/    colors, sizes, images and shared components
  core/             state, dates, text and other helpers used everywhere
  platform/         the Claude runtime: database, Gmail, downloads, usage limits
tests/
  core/, features/  tests for single rules
  app/              whole-app tests; expected/ holds the recorded screens
  scenarios/        what the whole-app tests do, step by step
  support/          a made-up browser, database, Claude and Gmail
assets/             cover animation and video for this page
```

| Feature folder | What it holds |
|---|---|
| `office` | The office scene, crew movement and drawings |
| `missions` | Handing out tasks, the queue, Nova's review and retries |
| `command-deck` | The Command Deck |
| `talk` | Orbit Talk |
| `capsules` | StarCapsule and approvals |
| `notices`, `worklog` | Notice Board and work logs |
| `quizzes`, `grades` | Review DB and Mission Control |
| `practice` | Pyro's daily practice, notebook checks and code quizzes |
| `exams` | Practice exam papers |
| `contests`, `activities` | Calendar, Astra C and résumé activities |
| `papers`, `papertext`, `library` | Lunaria, the originals Scout has read, and the Lecture Library |
| `meeting` | The live meeting room with Nova, Claude and Muse, attached files and links, meeting summaries, and past meetings |
| `kyorong` | The request box for Muse and Claude, their answers and files, and mail from Muse |
| `shift` | Working hours, clocking in and out |
| `files` | Reading uploads and making PDF, Word, Excel, PowerPoint and ipynb files |
| `learning`, `profile`, `crew` | Woogi's style notes, settings and the crew chart |

**Layers.** Calls go one way: `ui` → `service` → `repository` → `platform`. A screen never touches the database, and a service never touches a screen. Colors and font sizes are written as values only in `design-system/tokens.css`. `tests/core/layers.test.js` checks these rules.

**Saved data.** Scheduled jobs outside the page read and write the same documents under `data/users/<id>/arcana/`. Do not rename those paths, ids or fields.

## Build and test

You need [Node.js](https://nodejs.org) 22.22 or later.

| Command | What it does |
|---|---|
| `npm install` | Installs the tools (once) |
| `npm run dev` | Opens the page on your computer and updates it as you edit |
| `npm test` | Runs every test (about a minute and a half) |
| `npm test -- -u` | Records the screens again after an intended change. Check the changed lines in `tests/app/expected/` before committing |
| `npm run build` | Makes the finished page in `dist/` |
| `npm run format` | Tidies the code layout |

Edit only `src/`. `dist/` is made from it by the build and is not committed. To update the artifact, publish everything inside `dist/`: `index.html` and the `assets/` folder next to it. Leave the other files already in the artifact, such as `kmooc.json`, where they are.

## Changelog

### January 1, 2027

| Version | Changes |
|---|---|
| v214 | Outside the office window, the green and the orange Kyorong drift by in soft 3D. They float in, wave to each other, roll over once and fly off, then come back from the other side a little later |
| v213 | In the meeting room Nova sees the whole center: notices, days off, working hours, which week and round of quizzes you are on, practice, crew work, results waiting for approval, the school calendar, contests and papers. Ask about any of them and Nova answers from the records. Claude and Muse know only what Nova says · When you ask everyone, Nova answers first, so Claude hears the facts · Everyone speaks in one or two short sentences · New meeting notes replace the earlier ones on the Notice Board. Pinned notes stay, and work a crew member has not picked up yet moves to the new notes |
| v212 | If you say in a meeting what the crew may be told ("share only this, nothing else"), the meeting notes on the Notice Board hold only that. The full notes stay in **Past meetings**, for you. If Nova cannot tell what may be shared, nothing is posted and you can try again |
| v211 | In the meeting room you choose who you are asking: everyone, Nova, Claude or Muse. Only the one you pick answers, and everyone answers when you ask everyone. Asking Muse while Muse is away also calls Muse · The Notice Board has a new **Meeting notes** tab. When a meeting ends, Nova posts what was decided, the main opinions and the next steps there, tells the crew, and they read and check it off · If the meeting gave a crew member something to do, it goes into the work log by itself as soon as that crew member checks the notes, and the work starts · Nova says "잠시 회의 다녀오겠습니다" only when going to a meeting. When going to ask Muse or Claude something, or to read their answers, Nova says "잠시 자리를 비웁니다" (I'll be away for a moment) and the crew answer |
| v210 | In a meeting about studying, Nova can look at the quizzes the crew gave, your answers and scores, and what is left, and share them with Claude and Muse · Asking "뮤즈는?" also calls Muse · Last month's capsules are cleared a minute after the center opens instead of ten |
| v209 | On the first of each month, capsules approved in earlier months are deleted to free storage, and Nova lists what was removed · The center takes only the answers to its own requests from the request box, so answers meant for other tools are no longer taken · Pictures and videos that arrive are reported as received instead of unreadable · This page describes the current features |
| v208 | In code quizzes `df.shape()` is no longer accepted for `df.shape`, and a chart without `plt.show()` counts as correct because Colab draws it anyway |
| v207 | Pyro's weekly code quiz now has three rounds: fill in the blanks, write the code, then explain that week's code in your own words and approve Pyro's comments. Questions are easy to medium. The Sunday quiz alternates blanks and code |
| v206 | Fill-in-the-blank questions no longer go missing from Pyro's code quizzes |
| v205 | The office shows Pyro in Review DB and Mission Control, and the crew leave on New Year's Day with a New Year greeting, waving to you. A fortune-pouch planet floats outside the window that day |
| v204 | Approve a checked practice notebook in Star Capsule and Pyro adds up to ten code questions on that week to Review DB |
| v203 | A Colab notebook is recognized by its contents even when its file name has no .ipynb, and Pyro accepts whichever columns you practiced on |
| v202 | Pyro compares your own notebook with that week's practice file, whichever columns you chose, and adds what is missing. Colab notebooks (.ipynb) can be picked with the paperclip on a Mac and an iPhone |
| v201 | Pyro gives one week of practice a day on your own dataset, checks the Colab notebook you hand in, and sends back a corrected one. On Sundays there is a code quiz on that week's practice |
| v200 | Nova writes two kinds of requests: one for Muse, one for Claude Duet. Duet's answers and files come back through the request box |
| v199 | The monthly set of missed questions is gone. Sunday review stays |
| v198 | Pyro's code quizzes are gone. Attach a Colab notebook (.ipynb) you practiced on and Pyro checks every cell, fixes or adds what is needed, and puts a new notebook in Star Capsule. Your other cells stay as they were, each change is marked with its reason and the original, and Pyro says plainly that the code was not run |

### December 30, 2026

| Version | Changes |
|---|---|
| v197 | Meeting Station lists the requests that wait for Muse, with their full text: tick the ones you agree to and **Approve for Muse** copies an approval naming only those and opens Muse. You send it yourself, because Muse starts a request only after its owner says yes |
| v196 | Nova writes clock-in, clock-out and special holidays in the request box instead of sending mail, so Muse and Claude Code see them when they open it · Pressing Meeting Station sends Nova to the meeting room: Nova tells the crew, taps the badge and goes in, and then the window opens · When the meeting is over and the window is closed, Nova returns to the desk and tells the crew, then shares the minutes |
| v195 | Nova puts requests straight into the Meeting Station request box instead of sending mail: `[muse]` for Muse and `[claude]` for Claude Code · Files travel with the request and with the answer · While an answer is awaited Nova checks the box every minute during working hours, reads the answer and passes it to the crew member in charge |
| v194 | The Meeting Station shows the meeting while one is on, and an empty room after it ends · Nova tells the crew about the meeting, goes in, and comes out when it ends · Nova posts a summary of the meeting on the Notice Board, and the crew go and read it · Files and web addresses can be shared in the meeting room · Writing "뮤즈야" in the meeting calls Muse |
| v193 | The Meeting Station opens a live meeting room. Woogi writes an agenda, and Nova, Claude and Muse talk about it in one chat, through a small private server instead of mail. The room has an agenda, memos, a summary, a conclusion and past meetings. The request list and the mail chat moved to their own tab, unchanged. Code that could no longer run was removed: rule notices the crew had already received, and one-day fixes for past dates |

### December 27, 2026

| Version | Changes |
|---|---|
| v178 | Claude's reply is recorded once even when the center is open in two tabs, and the finished request mail leaves the inbox right after Nova reads the reply |
| v192 | Telling Nova to send everyone home early now ends the working day at once, and the farewell mails say it was a special order |
| v191 | Scout sends a reminder when a paper has stayed in reading for a week, then once a week until it is finished |
| v190 | Papers in Lunaria move through clear stages: Read opens the paper, then reading, analysing, submitted to Scout and settled, with one button for the next step |
| v189 | Work keeps going while the center is covered by other windows: timers stay on time and the crew keep walking. The keep-screen-on button is hidden in the installed Mac app, where it cannot work |
| v188 | Crew members rest in the Galaxy Lounge: they charge up at the snack and drink machines, lie down on the sofa or recliners, and swap places during a break. Snacks are eaten bite by bite, with chewing, crumbs and a charge meter |
| v187 | Installed as an app from the Claude desktop app, the center shows its own OSL icon instead of a plain letter |
| v186 | Meeting invitations and answers of the separate Meeting Station app are left alone: Nova no longer walks over to read them, and the center does not file or delete them |
| v185 | Scout's paper PowerPoints have their own simple, clean design: white slides, one accent color, thin rules and page numbers in a quiet column. Decks approved earlier get it too when downloaded again |
| v184 | Python quiz questions that mention a function such as `mean()` before the blank are no longer dropped |
| v183 | Word, Excel, PowerPoint and PDF files attached to Claude's replies go straight to the StarCapsule for approval, once per file |
| v182 | Clicking a crew member's monitor opens their chat, even when they are away from the desk or have left for the day |
| v181 | When Woogi approves a paper analysis, Scout turns it into a PowerPoint and submits it to the StarCapsule · The calendar can show everything together, only the academic calendar, or only contests · In the Command Deck, the green and orange Kyorong buttons choose who Nova sends a request to |
| v180 | When Woogi marks a paper as read, Scout studies it too: it gathers the abstract, asks Kyorong for the original, and checks Woogi's analysis against what it read, with page numbers. Finished work logs are cleared after closing, and last month's notices are cleared when a new month starts (pinned ones stay) |
| v179 | Mind maps and other drawings are no longer replaced by a table note: the crew writes the content and requirements and Nova asks for the drawing; requests to Claude carry concrete requirements; attached picture-only files are kept and PDFs made by the center can be read again; the StarCapsule number counts only capsules waiting for approval |
| v177 | The Meeting Station lists only the work still in progress. Finished requests leave the list, and their results stay in Nova's chat and the StarCapsule |
| v176 | Mail to and from Claude Code now starts with `[Nova_Claude]`, with the crew, task, format, request number and files · Nova tells Kyorong and Claude Code separately when the lab opens and closes · Nova tells their replies apart, thanks each by name, and clears read mail from the inbox · An orange Kyorong stands for Claude in the Meeting Station, next to the green one for Muse. Only the two Kyorongs appear inside, always at the same size. When both arrive, Nova reads Muse first, then Claude · Requests go to Muse by default, and to Claude only when the user names Claude · The Kyorong button in Nova's chat is grey until the user picks green (Muse) or orange (Claude) |
| v175 | Requests to Kyorong start with `[NOVA_Muse]` and are answered with `[Muse]` · Requests to Claude Code also go out as `[NOVA_Claude]` mail and are answered with `[Claude]` |
| v174 | Claude Code joins Kyorong in the Meeting Station · Nova puts web research and Mac file work in a request box for Claude Code · One list and one chat for both, with a button to call Claude Code right away |

### December 26, 2026

| Version | Changes |
|---|---|
| v173 | Mission Control and D-DAY boards keep a readable size in smaller windows, and their titles stay inside the frame · Larger rows in REVIEW DB |
| v172 | Nova and the crew do what the center can do themselves · Kyorong gets only errors Nova could not fix, second rejections, work the center cannot do and what Woogi sends · Nova no longer asks Kyorong to check approved results |
| v171 | Contest alerts no longer arrive twice when two contests have news at the same time |

### December 25, 2026

| Version | Changes |
|---|---|
| v170 | Rebuilt from one 10,059-line file into React screens, feature folders and layers, with the same screens, rules and saved data · One set of colors, font sizes and shared buttons for every screen · Automatic tests · Notice Board and Command Deck fill the screen on phones · Deleting a résumé document now works inside Claude and asks for a second press |

### December 24, 2026

| Version | Changes |
|---|---|
| v169 | Shorter request mails to Kyorong: the line explaining how to title and send the result mail was removed |
| v168 | Special greetings for December 31 only: Nova opens the last working day of 2026 and closes it with a year-end message, and the crew leave saying "See you next year!" |
| v167 | When Nova is away, the crew leave approval papers on her desk, and she reviews them in order when she sits down · When a job fails or gets cut off, Nova tries to fix it, then asks Kyorong and follows the answer, and alerts the user in her chat if it still fails |
| v166 | When Nova asks Kyorong for help, files the crew made are found and attached automatically · A crew member's request goes out only after its file is finished · Long chat-only answers are attached as a file |
| v165 | Nova sets the order when several jobs come in, and the crew works one at a time while the others wait · Later jobs can use earlier results · Separate requests wait in line, and Nova picks the most urgent · Automatic retry after a pause when Claude usage is busy · Work cut off by a closed page starts again |
| v163 | Lecture material and personal settings moved out of the code into the owner's private storage · Lecture Library is locked for everyone else |

### December 23, 2026

| Version | Changes |
|---|---|
| v162 | New Orbit Talk chat for the whole crew, with bubble borders in each crew color · New Lunaria look · Lecture Library as book cards · Calendar lists every contest Finder found, and Astra C shows only joined contests · New D-Day panel |
| v161 | Monitors sparkle when a reply arrives · Work log shows which crew members have confirmed it · Morning greeting for the lab's new look · New Command Deck |
| v160 | New Mission Control and Galaxy Lounge · Smaller StarCapsule button |
| v159 | New notice board · Work logs by date |
| v158 | New logo beside the window |
| v157 | New Orbit Star Lab title and StarCapsule art |
| v156 | Simpler Command Deck button |
| v155 | New art for Lunaria, the Lecture Library and Astra |
| v154 | Mini-me crew who sit at their desks and tap badges to come and go |
| v153 | Closing order: the crew leaves by monorail, Nova mails Kyorong, then Nova leaves last |
| v152 | Nova mails Kyorong as soon as the lab opens or closes |
| v151 | Kyorong's finished files go to StarCapsule unchanged · The crew learns from Kyorong's methods |
| v150 | Opened capsules can be deleted · After two rejections, Nova sends the request to Kyorong |
| v149 | Fixed an error in saving large files |
| v148 | Large files are split so that they are saved in full |
| v147 | One work order for the whole crew: crew, Nova, Kyorong if needed, then Woogi's approval |
| v146 | Stopped replies from Kyorong creating new tasks and mail again and again |
| v145 | Contest checks now include DAKER |
| v144 | Nova updates the status of Kyorong requests from mail · Pyro makes summary files when asked for a summary |
| v143 | Meeting Station lists the work requested from Kyorong |
| v142 | Command Deck can give tasks to Nova, and to several crew members in order |
| v141 | Long lecture material is read to the end in batches · Pyro's review of mistakes is multiple choice |
| v140 | The crew comments on round 3 summaries, and Woogi approves them |
| v139 | Correct answers are explained too |
| v138 | Fewer unnecessary walks around the office |
| v137 | New three-round quizzes for Orbit and Quanty |
| v136 | Nova mails Kyorong at opening, at closing and before days off · Report cards only on request |

### Earlier

| Date | Changes |
|---|---|
| December 19–22, 2026 (up to v135) | Meeting Station and Kyorong · Work requests by mail · Grade analysis in Mission Control · Doors and badge readers · Crew members asking each other for help · Sunday review quizzes · Scout's data files · Colab notebooks from Pyro · Résumé activities from Finder |
| December 14–16, 2026 | Notice board · Special overtime · Pyro's code quizzes · Scout's paper search and analysis · Lunaria review steps · StarCapsule bookshelf |

The characters and scenes were designed for this project. The monorail train, the lab emblem and Kyorong are images made by Woogi.
