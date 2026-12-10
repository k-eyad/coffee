# Coffee

Personal offline-first study and focus planner: installable PWA, Arabic RTL UI, plain HTML/CSS/JS (ES modules), no build step, no dependencies. Hosted on GitHub Pages at https://k-eyad.github.io/coffee/ from `main` (root).

The product spec is `SPEC.md` in the repo root. It is gitignored (it contains personal details and the repo is public), so it exists only on the owner's machine. Read it before starting a phase; if it is missing, ask the user.

## Working agreement

- Talk to the user in Arabic. Write code, identifiers, comments and commit messages in English.
- Work phase by phase (SPEC §9): short plan → implement → `node --test` → update `CLAUDE.md`, `README.md`, `CHANGELOG.md` → commit → push to `main` → Arabic phone checklist (5–10 items) → stop until the user replies «كمل».
- Never force-push or rewrite history. git has no credential helper here; push through the logged-in `gh`:
  `git -c credential.helper='!gh auth git-credential' push origin main`

## Commands

- Tests: `node --test` (zero dependencies; files are `tests/*.test.js` so Node discovers them).
- Local server: `python3 tools/serve.py` → http://localhost:8000. It sends `Cache-Control: no-store` (plain `python3 -m http.server` lets the browser keep stale modules). The service worker still serves its own cache: after editing, unregister it and clear the `coffee-v*` caches (or bump the version) before reloading.
- Icons: `tools/make_icons.sh` regenerates the PNGs from `icons/*.svg` (ImageMagick + librsvg).

## Architecture

Data flow: views read `getState()` and re-render on `subscribe`; user actions call models; models write IndexedDB first (`db.write`, one transaction, strict durability) and then mirror into the state (`models/repo.js`). Business rules live in pure `logic/` modules with tests.

- `index.html`: CSP meta, static tab bar and «+» button (Arabic text for first paint, re-applied from i18n via `data-i18n`), `#toasts`, `#banners`, `js/boot.js` (classic script: theme before paint), `js/app.js`.
- `js/app.js`: init order: theme → strings → delegated actions → sheets/toasts/install/task actions/capture/backup → `loadState()` → router (guard: onboarding until `meta.onboardedAt`) → today's recurring occurrences → day-change watcher → service worker.
- `js/router.js`: hash routes, lazy views. Pure decisions (`planTabSwitch`, `planOpen`, `planUp`) tested in `tests/router.test.js`. History model: leaving Today pushes one entry, other tabs replace it, sub-pages push with `state.depth`. `body[data-route]` lets CSS hide the tab bar and «+» on onboarding.
- `js/db.js` (IndexedDB wrapper), `js/migrations.js` (`SCHEMA` = all stores and indexes, v1; `DATA_MIGRATIONS` per-record transforms for later versions, also used on imported backups), `js/store.js`, `js/dates.js` (day keys `YYYY-MM-DD`, 04:00 day start, Saturday weeks, last Friday / quarterly reviews), `js/ids.js`.
- `js/logic/`: `tasks` (record builder, selectors: day, inbox, week backlog, overdue), `triage` (move/defer/done/drop/skip; deferral rules; target encode/decode), `priority` (Top-3), `capacity` (day type → minutes, 80% comfort, levels), `recurrence` (lazy idempotent occurrences, stale occurrences after a rule change), `courses` (recall recurrence plan, ECTS total, palette), `backup` (payload, file name, 7-day reminder), `focus` (session timer from timestamps: elapsed/remaining with pauses, extend, cap, 10-second interruption rule, manual times, clock format), `budget` (week minutes per area, planned minutes, budget status per period mode, active/passive mix, hours parsing), `tracks` (one active, activation changes, next task), `strategy` (lock, override reasons ≥ 10 chars, idea review dates and grouping).
- `js/models/`: `load` (read state stores, purge 90-day tombstones, `refreshToday`), `repo` (save helpers, `touch`, `softDelete`), `tasks`, `recurrences` (`ensureOccurrences`, `saveRecurrence` keeps open occurrences in line), `university` (courses + their recall recurrence), `reviews` (day logs: day-type override), `settings` (settings/meta), `onboarding` (first setup in one transaction), `seed` (suggested setup; courses of year 2 semester 1), `sessions`, `ideas` (promote → inbox task), `tracks`, `areas`.
- `js/ui/`: `dom` (`h`, `svg`, `setChildren`, delegated `onAction`), `sheet` (one bottom sheet at a time; pushes a history entry so Android Back closes it), `toast` (`showToast(msg, { undo })`, `safely`), `task-row` (check, title/meta, ▶ focus, ⋯ menu), `task-actions` (global handlers; lazy-loads the editors, menu and focus screen), `task-menu` (⋯), `task-editor`, `move-sheet`, `capture` (task or parked idea), `focus` (full-screen session, setup and manual sheets; on demand), `lock-sheet` (strategy lock: park or override with a reason), `course-editor`, `choice-sheet`, `fields`, `format` (Arabic dates, durations, places, periods, study types, `isolate()` for user text inside sentences), `capacity`, `backup`, `storage`, `install`, `update-banner`, `theme`, `icons`, `components`.
- `js/views/`: `today`, `week` (with «وقت الأسبوع» budget section), `inbox`, `university`, `ideas`, `tracks`, `areas`, `daytypes`, `onboarding`, `settings`, `more`, plus placeholders (`english`, `notes`, `placeholder` for review/stats).
- Focus session flow (`js/ui/focus.js`): the record is saved on start/pause/resume/finish (`status` running|paused|done); the overlay pushes a history entry (Back minimizes to `#focusbar`); wake lock while running and visible; `visibilitychange` decides «هل خرجت لشيء آخر؟» (> 10 s) or «انتهت وأنت خارج التطبيق»; `app.js` restores an open session at startup.
- `sw.js`: precaches `SHELL` into `coffee-v<VERSION>` with `cache: 'reload'`, cache-first, root navigations → cached `index.html`, deletes old `coffee-v*` caches on activate, waits for the page's `SKIP_WAITING`. Never touches IndexedDB.

## Data model notes (differences from SPEC §5)

- Tasks: `weekKey` (the spec's `weekStart`) = Saturday key of a "this week, no day" task; `occurrenceDate` for recurring occurrences; status `skipped` for a recurring occurrence the user skipped (not a deferral). Moving a task to another day clears `isPriority`.
- Recurrences: `startDate` (no occurrences before it), `kind: 'custom' | 'recall'` (one recall recurrence per course, driven by its lecture days; edit it from the course, not from the task).
- Areas: `key` for system roles (`university`, `english`, `tech`, `projects`, `paid`, `offplan`).
- Day logs: `dayType` override for one day.
- Meta: `persistRequestedAt` (persistent storage asked once after the first captured task).
- Sessions: `status`, `pausedAt`, `pausedMs` (timer state), `trackId`; `manual: true` for logged sessions. Only `done` sessions with minutes count (`isCounted`).
- Ideas: `reviewAfter` defaults to the lock date; `overrideReason` when promoted early. Tracks and areas created during the lock carry `overrideReason`.

## Don't break

- Offline-first: every file under `css/`, `js/`, `icons/` (except `icons/icon-maskable.svg`) must be in `SHELL` in `sw.js`; the test fails otherwise.
- Every release bumps `APP_VERSION` (`js/version.js`) and `VERSION` (`sw.js`) and adds a CHANGELOG entry; the test checks that they match.
- Every schema change bumps `SCHEMA_VERSION` with a tested migration (`DATA_MIGRATIONS` for record changes). The user's data is real since v0.2.0.
- CSP: no inline scripts, styles or handlers; dynamic styles through `element.style`; user text through `h()`/`textContent`, never `innerHTML`. Use `setChildren` (not the native `replaceChildren`) when children can be `false`/`null`.
- Relative URLs only (`./`); the site lives under `/coffee/`.
- No frameworks, runtime dependencies, CDNs, external fonts, analytics or runtime network requests.
- RTL: logical CSS properties; `dir="auto"` on user text; Western digits. Mixed names read best Arabic-first (`الأجزاء 7–10 من Network+`). Put user text inside a translated sentence through `isolate()`; `[dir="auto"]` text lines up right in the RTL layout (CSS).
- Size (test): startup JavaScript (static imports of `app.js` + the Today view + `boot.js`) < 150 KB; all JavaScript < 500 KB. Screens and heavy sheets load with `import()`; `ui/focus.js` must never be a static import of startup code.
- Translations: literal keys `t('key')` only (the test checks them against `ar.js`).
- Calm UI: no red alarms, confetti or badges; respect `prefers-reduced-motion`; touch targets ≥ 44px; WCAG AA contrast (light accent `#7a5c00`; `--warn` amber for over-capacity).

## Spec adjustments agreed in the Phase 0 plan

- A basic JSON export ships in Phase 1 (full import/merge stays in Phase 6). Done.
- Recurring occurrences keep a fixed `occurrenceDate`; the idempotency key is `recurrenceId + occurrenceDate`. Done.
- Unfinished recurring occurrences offer «تخطَّ» in triage, not counted as a deferral. Done.
- The import preview (Phase 6) warns when a backup is older than the 90-day tombstone window.
- Dates use the dictionary (Iraqi month names, Western digits), not `Intl`. Done.
- Requested by the user: the University course list and editor were brought forward into Phase 1 (with recall tasks); exams, grades and the error log stay in Phase 4.

## Status

- Phase 0 (v0.1.0): shell, PWA, tests, docs.
- Phase 1 (v0.2.0): data layer, tasks, Today, Week, Inbox, sheets, onboarding, courses, backup export.
- Phase 2 (v0.3.0): focus sessions (timer, manual, study types), week budgets, tracks, strategy lock, parking lot, areas/day-type/session settings; task rows use ▶ and ⋯.
- Next: Phase 3 (English: routine, vocabulary SRS, Anki export, writing, milestones).
