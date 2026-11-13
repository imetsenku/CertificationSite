# Build workflow

One phase at a time. **Do not start the next phase until the current Test gate passes.** If a gate fails, stop, fix that phase, re-test. Do not scaffold `web/` until Phase 0 passes. Do not write Clerk/Neon app code until Phase 3’s env keys are present.

**v1 complete** (5 Nov 2026). Phases 0–9 passed. After v1, quiz/exam leave watch and student install zip are in [PLAN.md](PLAN.md). Do not start other new work until Encio asks and PLAN.md is updated.

## Rules

- Follow [PLAN.md](PLAN.md) for product behavior. This file is only the build order.
- Never print secret values.
- After a UI change, verify in the browser (not a screenshot-only check).
- After an API/schema change, run the listed command and record pass/fail.
- Do not add CSV export, lockouts, `view=` allow-lists, a student website, or extra browsers.

## Phases

### 0 — Preflight

- Node 20.9+, npm, Vercel CLI installed and logged in (`vercel whoami`).
- **Test:** those three commands succeed. Stop and ask Encio to `vercel login` if whoami fails.

### 1 — Scaffold Next.js in `web/`

- App Router, TypeScript. No Clerk, Drizzle, or DB client yet.
- Root of the Vercel project is `web/`.
- **Test:** `npm run dev` in `web/` serves `/` with HTTP 200. `npx tsc --noEmit` is clean.

### 2 — Link Vercel

- `vercel link` from `web/` (confirm team/project with Encio if more than one).
- **Test:** `web/.vercel/project.json` exists. `vercel project inspect --non-interactive` from `web/` matches that project.

### 3 — Provision Neon + Clerk

- `vercel integration add neon` then `vercel integration add clerk` (or dashboard if CLI hands off).
- `vercel env pull .env.local --yes` from `web/`.
- Add `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in` and `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up` if missing.
- **Test:** `.env.local` has `DATABASE_URL`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (names only). Do not continue if any is missing.

### 4 — Schema + URL helper

- Drizzle schema from PLAN.md (`profiles`, `classes`, `enrollments`, `sessions`, `events`, `video_progress`).
- Lazy `getDb()` (no top-level `neon()` so `next build` does not crash).
- Pure function: paste NetAcad URL → extract `id=` (ignore `view=` / `tab=`).
- **Test:** unit tests for URL parse (valid launch URL, missing `id`, wrong host). `drizzle-kit push` against Neon succeeds.

### 5 — Professor auth + class create/join

- Clerk on the website: signup = professor. Sign-in, class list, create class (name + paste URL), show join code.
- **Test in browser:** sign up → create class with a real launch URL → join code and stored `id=` visible. Sign-out cannot open `/classes`.

### 6 — Extension skeleton

- Chrome MV3 in `extension/`: popup sign-in (student), class code, consent, 10s heartbeat, idle/focus, course-`id` match.
- Shared event types with `web/`.
- **Test:** load unpacked; join the class from Phase 5; heartbeat appears in DB only when on matching NetAcad `id=` and focused.

### 7 — Video hooks

- `all_frames` + MAIN-world script. Skip, speed, watch %, in-page warning. Do not block the player.
- **Test on a live NetAcad lesson Encio can open:** skip ahead → warning + `video_skip` event. Speed > 1x → `video_rate`. Watch % only while visible, not idle, ~1x.

### 8 — Professor dashboard

- Roster, live status, totals, skip/speed counts, integrity bar, student timeline.
- Integrity from PLAN.md (no lockout).
- **Test in browser:** Phase 5 class + Phase 6–7 student → roster shows that student, skip flag, integrity drop, timeline row.

### 9 — End-to-end

- Full path: professor creates class → student joins → skip a video → dashboard shows the flag.
- **Test:** that path works on a cold load of the extension and a signed-out then signed-in professor.
- **Passed (5 Nov 2026):** Encio ran this himself and confirmed it works.
