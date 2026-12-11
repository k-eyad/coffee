# Changelog

All notable changes to Coffee are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [0.4.1] - 2026-12-11

Longer task estimates and sessions.

### Changed

- Durations are set in hours and minutes (`js/ui/duration.js`): preset chips plus two number fields, where 90 minutes become 1 hour 30 when you leave the field and a value past the maximum is capped with a hint.
- Task estimates go up to 24 hours. Quick capture offers لاحقاً · 15د · 30د · 1س · 2س · 3س and «مدة أخرى» for hours and minutes; the task editor offers بلا تقدير · 15د · 30د · 1س · 1س 30د · 2س · 3س · 4س and the fields (before: chips up to 50 minutes in quick capture, 90 in the editor).
- Focus sessions: the setup offers the usual lengths, 1س 30د, 2س and the task's own estimate (up to 4 hours); a manual session offers 30د to 4س and takes up to 10 hours.
- A session logged by hand for today starts no earlier than the day start (04:00), so a long session logged early in the morning counts for today, not yesterday.

## [0.4.0] - 2026-12-10

Phase 3: English.

### Added

- English screen («الإنجليزية»): today's routine (vocabulary 10, shadowing 15, writing 5 minutes; editable in Settings), each part with its own timer. Minutes are saved as focus sessions (English area, study type English, `englishPart`), and saving a part's session ticks it for that day. Today gets «الإنجليزية اليوم»: three checkboxes, ▶ for each part and the number of words due.
- Vocabulary: add a word (term, Arabic meaning, example, source, tags) from the English screen or as «كلمة إنجليزية» in quick capture (the default kind on the English screens). «أضف وأكمل» keeps the source and tags for the next word of the same lecture; a duplicate shows a hint.
- Spaced repetition, SM-2-lite (`js/logic/srs.js`): من جديد / صعب / جيد / سهل with the next interval on each button, a per-card ease, lapses, intervals capped at a year. Today's queue (`js/logic/queue.js`): due cards first, then new cards up to «كلمات جديدة في اليوم» (default 10, 0 = reviews only).
- Review screen: term and example, «أظهر المعنى», a card due again today goes to the end of the session, «تراجع» undoes the last answer, keys Space and 1–4, edit from the card. The vocabulary timer runs in the bar at the top.
- «كلماتي»: search (term, meaning, example, source, tags), tag filter, suspended words, edit, delete with undo, pages of 60.
- Anki export: UTF-8 CSV (front, back, example, tags) with Anki's import headers, shared (Android share sheet) or downloaded.
- Writing: 64 built-in prompts (about half on studying computer science), «موضوع آخر», an English editor that saves as you type, word count, self-check list, «انسخ للتصحيح مع Claude» (the exact instruction from the spec, plus the topic), share, earlier writings.
- Shadowing: a start sheet (what you listen to, minutes); leaving the app during shadowing is not an interruption, and a session that ends meanwhile is saved as planned. A log (day, minutes, source link, note) and logging without the timer.
- Technical writeups per year against a target (default 10), level milestones with countdowns, placement-test results, and English stats: full-routine days in the last 7 and 30 days, minutes this week against the budget, words well learned.
- Settings: routine minutes, new words per day, writeup target.
- Tests for the SRS (scheduling rules, the queue and its daily limit, a six-week simulation), the routine, writing, prompts, the Anki CSV and the routine rules of focus sessions.

### Changed

- Quick capture loads on the first tap, which keeps startup JavaScript at 133 KB. The share-or-download helper (`js/ui/files.js`) is shared by the backup and the Anki export.
- English text (`dir="ltr"`) lines up with the Arabic layout like other user text.
- Schema unchanged (v1, the English stores already existed). New optional fields (sessions `englishPart` and `source`, settings `writeupTarget`) are read with defaults, so existing data needs no migration.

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
