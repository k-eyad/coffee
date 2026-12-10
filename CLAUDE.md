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
- Local server: `python3 -m http.server 8000` → http://localhost:8000 (the service worker needs localhost or HTTPS). The service worker serves the cached shell, so after editing a file either bump the version or unregister the worker and clear the `coffee-v*` caches before reloading.
- Icons: `tools/make_icons.sh` regenerates the PNGs from `icons/*.svg` (ImageMagick + librsvg).

## Architecture

- `index.html`: CSP meta, static tab bar (Arabic text for first paint, re-applied from i18n via `data-i18n`), `js/boot.js` (classic script that applies the theme before paint), `js/app.js` (module entry), `modulepreload` for the core.
- `js/router.js`: hash routes (`#/today`, `#/notes/<id>`), views lazy-loaded with `import()`. Navigation decisions are pure functions (`planTabSwitch`, `planOpen`, `planUp`) covered by `tests/router.test.js`. History model: leaving Today pushes one entry, moving between other tabs replaces it, sub-pages push with `state.depth`, so Android Back returns to the opener, then Today, then exits. Sheets and the focus overlay must also push an entry (Phase 1+).
- Views (`js/views/*.js`) export `mount(root, ctx)` and may return a cleanup function; `ctx = { route, router }`. `views/placeholder.js` stands in for More screens not built yet.
- `js/ui/dom.js`: `h()`/`svg()` build DOM (text only through text nodes; they throw on `on*` and `style` attributes) and the delegated click registry: `data-action="name"` + `onAction('name', fn)`. Router actions: `tab`, `open` (`data-route`), `up`.
- `js/ui/components.js` (page header, empty state), `js/ui/icons.js` (stroke icons; `.icon-dir` icons mirror in RTL), `js/ui/install.js` (`beforeinstallprompt`), `js/ui/update-banner.js` (SW registration and update banner), `js/ui/theme.js`.
- `js/i18n/ar.js`: every UI string; use `t('key', params)` with literal keys (the test checks them). `tList()` for arrays (weekdays, Iraqi month names).
- Theme: preference in localStorage `coffee.theme` (`dark` default | `light` | `system`); `<html data-theme>` always holds the effective `dark|light`. `js/boot.js` repeats the logic of `js/ui/theme.js`; keep them in sync.
- `sw.js`: precaches `SHELL` into `coffee-v<VERSION>` with `cache: 'reload'` (GitHub Pages sends max-age=600), serves cache-first, maps root navigations to the cached `index.html`, deletes old `coffee-v*` caches on activate, and waits for the page's `SKIP_WAITING`. It never touches IndexedDB.

## Don't break

- Offline-first: every file under `css/`, `js/`, `icons/` (except `icons/icon-maskable.svg`) must be in `SHELL` in `sw.js`; the test fails otherwise.
- Every release bumps `APP_VERSION` (`js/version.js`) and `VERSION` (`sw.js`) and adds a CHANGELOG entry; the test checks that they match.
- CSP: no inline scripts, styles or handlers; set dynamic styles through `element.style`; render user text with `h()`/`textContent` (never `innerHTML`).
- Relative URLs only (`./`); the site lives under `/coffee/`.
- No frameworks, runtime dependencies, CDNs, external fonts, analytics or runtime network requests.
- RTL: logical CSS properties; `dir="auto"` on elements that show user text; Western digits 0–9.
- Business logic goes in pure modules (no DOM, no IndexedDB) with tests. Every schema change gets a migration (from Phase 1). JavaScript total < 200 KB (test).
- Calm UI: no red alarms, confetti or badges; respect `prefers-reduced-motion`; touch targets ≥ 44px; WCAG AA contrast. The light theme uses `#7a5c00` as its accent because `#c9a227` is only ~2.4:1 on white.

## Spec adjustments agreed in the Phase 0 plan

- A basic JSON export ships in Phase 1 (full import/merge stays in Phase 6).
- Recurring task instances keep a fixed `occurrenceDate`; the idempotency key is `recurrenceId + occurrenceDate`, not the current `date`.
- Unfinished recurring instances default to «تخطَّ» in triage and do not count as a deferral.
- The task field the spec calls `weekStart` is named `weekKey`.
- The import preview warns when a backup is older than the 90-day tombstone window.
- Dates use the dictionary (Iraqi month names, Western digits), not `Intl`.

## Status

- Phase 0 (v0.1.0): shell, PWA, tests, docs. Next: Phase 1 (core tasks).
