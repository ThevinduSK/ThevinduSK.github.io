import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PAGES, stamped } from './stamp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(f, 'utf8'), all = (t, re) => [...t.matchAll(re)].map(m => m[1]);
const LAYERS = { radar: 6, mesh: 3, haps: 3, link: 2, roles: 1 };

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
test('every scene has a camera in app.js, and both scripts parse', () => {
  const js = read(path.join(root, 'js/app.js')), cams = all(js.match(/const CAMS = \{([\s\S]*?)\n\};/)[1], /(\w+): \{ yaw/g); assert.ok(cams.length >= 5);
  for (const p of PAGES) for (const c of all(read(p), /data-cam="(\w+)"/g)) assert.ok(cams.includes(c), `${path.basename(p)}: ${c}`);
  for (const f of ['js/app.js', 'js/relief.js']) execFileSync(process.execPath, ['--check', path.join(root, f)]);
});
test('a colour has the same ground and ink in styles.css, app.js and the pages', () => {
  const css = read(path.join(root, 'styles.css')), js = read(path.join(root, 'js/app.js')), tones = [...js.matchAll(/^  (\w+): \{ ink: '(#\w+)', ramp: \['(#\w+)'/gm)];
  assert.ok(tones.length >= 6); const rule = n => css.match(n === 'navy' ? /:root, \[data-tone\] \{ --ground: (#\w+); --ink: (#\w+); \}/ : new RegExp(`\\[data-tone="${n}"\\] \\{ --ground: (#\\w+); --ink: (#\\w+); \\}`));
  for (const [, name, ink, ground] of tones) assert.deepEqual([...rule(name)].slice(1), [ground, ink], name);
  for (const p of PAGES) { const t = read(p), used = all(t, /data-tone="(\w+)"/g); for (const n of used) assert.ok(tones.some(([, m]) => m === n), `${p}: ${n}`); assert.equal(all(t, /name="theme-color" content="(#\w+)"/g)[0], tones.find(([, n]) => n === used[0])[3], p); }
});
test('words and scenes switch places at the same window size in styles.css and app.js', () => {
  assert.match(read(path.join(root, 'styles.css')), /@media \(max-aspect-ratio: 1\/1\), \(max-width: 900px\) and \(max-aspect-ratio: 3\/2\) \{/); assert.match(read(path.join(root, 'js/app.js')), /innerWidth <= innerHeight \|\| \(innerWidth <= 900 && innerWidth <= innerHeight \* 1\.5\)/);
});
test('no picture, font or relief lies around unused', () => {
  const text = [...PAGES, path.join(root, 'styles.css'), path.join(root, 'js/app.js')].map(read).join('\n'), sets = Object.keys(LAYERS);
  const list = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  const spare = [...list('assets/images').filter(f => /\.webp$/.test(f)), ...list('assets/fonts').filter(f => /\.woff2$/.test(f)), ...list('assets/stills')].filter(f => !text.includes(f)); assert.deepEqual(spare, []);
  assert.deepEqual(list('assets/relief').map(f => path.basename(f, '.webp')).sort(), [...sets].sort());
});
test('no leftovers from an unfinished page', () => { for (const p of PAGES) assert.doesNotMatch(read(p), /lorem|TODO/, p); });
