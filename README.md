<p align="center">
<img src="assets/cover-v162.gif" alt="A day at Orbit Star Lab: the crew arrives by monorail, badges in and works at their desks, monitors sparkle when a reply is waiting, and at 19:00 everyone heads home, with Nova leaving last" width="100%">
</p>
<p align="center"><a href="assets/orbit-star-lab-v162.mp4">Watch the full video (MP4, 42 seconds)</a></p>

# Orbit Star Lab

**One Crew, Infinite Knowledge**

Orbit Star Lab is a personal AI study center that supports Woogi, a graduate student. It is styled as a spaceship office. Nova, the head of learning, and the crew in each department create the study materials Woogi asks for, give daily review quizzes, and keep track of the academic calendar and AI contests. Woogi approves the results and solves the quizzes.

The app's screens and commands are in Korean.

## Contents

- [Meet the crew](#meet-the-crew)
- [What the crew knows](#what-the-crew-knows)
- [Daily routine](#daily-routine)
- [How work flows](#how-work-flows)
- [Quizzes and grades](#quizzes-and-grades)
- [Chat, notices and work logs](#chat-notices-and-work-logs)
- [Kyorong and the Meeting Station](#kyorong-and-the-meeting-station)
- [Places in the office](#places-in-the-office)
- [Working hours](#working-hours)
- [Private data](#private-data)
- [Runtime](#runtime)
- [Code](#code)
- [Build and test](#build-and-test)
- [Changelog](#changelog)

## Meet the crew

| Department | Crew | Role |
|---|---|---|
| Head of Learning | **Nova** | Passes Woogi's requests to the right crew member and reviews the results. Hands in quiz answers for grading, reports results, updates the academic calendar, shares notices, and remembers Woogi's style |
| Knowledge Base (core courses) | **Orbit** | Data-Driven Prediction: study notes, daily quizzes and grading |
| Knowledge Base (core courses) | **Quanty** | Statistics and Data Analysis: study notes, daily quizzes and grading |
| Extra Lab (extracurricular) | **Query** | SQL teacher. Works only on request, and explains concepts, syntax and example queries from the SQL lecture notes |
| Tech Bay (practice) | **Pyro** | Python expert. Explains functions and errors, builds practice files, and gives code practice quizzes |
| Discovery Hub (research) | **Scout** | Paper analysis expert. Finds real papers on the web, reviews Woogi's analysis, and builds data files that name their sources |
| Discovery Hub (research) | **Finder** | Finds AI contests and hackathons open to individuals, adds them to the calendar, checks results, and writes up past entries as résumé activities |

## What the crew knows

| Crew | Sources | When they are used |
|---|---|---|
| **Pyro** | A Python function reference in 7 areas (basics, pandas, NumPy, visualization, statistical tests, machine learning, custom functions and Colab errors) covering 240+ functions, 11 statistics practice notebooks and 2 Python basics notebooks | A Python question attaches the function index and the matching area. Mentioning practice or a notebook attaches that notebook |
| **Query** | Topic index and full text of the SQL lecture notes, weeks 1–7 | An SQL question attaches the index and the two most relevant weeks |
| **Nova** | Notes on Woogi's style (format, scope, level of detail, way of working) and recent rejection reasons | Shared with the whole crew on every task |
| **Everyone** | Uploaded PDF, Word, ipynb and text files, recent capsules, and approved StarCapsule files | When a file is uploaded, or a file or recent result is mentioned |
| **Everyone** | A list of K-MOOC courses on data, statistics, AI, Python and SQL | When K-MOOC or online courses are mentioned. Only courses on the list are recommended |

Asking for "all" of the lecture library means every file in the library. Long material is read in batches to the end and then combined into one result.

## Daily routine

- **Orbit · Quanty · Pyro — review quizzes:** One lecture week per day, in up to three rounds. See [Quizzes and grades](#quizzes-and-grades).
- **First quiz of the day — yesterday's mistakes:** Questions missed the day before come back first.
- **Sunday — weekly review:** No new week. The crew writes variations on the week's weak concepts and a set of missed questions. A monthly set follows at the end of each month.
- **Finder — contests:** Checks contest sites for new AI contests every hour during working hours. Nova adds them to the calendar. Contests past their deadline are removed, except those already submitted and waiting for results.
- **Nova — academic calendar:** Checks the school calendar every week and adds only new events.
- **Nova — mail:** Checks for `[Muse]` mail from Kyorong every 10 minutes during working hours, and once more before leaving.

Checks on the internet are done by scheduled jobs outside the page, and only the results are saved to the page's storage. The crew does not make up contests or papers it could not confirm.

## How work flows

1. Woogi gives Nova a task from the Command Deck, or clicks a crew member to open a chat.
2. Nova passes it to the right crew. When there are several tasks, Nova decides the order and the crew works one at a time while the others wait. New requests wait in a queue.
3. Nova checks the result against the request. If it does not match, Nova rejects it with a reason and the crew fixes it, up to two times.
4. If the crew still cannot do it, or the work cannot be done inside the lab (images, video, live data), Nova asks Kyorong for help by mail.
5. The result goes up in StarCapsule, and Woogi approves or rejects it. Nova remembers rejection reasons for next time.

Good to know:

- Files that Kyorong sends back go to StarCapsule unchanged.
- Files approved by Woogi can be opened by every crew member.
- A requested file name is kept exactly as asked.
- If a crew member runs into an error, they report it to Nova right away and Nova has them try once more. Errors Nova cannot solve go to Kyorong as an urgent call.

## Quizzes and grades

| Subject | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| **Orbit · Quanty** | 10 fill-in-the-blank questions on key concepts | 10 multiple-choice questions, from easy to hard | A written summary of the day's lesson, with no score. The crew leaves a comment, and Woogi's approval ends the day's quiz |
| **Pyro** | Fill in the blanks on concepts | Identify which function is used and what it returns | Write code with the same functions. Any code that gives the same result is correct |

- Pyro follows the same week as Quanty, and every question includes code that runs as it is.
- The next lecture week opens only after all three rounds are finished. If they are not, the same week starts again the next day.
- Grading explains the correct answers as well as the wrong ones. The next round starts only when Woogi presses the button.
- Unanswered quizzes from the day before are cleared, so only today's quizzes are shown. Graded quizzes are kept.
- When the subjects are finished, or by 21:00 at the latest, Nova mails the grades to Kyorong for analysis. The results appear in Mission Control by subject: accuracy, what to study again, mastery of each concept, and next missions.
- PDF report cards are made only on request.

## Chat, notices and work logs

**Orbit Talk.** Answers come back in the same chat. A capsule is made only when a file is requested. When a crew member replies, their monitor sparkles until the chat is opened. Click any monitor to open that chat.

**Work log.** Woogi can write tasks for each crew member in advance by date. The crew reads the log at the notice board in the morning, and the log shows who has confirmed it. Work log tasks are added to the normal daily work and do not replace it.

**Notice board.** The crew comes to the board one by one, reads each notice and checks it off. The notice takes effect once all seven have confirmed it. Overtime, day-off and quiz notices are read by fixed rules and use no Claude usage.

| Notice | Effect | If no date is given |
|---|---|---|
| Overtime | The crew stays until 24:00 instead of leaving at 19:00 | Today |
| Cancel overtime | Ends that day's overtime | Today |
| Day off | The whole lab is closed. Messages are handled on the next working day | A date is required |
| Cancel day off | Returns to a normal working day | A date is required |
| No quiz | Orbit, Quanty and Pyro give no quizzes that day | Today |
| Resume quizzes | Cancels the quiz break | — |
| Task | Nova assigns it, and the result goes to StarCapsule | — |
| Information | The crew keeps it in mind for 30 days | — |

One notice can hold several instructions, one per line.

## Kyorong and the Meeting Station

Kyorong, a green dinosaur, delivers news from Muse, Woogi's personal AI assistant. Nova and Kyorong talk by mail.

- When a request concerns something the crew made, Nova attaches the file to the mail.
- Pressing the Meeting Station opens the meeting room. Nova and Claude answer right away. Muse is a separate assistant that the page cannot wake, so **뮤즈 부르기** copies an invitation to paste into Muse. After that, Muse hears and speaks in the room through the user's own Claude connector (`src/platform/mailbox.js`); its address and keys are not in this repository. Nova and Claude answer Muse at most twice after each message from Woogi, which keeps Claude usage in check.
- In the office, only Nova walks into the Meeting Station. When a `[Muse]` mail arrives, Kyorong appears there. Nova taps a badge, reads the news and passes the work to the right crew.
- Work the crew cannot do is sent as a `[NOVA_Muse]` work request, and Kyorong answers with `[Muse]`. Requests that name Claude ("클로드 요청", "클로드에게") go to Claude Code instead, through a request box and a `[Nova_Claude]` mail, and Claude Code answers with `[Nova_Claude] 작업 결과: …`. PDF, Word, Excel and PowerPoint files in that answer are placed in the StarCapsule as they are, waiting for approval. The Meeting Station shows each request and its status, and the mail between Nova and Kyorong as a chat.
- Each crew member can ask Kyorong for help up to 3 times an hour, which keeps mail from going back and forth without end.
- Mail from Kyorong that has been handled is moved to the Gmail trash. School mail is never deleted.
- Nova tells Kyorong and Claude Code when the lab opens and closes, and tells Kyorong the day before a special day off.

## Places in the office

| Place | What it does |
|---|---|
| Space window | The view and the sunlight change with the time of day |
| Lunaria | Paper library. Each paper goes from read to analyzed to organized, with Scout's review |
| Lecture Library | Lecture notes and practice notebooks as book cards, colored by subject, with search |
| Astra C | Dates for the contests Woogi has joined: opening, deadline and results |
| Calendar | The academic calendar and every contest Finder has found, together or one at a time, grouped by month |
| Command Deck | Give tasks to Nova or several crew members at once, attach files, mark work as urgent, and see progress |
| Notice Board | Notices and work logs |
| Meeting Station | Mail and work requests between Nova and Kyorong, and the request box for Claude Code |
| Review DB | Quizzes by subject |
| Orbit Mission Control | Progress and grade analysis by subject |
| D-Day | The next four academic events |
| StarCapsule | Finished work waiting for approval. Approved files can be downloaded as PDF, Word, Excel, PowerPoint, ipynb and more |
| Galaxy Lounge | Where the crew takes breaks |
| Monorail | Brings the crew to work and takes them home |

## Working hours

- **Work:** 10:00–19:00. The crew stays later if a task is still running.
- **Breaks:** lunch 12:00–12:30, dinner 18:00–18:30.
- Tasks sent during breaks or after work wait until work starts again. Urgent tasks start right away.
- On special days off the lab rests all day.
- The screen stays on while the crew is working.

## Private data

This repository contains no lecture material, personal details, mail addresses or keys.

- **Lecture Library:** the lecture notes belong to their authors and are not included. The page reads them from the owner's private storage, so they appear only when the owner is signed in to Claude. Everyone else sees a locked library.
- **Crew knowledge:** detailed course knowledge, study notes and mail settings are read from the same private storage. Without them, the crew works with general instructions.
- **Chats, grades, quizzes and files:** saved separately for each signed-in user. Nobody else can read them.

To use your own material on your own computer, place these optional files next to `index.html` and run `npm run dev`:

| File | Contents |
|---|---|
| `library.json` | A list of `{ "id", "subject", "agent", "week", "title", "text" }`, where `agent` is `predict`, `stats`, `sqld` or `python` |
| `refs.json` | Study notes in the same format |
| `private.json` | `{ "museTo", "grad", "gradFull", "acadUrl", "roles", "scout" }`, all optional |

These files are listed in `.gitignore` and are left out of the build, so they stay on your computer.

## Runtime

The page uses the Claude artifact runtime:

- `sample`: crew work, quizzes and grading (Claude), and web search for Scout
- `db`, `user`: saving chats, tasks, capsules, calendars and quizzes
- `downloads`: saving files
- `mcp`: reading and sending mail through the viewer's own Gmail connection, with their permission

The crew can only do real work when the page is open inside Claude. On ordinary web hosting the page is displayed, but a message to the crew returns a note asking to open it in Claude.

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
| `exams` | Practice exam papers |
| `contests`, `activities` | Calendar, Astra C and résumé activities |
| `papers`, `papertext`, `library` | Lunaria, the originals Scout has read, and the Lecture Library |
| `meeting` | The Meeting Station meeting room: live talk with Nova, Claude and Muse, past meetings |
| `kyorong` | Meeting Station requests and mail with Kyorong |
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

### December 30, 2026

| Version | Changes |
|---|---|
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
