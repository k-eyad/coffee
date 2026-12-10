// Hash router (#/today, #/notes/<id>) with an Android-friendly back stack:
// - Tabs don't pile up history: leaving Today pushes one entry, moving between the other tabs
//   replaces it. So Back returns to Today, and Back on Today leaves the app.
// - Sub-pages (More → Settings) push entries, so Back returns to the page that opened them.
// The decisions are pure functions (tested in Node); createRouter() only carries them out.
import { h, onAction } from './ui/dom.js';
import { t } from './i18n/index.js';

export const START = 'today';

export const ROUTES = {
  today: { tab: 'today', load: () => import('./views/today.js') },
  week: { tab: 'week', load: () => import('./views/week.js') },
  english: { tab: 'english', load: () => import('./views/english.js') },
  notes: { tab: 'notes', load: () => import('./views/notes.js') },
  more: { tab: 'more', load: () => import('./views/more.js') },
  settings: { tab: 'more', load: () => import('./views/settings.js') },
  // Phase 0 placeholders for the screens listed under «المزيد».
  university: { tab: 'more', load: () => import('./views/placeholder.js') },
  ideas: { tab: 'more', load: () => import('./views/placeholder.js') },
  review: { tab: 'more', load: () => import('./views/placeholder.js') },
  stats: { tab: 'more', load: () => import('./views/placeholder.js') },
  tracks: { tab: 'more', load: () => import('./views/placeholder.js') },
};

export function toHash(name, param = null) {
  return param == null ? `#/${name}` : `#/${name}/${encodeURIComponent(param)}`;
}

export function parseHash(hash) {
  const match = /^#\/([a-z]+)(?:\/([^/]+))?$/.exec(hash ?? '');
  if (!match || !Object.hasOwn(ROUTES, match[1])) return null;
  if (match[2] === undefined) return { name: match[1], param: null };
  try {
    return { name: match[1], param: decodeURIComponent(match[2]) };
  } catch {
    return null; // malformed %-escape
  }
}

// History entries carry { fromStart, depth }:
// - fromStart: this tab root was pushed on top of Today, so Back returns to Today.
// - depth: how many sub-pages sit above the tab root (0 = the tab root itself).
function normalize(state) {
  return {
    fromStart: state?.fromStart === true,
    depth: Number.isInteger(state?.depth) && state.depth > 0 ? state.depth : 0,
  };
}

export function planTabSwitch(route, state, tab) {
  const { fromStart, depth } = normalize(state);
  if (depth > 0) return { type: 'go', delta: -depth, then: tab };
  if (route.name === tab) return { type: 'none' };
  if (tab === START) {
    return fromStart
      ? { type: 'back' }
      : { type: 'replace', name: START, state: { fromStart: false, depth: 0 } };
  }
  if (route.name === START) return { type: 'push', name: tab, state: { fromStart: true, depth: 0 } };
  return { type: 'replace', name: tab, state: { fromStart, depth: 0 } };
}

export function planOpen(state, name, param = null) {
  const { fromStart, depth } = normalize(state);
  return { type: 'push', name, param, state: { fromStart, depth: depth + 1 } };
}

export function planUp(route, state) {
  const { fromStart, depth } = normalize(state);
  if (depth > 0) return { type: 'back' };
  return { type: 'replace', name: ROUTES[route.name].tab, state: { fromStart, depth: 0 } };
}

export function createRouter({ outlet, tabbar }) {
  let cleanup = null;
  let pendingTab = null;
  let renderId = 0;

  const currentRoute = () => parseHash(location.hash);

  function exec(plan) {
    if (plan.type === 'push' || plan.type === 'replace') {
      const method = plan.type === 'push' ? 'pushState' : 'replaceState';
      history[method](plan.state, '', toHash(plan.name, plan.param));
      render();
    } else if (plan.type === 'back') {
      history.back(); // fires hashchange → render
    } else if (plan.type === 'go') {
      pendingTab = plan.then; // finished in onHashChange
      history.go(plan.delta);
    }
  }

  function switchTab(tab, { afterPop = false } = {}) {
    const plan = planTabSwitch(currentRoute() ?? { name: START, param: null }, history.state, tab);
    if (plan.type !== 'none') exec(plan);
    else if (afterPop) render();
    else window.scrollTo(0, 0);
  }

  function markTab(active) {
    for (const link of tabbar.querySelectorAll('[data-tab]')) {
      if (link.dataset.tab === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function unmount() {
    if (cleanup) cleanup();
    cleanup = null;
  }

  async function render() {
    const route = currentRoute();
    if (!route) {
      history.replaceState({ fromStart: false, depth: 0 }, '', toHash(START));
      render();
      return;
    }
    const id = ++renderId;
    const def = ROUTES[route.name];
    markTab(def.tab);
    let view;
    try {
      view = await def.load();
    } catch (error) {
      if (id !== renderId) return;
      console.error(error);
      unmount();
      outlet.replaceChildren(h('section', { class: 'card empty' },
        h('p', { class: 'empty-title' }, t('common.loadError')),
        h('button', { class: 'btn', type: 'button', 'data-action': 'retry-route' }, t('common.retry'))));
      return;
    }
    if (id !== renderId) return; // a newer navigation won
    unmount();
    outlet.replaceChildren();
    const result = view.mount(outlet, { route, router: api });
    cleanup = typeof result === 'function' ? result : null;
    window.scrollTo(0, 0);
    outlet.focus({ preventScroll: true });
  }

  function onHashChange() {
    if (pendingTab) {
      const tab = pendingTab;
      pendingTab = null;
      switchTab(tab, { afterPop: true });
      return;
    }
    render();
  }

  function open(name, param = null) {
    exec(planOpen(history.state, name, param));
  }

  function start() {
    onAction('tab', (el) => switchTab(el.dataset.tab));
    onAction('open', (el) => open(el.dataset.route, el.dataset.param ?? null));
    onAction('up', () => exec(planUp(currentRoute() ?? { name: START, param: null }, history.state)));
    onAction('retry-route', () => render());
    window.addEventListener('hashchange', onHashChange);
    if (!currentRoute()) history.replaceState({ fromStart: false, depth: 0 }, '', toHash(START));
    else if (!history.state) history.replaceState({ fromStart: false, depth: 0 }, '');
    render();
  }

  const api = { start, open, switchTab };
  return api;
}
