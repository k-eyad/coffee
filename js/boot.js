// Applies the saved theme before first paint. A classic (non-module) script because it must run
// synchronously in <head>, after the stylesheets; the CSP forbids inline scripts, so it lives here.
// Keep the logic in sync with js/ui/theme.js.
(function () {
  var pref = 'dark';
  try {
    pref = localStorage.getItem('coffee.theme') || 'dark';
  } catch (e) {
    // Storage can be blocked; fall back to the default theme.
  }
  var light = pref === 'light' ||
    (pref === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  var root = document.documentElement;
  root.setAttribute('data-theme', light ? 'light' : 'dark');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || '#121110');
  }
})();
