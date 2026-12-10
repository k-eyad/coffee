// Guards for the offline app shell: precache list, version, manifest, CSP, translations, JS budget.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../js/version.js';
import ar from '../js/i18n/ar.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), 'utf8');

const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; "
  + "connect-src 'self'; base-uri 'self'; form-action 'none'";

// Source files the app never loads, so they are not precached.
const NOT_CACHED = new Set(['icons/icon-maskable.svg']);

function walk(dir) {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const file = `${dir}/${name}`;
    return statSync(join(ROOT, file)).isDirectory() ? walk(file) : [file];
  });
}

const jsFiles = () => walk('js').filter((file) => file.endsWith('.js'));

function shellEntries() {
  const block = read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(block, 'sw.js must define `const SHELL = [...]`');
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

test('sw.js precaches exactly the files the app loads', () => {
  const entries = shellEntries();
  for (const entry of entries) assert.match(entry, /^\.\//, `${entry} must start with ./`);
  const cached = new Set(entries.map((entry) => entry.slice(2)));
  assert.equal(cached.size, entries.length, 'SHELL has duplicate entries');
  const expected = new Set([
    'index.html',
    'manifest.webmanifest',
    ...['css', 'js', 'icons'].flatMap(walk).filter((file) => !NOT_CACHED.has(file)),
  ]);
  const missing = [...expected].filter((file) => !cached.has(file));
  const unknown = [...cached].filter((file) => !expected.has(file));
  assert.deepEqual(missing, [], `add to SHELL in sw.js: ${missing.join(', ')}`);
  assert.deepEqual(unknown, [], `SHELL lists files that do not exist: ${unknown.join(', ')}`);
});

test('the version is the same in js/version.js, sw.js and CHANGELOG.md', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(read('sw.js').match(/const VERSION = '([^']+)'/)?.[1], APP_VERSION, 'VERSION in sw.js');
  assert.equal(read('CHANGELOG.md').match(/^## \[(\d+\.\d+\.\d+)\]/m)?.[1], APP_VERSION,
    'newest CHANGELOG.md entry');
});

test('the manifest works under a GitHub Pages subpath', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name, 'Coffee');
  assert.equal(manifest.short_name, 'Coffee');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^\.\//, `${icon.src} must be relative`);
    assert.ok(existsSync(join(ROOT, icon.src)), `${icon.src} is missing`);
  }
  const has = (sizes, purpose) => manifest.icons.some(
    (icon) => icon.sizes === sizes && (icon.purpose ?? 'any').split(' ').includes(purpose),
  );
  assert.ok(has('192x192', 'any'), '192px icon');
  assert.ok(has('512x512', 'any'), '512px icon');
  assert.ok(has('512x512', 'maskable'), 'maskable icon');
});

test('index.html keeps the CSP, relative URLs and no inline code', () => {
  const html = read('index.html');
  assert.ok(html.includes(`content="${CSP}"`), 'the CSP meta tag is missing or was changed');
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, 'inline <script> is blocked by the CSP');
  assert.doesNotMatch(html, /\sstyle\s*=/i, 'style attributes are blocked by the CSP');
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, 'use data-action instead of inline handlers');
  for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    assert.match(url, /^(\.\/|#\/)/, `${url} must be relative`);
    if (url.startsWith('./')) assert.ok(existsSync(join(ROOT, url)), `${url} is missing`);
  }
});

test('every translation key used in the UI exists in ar.js', () => {
  const used = new Set();
  for (const source of [read('index.html'), ...jsFiles().map(read)]) {
    for (const match of source.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(match[1]);
    for (const match of source.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)) used.add(match[1]);
  }
  assert.ok(used.size > 0, 'no translation keys found');
  const missing = [...used].filter((key) => !Object.hasOwn(ar, key));
  assert.deepEqual(missing, [], `add to js/i18n/ar.js: ${missing.join(', ')}`);
});

// Static imports (import … from / export … from) of a module; dynamic import() is not followed.
function staticImports(file) {
  const source = read(file);
  const specifiers = [
    ...source.matchAll(/^\s*(?:import|export)\s[^'"]*?\sfrom\s+'(\.{1,2}\/[^']+)'/gm),
    ...source.matchAll(/^\s*import\s+'(\.{1,2}\/[^']+)'/gm),
  ].map((match) => match[1]);
  return specifiers.map((specifier) => posix.join(posix.dirname(file), specifier));
}

// What the browser must load before the first screen: the app, its static imports and Today.
function startupFiles() {
  const seen = new Set(['js/boot.js']);
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    staticImports(file).forEach(visit);
  };
  visit('js/app.js');
  visit('js/views/today.js');
  return [...seen];
}

const kilobytes = (files) => files.reduce((sum, file) => sum + statSync(join(ROOT, file)).size, 0) / 1024;

test('startup JavaScript stays under 150 KB, everything under 500 KB', () => {
  const startup = startupFiles();
  for (const file of startup) assert.ok(existsSync(join(ROOT, file)), `${file} is imported but missing`);
  assert.ok(!startup.includes('js/ui/focus.js'), 'the focus screen must load on demand');
  const startupKb = kilobytes(startup);
  const totalKb = kilobytes(['sw.js', ...jsFiles()]);
  assert.ok(startupKb < 150, `startup JavaScript is ${startupKb.toFixed(1)} KB`);
  assert.ok(totalKb < 500, `all JavaScript is ${totalKb.toFixed(1)} KB`);
});
