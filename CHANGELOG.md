# Changelog

All notable changes to Coffee are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [0.3.0] - 2026-12-10

Phase 2: focus and time.

### Added

- Focus session (full screen, loaded on demand): timer from timestamps (survives a locked screen and an app restart), screen wake lock, end tone and vibration, «هل خرجت لشيء آخر؟» after more than 10 seconds away (counts interruptions), «انتهت وأنت خارج التطبيق» with capped time, pause, stop early (save or discard), «فكرة طارئة» capture inside the session, focus rating and note, «أنجزت المهمة», a break suggestion and «جلسة أخرى». «ابدأ 5 دقائق» asks «تكمل؟» to continue to the full length. A bar at the top shows a minimized session.
- Manual sessions («سجّل جلسة يدوياً») for study done without the timer.
- Study types (active, passive, build, meta, English, other) on every session.
- Week: time per area against the current period's budget (targets, ceilings, off-plan highlighted neutrally), planned-time mark, active share of university study.
- Tracks screen: one active track (switching explains the rule and pauses the current one), next step, pause, done, edit; «المسار النشط» card on Today; tasks can belong to a track.
- Strategy lock: new tracks, new areas and promoting parked ideas are locked until the lock date; the sheet offers the parking lot or an override with a typed reason, stored on the record.
- Parking lot («الأفكار المؤجلة»): capture (also from «+»), grouped by review date, promote to an inbox task, discard with a reason, history.
- Areas and budgets screen (hours per period mode, ceilings, archive); day capacities and weekday mapping screen; settings for session lengths, vibration and the lock date.

### Changed

- Task rows: ▶ starts a focus session; ⋯ opens every action (start 5 minutes, priority, move, edit, delete). The star and move buttons moved into ⋯ so rows fit a phone.
- Editors, the move sheet, the task menu and the focus screen load on demand. The size test now measures startup JavaScript (under 150 KB) and the total (under 500 KB).

## [0.2.0] - 2026-12-10

Phase 1: core tasks.

### Added

- IndexedDB storage (`js/db.js`, schema v1 with every store from the spec, migrations framework), in-memory store (`js/store.js`), pure date helpers (`js/dates.js`: 04:00 day start, Saturday weeks, last Friday of the month, quarterly reviews).
- Tasks: inbox, days, "this week" backlog, recurring tasks (lazy, idempotent occurrences keyed by `recurrenceId + occurrenceDate`), subtasks, notes, first step and when/where.
- Today: day type and period chips, triage card for unfinished work from earlier days, capacity bar (80% comfort mark, calm over-capacity text), Top-3 priorities with a replace choice, recurring section, done section.
- Week: Saturday–Friday navigation, backlog, inbox link, collapsible days with load against capacity. Inbox screen.
- Bottom sheets that close with Android Back: quick capture («+»), full task editor, move sheet (deferral counting, «مؤجلة كثيراً» suggestions, skip for recurring, drop with a reason), choice sheets. Undo toasts for complete, move, drop, skip and delete.
- Onboarding: suggested setup or empty start, period mode, courses with lecture days, active track, install, storage protection.
- University (brought forward from Phase 4): course list and editor (name, ECTS, color, lecture days, this-semester switch); each course gets a weekly «استرجاع» recall task on its lecture days. Seeded with the six courses of year 2, semester 1.
- Settings: daily priority limit, JSON backup export (share sheet or download), storage protection status; a Today reminder after 7 days without a backup.
- Tests for dates, triage and deferrals, the Top-3 limit, capacity, recurrences, recall planning, the seed, migrations and backups.

### Changed

- The task field the spec calls `weekStart` is `weekKey`; recurring occurrences carry `occurrenceDate`; a recurring occurrence can be `skipped` (not a deferral).

## [0.1.0] - 2026-12-10

### Added

- Phase 0 app shell: Arabic RTL `index.html` with a strict Content Security Policy, dark (default), light and system themes, and a hash router with an Android-friendly back stack.
- Five tabs (Today, Week, English, Notes, More) with placeholder screens, and a Settings screen with the theme switch, the install button and the app version.
- PWA: web app manifest, versioned offline service worker with an update banner, in-app «ثبّت التطبيق» button, and icons (`tools/make_icons.sh`).
- Zero-dependency tests (`node --test`) for the router and for shell integrity: precache list, version, manifest, CSP, translations and the JavaScript size budget.
- Project docs: `CLAUDE.md`, `README.md` and this changelog.
