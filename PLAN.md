# CertiSafe — plan

Status: **v1 finished** (5 Nov 2026). Phases 0–9 in [WORKFLOW.md](WORKFLOW.md) passed. After v1: popup **Delete** hides a class without unenrolling; integrity recovers from later videos and credited time; **quiz/exam leave watch** auto-detects module quizzes and exams, then warns and logs tab/window leaves; UI name is **CertiSafe**; **student install** is a zip of the unpacked extension plus steps on the class roster; **signup collects first and last name** so the roster shows people, not emails. Update this file before changing product behavior.

## Purpose

Professors need students to actually study on NetAcad, not click through or skip videos. **CertiSafe** is a **professor website** plus a **Chrome extension** the student runs while on the course.

The extension never logs into NetAcad and never copies course files. It only records *how* the student uses the page: active time, course URL match, tab/window focus, idle, video playback (skip, speed, watch completeness), and whether they left a quiz or exam tab.

## Locked v1 decisions

- Platform: Cisco NetAcad (`www.netacad.com`) only; structure hosts so more platforms can be added later
- Browser: Chrome only, Manifest V3, distributed as a zip (Load unpacked). The class roster has the steps and a download of that zip. Not Chrome Web Store.
- Classroom: professor creates a class; students join with a class code
- Website: professor-only. Students only use the extension
- Enforcement: in-page warning + dashboard log. Do not block NetAcad
- Dashboard: video flags, total active time, live status, per-student timeline, integrity bar, quiz/exam leave count
- URL check: whole **course** (`id=`) for credited time, not an exact lesson URL (`view=`). `view=` is timeline-only **except** quiz/exam recognition.
- Auth (when built): Clerk. Website signup = professor. Extension signup = student. Both collect first and last name (Clerk User model). Google supplies the Google name when it has one.
- Database (when built): Neon Postgres + Drizzle
- Hosting: Vercel Hobby. Production: `https://certification-site-self.vercel.app`. Project root directory is `web`. GitHub auto-deploy needs a GitHub login connection on the Vercel account, then `vercel git connect`.

Out of v1: Firefox/Edge stores, Chrome Web Store publish, student website, email invites, school SSO, CSV export, required minimum hours, pinning specific modules, blocking the player, Packet Tracer internals, generic any-URL monitoring.

## Honest limits

- A student can use another browser, a phone, or uninstall the extension. The dashboard should show **extension last seen**.
- Warnings change behavior; they cannot make skipping or quiz-tab switching impossible. Chrome cannot lock a student on the quiz tab.
- Video skip detection depends on NetAcad’s player (shadow DOM + Brightcove). Quiz/exam detection depends on page title and headings. Both must be calibrated on a live course.

## How the pieces connect

```mermaid
flowchart LR
  student[Student Chrome]
  ext[Extension]
  netacad[NetAcad.com]
  api[Next.js API]
  db[Neon Postgres]
  prof[Professor dashboard]

  student --> ext
  ext --> netacad
  ext -->|"heartbeats and events"| api
  api --> db
  prof --> api
  api --> prof
```

When we build, the repo will be:

- `web/` — Next.js App Router: professor UI + ingest API
- `extension/` — popup, background service worker, NetAcad content scripts

## NetAcad URL matching

NetAcad does not keep one URL per course. Confirmed examples:

- Module 1.1: `https://www.netacad.com/launch?id=abb5810f-a745-4fbd-a1c1-414f3335cadd&tab=curriculum&view=81e23b77-ff5a-574a-891e-56bcfdfc1498`
- Module 1.2: `https://www.netacad.com/launch?id=abb5810f-a745-4fbd-a1c1-414f3335cadd&tab=curriculum&view=71ecf7cc-62d7-5425-9ee8-2b4b8e4a42ca`

| Query param | Meaning | v1 |
| --- | --- | --- |
| `id` | Course (stable) | Required for credited time |
| `view` | Lesson / module page (changes) | Timeline; also the key for a learned quiz/exam page. Never required for credited time |
| `tab` | Usually `curriculum` | Ignore for matching |

Professor pastes **any** launch URL from the assigned course. We store `id`. Students can move 1.1 → 1.2 → labs and still get credit.

Extension behavior on each heartbeat:

- Same `id` as the class, focused, not idle → credit time
- On NetAcad but different `id`, or no `id` (home/catalog) → toast that they are not on the assigned course; log `wrong_course`; pause time
- Left NetAcad → toast that time is paused; log `off_site`

Dashboard live status may show the current `view` so the professor sees which module the student is in. When that `view=` is a learned quiz or exam, the roster shows **On quiz** / **On exam** / **Left quiz** and the short page title instead of only a truncated UUID.

Optional later: allow-list of `view=` IDs for “only these modules this week.” That is separate from quiz/exam detection.

## Quiz and exam leave watch

NetAcad quizzes share the course `id=` and only change `view=`. There is no `tab=quiz`. The extension auto-detects **Module Quiz** (end of module) and **Final / chapter / checkpoint / course exam** from the **current lesson** (document title, `aria-current="page"`, main `h1`) only. It does **not** scrape questions or answers, and it does **not** treat a sidebar/TOC “Module Quiz” link as the current page.

Ignore practice pages: **Check Your Understanding**, Packet Tracer, labs. After the student submits, results/review copy (`quiz results`, `your score`, `review answers`, `submitted`) means they are **no longer on the quiz**.

While on a detected assessment, tab visible, window focused, not idle: status **On quiz** / **On exam**. Time still credits (they are on the assigned course).

Quiz/exam **ends** when the current lesson is no longer a quiz: results page, `view=` change to another module, or a full page reload that re-classifies. A `view=` change while still focused is **not** an `assessment_leave`. Opening the CertiSafe popup is **not** a leave.

A **leave** is tab hidden, Chrome unfocused, left NetAcad, or a different course `id=` *while still on the quiz/exam lesson*. Each leave is `assessment_leave` plus an in-page toast (“You left this quiz — this was logged for your instructor”). Idle (thinking) is **not** a leave.

Do not record the other site. Do not drop integrity. Roster shows a **Quiz leaves** count; the student timeline lists each leave. Chrome cannot stop a phone or another browser.

The server stores learned pages in `course_assessments` (`netacad_course_id` + `view_id` + kind + short title) so an older extension that omits the flag can still match. An explicit `assessmentKind: null` from the current client **wins** — do not keep them on quiz from a learned row. Only learn a `view=` from that same view’s own classification.

## Student extension

Students do not get a website. The professor opens the class roster, downloads **CertiSafe.zip**, and sends the zip plus the join code. The zip is `extension/build` (same pinned unpacked ID). Student: unzip → Chrome Developer mode → Load unpacked → that folder → sign in as a student (name + email) → paste the join code.

Popup: sign in, join with a class code, consent (“we only track NetAcad”), live status (tracking / idle / paused / warning / on quiz / left quiz). Email signup asks for first and last name (Clerk). If an older account has no name yet, the popup asks for it before join/status. Joined classes stay on the student account after sign-out; the popup lists them so the student can pick one or join another. **Delete** on a class only hides it from that popup. The professor roster, time, and video flags stay. Typing the same class code shows it again. Google sign-in opens a browser tab (`/extension-auth`) because Chrome cannot finish OAuth inside the popup; that page hands the session back and does not open the professor dashboard.

Background service worker:

- Heartbeat about every 10 seconds while a NetAcad tab exists
- `chrome.idle` (~60 seconds) so AFK does not count
- Tab hidden or window unfocused → pause time; log `tab_hidden` / `window_blur`
- Badge: green = tracking or on quiz/exam, yellow = idle/unfocused, red = warning or left quiz

Content scripts on `https://www.netacad.com/*` and Brightcove player hosts (`all_frames: true`):

- Walk nested shadow roots (NetAcad is not a normal DOM `video`)
- MAIN-world script for Brightcove / HTML5 media events
- Signals: `play`, `pause`, `seeked`, `ratechange`, `ended`
- Skip: jump forward more than about 5 seconds without having watched that range
- Speed-up: `playbackRate` above 1x
- Watch %: merge played ranges only while visible, not idle, and at ~1x
- In-page toast, e.g. “Skipped ahead — this was logged for your instructor”
- Current-lesson title / `aria-current` / main `h1` only (not question text, not every sidebar heading) so the background can classify quiz vs exam vs lesson. Reload and `view=` change drop leftover iframe hints.

Never capture screenshots, keystrokes, clipboard contents, or NetAcad credentials.

Every heartbeat stores parsed `id` (course) and `view` (lesson).

## Professor website

- Sign in / sign up (first and last name, same Clerk User model as students)
- Class list → create class (name + paste a NetAcad launch URL + recommended learning hours) → show join code
- Roster: student **name** (not email), student install zip + Load unpacked steps + this class’s join code; online / idle / on quiz / left quiz / offline, integrity bar, active time today and total, skip count, speed-up count, lowest video watch %, quiz/exam leave count
- Student detail: student name, integrity breakdown, session timeline (including left quiz/exam), warnings, per-video watch %

Ingest API (`POST /api/events`): batched heartbeats and video events from the extension. Credit minutes only when host is NetAcad and `id=` matches the class. Other NetAcad pages are stored as `wrong_course` / off-task and do not add minutes.

## Data model

- `profiles` — Clerk user id, role (`professor` | `student`), name (Clerk first + last; refreshed when Clerk has a person name)
- `classes` — name, professor, join code, `netacad_course_id` (launch `id=`), optional pasted URL, `estimated_hours` (NetAcad recommended learning time; required on create)
- `enrollments` — student ↔ class. `hidden_at` is set when the student deletes the class from the popup; the row stays so the professor can still see and track them. Entering the class code clears `hidden_at`.
- `sessions` — start/end, accumulated `active_seconds`
- `events` — typed flags (`idle`, `tab_hidden`, `video_skip`, `video_rate`, `warning_shown`, `wrong_course`, `off_site`, `assessment_leave`, …) plus small JSON metadata
- `video_progress` — per student + video id: duration, watched ranges, `watch_percent`, skip count, max rate
- `course_assessments` — learned quiz/exam pages: NetAcad course `id=`, lesson `view=`, kind (`quiz` | `exam`), short title. No question text.

Heartbeat aggregation happens on the server. Do not store every `timeupdate`.

## Integrity bar

A 0–100 score of *how* the student used videos on the assigned course, plus a bonus for credited active time toward the class estimated hours. Show **—** until the student has started at least one video.

Idle, tab hidden, window blur, off-site, and uninstall do not credit minutes (those already pause time or show last seen). Credited minutes can raise integrity because they already require NetAcad, matching course `id=`, a visible tab, a focused window, and not idle.

Compute on the server from `video_progress` + skip/rate/`wrong_course` events + session `active_seconds` + the class `estimated_hours`:

| Part | Weight | Rule |
| --- | --- | --- |
| Watch completeness | 50% | Recency-weighted average `watch_percent` of videos the student started |
| Skip cleanliness | 30% | Per video `max(0, 100 − 12 × skip_count)`, then the same recency-weighted average |
| Speed honesty | 20% | Per video: 100 if max rate ≤ 1.05×; 70 if ≤ 1.25×; 40 if ≤ 1.5×; 10 if faster. Then the recency-weighted average |

Recency: sort videos by `updatedAt` oldest → newest, weights `1, 2, …, n` so later honest watching counts more.

Then subtract 8 per `wrong_course` event in the last 14 days (cap 20).

Then add **+10** integrity for each **20%** of estimated hours completed with credited active time (`10 × min(5, floor(progress / 0.20))`). Five steps, **+50** at 100%. Time past 100% does not keep adding. Missing `estimated_hours` means the bonus is 0.

Clamp to 0–100. Round to an integer.

Bands for the bar: **80–100** Solid · **50–79** Watch · **0–49** At risk.

Roster shows a compact bar + score. Student detail shows the same bar plus the three video parts and the time bonus. Class header may show the average of students who have a score.

Do not lock students out of NetAcad based on integrity. It is a professor signal only.

Active time rule: on NetAcad **and** matching course `id` **and** tab visible **and** window focused **and** not idle.

## Implementation order

Done. See [WORKFLOW.md](WORKFLOW.md). Summary:

1. Provision Clerk + Neon via Vercel Marketplace, then scaffold Next.js in `web/`
2. Schema, class create/join, paste-URL → extract `id=`
3. Extension skeleton: auth, class code, consent, heartbeat, idle/focus, course-`id` match
4. NetAcad video hooks + in-page warnings, calibrated on a live course
5. Dashboard: roster, integrity bar, video flags, live status, student timeline
6. Browser verification: professor creates a class, student joins, skip a video, dashboard shows the flag

## Open technical risk

The Brightcove hook was settled on a live ITN lesson in Phase 7 (MAIN world, shadow DOM, in-page warning, skip and speed stored). If Cisco changes the player, calibrate again on a live lesson. Do not block the player.

Quiz/exam classification uses the current lesson (title, `aria-current`, main `h1`) on a live ITN quiz. If Cisco changes those labels, calibrate `classifyAssessment` again. Do not scrape questions or block the quiz. Sidebar leftovers and results pages must not keep **On quiz**.
