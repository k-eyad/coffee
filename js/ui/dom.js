// Small DOM helpers. Text is always inserted as text nodes, never parsed as HTML.
const SVG_NS = 'http://www.w3.org/2000/svg';

function setAttributes(el, attrs) {
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    if (/^on/i.test(name)) throw new Error(`Inline handler "${name}": use data-action instead`);
    if (name === 'style') throw new Error('Inline style attribute: set element.style instead (CSP)');
    el.setAttribute(name, value === true ? '' : String(value));
  }
}

function appendChildren(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

// h('button', { class: 'btn', 'data-action': 'save' }, 'حفظ')
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  setAttributes(el, attrs);
  appendChildren(el, children);
  return el;
}

// Replaces an element's children. Unlike the native replaceChildren, it skips null/undefined/false
// (so `condition && element` works), exactly like h().
export function setChildren(el, ...children) {
  el.replaceChildren();
  appendChildren(el, children);
}

export function svg(tag, attrs, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  setAttributes(el, attrs);
  appendChildren(el, children);
  return el;
}

// Delegated click actions: <button data-action="install"> + onAction('install', handler).
// One listener on the document handles every action, so views never attach inline handlers.
const actions = new Map();

export function onAction(name, handler) {
  actions.set(name, handler);
  return () => {
    if (actions.get(name) === handler) actions.delete(name);
  };
}

export function initActions(root = document) {
  root.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const handler = actions.get(el.dataset.action);
    if (!handler) return;
    event.preventDefault();
    handler(el, event);
  });
}
