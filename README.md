# CertiSafe

A professor website plus a Chrome extension that shows whether students are actually studying on **Cisco NetAcad** (`www.netacad.com`) — not clicking through videos or leaving quizzes.

Live site: [https://certification-site-self.vercel.app](https://certification-site-self.vercel.app)

Students do **not** get a website. Professors sign in on the site. Students load the extension, join with a class code, and keep NetAcad open.

## What it tracks

Time is credited only when **all** of these are true: on NetAcad, the launch URL `id=` matches the class course, the tab is visible, the window is focused, and the student is not idle.

The extension also logs video skips, speed-up, watch %, and leaving a module quiz or exam tab. It **warns and logs**. It does not pause, hide, or break the NetAcad player.

It never copies course files, never takes screenshots, never reads passwords, and never scrapes quiz questions or answers.

Honest limit: a student can use another browser, a phone, or uninstall. The roster shows **extension last seen**.

## For professors

1. Open the live site and create a professor account.
2. Create a class: name, paste any NetAcad launch URL from the assigned course, recommended hours.
3. Open the roster. Copy the **join code** and **Download CertiSafe.zip**.
4. Send students the zip and the join code.

The roster shows live status, integrity, today/total time, skips, speed, watch %, and quiz leaves. A student row opens a timeline.

## For students

1. Download `CertiSafe.zip` from your professor (class roster). Unzip it. You should get a folder named `certisafe` that contains `manifest.json`.
2. Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → select that **folder** (not the zip).
3. Open the CertiSafe icon. Sign in as a **student** (not the professor account).
4. Paste the class join code.
5. Study on the assigned NetAcad course with that tab visible and Chrome focused.

Google sign-in opens a browser tab, then you reopen the popup.

## Repo layout

```
web/          Next.js professor dashboard + ingest API (Vercel root)
extension/    Chrome MV3 extension (source in src/, load unpacked from build/)
PLAN.md       Product rules
```

Stack: Clerk (auth) + Neon Postgres + Drizzle. Website signup = professor. Extension signup = student.

## Local development

Need Node 20.9+, a Vercel login, and `web/.env.local` from `vercel env pull` (never commit it).

```bash
cd web
npm install
npm run dev
```

```bash
cd extension
npm install
npm run build
```

Then Chrome → Load unpacked → `extension/build`.

By default the extension talks to production (`https://certification-site-self.vercel.app`). To hit local Next instead:

```bash
cd extension
$env:API_BASE_URL = "http://localhost:3000"   # PowerShell
npm run build
```

`cd web && npm test` runs the URL, heartbeat, video, integrity, and quiz tests.

Pushes to `main` deploy production. Vercel **Root Directory** must stay `web`.
