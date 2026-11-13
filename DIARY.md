# Build diary

A learning log for Encio and for later coding sessions. This is **not** the product spec — that is [PLAN.md](PLAN.md). This is **what we already did**, **why**, and **what to remember**.

**How to use this file**

- Encio: read a phase when you have time. Each one explains the idea, then what we actually did.
- Later agents: read this at session start. After you finish a phase (or other meaningful work), **append** a dated section. Write so Encio can learn from it — why, not only which files changed. Do not dump PLAN.md. Do not paste secrets.

**Where we are (as of 6 Nov 2026)**

- **v1 is finished.** Phases **0 through 9** passed.
- After v1: popup **Delete** hides a class without unenrolling. Integrity stays **—** until a video starts, then recovers from later clean videos and from credited time toward the class estimated hours (+10 per 20%, max +50).
- Next: wait until Encio asks for another feature. Update [PLAN.md](PLAN.md) before building it.

---

## What this project is (read this first)

**Certification Monitor** helps a professor see whether students are actually studying on **Cisco NetAcad** (`www.netacad.com`), instead of clicking through or skipping videos.

Two pieces, on purpose:

1. **Professor website** (`web/`) — sign in, create a class, see the roster, live status, integrity bar, timeline.
2. **Student Chrome extension** (`extension/`) — runs while the student is on NetAcad. Sends heartbeats (Phase 6) and later video events (skip, speed, watch %).

Students do **not** get a website in v1. The professor does not log into NetAcad through us. The extension never copies course files, never takes screenshots, never reads passwords.

**Why two apps?** The professor needs a dashboard on Vercel. The student needs something that can see the NetAcad tab (focus, idle, the video player). A website cannot do that; a Chrome extension can.

**How time credit works:** count minutes only if **all** of these are true: on NetAcad, launch URL `id=` matches the class course, tab visible, window focused, not idle. We match the **course** (`id=`), not the lesson (`view=`). Students can move from module 1.1 to 1.2 and still get credit. The server decides; the extension only reports URL + focus/idle.

**Honest limit:** a student can use another browser, a phone, or uninstall. We will show **extension last seen**. We warn and log; we do not block the NetAcad player.

**Planned stack (provision in Phase 3, use in Phase 4+):** Clerk (auth), Neon Postgres (database), Drizzle (schema), Vercel (host the website).

**Visual direction:** Linear-style dark UI in [DESIGN.md](DESIGN.md) and the static [mockup/](mockup/). The mockup is **not** the product. Do not copy it into `web/` until we are building real screens.

---

## 5 Nov 2026 — session

Encio asked to read the repo, then start the gated build in [WORKFLOW.md](WORKFLOW.md). One phase at a time; a **Test** gate must pass before the next phase. We also pushed the Phase 1 work to GitHub.

GitHub (private): [https://github.com/imetsenku/CertificationSite](https://github.com/imetsenku/CertificationSite)

---

### Phase 0 — Preflight

**Idea.** Before we generate a Next.js app or create cloud resources, confirm the laptop can run them: Node, npm, and a logged-in Vercel CLI. If we skipped this, later phases would fail in confusing ways (no deploy, no Marketplace Neon/Clerk).

**What we checked**

| Tool | Result |
| --- | --- |
| Node | `v24.19.0` (need 20.9+) |
| npm | `11.17.0` |
| Vercel CLI | Installed globally (`npm i -g vercel`) → `65.11.0` |

`vercel whoami` first failed (**Logged out**). The workflow says: stop and ask Encio to log in. Encio ran `vercel login` in the terminal, completed the browser OAuth device flow, and whoami then returned `enciojustincarln-3396`.

**Why Encio had to log in, not the agent.** Vercel login opens a browser and ties the CLI to Encio’s account (`encio.justincarln@gmail.com`, hobby plan). An agent cannot complete that for him.

**Gate:** Node + npm + `vercel whoami` all succeeded. Phase 0 passed.

---

### Phase 1 — Scaffold Next.js in `web/`

**Idea.** The professor site will be a Next.js **App Router** app. We put it in `web/` instead of the repo root because this repo will later also hold `extension/`. Vercel should treat **`web/` as the project root**, not the whole CertificationSite folder.

We did **not** add Clerk, Drizzle, or a database client. [AGENTS.md](AGENTS.md) says provision Clerk and Neon **before** writing app code that depends on them. Those keys do not exist until Phase 3.

**What we created**

- `npx create-next-app@latest web` with TypeScript, App Router, Tailwind v4, ESLint, npm, no `src/` folder, empty template (no default marketing splash).
- Next.js **16.4.5**, React **19.3.0**.
- Placeholder page so `/` is not “Hello world”:
  - Title / heading: **Monitor**
  - Line of text: **Professor dashboard**
  - Colors from DESIGN.md: background `#010102`, text `#f7f8f8`
- `web/AGENTS.md` — Next.js 16 wrote this itself during `next dev`. Root AGENTS.md indexes it.

**Why the page is only plain text.** Phase 1’s job is “does Next.js run?” Real screens (sign-in, classes, roster) are Phases 5 and 8. If the homepage already looked like the mockup, it would be fake UI with no data.

**Gate (passed)**

- `npm run dev` in `web/` → http://localhost:3000/ returns **HTTP 200**
- `npx tsc --noEmit` clean
- Browser: heading Monitor, text Professor dashboard

**Git**

- Commit `6cfb297` — *Complete Phase 1 Next.js scaffold and pass the web/ test gate.* (lockfile, placeholder, diary-era docs updates, workflow pointer)
- An earlier commit on `main` had already added the raw `create-next-app` files under a short message; `6cfb297` finished Phase 1 and recorded the gate.
- Created private GitHub repo `imetsenku/CertificationSite` and pushed `main`.

**What is still missing after Phase 1:** login, database, classes, extension, dashboard. Expected.

---

### Phase 2 — Link Vercel

**Idea.** A **Vercel project** is the cloud bucket for this website: env vars, integrations (Neon, Clerk), and later deploys. `vercel link` from `web/` writes `web/.vercel/project.json` so CLI commands know *which* project we mean. We link **before** provisioning Neon/Clerk so those integrations attach to the right project.

**What we found**

- One team: `enciojustincarln-3396` (hobby). Encio’s personal Vercel team, not a company org.
- **Zero** existing projects, so there was nothing to pick. We created a new one.

**What we did**

- Created project **`certification-site`**
- From `web/`: `vercel link --yes --scope enciojustincarln-3396 --project certification-site`
- Linked as `enciojustincarln-3396/certification-site`
- Project id: `prj_p9nasf4GZkBxCvRquAThLDFK2Lwp`

The CLI also wrote `web/.env.local` with **`VERCEL_OIDC_TOKEN` only** (a Vercel identity token for local CLI, not the database). `.env.local` and `.vercel/` are gitignored. Never commit them. Never print secret values.

**Gate (passed)**

- `web/.vercel/project.json` exists and names `certification-site`
- `vercel project inspect --non-interactive` from `web/` matches that project

**Deploy note for later (not done yet).** Local link treats `web/` as the project root (correct, because we ran link *inside* `web/`). The GitHub repo root is `CertificationSite/`. When we connect Git for auto-deploy, set Vercel **Root Directory** to `web`. If we forget, Vercel will look for `package.json` at the repo root and fail.

**Still no database.** Linking ≠ provisioning. Neon and Clerk are Phase 3.

---

### Phase 3 — Provision Neon + Clerk

**Idea.** Create the real Postgres database and the real login service **on the Vercel project**, then pull their env key **names** into `web/.env.local`. We do this *before* writing Drizzle or Clerk code so `next build` and later phases talk to real credentials, not placeholders.

**Why Marketplace, not a random Neon/Clerk signup.** `vercel integration add` attaches the resource to `certification-site` and injects env vars for production, preview, and development. Billing stays on Vercel (hobby/free).

**What we did**

- Neon: `monitor-db`, billing plan **Free** (`free_v3`), region `iad1` (same as the Vercel sandbox). **Neon Auth off** (`auth=false`) — professors/students will sign in with Clerk, not Neon’s built-in auth.
- Clerk: `monitor-clerk`, billing plan **Hobby** (`hobby_2025_08`, $0/mo). No paid add-ons (MFA pack, B2B orgs, impersonation).
- Both needed Encio to accept Marketplace terms in the browser (Neon first, then Clerk). The CLI cannot accept legal terms.
- Added public Clerk route env vars: `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in` and `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up` (production, preview, development).
- From `web/`: `vercel env pull .env.local --yes`. File is gitignored.

**Gate (passed)** — key **names** only, never print values:

- `DATABASE_URL`
- `CLERK_SECRET_KEY`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`

Also present locally: the two Clerk URL vars, plus Neon’s extra Postgres aliases (`POSTGRES_URL`, `PGHOST`, …) and `VERCEL_OIDC_TOKEN`.

**What we did not do.** No `@clerk/nextjs`, no Drizzle, no `getDb()`, no sign-in pages. Those are Phases 4–5. The homepage is still the Phase 1 placeholder. Env files stay off git.

---

### Phase 4 — Schema + URL helper

**Idea.** Give Neon a real shape, and a pure function that turns a pasted NetAcad launch URL into a course `id=`. No login UI yet. Tables first, then the helper professors will use in Phase 5.

**Why lazy `getDb()`.** `neon(process.env.DATABASE_URL)` throws if the URL is missing. Next.js evaluates imports at build time, so a top-level `neon()` can crash `next build`. `getDb()` creates the client on first use only.

**Tables (PLAN.md names, in Neon after `drizzle-kit push`)**

| Table | What it holds |
| --- | --- |
| `profiles` | Clerk user id, role (`professor` / `student`), name |
| `classes` | Name, professor, join code, `netacad_course_id`, optional pasted URL |
| `enrollments` | Student ↔ class |
| `sessions` | Start/end, accumulated `active_seconds` |
| `events` | Typed flags + small JSON metadata |
| `video_progress` | Per student + video: ranges, watch %, skip count, max rate |

Event type names live in `web/lib/event-types.ts` so the extension can stay in sync later.

**URL helper** (`web/lib/netacad-url.ts`): host must be `www.netacad.com`; required query `id=`; `view=` and `tab=` are ignored for matching (view is returned but not used as the course).

**Gate (passed)**

- `npm test` in `web/`: 5/5 URL cases (valid launch URL, same id across two views, missing `id`, wrong host, invalid string)
- `npx tsc --noEmit` clean
- `npx drizzle-kit push` applied changes to `monitor-db`

**What we did not do.** No Clerk SDK, no `/sign-in`, no class create form. That is Phase 5.

---

### Phase 5 — Professor auth + class create/join

**Idea.** Website signup is a **professor**. Students will use the extension later. After sign-in, the professor names a class, pastes a NetAcad launch URL, and sees a join code plus the stored course `id=`.

**What we built**

- `@clerk/nextjs` v7 + `@clerk/themes` dark, `ClerkProvider`, `web/proxy.ts` protects `/classes`
- Pages: `/` landing, `/sign-in`, `/sign-up`, `/classes`
- First visit to `/classes` inserts a `profiles` row with role `professor`
- Create class uses `parseNetacadCourseId`, then saves `netacad_course_id` and a join code like `K7M-4QXP`
- Clerk light-theme text on a dark card was unreadable; we forced light ink and placeholders

**Gate (passed in browser)**

- Signed in as a professor → `/classes`
- Created **ITN 101 Introduction to Networks** with the PLAN launch URL
- Card showed join code **A4T-294G** and course id **abb5810f-a745-4fbd-a1c1-414f3335cadd** (`view=` was not stored as the course)
- Sign out → `/classes` redirected to `/sign-in`

Encio can also create his own professor account at `/sign-up`. The test class stays in Neon.

---

### Phase 6 — Extension skeleton

**Idea.** Students do not get a website. They load a Chrome extension, sign in (same Clerk project, role = student), join with the class code, and a background worker sends a heartbeat about every 10 seconds. Time is credited only when they are on the assigned NetAcad course, the tab is visible, the window is focused, and they are not idle.

**What we built**

- Shared credit rule: `web/lib/heartbeat.ts` (extension imports the same file)
- Ingest API: `POST /api/join`, `GET /api/enrollment`, `POST /api/events`
- `ensureStudent()` — extension signup creates a student profile; a professor account is rejected
- Chrome MV3 in `extension/`: popup (Clerk sign-in, consent, join code, status), service worker (idle ~60s, window focus, badge), content script on `www.netacad.com` (10s tick + warning toast)
- Heartbeats update `sessions.active_seconds`. Pause flags (`wrong_course`, `off_site`, idle, hidden, blur) go to `events`, not minutes. Interval is capped at 15s so a bad client cannot dump hours
- Stable unpacked ID pinned with a manifest public key (`extension/crx-id.txt`) and registered as a Clerk `allowed_origins` value

**Gate (passed)**

- `npm test` in `web/`: URL parse + heartbeat credit cases (matching + focused credits; unfocused / idle / hidden / wrong `id=` / off-site do not)
- Ingest against localhost + Neon: student joined **A4T-294G**; matching focused heartbeat wrote `active_seconds=10`; unfocused, wrong-course, and off-site did not add seconds
- Unpacked extension loaded in Chrome with ID `jjdkeghdadhdjjkgheajdlpnpcpbdjgg`

**How Encio loads it**

1. In Clerk Dashboard, open **Native applications** and enable **Native API** if the popup cannot sign in (`native_api_disabled`).
2. `cd extension` → `npm install` → `npm run build`
3. Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → select `extension/build` (not `extension/`)
4. Sign up in the popup with a **student** email (do not use the professor account). Check consent, join **A4T-294G**.
5. Open the assigned NetAcad launch URL (`id=abb5810f-a745-4fbd-a1c1-414f3335cadd`). Badge **ON** (green) only while that tab is visible, the window is focused, and you are not idle.

**Verified again (Encio asked us to test, not him)**

- Homepage `/` 200; `/classes` 307 when signed out; `/api/events` 401 without a token
- Neon has the student enrolled, `active_seconds >= 20`, and `window_blur` / `wrong_course` / `off_site` rows
- Popup Clerk text is readable (`rgb(247, 248, 248)` title, `rgb(138, 143, 152)` placeholder)
- Signed in as `phase6.student@example.com`, joined **A4T-294G**, popup showed class name + course id
- Opening `www.netacad.com` produced `POST /api/events` 200 from the extension (homepage has no matching `id=`, so time stays paused — that is correct)
- Fixes found while testing: join now sends the popup session token (background Clerk could not see the popup session); leaving NetAcad is detected from tab changes, not `pagehide` (that was firing on every lesson change)

**What we did not do.** No video skip/speed/watch % yet. No professor roster. Those are Phases 7 and 8.

---

### Phase 7 — Video hooks

**Idea.** Phase 6 only asked “is this student on the assigned course, focused, not idle?” Phase 7 asks **how they used the video**: skipped ahead, sped up, or actually watched. We still **warn and log**. We never pause, hide, or break the NetAcad player.

**What we built**

- Shared rules in `web/lib/video-metrics.ts` (extension imports the same file):
  - Skip = jump forward 5s or more over a span the student had not already watched (including a jump to the end)
  - Speed-up = `playbackRate` above 1.05×
  - Watch % = merge played ranges only while the tab is visible, not idle, playing, and ~1×
- `POST /api/events` now accepts `videoEvents` + `videoProgress`. Those rows are stored only when the tab’s NetAcad `id=` matches the class. A video POST **does not add minutes** (no `intervalSeconds`)
- Extension **0.7.0**: MAIN-world `player-main.js` (hooks `video` + shadow DOM + Video.js, `all_frames`, including Brightcove hosts). Isolated `video-tracker.ts` decides skip/speed/watch. Background posts the signal and shows the in-page toast on the top NetAcad frame (the player often lives in an iframe, so the toast cannot come from the iframe itself)
- Heartbeats still only tick from the **top** frame. Otherwise a Brightcove iframe would look “off site” every 10 seconds

**Gate (passed)**

- `npm test` in `web/`: URL + heartbeat + skip/speed/watch % (includes exact 5s jump and skip-to-end)
- `npx tsx scripts/phase7-gate.mts`: skip + warning + 1.5× rate stored; watch % 10; video-only POST added 0 minutes; wrong-course skip did not bump the assigned-course row
- Live NetAcad as **ironfist1224@gmail.com** on ITN 101: `npx tsx scripts/phase7-live-check.mts` → `video_skip`, `video_rate`, `warning_shown`, live `video_progress`
- Extension **0.7.4** (load unpacked `extension/build`)

**Signup popup bug (5 Nov).** Clerk’s Sign up link and `signUpForceRedirectUrl` both navigated to `popup.html`, so the popup reloaded and showed sign-in again. Extension **0.7.1** keeps sign-in/sign-up in memory (`routing: "virtual"` plus a router that never changes the popup address). The button is **Create a student account**. Reload Monitor on `chrome://extensions` or the old popup is still running.

**Clerk Dashboard vs Marketplace (5 Nov).** `monitor-clerk` was installed with Vercel `--no-claim`. [dashboard.clerk.com](https://dashboard.clerk.com) can look empty. Open it from the Vercel project **certification-site** → Integrations / Storage → Clerk → Open Dashboard, or `vercel integration open clerk` from `web/`. Do not create a second Clerk app.

**Device Intelligence blocked extension signup (5 Nov).** New Clerk instances turn **Require Device Intelligence checks** on. That loads `cdn.protect.clerk.com`, which a Chrome MV3 popup cannot run, so Clerk showed `actionBlocked` (“We couldn’t complete this request”, reference like `D0puf9to`). Encio turned that protection off. Student signup then worked: **`ironfist1224@gmail.com`**, joined **A4T-294G** / ITN 101. Popup **Paused** while the popup itself is focused (NetAcad tab is not) is correct.

**Heartbeat 401 after signup (5 Nov).** Popup showed signed-in + joined, then **Sign in with the extension first** on a NetAcad tab. Join stores a ~60s session JWT; the background worker could not refresh it because popup Clerk (UI) does not write the chrome.storage client JWT that `createClerkClient({ background: true })` reads. Extension **0.7.2** captures FAPI `Clerk-Db-Jwt`, keeps one background Clerk client, and drops `syncHost` on the FAPI host. Reload Monitor, open the popup once, then focus the lesson.

**Live skip missed, then passed (5 Nov).** After 0.7.2, speed landed first. A +5s NetAcad button did not, because `jump <= 5` was ignored and `timeupdate` during seek hid the skip. **0.7.3** counts a 5s jump and freezes time while `seeking`. Encio skipped 5–10s; live check then passed. **0.7.4** also treats `ended` as a skip when the student jumps to the end (some players fire `ended` instead of `seeked`).

**One-skip toast (5 Nov).** A single skip was stored; the warning often appeared only after several skips. The player lives in an iframe, and the toast waited for a 1–2s ingest POST. **0.7.5** shows the toast immediately on the top NetAcad frame for every skip/speed, then logs the event.

**Skip-to-end still no toast (5 Nov).** 0.7.5 painted the warning at the bottom-right of the NetAcad page, behind the Brightcove player. Dragging to the end also arrived as many 1s scrubs, so it never counted as one skip. **0.7.6** counts a jump-to-end (including drag and `timeupdate` before `seeked`), and shows the toast on top of the video. **0.7.7** shows that toast once (on the player), not also on the NetAcad page.

**Class code asked again after sign-out (5 Nov).** Join is stored in Neon, but sign-out wiped the popup copy, so Encio had to type **A4T-294G** every login. **0.7.8** loads the student’s classes on sign-in, shows them as a selection, and has **Join another class**. **0.7.9** paints the popup immediately; 0.7.8 waited on that fetch and left a black screen. **0.7.10** stops surfacing Chrome’s Clerk cookie permission error as the status line; the stored session token is enough. **0.7.11** answers Chrome CORS preflight on the ingest API (`Failed to fetch` had blocked heartbeats) and says tracking pauses while the popup is open. **0.7.12** puts the skip toast at the top center of the NetAcad page, not over the video. **0.7.13** moves Google sign-in out of the popup. Chrome reloads the popup on that redirect, so Continue with Google opens `/extension-auth` and hands a one-time ticket back to Monitor.

---

### Phase 8 — Professor dashboard

**Idea.** Phases 6 and 7 already store heartbeats, skips, and speed in Neon. The professor still only saw a join code. Phase 8 turns that into a roster: who is here, how they used the video, and a timeline of what was logged. The score is a signal. It does not lock NetAcad.

**How the score works.** Until a student starts a video, integrity is **—**. After that, the server mixes three parts: average watch % (50%), skip cleanliness `100 − 12 × skips` (30%), and speed honesty (20%: 100 at or under 1.05×, then 70, 40, and 10). Each wrong-course event subtracts 8, capped at 20. Round to an integer. **80–100** Solid, **50–79** Watch, **0–49** At risk. Idle, a hidden tab, and “last seen” do not move the score. Those already pause time.

**Why a new timestamp.** Credited heartbeats only added seconds to the open session. A student could study for an hour and the roster would still look stale, because we never stored “last heartbeat.” Each heartbeat now updates the enrollment: `last_seen_at`, `last_status`, and the lesson `view=` when there is one. Seen within 45 seconds stays live (Tracking, Idle, Paused, or Warning). Older than that is Offline, and we still show when the extension was last seen. `drizzle-kit push` wanted to rebuild a unique key by truncating `video_progress`, which would have deleted the Phase 7 skips. The three columns were added with `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` instead. Do not run `drizzle-kit push --force` on this database.

**What we built**

- Score: `web/lib/integrity.ts`. Roster math: `web/lib/dashboard.ts`. Queries: `web/lib/class-dashboard.ts`.
- `/classes` cards open `/classes/[classId]`. A student row opens `/classes/[classId]/students/[studentId]`.
- Roster: integrity bar, live status, lesson `view=`, today and total active time, skip count, speed-ups, lowest watch %, last seen. The page refreshes about every 15 seconds.
- Student page: the three score parts, the session timeline, and each video. A `blob:` player address is labeled **Player video** so the raw address is not the title.
- A professor only sees their own classes. Another professor’s class id is a 404.

**Gate (passed in the browser, signed in as Encio)**

- **ITN 201** (`TNU-ZW5Z`) roster showed **ironfist1224@gmail.com**, skip **1** in red, integrity **36 · At risk** (watch 14, one skip, speed 2.0×), and last seen updating while the extension was reporting.
- Student timeline included **Video skip logged** (“Jumped from 1s to 15s”) and **Playback sped up** (2.0×).
- **Introduction To Networking** has no students yet, and the roster says so.
- Opening the Phase 5 class id while signed in as Encio returns **404**. That class (`A4T-294G`) belongs to the **Phase5 Professor** test account. Its two students and their skips are still in Neon; they are not on Encio’s roster.

**Today vs total.** “Today” sums sessions that started on the current UTC day. A session that started yesterday keeps its minutes in the total only.

---

### Also this session (not a workflow phase)

Encio asked whether we already had a database, and why the page was only plain text. Answers: no database until Phase 3; plain text is the Phase 1 placeholder. Then we added this diary so future sessions and Encio have a readable history.

---

### Phase 9 — End-to-end

**Idea.** The pieces already worked on their own: a professor can make a class, a student can join, a skip is logged, and the roster can show it. Phase 9 asks whether that happens as one path, after the professor signs out and back in, and after the extension is loaded cold.

**What happened.** The agent signed Encio out of Monitor in Chrome and reached Google’s account chooser. Google then asked for the password. The agent stopped there. Encio took the rest of the steps himself: sign in, create a new class, remove and load the extension from `extension/build`, join as the student, skip a video on the assigned NetAcad course, and check the new class roster.

**Gate (passed, Encio confirmed).** He reported that the path works. The new class showed the skip flag. We did not write down a new join code; the pass is his confirmation of the workflow test.

**Why v1 stops here.** The planned professor site and student extension are in. Extra ideas (CSV export, lockouts, a student website, another browser) stay out until [PLAN.md](PLAN.md) changes and Encio asks.

---

## After v1

When Encio asks for a feature, update [PLAN.md](PLAN.md) first, then build only that.

---

## 6 Nov 2026 — popup Delete hides, it does not unenroll

**Idea.** Encio wanted a Delete button on each class in the student popup. A real unenroll would take the student off the professor roster and stop tracking. That is not what he asked for. Delete only hides the class in the extension. The enrollment row, sessions, events, and video flags stay.

**Why a timestamp, not a delete.** `enrollments.hidden_at` is null while the class is in the popup. Delete sets it to now. `GET /api/enrollment` skips those rows, so a reload of the extension does not bring the class back. `POST /api/join` with the same code clears `hidden_at`, so the student can open it again without creating a second enrollment (the unique student+class constraint would have blocked that anyway).

**What we did not do.** We did not run `drizzle-kit push --force`. That still wants to rebuild a unique key by truncating `video_progress`. The column was added with `ALTER TABLE ... ADD COLUMN IF NOT EXISTS hidden_at`. Professor dashboard queries still load every enrollment for the class, hidden or not.

**Extension 0.7.14.** Each class row in the popup has a Delete button. After the last class is hidden, the join form comes back, but consent is not asked again. Reload the unpacked extension from `extension/build` after the build.

---

## 6 Nov 2026 — integrity recovers from later videos and credited time

**Idea.** A skip early in the course used to freeze the score: skip count only went up, and speed used the all-time max rate. Encio also wanted time on the assigned course to help, because each NetAcad class has a recommended hour count and we already refuse to credit idle / unfocused / wrong-course time.

**What the score does now.** Still **—** until the first video (not 100%). Skip and speed are scored **per video**, and newer `updatedAt` rows weigh more, so a later clean watch pulls the bar up. Then we add **+10** for each **20%** of the class estimated hours the student has in credited `active_seconds` (five steps, **+50** at 100%). Time past 100% does not keep adding. `wrong_course` only counts the last 14 days.

**Professor input.** Create class now requires **Recommended learning time (hours)**. Existing classes have a Save field on the roster header — set it on ITN 201 so the live student can earn the time bonus. `classes.estimated_hours` was added with `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, not `drizzle-kit push --force`.

**Why idle is still safe.** The bonus uses the same credited seconds as the roster Total column. AFK, hidden tab, blur, and the wrong NetAcad `id=` never add those seconds.

---

## 6 Nov 2026 — quiz and exam leave watch

**Idea.** Encio does not want students searching Google or AI during a NetAcad module quiz or the final exam. Chrome cannot lock a tab or see a phone. What we can do is auto-detect those pages and log every tab/window leave for the professor, with an in-page toast. Same warn-and-log rule as skip/speed. Integrity does not change.

**Why headings, not the URL.** A quiz launch URL uses the same course `id=` and an opaque `view=` (Encio’s sample: `view=6daa396d-2f25-5f4e-a809-8a6bc53f3c3b`). There is no `tab=quiz`. `classifyAssessment` in `web/lib/assessment.ts` reads title and headings only (never question text). Module Quiz → quiz. Final / chapter / checkpoint / course exam → exam. Check Your Understanding, Packet Tracer, and labs are ignored.

**What a leave is.** Tab hidden, Chrome unfocused, left NetAcad, or a different course. Idle (thinking) is not a leave. The Monitor popup is not a leave. Walking to the next module while still focused is not a leave. We do not store the other site.

**Learned pages.** The first honest detection upserts `course_assessments` (NetAcad course `id=` + `view=` + kind + short title) with `CREATE TABLE IF NOT EXISTS`, not `drizzle-kit push --force`. Later heartbeats on that `view=` are treated as assessments even if a client omits the flag.

**Dashboard.** Roster status **On quiz** / **On exam** / **Left quiz**. New **Quiz leaves** column and “Quiz leaves today” stat. Student timeline: “Left quiz” / “Left exam” with the reason (tab hidden, Chrome unfocused, …). Time still credits while they stay on the quiz tab focused.

**Extension 0.7.15.** Reload unpacked `extension/build`. Toast immediately on leave. Badge stays green on the quiz, red after they leave.

**Tests.** `npm test` in `web/`: 72 passed, including classifier, leave overlay, and roster leave count. Live NetAcad tab-switch still needs Encio: reload 0.7.15, open the quiz URL, switch tabs, confirm toast + Left quiz on ITN 201.

---

## 6 Nov 2026 — unstick quiz after submit / next module

**Idea.** Detection was sticky: after answering a quiz, and even after opening another module, Monitor still said **On quiz**. Encio suggested a page refresh to reset. Refresh helps a leftover iframe, but NetAcad is a SPA — clicking the next module often does not reload — and the service worker plus learned `view=` rows survive a refresh.

**Why it stuck.** Three independent leaks: (1) any `h1`/`h2`/`h3` counted, so a sidebar **Module Quiz** kept matching on later lessons; (2) an iframe hint lasted 30s across `view=` changes; (3) ingest did `clientKind ?? learned`, so sending `null` still fell through to a stored quiz row, and a wrongly classified later module got upserted as a quiz too.

**What we changed.** Classify only the current lesson (title, `aria-current="page"`, main `h1`). Results/review copy (`your score`, `quiz results`, `review answers`) returns not-a-quiz. `view=` change and `pageshow` drop leftover hint/kind. Explicit `assessmentKind: null` beats `course_assessments`. We only learn a `view=` from that same view’s own classification.

**Extension 0.7.16.** Reload unpacked `extension/build`. Finish a quiz → Tracking (or the next lesson), not On quiz. Open the next module without refreshing → still not On quiz. Refresh on a real quiz → still On quiz.

## Facts later sessions should not lose

- Product name in the UI: **CertiSafe** (was Monitor). Repo/folder: **CertificationSite**. Vercel project: **certification-site**. GitHub: **imetsenku/CertificationSite** (private). Chrome extension toolbar icon is the existing upside-down V on the lavender square (`extension/icons/`). Students install from the class roster: download `/extension/certisafe.zip` (unzipped folder `certisafe`), Load unpacked, then the join code. Zip is built by `extension/scripts/pack.mjs`; do not change `crx-id.txt`.
- Vercel user/team: `enciojustincarln-3396` (hobby). Production host: `https://certification-site-self.vercel.app` (Hobby, $0). Root Directory: `web`. Framework: Next.js. SSO/Vercel Authentication is **off** so students can hit the ingest API and zip without a Vercel login. GitHub is **not** connected yet — Encio must add a GitHub Login Connection, then `vercel git connect`. Until then, deploys are `vercel --prod --yes` from the **repo root** (so `extension/` is uploaded). `pack:extension` uses `npm install --include=dev` because Vercel `NODE_ENV=production` would skip `esbuild`.
- Website code lives in `web/`. Extension lives in `extension/` (source in `src/`, load unpacked from `build/` after `npm run build`). Unpacked ID: `jjdkeghdadhdjjkgheajdlpnpcpbdjgg`.
- Track NetAcad only. Credit time on course `id=`. `view=` is timeline-only except quiz/exam recognition. Warn/log, never block the player or quiz. Current-lesson title / `aria-current` / main `h1` only — never scrape questions, sidebar leftovers, or other sites. Quiz ends on results, `view=` change, or reload.
- Neon resource: **`monitor-db`** (Free). Clerk resource: **`monitor-clerk`** (Hobby). Both connected to `certification-site`.
- `web/.env.local` is local-only. After Phase 3 it contains `DATABASE_URL`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, plus Clerk sign-in/up URLs. Check **names only**; never print values.
- Schema: `web/db/schema.ts`. Client: `web/db/index.ts` (`getDb()`). URL parse: `web/lib/netacad-url.ts`. Credit rule: `web/lib/heartbeat.ts`. Quiz/exam: `web/lib/assessment.ts`. Integrity: `web/lib/integrity.ts` (per-video recency + 14-day wrong-course window + time bonus; quiz leaves do not change it). Roster: `web/lib/dashboard.ts`. Enrollments also store `last_seen_at`, `last_status`, `last_view_id`, and `hidden_at`. Classes store `estimated_hours`. `course_assessments` stores learned quiz/exam `view=` rows (SQL `CREATE TABLE IF NOT EXISTS`, not `drizzle-kit push --force`). Popup Delete sets `hidden_at`; it does not remove the row.
- Dashboard: class card → `/classes/[classId]` roster → `/classes/[classId]/students/[studentId]`. Live if a heartbeat arrived within 45 seconds. Integrity is blank until a video starts, then later clean videos and credited time toward `estimated_hours` can raise it (+10 per 20%, cap +50). “Today” is the UTC day the session started. Encio’s classes: **ITN 201** `TNU-ZW5Z` (has the live student) and **Introduction To Networking** `UPG-E86G` (empty). `A4T-294G` belongs to the Phase5 Professor test account. Set recommended hours on existing classes from the roster header.
- Ingest: `POST /api/events` (Bearer Clerk session). Join: `POST /api/join` with `{ joinCode }`. Hide from popup: `POST /api/enrollment/leave` with `{ classId }` (does not unenroll). Phase 5 class join code **A4T-294G**. Live student: `ironfist1224@gmail.com`. Earlier gate student: `phase6.student@example.com`. Video ingest: `videoEvents` / `videoProgress`; skip >= 5s including skip-to-end; honest speed 1.05×. Assessment ingest: `assessmentKind` / `assessmentTitle` / `popupOpen`; explicit `null` beats learned `course_assessments`; event `assessment_leave` (15s dedupe). Extension version **0.7.18** talks to `https://certification-site-self.vercel.app` by default (localhost is fallback). Student zip path `/extension/certisafe.zip`. Phase 7 live check passed. Clerk Marketplace app is unclaimed — open from Vercel, not a empty dashboard.clerk.com list. Device Intelligence must stay off for extension signup.
- **v1 finished 5 Nov 2026.** Phases 0–9 passed. Phase 9 was confirmed by Encio after he ran the signed-out → new class → cold extension load → skip → dashboard path himself.
- Out of v1 unless PLAN.md changes: CSV export, required-minute lockouts, `view=` allow-lists (weekly module pinning), a student website, extra browsers. Quiz/exam leave watch is in.

---

## 11 Nov 2026 — CertiSafe name and extension icon

**Idea.** The product showed as **Monitor** in the header, browser tab, student popup, and Chrome tooltip. Encio renamed it to **CertiSafe**. The website already had the Linear-style upside-down V (white chevron on lavender). Chrome had no custom icon, so the toolbar was the default puzzle.

**What we did.** One string, `PRODUCT_NAME` in `web/lib/brand.ts`, is what the website wordmark, tab title, Google hand-off copy, popup headings, and generated manifest `name` / `default_title` use. PNGs 16 / 48 / 128 of that V mark live in `extension/icons/` and go into `extension/build` on `npm run build`. Popup heading stays text-only CertiSafe; the V is the toolbar / chrome://extensions picture.

**What we did not change.** Repo folder, Vercel project, Neon, Clerk, `monitor-extension` package name, and old diary phases still say Monitor where that was the name at the time. Mockup and website favicon were out of scope. Clerk’s dashboard display name is still whatever Marketplace created — rename it by hand if it should match.

**How to see it.** Reload the unpacked extension from `extension/build`. Professor pages should read CertiSafe next to the V. The Chrome toolbar should show the lavender square, not a puzzle.

---

## 11 Nov 2026 — student install zip

**Idea.** v1 could only reach a student who already knew how to Load unpacked from Encio’s laptop. PLAN already said the extension is a zip. The roster had a join code and no file.

**What we did.** `extension/scripts/pack.mjs` zips `extension/build` as a `certisafe/` folder into `web/public/extension/certisafe.zip` (same pinned ID; source maps left out). `npm run build` in `extension/` packs after compile. Vercel `web` build runs `pack:extension` so the production zip talks to the production site (`VERCEL_PROJECT_PRODUCTION_URL`), not localhost. Class roster shows numbered Load unpacked steps, the join code, and a download button. Class cards, landing, and sign-up point at that roster. No student website, no Chrome Web Store, no email invites.

**What a student does.** Unzip → `chrome://extensions` → Developer mode → Load unpacked → the `certisafe` folder → sign in as a student → paste the class code.

**How to see it.** `cd extension && npm run build`, then open a class roster and download the zip. Reload unpacked from `extension/build` (0.7.17).

---

## 13 Nov 2026 — Vercel Hobby production

**Idea.** Encio asked to deploy, first via Render if free. Render’s $0 web service sleeps after 15 minutes idle and takes about a minute to wake, which would drop student heartbeats. We stayed on the existing Vercel Hobby project (`certification-site`), which is $0 and already has Neon and Clerk.

**What we did.** Set framework **Next.js** and Root Directory **`web`**. First production build failed because `npm install` in `extension/` skipped `esbuild` (devDependency) on Vercel. `pack:extension` now uses `--include=dev`. Second deploy succeeded. Turned **off** Vercel SSO protection so `.vercel.app` is public (Clerk still guards `/classes`). Clerk sign-in loaded on production (monitor-clerk). `/extension/certisafe.zip` is `application/zip` and the packed extension’s API base is the production host, not localhost.

**GitHub.** `vercel git connect` failed: the Vercel account has no GitHub Login Connection. Auto-deploy on push is not on until Encio adds GitHub at vercel.com (account login methods) then we connect `imetsenku/CertificationSite`.

**How to see it.** Open `https://certification-site-self.vercel.app`. Sign in as professor. From 0.7.18, Load unpacked `extension/build` also talks to that host.

---

## 13 Nov 2026 — extension talks to production

**Idea.** The live site looked empty because Load unpacked from `extension/build` still sent heartbeats to `localhost:3000`. If Next was not running locally, the popup could not reach CertiSafe. The production zip already pointed at Vercel.

**What we did.** `PRODUCTION_WEB_URL` is `https://certification-site-self.vercel.app`. Local `npm run build` bakes that in as the API base (override with `API_BASE_URL` if you need localhost). The extension also retries localhost. Manifest host permissions include the production origin so Chrome will allow the fetch. Version **0.7.18**.

**How to see it.** `cd extension && npm run build`, then **Reload** CertiSafe on `chrome://extensions` (or Load unpacked `extension/build` again). Sign in as a student, join, open NetAcad. The production roster should update. Students can also re-download the zip after this is deployed.

---

## 13 Nov 2026 — Google sign-in hand-off from production

**Idea.** Continue with Google opened the live site, Clerk signed in, then “Almost done” told Encio to reload the extension. Opening the popup again showed Google. The background only accepted tickets from `localhost:3000`, so production `/extension-auth/done` was ignored and Chrome reported the port closed.

**What we did.** `onMessageExternal` now accepts `PRODUCTION_WEB_URL` as well as localhost. Extension **0.7.19**. Reload unpacked `extension/build` before trying Google again. Push to `main` so the roster zip matches.

---

## 13 Nov 2026 — student names on the roster

**Idea.** The class roster showed emails (`gerardarmani13@gmail.com`) because we never asked for a name at signup. Clerk stored no first/last name. `ensureStudent` copied that into `profiles.name` once and never updated it. Initials were the first two letters of the email.

**What we did.** Signup uses Clerk **first and last name** (enable that on User & authentication → User model). `displayName` lives in `web/lib/clerk-name.ts`. Heartbeats and `/api/enrollment` refresh `profiles.name` when Clerk has a person name, so Google names and later edits show on the roster without a migration. Existing students who only have an email see a **Your name** form in the popup before join/status; that writes Clerk then the server. Extension **0.7.20**.

**What Encio still does in Clerk.** Dashboard → User & authentication → User model → enable First and last name (Required if the toggle exists). Until that is on, SignUp will not show the fields and the popup save can fail.

**How to see it.** Reload unpacked `extension/build`. Open the popup as a student with no name yet, enter first and last, then check the class roster. New signups should get name fields on the Clerk form after the dashboard setting is saved.

---

## 13 Nov 2026 — popup auth layout

**Idea.** Student signup stacked Continue with Google and “Already have an account? Sign in” above Clerk’s Create your account form. Encio asked to drop Google and put the switch under the form.

**What we did.** The popup is email + password only. Clerk form first, then **Already have an account? Sign in** / **Create a student account** (`btn-secondary`). `/extension-auth` is still in the repo but the popup does not open it. Extension **0.7.21**.

**How to see it.** Reload unpacked `extension/build`. Open CertiSafe signed out: name, email, password, then Sign in under that.
