// Pictures of every scene, for browsers without WebGL, and the picture shown when someone shares a link.
// Needs Google Chrome. Run after changing a scene, the colours or the top of Home: npm run stills
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';
import { PAGES } from './stamp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'assets/stills'); fs.mkdirSync(out, { recursive: true });
const s = await serve(root), wait = ms => new Promise(r => setTimeout(r, ms)), names = f => [...fs.readFileSync(f, 'utf8').matchAll(/assets\/stills\/([\w-]+)\.webp/g)].map(m => m[1]);

async function open(file, w, h, work) {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--use-angle=gl', '--force-color-profile=srgb', '--hide-scrollbars'] });
  try {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h }); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await p.goto(`http://127.0.0.1:${s.port}/${path.basename(file)}`); await p.evaluate(() => document.fonts.ready); await work(p);
  } finally { await b.close(); }
}
const scenes = (file, w, h, suffix) => open(file, w, h, async p => {
  await p.waitForFunction(() => window.__site?.state.gl); await p.addStyleTag({ content: '.bar, #probe, .hold > * { visibility: hidden !important; }' });
  for (const [i, name] of await p.$$eval('main > section', els => els.map((e, i) => [i, e.querySelector('.still img')?.getAttribute('src').split('/').pop().replace('.webp', '')]).filter(e => e[1]))) {
    await p.evaluate(i => scrollTo({ top: document.querySelectorAll('main > section')[i].offsetTop, behavior: 'instant' }), i); await wait(400);
    await p.waitForFunction(() => { const s = window.__site.state; return !s.awake && !s.intro && s.loaded.includes(s.set); }, { timeout: 15000 });
    await p.screenshot({ path: path.join(out, `${name}${suffix}.webp`), type: 'webp', quality: 80 });
  }
});
const card = () => open('index.html', 1200, 630, async p => { await p.addStyleTag({ content: '.bar, .hello .links { display: none; }' }); await p.evaluate(() => Promise.all([...document.images].slice(0, 1).map(i => i.decode()))); await wait(400); await p.screenshot({ path: path.join(root, 'assets/og.png') }); });

const jobs = [card, ...PAGES.filter(f => names(f).length).flatMap(f => [() => scenes(f, 1440, 810, ''), () => scenes(f, 390, 844, '-n')])];
await Promise.all(Array.from({ length: 5 }, async () => { while (jobs.length) await jobs.shift()(); })); s.close();
const wanted = new Set(PAGES.flatMap(names)); for (const f of fs.readdirSync(out)) if (!wanted.has(f.replace('.webp', ''))) { fs.unlinkSync(path.join(out, f)); console.log(`removed ${f}, no page shows it`); }
console.log(`${fs.readdirSync(out).length} stills and the sharing picture`);
