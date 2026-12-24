import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, stamped } from './stamp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(f, 'utf8'), all = (t, re) => [...t.matchAll(re)].map(m => m[1]);
const LAYERS = { radar: 6, mesh: 3, haps: 3, link: 2, roles: 1, wave: 1 };

test('the version number is up to date (npm run stamp)', () => { for (const p of PAGES) assert.equal(read(p), stamped(p), path.basename(p)); });
test('every local link, picture and anchor exists', () => {
  for (const p of PAGES) for (const u of all(read(p), /(?:href|src|srcset)="([^"#][^"]*|#[^"]+)"/g).flatMap(v => v.split(', ').map(x => x.split(' ')[0]))) {
    if (/^(https?:|mailto:|tel:)/.test(u)) continue; const [file, hash] = u.replace(/\?v=\w+/, '').split('#'), target = file ? path.join(root, file) : p;
    assert.ok(fs.existsSync(target), `${path.basename(p)} -> ${u}`); if (hash) assert.match(read(target), new RegExp(`id="${hash}"`), `${path.basename(p)} -> ${u}`);
  }
});
test('the menu is the same on every page, with the open page marked', () => {
  const nav = p => read(p).match(/<nav.*?<\/nav>/s)[0], plain = p => nav(p).replace(/ aria-current="\w+"/g, ''), under = { 'radar.html': 'research.html', 'mesh.html': 'research.html', 'high-altitude.html': 'research.html' };
  for (const p of PAGES) { assert.equal(plain(p), plain(PAGES[0])); assert.deepEqual(all(nav(p), /href="([^"]+)" aria-current/g), [under[path.basename(p)] || path.basename(p)]); }
});
test('each page has one h1, a title and a description, and no repeated id', () => {
  for (const p of PAGES) { const t = read(p), ids = all(t, / id="([^"]+)"/g); assert.equal(all(t, /<(h1)[ >]/g).length, 1, p); assert.ok(all(t, /<title>(.+?)<\/title>/g)[0]); assert.ok(all(t, /name="description" content="(.{50,})"/g)[0]); assert.equal(new Set(ids).size, ids.length); }
});
test('every scene names a layer that exists', () => {
  for (const p of PAGES) for (const [, set, layer] of read(p).matchAll(/data-set="(\w+)" data-layer="(\d+)"/g)) { assert.ok(+layer < LAYERS[set], `${p} ${set} ${layer}`); assert.ok(fs.existsSync(path.join(root, `assets/relief/${set}.webp`))); }
});
test('no leftovers from an unfinished page', () => { for (const p of PAGES) assert.doesNotMatch(read(p), /lorem|TODO/, p); });
