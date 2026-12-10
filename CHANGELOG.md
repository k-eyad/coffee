# Changelog

All notable changes to Coffee are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-10

### Added

- Phase 0 app shell: Arabic RTL `index.html` with a strict Content Security Policy, dark (default), light and system themes, and a hash router with an Android-friendly back stack.
- Five tabs (Today, Week, English, Notes, More) with placeholder screens, and a Settings screen with the theme switch, the install button and the app version.
- PWA: web app manifest, versioned offline service worker with an update banner, in-app «ثبّت التطبيق» button, and icons (`tools/make_icons.sh`).
- Zero-dependency tests (`node --test`) for the router and for shell integrity: precache list, version, manifest, CSP, translations and the JavaScript size budget.
- Project docs: `CLAUDE.md`, `README.md` and this changelog.
