/* Coffee service worker: caches the app shell so the app opens offline.
   It never reads or writes user data (that lives in IndexedDB and belongs to the page). */
const VERSION = '0.4.1';
const CACHE = `coffee-v${VERSION}`;

// Every file the app loads. tests/shell.test.js fails if this list and the real files drift apart.
const SHELL = [
  './index.html',
  './manifest.webmanifest',
  './css/themes.css',
  './css/base.css',
  './css/components.css',
  './js/boot.js',
  './js/app.js',
  './js/router.js',
  './js/version.js',
  './js/store.js',
  './js/db.js',
  './js/migrations.js',
  './js/dates.js',
  './js/ids.js',
  './js/i18n/index.js',
  './js/i18n/ar.js',
  './js/logic/anki.js',
  './js/logic/backup.js',
  './js/logic/budget.js',
  './js/logic/capacity.js',
  './js/logic/courses.js',
  './js/logic/english.js',
  './js/logic/focus.js',
  './js/logic/priority.js',
  './js/logic/prompts.js',
  './js/logic/queue.js',
  './js/logic/recurrence.js',
  './js/logic/routine.js',
  './js/logic/srs.js',
  './js/logic/strategy.js',
  './js/logic/tasks.js',
  './js/logic/tracks.js',
  './js/logic/triage.js',
  './js/models/areas.js',
  './js/models/english.js',
  './js/models/ideas.js',
  './js/models/load.js',
  './js/models/onboarding.js',
  './js/models/recurrences.js',
  './js/models/repo.js',
  './js/models/reviews.js',
  './js/models/seed.js',
  './js/models/sessions.js',
  './js/models/settings.js',
  './js/models/tasks.js',
  './js/models/tracks.js',
  './js/models/university.js',
  './js/ui/backup.js',
  './js/ui/capacity.js',
  './js/ui/capture.js',
  './js/ui/choice-sheet.js',
  './js/ui/components.js',
  './js/ui/course-editor.js',
  './js/ui/dom.js',
  './js/ui/duration.js',
  './js/ui/english.js',
  './js/ui/english-row.js',
  './js/ui/fields.js',
  './js/ui/files.js',
  './js/ui/focus.js',
  './js/ui/format.js',
  './js/ui/icons.js',
  './js/ui/install.js',
  './js/ui/lock-sheet.js',
  './js/ui/move-sheet.js',
  './js/ui/sheet.js',
  './js/ui/storage.js',
  './js/ui/task-actions.js',
  './js/ui/task-editor.js',
  './js/ui/task-menu.js',
  './js/ui/task-row.js',
  './js/ui/theme.js',
  './js/ui/toast.js',
  './js/ui/update-banner.js',
  './js/views/today.js',
  './js/views/week.js',
  './js/views/inbox.js',
  './js/views/english.js',
  './js/views/flashcards.js',
  './js/views/vocab.js',
  './js/views/writing.js',
  './js/views/notes.js',
  './js/views/more.js',
  './js/views/settings.js',
  './js/views/university.js',
  './js/views/ideas.js',
  './js/views/tracks.js',
  './js/views/areas.js',
  './js/views/daytypes.js',
  './js/views/onboarding.js',
  './js/views/placeholder.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

const INDEX_URL = new URL('./index.html', self.location).href;
const SCOPE_PATH = new URL('./', self.location).pathname;

const fromCache = (request, options) => caches.open(CACHE).then((cache) => cache.match(request, options));

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the HTTP cache (GitHub Pages sends max-age=600), so a new version
  // never stores stale copies of its own files.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))),
  );
  // No skipWaiting() here: the page shows «يتوفر تحديث» and the user decides when to switch.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('coffee-v') && key !== CACHE).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

// Sent by the page when the user taps the update banner.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Single page with hash routing: opening the app root always gets the cached shell.
  if (request.mode === 'navigate' && (url.pathname === SCOPE_PATH || url.pathname === `${SCOPE_PATH}index.html`)) {
    event.respondWith(fromCache(INDEX_URL).then((cached) => cached || fetch(request)));
    return;
  }

  // Shell assets: cache first, network as a fallback.
  event.respondWith(fromCache(request, { ignoreSearch: true }).then((cached) => cached || fetch(request)));
});
