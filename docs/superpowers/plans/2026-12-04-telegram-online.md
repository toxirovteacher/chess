# EduNest Chess — Telegram login, sync and online games (Phases 3–4)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Learners sign in with Telegram (automatic in the Mini App, one button on the web), their progress follows them, and they play rated live games against each other.

**Architecture:** One Supabase Edge Function `chess` (project `edunest`) is the only door to a private `chess` schema (RLS on, no client policies). It verifies Telegram signatures, issues a signed session token, validates every move with chess.js and runs the clocks. After each change it broadcasts the game state on Supabase Realtime (`game:<id>`, `user:<id>`); the browser listens with a tiny websocket client and falls back to polling. The same function is the bot's webhook and configures the bot (webhook, menu button, commands) itself on first use.

**Spec:** EduNest Chess — plan (approved 2026-12-04), sections "Playing each other", "Telegram Mini App", "Safety".

## Global Constraints
- Bot token only in the `TG_CHESS_BOT_TOKEN` secret; session and webhook keys are derived from it (HMAC), never stored in code.
- Database reachable only through the function (service connection `SUPABASE_DB_URL`).
- Time controls: 1, 3, 5, 10 minutes, no increment. Clocks start after each side's first move. Ratings start at 1200, Elo K=32, separate for bullet (1 min), blitz (3, 5), rapid (10).
- Friend challenges are unrated; matchmaking games are rated.
- UI stays chess.com-simple: one big "Play" choice, time chips, no extra settings.

## Review Focus
1. A player whose clock runs out while the tab is closed — the opponent's client claims the win; the server re-checks the clock.
2. Two moves sent for the same ply (double tap, two tabs) — the second is rejected by the ply check.
3. Realtime blocked or dropped — polling every 3 s keeps the game going.
4. Expired or forged session token — the function answers 401 and the site signs out quietly.
5. Abort before both sides moved — no rating change.

### Task 1: Schema `chess` (players, progress, games, queue, meta, reports) — migration.
### Task 2: Edge Function `chess` — auth (WebApp initData, Login Widget), me/sync, queue, challenge, move, flag, resign/abort, leaderboard, report, bot webhook + self-setup. Pure helpers unit-tested in Node (`tests/server.test.mjs`).
### Task 3: Site — `js/net.js` (API + session), `js/rt.js` (Realtime client), sign-in on Profile/Online, progress sync, pages `online` and `game`, Home "Play online", CSP update.
### Task 4: Verify (unit tests, headless browser smoke without network, function logs after deploy) and push.
