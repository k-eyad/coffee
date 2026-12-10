import ar from './ar.js';

const dict = ar;

// Looks up a UI string and fills {placeholders}. An unknown key returns the key itself (and warns)
// so a missing translation is visible instead of silently blank.
export function t(key, params) {
  const value = dict[key];
  if (typeof value !== 'string') {
    console.warn(`[i18n] missing key: ${key}`);
    return key;
  }
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (match, name) =>
    (Object.hasOwn(params, name) ? String(params[name]) : match));
}

// For list entries such as weekday or month names.
export function tList(key) {
  const value = dict[key];
  return Array.isArray(value) ? value : [];
}
