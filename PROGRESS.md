# Progress

Last updated: 2026-12-21

## Now
Working to the Christmas stability plan (users expected from about 23 December); game night is Saturday 19 Dec. Deployed: the reconnect fix and the rate-limit fix (PR #19). Work goes on `main`; this note is on `docs/progress` because `main` is the default branch.

**Guidance step 1 is committed and pushed (fc76e08, 14 Dec) but the PR is not opened or merged yet**: the shared `WhatNowBox`, `HowToPlay` panel and `SessionPrompt` (Start game and Start new game moved into the box for every game; `HostControls` now only holds End game), `howToPlay` required on all 19 game modules, Random Picker ("Pick for me") and Spin the Wheel wired to the box, stale "Press Start game below" lines removed from 9 game screens. Frontend only. Passed: `tsc`, `oxlint` (only the old `useRoom.ts` warning), 412 tests, `npm run build`, `npm run check:contrast`. NOT done: a look at it in a real browser or phone, and the point lines in How to play were checked against the engines' code (not a played round) for 17 of 19 games, not Trivia or Two Truths. Next: owner looks at it on a phone width, then open the PR on GitHub (`gh` is not installed) and deploy in a quiet window.

**Health check built and pushed (0eb42d5)** (`/healthz` no database, `/healthz/db` with a 5 s database check; `Services/DatabaseHealthCheck.cs`, `Program.cs`, runbook `docs/uptime-monitoring.md`). Checked locally: 200 on both, and 503 on `/healthz/db` with the database stopped; 12 API and rate limit tests pass. **Owner still has to**: create the external uptime monitor on `/healthz` and set Render's health check path to `/healthz` (steps and cost cautions in the runbook). Not done: a check on the real deployment.

**Guidance step 2 built and pushed (d7e79f3, 14 Dec)**: the "what now" box on the shared round screen (7 games: reveal and next buttons moved into the box, `HostBar` and the hidden status line removed there) and on Trivia (the referee note and the live status line replaced). Passed: `tsc`, `oxlint`, 412 tests. Not looked at in a browser. Games with the old `RefereeNote` still: Buzzer, Bingo, Forbidden Words, Sketch Guess, Guess Who, Two Truths, Story chains, Word Spies (step 3, dropped from the schedule).

**Merged and deployed (14 Dec, owner):** PR #20 is on `main` (b1604af): guidance steps 1 and 2, the referee tests and the health check. Checked from outside: `https://random-room.onrender.com/healthz` and `/healthz/db` both answer 200, and the live bundle contains the new "What to do now", "How to play" and "Pick for me" text. Not checked: how the new screens look on a phone, or a smoke test of a full game on the live site (owner said done merging and deploying; I did not see a smoke test).

**Still open before Saturday 19 Dec:** (1) smoke test on the live site: start, play a round, reload mid-game; (2) Render health check path is set to `/healthz` (owner screenshot, 14 Dec); an UptimeRobot monitor on `/healthz` was created 14 Dec (5-minute checks, first check 235 ms, status still "Preparing" in the screenshot); its first real alert fired 14 Dec ~22:33 (GMT+3): four regions saw `404` on `HEAD /healthz` for about 40 s and UptimeRobot's activity log shows the alert email was sent, so the alert path works. The monitor stayed Down (404) for 8+ minutes while `HEAD` and `GET /healthz` answered 200 from my side, and `/healthz.` (with a trailing dot) answers 404 on the live site, so the monitor's URL almost certainly ends in a dot (it was probably copied with the full stop from the setup instructions). It was NOT a deploy overlap. A second monitor, named `random-room.onrender.com` but with the URL `https://random-room.onrender.com/healthz` (no dot), is Up (owner screenshot, 14 Dec: up 15 min, 100%, 5-minute checks), so the uptime monitoring works. the old dotted monitor was deleted by the owner (14 Dec), so only the working one remains; (3) second-network rate-limit check; (4) Fri 18: review the East Africa trivia, try a database restore; (5) by 21 Dec: "if it breaks" notes and the hosting decision. Feature freeze is Thu 17 Dec: fixes only from now.

**21 Dec:** guidance step 3 (the what-now box on the last 8 game screens, plus the Two Truths focus fix) is built on branch `feat/guide-the-player-step-3` (pushed, not merged or deployed): 412 frontend tests, `tsc`, `oxlint`, `npm run check:contrast` and `npm run build` pass; backend 796 tests pass on `main` (frontend-only change). Not looked at in a real browser or phone. Owner decision: merge before the Christmas users (it breaks the 17 Dec feature freeze) or after. The "if it breaks" notes are in `docs/if-it-breaks.md`. Still the owner's: a phone-width look, a live smoke test (start, play a round, reload mid-game), the second-network rate-limit check, and the hosting decision. No game-night notes found (mail checked 21 Dec: no downtime alerts).

**Start here next time**
1. Guidance steps 1 and 2: merged and deployed (see above); still waiting for a phone-width look and a live smoke test.
2. Finish the live limit check with a second network. Checked live from one computer: exactly 20 sign-ins accepted in each of 4 minutes, and faked address headers got nothing new. Not checked: another network gets its own allowance. A phone hotspot does not count (same address as the computer); use a second phone on its own mobile data, or put the computer on a different network.

For the load test (from the review): every hub connect or disconnect pushes a snapshot to everyone online in the room (`RoomNotifier.PublishAsync`), so a restart costs about N squared pushes per room of N.

Accepted for now: a seat reset or room deletion missed while offline is noticed up to about 30 s after reconnecting starts, and shows the 'expired' message.

**Schedule agreed 2026-12-14 (owner):** real-phone game night is Saturday 19 Dec, in the evening.
- Mon 14 to Tue 15: guidance step 1, referee tests.
- Wed 16: guidance step 2 if small; health check and uptime alert; second-network rate-limit check.
- Thu 17: feature freeze; deploy and quick smoke test.
- Fri 18: buffer; review the East Africa trivia; try a database restore.
- Sat 19 night: game night on real phones; note everything that breaks.
- Sun 20 to Mon 21: fixes only; final deploy; short "if it breaks" notes; hosting decision.
- Dropped (owner agreed): guidance steps 3 and 4, and the load test unless Friday has room.

Spin the Wheel "pick before the spin" mode: decide after 12 December. SQL logging change: on hold (owner).

Hosting (owner): pay for an always-on instance only if people are really using it, otherwise stay free. Decide by 21 Dec.

## Next (in this order, and why)
0b. Production smoke test gaps, worth a later pass: a player's screen in a real browser, a reload in the MIDDLE of a game, Buzzer with the toggle disabled in the UI, the players' "host deleted this room" screen, rotation and zoom, and a true cold start.
0d. **Small copy and form findings from the smoke test**: (a) DONE in 01e3790: the "Play in the next game" hint now says it applies from the next game; (b) DONE in 01e3790: the host's own field is labelled "Your name (host)" instead of "Player 1"; (c) still open, low value: with the host plus one name typed the counter says "Add 1 more", correct but easy to misread. **Owner decision still open:** Chrome offers to save the PIN in its password manager (the field is `type=password inputMode=numeric autoComplete=off`, which Chrome ignores). Keep it (convenient, but a PIN then sits in the browser's store, risky on a shared phone) or stop it (needs a masked text field, which changes how screen readers announce it)?
1. **Item 3 follow-up**: DONE and pushed (64d1df8) in `backend/RandomRoom.Tests/RefereeHostTests.cs`: one test per game that the referee is not locked out of any control action (hand-written list, independent of `RefereeActions`). 133 tests in that class pass. Not checked: that the test fails when an action name is mistyped (no mutation run, by the owner's testing rule).
2. **Quick wins, frontend only, no migration** (S each; can go in any gap):
   - **K1 Podium end screen**: top 3, ties share a place, honours reduced motion. Reuse the ranking rule in `frontend/src/lib/ranking.ts`; item 8 will reuse the same placings, so settle the tie rule here.
   - **K6 Colour plus shape on answer buttons**: not colour alone (helps accessibility, which we already require). Check contrast with `npm run check:contrast`.
3. **Item 6 "Change game"** (M, no blockers: item 5 is merged): the "play again or choose another game" panel. Prerequisite from the review: read the game from the session everywhere and update `Room.GameType` and the session together. Do this before the new games, because more games only matter once a room can switch between them.
4. **Item 7 "Add a player"** (S-M, only if wanted): lets small rooms pick games with higher minimums such as Word Spies.
5. **Item 8 "Tonight's scoreboard"** (M): combine placings, not points. Needs the scoring rule and reset scope from the owner. Reuses K1's tie rule.
6. **K8 Between-question leaderboard and a host results report** (S-M): first check what the screens already show; the report can read the stored results item 8 adds. (K8 comes from memory of Kahoot, not from the research.)
7. **Trivia v2** (M), grouped because they share the Trivia setup and answer path (setup is now per session):
   - **K5 Typed answers** (reuse the answer matching already used in Name That; decide spelling tolerance).
   - **K2 Optional scoring modes**: "accuracy only" (today) stays the default; opt-in speed bonus and opt-in streak. Time is measured by the server, so a slow connection loses points: OFF by default, and the setup form must say so. Extend the server-facts contract tests for any new limit.
8. **New games, one at a time** (M each): **K3 Slider** (guess a number, closest wins) first, then **K4 Puzzle** (put answers in order; decide partial credit). Each needs an engine with `RefereeActions` and `MinPlayersWithReferee`, a frontend module, tests, the server-facts fixture, and an end-to-end bot strategy.
9. **Item 9 "Next-game vote"** (M, needs item 6): richer once there are more games to vote between.
10. **K7 Team scoring beyond Word Spies** (L, design decision first): team totals and a team scoreboard in more games; builds on the referee/participant model and item 8.
11. **Any gap:** items 10 to 13 (hand-over, new-version banner, host status view, reuse a past setup), and the older gaps in `Gaps_Bugs.md`.
12. **Before inviting real users:** item 15 (review the East Africa trivia pack, load test about 50 rooms of 8, real phones with a screen reader, backups). Item 1 (`GET /api/games`) and item 14 (spectator link) only if asked for.

## Decided not to borrow from Kahoot (and why)
- Open game PIN and nickname generator: our invite-only seats are a deliberate security choice (Gaps_Bugs G1).
- Image-heavy "pin it" questions and background music: bandwidth cost for slow connections.
- Confidence mode: low value for the extra rules to explain.
- Speed and streak scoring are allowed only as opt-in: Kahoot users ask to switch them off, a Kahoot staff comment says the streak bonus should be off by default, and speed scoring conflicts with our low-bandwidth and fairness rules (the Buzzer already favours the faster connection).

## Done recently
- 2026-11-28: a Buzzer host is always recorded as a referee (c375fbf, PR #15, deployed).
- 2026-11-28: Neon password changed and Render redeployed (owner). Invite-card layout and copy fixes merged (PR #14).
- 2026-11-01: items 1 to 5 merged to `main` via PRs #10, #11, #12 (shuffle and contract tests; bot end-to-end tests; referee host; host chooses to play; sessions own their game type and setup). Backend 771 and frontend 397 tests passed at the last check.
- 2026-11-01: Kahoot research finished (sources in the chat; official Kahoot support pages returned 403, so exact scoring numbers and question limits are unconfirmed).

## Open questions / blockers
- Production logs print every SQL statement (EF Core command logging at Information, seen in the Render deploy log). Quieten it to Warning in `appsettings.json`? Owner to decide.
- Wanted at all? Item 1 (`GET /api/games`), item 7 (add a player), item 14 (spectator link).
- Neon's free database sleeps when idle and the Render free instance spins down: expect a slow first request after a quiet spell. Deploys are manual, so the old and new versions may overlap briefly; deploy in a quiet window.
- Scoring rule and reset scope for item 8; tie rule for K1.

## Context to remember
- Tests need Postgres. Ports 5433 and 5434 are now other projects' containers (the old `randomroom-pg-test` on 5434 cannot start), so start a throwaway one on 5435: `docker run -d --rm --name randomroom-pg-test2 -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:5435:5432 postgres:16` (if Docker Desktop is off, use `docker --context default run ...`). Use `DOTNET_ROOT=/usr/share/dotnet RANDOMROOM_TEST_SERVER="Host=localhost;Port=5435;Username=postgres;Password=postgres;Database=postgres"` and `dotnet test backend/RandomRoom.slnx --filter "Suite!=Nightly"`.
- Refresh the contract fixture after a deliberate change: `UPDATE_SERVER_FACTS=1 dotnet test backend/RandomRoom.slnx --filter ServerFactsTests`.
- Repo-wide `dotnet format` exits 2 because of 3 old xUnit warnings in Buzzer/Bingo/RoundGame tests; check formatting with `--include` on touched files.
- `gh` is not installed: open PRs on GitHub. Merged branches are redundant and can be deleted on GitHub.
- This file was the build-phase checklist before; everything below the line is that older content, unchanged. This tracker block is uncommitted working notes.

---

## Summary (updated at the end of each phase)

**Status: Phase 1 (design overhaul) done. Phase 2 (shared primitives) done. Phase 3 (games): every game in the brief is built as a registered plugin, see the checklist. Nothing is blocked.**

**Built (19 games, all registered plugins with backend and frontend tests):** Random Picker, Trivia, Would You Rather,
This or That, Most Likely To, Never Have I Ever, Survey Showdown, Two Truths and a Lie, Guess Who Wrote It, Name That
Song or Movie, Spin the Wheel, Buzzer Round, Bingo, Fill-in Stories, One-Word Story, Fortunately/Unfortunately, Word
Spies, Forbidden Words, Sketch Guess.

**Blocked:** nothing.

**Limitations:** the buzzer favours the faster connection; Sketch Guess drawing is pointer-only and an abnormally
ended session leaves its last round's strokes in the state row; timers are checked lazily when a client sends `tick`;
built-in content is English only.

**Suggestions:** a background sweeper for expired rounds, a keyboard-drivable drawing mode, localized content banks,
end-to-end browser tests against a real API.

Run 1 could not build the backend (NuGet was unreachable). Run 2 has NuGet, so the backend compiles and its tests
run against a real Postgres. Every game below is a full plugin: backend engine, frontend module, tests on both sides.

## Environment notes

- Installed: `dotnet-sdk-10.0` (apt), `@fontsource-variable/fraunces` (npm). Postgres 16 was already present;
  started on port 5433 with throwaway credentials. `.env` was created locally and is git-ignored.
- Not possible: `dotnet restore` / `dotnet test` / `dotnet ef` (NuGet blocked), Docker daemon (none).
- Screenshots: Playwright with the preinstalled Chromium against the Vite dev server, with the API and the
  SignalR handshake mocked at the network layer (no backend could run). Layouts were checked at 360px and 1280px
  and `document.documentElement.scrollWidth` was asserted equal to the viewport width on the main screens.

## Baseline (before any change)

| Check | Result |
| --- | --- |
| `npm run lint` | 1 warning (`react/set-state-in-effect` in `useRoom.ts`), pre-existing |
| `npm run build` | passes, JS 90.6 kB gzip |
| `npx vitest run` | 8 tests pass |
| `dotnet test` | could not run (NuGet blocked) |

## Checklist

| Item | Status | Note |
| --- | --- | --- |
| Environment bootstrap | done | Postgres 16 on 5433, .NET 10 SDK, npm ci |
| Phase 1: design overhaul | done | Wordmark hero + persistent header, stepped create flow, categorized picker, per-game accents, states, motion, a11y |
| Phase 2: shared primitives | done | Per-viewer snapshots, generic state/entry tables, phase guard, server timer, answer matching, content banks, round engine + shared round screen and setup form. See `DECISIONS.md` |
| Would You Rather | done | backend + frontend tests, smoke-tested against the running API |
| This or That | done | backend + frontend tests, smoke-tested against the running API |
| Most Likely To | done | backend + frontend tests, smoke-tested against the running API |
| Never Have I Ever | done | backend + frontend tests, smoke-tested against the running API |
| Family Feud-style (Survey Showdown) | done | individual scoring, board only sent at reveal |
| Trivia upgrades (categories, bank, time limit) | done | additive: two nullable columns, starter bank of 30, server-checked per-question deadline; all original trivia tests still pass |
| Two Truths and a Lie | done | custom engine on the shared primitives; the lie is only ever in the storyteller's own payload until the reveal |
| Guess Who | done | text facts only; authorship only in the author's own payload until the reveal; guess progress is a count, not a per-player list (a list would single out the author) |
| Song/Movie intro guessing (Name That) | done | host clues plus optional https link (new tab, no iframe); host-set accepted answers marked server-side; first correct by receipt order gets a bonus |
| Spin the Wheel | done | server picks the segment (scripted random in tests); client only animates, no motion under reduced-motion; host awards a point per spin; built-in bank of 30 tops the wheel up to 8 |
| Buzzer | done | first buzz decided by one atomic UPDATE (`TryClaimInPhaseAsync`), outside the session lock; host judges so needs 3 players; wrong answer locks the player out; 30 built-in prompts. Race tested with 3 concurrent contexts and 3 concurrent HTTP requests |
| Bingo | done | 5x5 cards, distinct per player, dealt server-side and sent only to their owner; server draws the call order; marks must be called items; claims are checked against real lines; concurrent claims give one winner. 40 built-in words |
| Mad Libs (Fill-in Stories) | done | round engine + `ViewPromptFor` hook (additive); blanks shared out by player order, story text only sent at reveal; words rendered as plain text; 30 built-in stories |
| One-word story | done | shared turn-based `StoryChainEngine` (rules injected); one word per turn validated server-side; 30 built-in openers; contributions scored 1 each |
| Fortunately/Unfortunately | done | same engine; server adds the alternating lead-in and strips a typed one; each entry records its own lead-in so skips do not shift it; 30 built-in openers |
| Codenames-style (Word Spies) | done | teams dealt at random, one spymaster each; key only in spymaster payloads (everyone once over); assassin and all rules server-side; leak tests over every role and the public view; 132 built-in words |
| Taboo-style (Forbidden Words) | done | card only in the describer's and judge's payloads (leak-tested across every role and the public view); judge (next player) or host flags; server matches guesses, caps guesses per round, server-checked timer; 40 built-in cards |
| Pictionary-style (Sketch Guess) | done | word only in the drawer's payload (leak-tested for every role, the public view and the preview); stroke, point, batch and total caps plus a per-drawer rate limit enforced server-side; drawing kept only for its round; atomic first-correct-guess wins under concurrency; 105 built-in words; canvas frontend with pointer events, palette, pen sizes, undo, clear |
| Full-diff review | done | Checked for hidden-info leaks (per-role tests on every hidden-info game), secrets, committed env files and stray tool-identity text: none found. Only the three run-1 commits carry a different author (see Summary) |

## Phase 1 verification

- `npm run lint`: 1 warning, the pre-existing one. `npm run build`: passes, JS 95.1 kB gzip (fonts self-hosted, latin subset 37 kB).
- `npx vitest run`: 26 tests pass (18 new: Scoreboard, ranking, player-count rules, GamePicker with 20 games, create flow).
- `npm run check:contrast`: 44 text and non-text pairings pass WCAG AA (script reads the real tokens from `index.css`).
- Screenshots: `docs/screenshots/`.
