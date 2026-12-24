// Pictures of every scene, for browsers without WebGL, plus the image shown when a link is shared.
// Needs Google Chrome. Run after changing a scene: npm run stills
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';
import { PAGES } from './stamp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'assets/stills'); fs.mkdirSync(out, { recursive: true });
const s = await serve(root), wait = ms => new Promise(r => setTimeout(r, ms));
async function shoot(file, { w, h, suffix }) {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--use-angle=gl', '--force-color-profile=srgb', '--hide-scrollbars'] }), p = await b.newPage();
  await p.setViewport({ width: w, height: h }); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await p.goto(`http://127.0.0.1:${s.port}/${path.basename(file)}`);
  await p.waitForFunction(() => window.__site?.state.gl);
  if (suffix === '' && file.endsWith('index.html')) { await p.setViewport({ width: 1200, height: 630 }); await p.addStyleTag({ content: '.bar{display:none}' }); await wait(1500); await p.screenshot({ path: path.join(root, 'assets/og.png') }); await p.setViewport({ width: w, height: h }); }
  await p.addStyleTag({ content: '.bar,#probe,.hold>*{visibility:hidden!important}' });
  for (const [i, name] of await p.$$eval('main > section', els => els.map((e, i) => [i, e.querySelector('.still img')?.getAttribute('src').split('/').pop().replace('.webp', '')]).filter(e => e[1]))) {
    await p.evaluate(i => scrollTo({ top: document.querySelectorAll('main > section')[i].offsetTop, behavior: 'instant' }), i); await wait(500); await p.waitForFunction(() => { const s = window.__site.state; return !s.awake && !s.intro && s.loaded.includes(s.set); }, { timeout: 15000 });
    await p.screenshot({ path: path.join(out, `${name}${suffix}.webp`), type: 'webp', quality: 80 });
  }
  await b.close();
}
const jobs = PAGES.filter(f => fs.readFileSync(f, 'utf8').includes('class="still"')).flatMap(f => [[f, { w: 1440, h: 810, suffix: '' }], [f, { w: 390, h: 844, suffix: '-n' }]]);
await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await shoot(...jobs.shift()); })); s.close(); console.log(`${fs.readdirSync(out).length} stills`);
