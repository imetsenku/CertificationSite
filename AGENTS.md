# AGENTS.md

Always-on index. Do **not** read other markdown unless the table says you need it. Do not paste those files into chat unless Encio asks.

## Status

**Building.** Follow [WORKFLOW.md](WORKFLOW.md). One phase at a time. Do not start the next phase until that phase’s **Test** gate passes. If a gate fails, stop and fix it.

## Docs

| File | What it is | Read when |
| --- | --- | --- |
| [AGENTS.md](AGENTS.md) | This index + hard constraints | Always (already loaded) |
| [WORKFLOW.md](WORKFLOW.md) | Gated build order and tests | Implementing, or deciding what to do next |
| [PLAN.md](PLAN.md) | Product and architecture source of truth | Changing product behavior, implementing, or answering how a feature should work |
| [DESIGN.md](DESIGN.md) | Linear-inspired visual language (tokens, type, components) | Writing or changing UI. Do not load for non-UI work |
| [mockup/](mockup/) | Static HTML preview of the professor site in Linear style | Reviewing visual direction. Not the product — do not treat as `web/` |

When you add a new `.md` file, add a row here. Keep this file short.

## Hard constraints (do not violate)

- Track **NetAcad only** (`www.netacad.com`). No other sites, screenshots, keylogging, clipboard, NetAcad passwords, or course-content scraping.
- Warn the student and log the event. Do not block or break the NetAcad player.
- Credit time only if all of: on NetAcad, launch query `id=` matches the class course, tab visible, window focused, not idle.
- Match the **course** (`id=`), not the lesson (`view=`). `view=` is timeline-only.
- v1: Chrome Manifest V3, load-unpacked. Professor uses the website; students use the extension. Same Clerk project when implemented.
- Honest limit: a student can use another browser or uninstall. Surface **extension last seen**.
- Provision Clerk and Neon **before** writing app code that depends on them.

## Layout

```
web/          Next.js App Router — professor dashboard + ingest API (Vercel)
extension/    Chrome MV3 — after Phase 6
PLAN.md       Product source of truth
WORKFLOW.md   Build order + test gates
AGENTS.md     This file
```

Stack: Clerk + Neon Postgres (Vercel Marketplace) + Drizzle.

## Code style

- TypeScript. Keep extension and web API event types in sync.
- Aggregate heartbeats server-side. Do not store every video `timeupdate`.
- Small named modules, not one giant content script. No secrets in the repo (`vercel env pull`).
- Do not add CSV export, required-minute lockouts, module `view=` allow-lists, a student website, or extra browsers unless PLAN.md is updated first.
