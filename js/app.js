// One window, one ground colour and (where there is data to show) one scene for the whole site.
// Pages are real HTML files; moving between them swaps <main> and keeps the scene alive.
import { Relief, linear } from './relief.js';

// Five stops from the page colour, which is level zero of the relief, to the strongest echo. The ink is the text colour; styles.css has the same.
const TONES = {
  navy: { ink: '#F4EFE4', ramp: ['#16243B', '#2F5175', '#7C9DB5', '#E3D3AE', '#FFF4DC'] },
  marigold: { ink: '#24122C', ramp: ['#D8A03C', '#D9702F', '#AC3A3A', '#5F2348', '#1F1238'] },
  haze: { ink: '#1B1C2E', ramp: ['#B7C3CC', '#8A9FBB', '#5868A0', '#3D2F6B', '#200F33'] },
  high: { ink: '#FFF4DC', ramp: ['#2F4D78', '#5B83A6', '#A9BDBD', '#ECD8A4', '#FFF4D6'] },
  laterite: { ink: '#FFF1DA', ramp: ['#7D3A2B', '#B14F2D', '#DD8438', '#F2C063', '#FFF0C8'] },
  clay: { ink: '#24122C', ramp: ['#D3A596', '#C8705C', '#A23F48', '#5C2349', '#1F1238'] },
};
// Some pairs would meet in mud, so they pass through a third colour: night turns to day through rose
const VIA = { 'navy marigold': '#B2686C', 'navy clay': '#8A5468', 'high laterite': '#64405C', 'navy laterite': '#4E3142', 'navy haze': '#64788F', 'marigold haze': '#E2C79C' };
const SETS = {
  radar: { layers: 6, scale: .22, rings: 4.8, zero: 0 }, mesh: { layers: 3, scale: .15, rings: 1, zero: .35 }, haps: { layers: 3, scale: .11, rings: 1, zero: 0 },
  link: { layers: 2, scale: .34, rings: 1, zero: 0 }, roles: { layers: 1, scale: .26, rings: 1, zero: 0 },
};
// Where the camera stands. Reach is how much of the disc must stay clear of the words (1 is all of it), high is what stands on its far side, over is how far it may run past the window's edge, side is how much of a tall window's width it takes
const CAMS = {
  radar: { yaw: 30, pitch: 30, reach: .87, high: .06, over: .24 }, tracks: { yaw: 17, pitch: 45, reach: .94, high: .1, over: .2 }, mesh: { yaw: 24, pitch: 43, reach: .96, high: .06, over: .2 },
  haps: { yaw: 28, pitch: 32, reach: 1, high: .05, over: .24 }, link: { yaw: 35, pitch: 32, reach: .84, high: .3, over: .03 }, roles: { yaw: 20, pitch: 39, reach: .98, high: .3, over: .02, side: .8 },
};
const SPIN = 32; // degrees the scene turns for each screen height scrolled

const deg = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t), glide = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, near = (a, b) => a + 360 * Math.round((b - a) / 360);

// ---- colour: blended in Oklab, where the steps between two colours look even -----------
const toLab = ([r, g, b]) => {
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const toRgb = ([L, a, b]) => {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => clamp(v));
};
const lab = h => toLab(linear(h)), css = c => `rgb(${toRgb(c).map(v => Math.round(v ** (1 / 2.2) * 255)).join()})`;
const RAMPS = Object.fromEntries(Object.entries(TONES).map(([k, v]) => [k, v.ramp.map(lab)])), INKS = Object.fromEntries(Object.entries(TONES).map(([k, v]) => [k, lab(v.ink)[0]]));
const via = (a, b) => VIA[`${a} ${b}`] || VIA[`${b} ${a}`];
function blend(a, b, t, mid) {
  const c = a.map((x, i) => x.map((v, k) => mix(v, b[i][k], t)));
  if (mid) { const m = lab(mid); c[0] = m.map((v, k) => (1 - t) ** 2 * a[0][k] + 2 * t * (1 - t) * (2 * v - (a[0][k] + b[0][k]) / 2) + t * t * b[0][k]); }
  return c;
}

// ---- what the page asks for -------------------------------------------------
const root = document.documentElement, canvas = document.querySelector('#relief'), probe = document.querySelector('#probe'), nav = document.querySelector('.bar'), bar = document.querySelector('meta[name=theme-color]');
const still = matchMedia('(prefers-reduced-motion: reduce)'), fine = matchMedia('(hover: hover) and (pointer: fine)');
let relief, parts = [], turners = [], flow = scrollY, cam = null, shown = null, intro = null, leaving = null, tint = null, awake = false, last = 0, tilt = [0, 0], aim = [0, 0], pointer = null, wide = 0, slim = null, end = 0;

const narrow = () => innerWidth <= innerHeight || (innerWidth <= 900 && innerWidth <= innerHeight * 1.5); // the same rule as in styles.css
const turned = y => still.matches ? 0 : y / tall() * SPIN;
const tall = () => canvas.clientHeight || innerHeight; // on phones the canvas reaches behind the address bar
// The part of the window left for the scene, from -1 to 1 each way: beside the words, or above them in a tall window
function room(p) {
  const x = v => v / innerWidth * 2 - 1, y = v => 1 - v / tall() * 2, w = p.words[0];
  return narrow() ? { up: true, l: -(CAMS[p.cam].side || 1.04), r: CAMS[p.cam].side || 1.04, t: y(nav.offsetHeight + 6), b: y(p.lip - 16) } : { l: x(w.getBoundingClientRect().right + innerWidth * .026), r: 1, t: y(nav.offsetHeight + 16), b: y(innerHeight - 100) };
}
function shot(p) { // stand as close as that space allows
  const { yaw, pitch, reach, high, over } = CAMS[p.cam], { up, l, r, t, b } = p.room, right = r + (up ? 0 : over), fov = up ? 36 : 30, f = 1 / Math.tan(fov * deg / 2), a = innerWidth / tall();
  const c = Math.cos(pitch * deg), s = Math.sin(pitch * deg), top = d => f * (reach * s + high * c) / (d + reach * c - high * s), foot = d => f * reach * s / (d - reach * c);
  let d = Math.hypot(2 * f * reach / (a * (right - l)), reach * c); while (d < 40 && top(d) + foot(d) > t - b) d *= 1.01; // wide enough, and no taller
  const half = f * reach / (a * Math.sqrt(d * d - reach * reach * c * c));
  return [p.next ? near(yaw - turned(end), yaw) : yaw, pitch, d, up ? 0 : Math.max(l + half, (l + r) / 2), (t + b - top(d) + foot(d)) / 2, fov]; // the last scene ends up facing exactly as the next page begins
}
function engine() { // started by the first page that has a scene, so Home stays light
  if (relief !== undefined) return; if (matchMedia('(forced-colors: active)').matches) return fall();
  try { relief = new Relief(canvas, innerWidth < 800 ? { map: 512, spokes: 360, hoops: 200, steps: 40 } : {}); root.classList.remove('flat'); root.classList.add('gl'); size(); } catch (e) { fall(); console.info('Still pictures instead of the live relief:', e.message); }
}
function fall(again) { relief = again ? undefined : null; root.classList.remove('gl'); root.classList.add('flat'); } // again: the next page may try once more
function read() {
  parts = [...document.querySelectorAll('main > section')].map(el => ({
    el, set: el.dataset.set || null, layer: +(el.dataset.layer || 0), tone: el.dataset.tone, cam: el.dataset.cam, next: el.classList.contains('next'),
    pins: [...el.querySelectorAll('.pins li')], cap: el.querySelector(':scope > .cap, .hold > .cap'), words: el.dataset.set ? [...el.querySelectorAll('.say, :scope > .cap, .hold > .cap')] : [], hold: el.querySelector('.hold'),
  }));
  turners = [...document.querySelectorAll('[data-turn]')].map(el => ({ el, box: el.closest('section'), angle: el.dataset.turn.split(' ').map(Number) }));
  if (parts.some(p => p.set)) engine();
  if (relief) for (const i of document.querySelectorAll('.still img')) { // the live scene has no text of its own, so the still picture's description stands in
    const say = i.closest('.hold').querySelector('.say'); if (say.querySelector('.sr')) continue; const d = document.createElement('p'); d.className = 'sr'; d.textContent = `Picture: ${i.alt}`; say.append(d);
  }
  measure(); const r = relief; if (r) for (const p of parts) if (p.set) { const get = () => r.load(p.set, `assets/relief/${p.set}.webp`, SETS[p.set].layers); get().catch(get).then(wake, () => fall(true)); }
}
function measure() {
  end = root.scrollHeight - innerHeight; const vh = root.clientHeight; // stays the same while a phone's address bar comes and goes
  for (const p of parts) {
    p.top = p.el.getBoundingClientRect().top + scrollY; if (!p.set) continue;
    p.lip = innerHeight * .5; if (p.hold) p.hold.style.removeProperty('--up');
    if (p.hold && narrow()) { // a tall window: the words begin just below the middle, or higher when there are many of them, and the scene ends where they begin
      const a = p.words[0], z = p.words.at(-1), { paddingTop, paddingBottom } = getComputedStyle(p.hold), high = parseFloat(paddingTop), left = vh - high - parseFloat(paddingBottom) - (z.offsetTop + z.offsetHeight - a.offsetTop);
      p.hold.style.setProperty('--up', `${clamp(left, vh * .24, vh * (innerWidth > 620 ? .57 : .51) - high)}px`); p.lip = a.offsetTop;
    }
    if (p.hold) p.hold.style.top = `${Math.min(0, innerHeight - p.hold.offsetHeight)}px`; // words taller than a small window scroll to their end before they stop
    p.room = room(p);
  }
}

// ---- one frame --------------------------------------------------------------
// Which two sections are on screen, and how far the scene has got between them: 3.4 is 40% of the way from section 3 to section 4
function place(y) {
  const lip = narrow() ? 1 : .92; let i = 0; for (let k = 1; k < parts.length; k++) if (y + innerHeight * lip > parts[k].top) i = k;
  return i ? i - 1 + clamp((y + innerHeight * lip - parts[i].top) / (innerHeight * (lip - .08))) : 0;
}
function look(P) {
  const i = Math.min(parts.length - 1, Math.floor(P)), j = Math.min(parts.length - 1, i + 1), A = parts[i], B = parts[j], m = i === j ? 0 : P - i, cut = !A.set ? narrow() ? .78 : .62 : A.tone === B.tone ? .5 : .32;
  const s = { set: A.set || B.set, a: A.layer, b: A.layer, turn: 0, gain: [A.set ? 1 : 0, 0], beam: 0, beamOn: 0 };
  if (m > 0 && A.set && A.set === B.set) Object.assign(s, { b: B.layer, turn: m, gain: [1, 1], beam: m, beamOn: A.layer === B.layer ? 0 : clamp(Math.min(m, 1 - m) * 9) });
  else if (m > 0) {
    const out = A.set ? clamp(1 - m / (B.set ? cut : .45)) : 0;
    if (out > 0) s.gain = [ease(out), 0];
    else if (B.set) { const t = clamp((m - cut) / (1 - cut)); Object.assign(s, { set: B.set, a: B.layer, b: B.layer, turn: t, gain: [0, 1], beam: t, beamOn: clamp(Math.min(t, 1 - t) * 9) }); }
    else s.gain = [0, 0];
  }
  const e = ease(m), a = A.set ? A : B, b = B.set ? B : A, there = a.set && shot(b); if (A.set && B.set) s.lip = mix(A.lip, B.lip, e);
  return { ...s, want: there ? shot(a).map((v, k) => mix(v, there[k], e)) : cam || [0, 30, 4, 0, 0, 30], part: m < cut ? A : B, near: 1 - Math.min(m, 1 - m) * 2 };
}
// The ground turns into the next section's colour as that section comes up the window. The ink is whichever of the two reads better on it
function ground(y) {
  const [from, to] = parts.some(p => p.set) ? [.76, .5] : [.84, .42]; let tone = parts[0].tone, ramp = RAMPS[tone], inks = [tone];
  for (const p of parts) {
    const t = clamp((y + innerHeight * from - p.top) / (innerHeight * (from - to))); if (p.tone === tone || t <= 0) continue;
    ramp = blend(ramp, RAMPS[p.tone], ease(t), via(tone, p.tone)); inks = t < 1 ? [tone, p.tone] : [p.tone]; tone = p.tone;
  }
  return { ramp, ink: inks.reduce((a, b) => Math.abs(INKS[b] - ramp[0][0]) > Math.abs(INKS[a] - ramp[0][0]) ? b : a) };
}
function frame(now) { // now can be a little earlier than the wake-up call, so the step is kept positive
  const dt = clamp((now - last) / 1000, .001, .05); last = now; let busy = false; const quiet = still.matches, damp = k => quiet ? 1 : 1 - Math.exp(-k * dt);
  if (wheel) busy = glideScroll(dt) || busy;
  flow += (scrollY - flow) * damp(9); if (Math.abs(scrollY - flow) < .3) flow = scrollY; else busy = true;
  const P = place(flow), s = look(quiet ? Math.round(P) : P), g = ground(flow), t = performance.now(); let ramp = g.ramp;
  if (leaving) { const q = clamp((t - leaving.at) / 420); if (leaving.state) Object.assign(s, leaving.state, { gain: leaving.state.gain.map(v => v * (1 - ease(q))), beamOn: 0 }); ramp = leaving.ramp; busy = true; }
  else if (intro) {
    if (s.set && relief && !relief.sets[s.set]) intro.at = t; const q = quiet || !relief ? 1 : clamp((t - intro.at) / intro.ms);
    if (q >= 1 || P > .02 || !s.set) intro = null; else Object.assign(s, { gain: [0, s.gain[0]], turn: q, beam: q, beamOn: clamp((1 - q) * 9) }); busy = true;
  }
  if (tint) { const q = quiet ? 1 : clamp((t - tint.at) / 1100); ramp = blend(tint.ramp, ramp, glide(q), via(tint.tone, g.ink)); if (q >= 1) tint = null; else { busy = true; const L = ramp[0][0]; if (Math.abs(INKS[tint.tone] - L) > Math.abs(INKS[g.ink] - L)) g.ink = tint.tone; } }
  for (let k = 0; k < 2; k++) { tilt[k] += (aim[k] - tilt[k]) * damp(4); if (Math.abs(aim[k] - tilt[k]) > .001) busy = true; }
  cam ||= [...s.want]; for (let k = 0; k < cam.length; k++) { cam[k] += (s.want[k] - cam[k]) * damp(3.5); if (Math.abs(s.want[k] - cam[k]) > .002) busy = true; }

  const colour = css(ramp[0]); root.style.setProperty('--now', colour); if (root.dataset.tone !== g.ink) root.dataset.tone = g.ink;
  if (relief) {
    const yaw = cam[0] + turned(flow); relief.draw({ ...(SETS[s.set] || SETS.radar), ...s, ramp: ramp.map(toRgb), camera: { yaw: (yaw + tilt[0]) * deg, pitch: (cam[1] + tilt[1]) * deg, dist: cam[2], x: cam[3], y: cam[4], fov: cam[5] * deg } }); pins(s); s.yaw = yaw;
  }
  for (const o of turners) { const b = o.box.getBoundingClientRect(), q = clamp((innerHeight - b.top - scrollY + flow) / (innerHeight + b.height)); o.el.style.rotate = `${mix(...o.angle, quiet ? .5 : q).toFixed(2)}deg`; }
  if (relief && narrow()) for (const p of parts) for (const w of p.words) { // tall windows: words fade line by line as they pass under the scene
    const r = w.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) w.style.setProperty('--cut', `${Math.round(Math.max(p.lip, s.lip || 0) + (p.hold ? 0 : 44) - r.top)}px`);
  }
  s.ramp = ramp; s.tone = g.ink; shown = s; label();
  if (busy) requestAnimationFrame(frame); else { awake = false; if (bar.content !== colour) bar.content = colour; }
}
function wake() { if (!awake) { awake = true; last = performance.now(); requestAnimationFrame(frame); } }
function pins(s) {
  parts.forEach((p, i) => p.cap?.classList.toggle('on', p === s.part && s.near > (parts[i + 1]?.set ? .6 : .88) && !leaving));
  for (const p of parts) for (const li of p.pins) {
    const on = p === s.part && s.near > .9 && !intro && !leaving; li.classList.toggle('on', on); if (!on) continue;
    const r = +li.dataset.r, a = +li.dataset.az * deg, [x, y] = relief.project(Math.sin(a) * r, (+li.dataset.h || .1), Math.cos(a) * r);
    li.classList.toggle('flip', x * innerWidth + li.firstChild.offsetWidth > innerWidth - 24); li.style.transform = `translate(${(x * innerWidth).toFixed(1)}px, ${(y * tall()).toFixed(1)}px)`;
  }
}

// ---- the value under the pointer ----------------------------------------------
const say = {
  radar: (t, r, v, layer) => layer === 5 ? '' : `${Math.round(t * 360) % 360}°, ${(r * 24).toFixed(1)} km${v > .02 ? `, ${Math.round(v * 60 + [3, 0, 0, 8.6, 0][layer])} dB over noise` : ''}`,
  mesh: (t, r, v) => r > .17 && r < .33 ? `Second ${Math.floor(t * 60)}: relay ${v > .5 ? 'talking' : 'listening'}` : r > .4 && r < .95 ? `Second ${Math.floor(t * 60)}, device ${Math.min(10, Math.floor((r - .4) / .055) + 1)}: ${v > .5 ? 'delivered' : v < .2 ? 'lost' : 'silent'}` : '',
  roles: (t, r) => { const k = Math.floor((r - .24) / .1), n = ['Astronomy', 'Mathematics tutor', 'Taekwondo', 'Student Representative', 'Raspberry Pi workshops', 'IEEE ComSoc', 'SPARK Branch'][k]; return n && (r - .24) % .1 < .055 ? `${n}, ${2020 + Math.floor(t * 7)}` : ''; },
  haps: (t, r, v) => `${Math.round(r * 80.6)} km out${v > .02 ? `, ${Math.round(v * 190)} mJ a report` : ''}`,
};
function label() {
  const s = shown, on = pointer && fine.matches && relief && s?.set && s.near === 1 && !intro && !leaving && Math.max(...s.gain) > .9 && say[s.set]; let text = '';
  if (on) { const g = relief.ground(pointer[0] / innerWidth, pointer[1] / tall()); if (g && g.r < .95) text = say[s.set](g.t, g.r, relief.level(s.set, s.a, g.t, g.r), s.a); }
  probe.classList.toggle('on', !!text); if (text) { probe.textContent = text; probe.style.transform = `translate(${pointer[0]}px, ${pointer[1]}px)`; }
}
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return; pointer = e.target.closest('a, button, .bar, .sheet, .say') ? null : [e.clientX, e.clientY];
  if (!relief) return; aim = still.matches ? [0, 0] : [(e.clientX / innerWidth - .5) * -3, (e.clientY / innerHeight - .5) * 1.6]; wake();
}, { passive: true });
document.addEventListener('pointerleave', () => { pointer = null; aim = [0, 0]; wake(); });

// ---- wheel scrolling with a little weight; touch and keyboard stay native -----------
let wheel = null;
function glideScroll(dt) {
  if (Math.abs(scrollY - wheel.was) > 3) { wheel = null; return false; }
  const d = wheel.to - wheel.at; if (Math.abs(d) < .5) { scrollTo({ top: wheel.to, behavior: 'instant' }); wheel = null; return false; }
  wheel.at += d * (1 - Math.exp(-6.3 * dt)); scrollTo({ top: wheel.at, behavior: 'instant' }); wheel.was = scrollY; return true;
}
addEventListener('wheel', e => {
  if (still.matches || !fine.matches || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.defaultPrevented) return; e.preventDefault();
  const step = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1); wheel ||= { at: scrollY, was: scrollY, to: scrollY }; wheel.to = clamp(wheel.to + step, 0, root.scrollHeight - innerHeight); wake();
}, { passive: false });

// ---- moving between pages -------------------------------------------------------
const cache = new Map(), page = u => { const k = u.pathname; if (!cache.has(k)) cache.set(k, fetch(k).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
const inside = a => a && a.origin === location.origin && !a.target && !a.hasAttribute('download') && (/\.html$/.test(a.pathname) || a.pathname.endsWith('/')) && new URL('.', a.href).pathname === new URL('.', location.href).pathname, same = p => p.replace(/index\.html$/, '');
let trip = 0, here = location.pathname, noted = 0;
const stay = () => { if (!root.classList.contains('leaving')) return; trip++; leaving = null; root.classList.remove('leaving'); wake(); }; // changed their mind before the page changed
async function go(url, { push = true, top, onward = false } = {}) {
  const id = ++trip; if (push && location.pathname === here) history.replaceState({ top: scrollY }, ''); wheel = null; let text; const quiet = still.matches;
  onward &&= relief && shown?.part.next && !url.hash; // the end of a page already shows the next page's scene, so it simply carries on
  if (shown && !onward) leaving = { at: performance.now(), state: shown.set ? { ...shown } : null, ramp: shown.ramp };
  root.classList.add('leaving'); wake();
  try { [text] = await Promise.all([page(url), new Promise(r => setTimeout(r, quiet ? 0 : onward ? 240 : 420))]); } catch { if (id === trip) location.href = url; return; }
  if (id !== trip) return; const doc = new DOMParser().parseFromString(text, 'text/html'), main = doc.querySelector('main'), v = d => d.querySelector('script[type=module]')?.getAttribute('src'); if (!main || v(doc) !== v(document)) { location.href = url; return; } // not a page of ours, or a newer version of the site: load it whole
  if (push) history.pushState({ top: 0 }, '', url); here = url.pathname; document.querySelector('main').replaceWith(main); document.title = doc.title;
  const menu = doc.querySelectorAll('.bar a'); document.querySelectorAll('.bar a').forEach((a, i) => { const v = menu[i]?.getAttribute('aria-current'); v ? a.setAttribute('aria-current', v) : a.removeAttribute('aria-current'); });
  const before = shown; if (before) tint = { ramp: before.ramp, tone: before.tone, at: performance.now() }; leaving = null; root.classList.remove('leaving'); read();
  const spot = url.hash && document.getElementById(url.hash.slice(1)); scrollTo({ top: top ?? (spot ? spot.getBoundingClientRect().top + scrollY : 0), behavior: 'instant' }); measure(); flow = scrollY; nav.classList.remove('away'); nav.classList.toggle('top', scrollY < 30);
  if (onward && before.set === parts[0].set && before.a === parts[0].layer) cam[0] = near(before.yaw, shot(parts[0])[0]); else { cam = null; intro = { at: performance.now(), ms: 1500 }; }
  const h = top === undefined && spot ? spot.querySelector('h1, h2') || spot : main.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } wake();
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!inside(a) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (same(a.pathname) === same(location.pathname) && same(a.pathname) === same(here)) { stay(); if (a.hash && a.pathname !== location.pathname) { e.preventDefault(); location.hash = a.hash; } else if (!a.hash) { e.preventDefault(); scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' }); } return; }
  e.preventDefault(); go(new URL(a.href), { onward: !!a.closest('.next h2') });
});
document.addEventListener('pointerover', e => { const a = e.target.closest?.('a[href]'); if (inside(a) && a.pathname !== location.pathname) page(new URL(a.href)).catch(() => {}); });
addEventListener('popstate', e => { if (location.pathname === here) { stay(); if (e.state) scrollTo({ top: e.state.top, behavior: 'instant' }); return; } go(new URL(location.href), { push: false, top: e.state?.top }); });
history.scrollRestoration = 'manual'; addEventListener('pagehide', () => history.replaceState({ top: scrollY }, '')); addEventListener('pageshow', e => { if (e.persisted) stay(); });
addEventListener('scroll', () => { clearTimeout(noted); noted = setTimeout(() => location.pathname === here && !leaving && history.replaceState({ top: scrollY }, ''), 150); }, { passive: true });

// ---- size, visibility, start ---------------------------------------------------
function size() { const d = Math.min(devicePixelRatio, narrow() ? 1.5 : 2, 2600 / innerWidth); canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(tall() * d); }
function fit() { if (relief) size(); if (wide !== innerWidth || slim !== narrow()) { wide = innerWidth; slim = narrow(); cam = null; } measure(); wake(); }
let before = 0; addEventListener('scroll', () => { const y = scrollY; nav.classList.toggle('top', y < 30); if (Math.abs(y - before) > 8) { nav.classList.toggle('away', y > before && y > 140); before = y; } wake(); }, { passive: true });
addEventListener('resize', fit); addEventListener('beforeprint', () => { for (const i of document.images) i.loading = 'eager'; }); still.addEventListener('change', wake); new ResizeObserver(() => { measure(); wake(); }).observe(document.body);
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fall(); }); canvas.addEventListener('webglcontextrestored', () => { relief = undefined; read(); wake(); });
read(); fit(); const back = history.state?.top; if (back) scrollTo({ top: back, behavior: 'instant' }); else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
measure(); flow = scrollY; nav.classList.toggle('top', scrollY < 30); intro = { at: performance.now(), ms: 2280 }; if (!history.state) history.replaceState({ top: scrollY }, ''); wake();
window.__site = { get state() { return { place: place(flow), spin: turned(flow), yaw: shown?.yaw, set: shown?.set, layer: shown?.a, gain: shown?.gain, tone: shown?.tone, intro: !!intro, awake, gl: !!relief, loaded: Object.keys(relief?.sets || {}) }; }, get relief() { return relief; } }; // for the checks and tools/stills.mjs

// ---- the boxes over the tools stay inside the window ---------------------------------
for (const type of ['pointerover', 'focusin']) document.addEventListener(type, e => {
  const li = e.target.closest?.('.kit li'), box = li?.querySelector('.tip'); if (!box) return; const r = li.getBoundingClientRect(), mid = r.left + r.width / 2, half = box.offsetWidth / 2, edge = 14;
  box.style.setProperty('--shift', `${Math.round(clamp(0, edge + half - mid, innerWidth - edge - half - mid))}px`);
});

// ---- reading a value off a chart ----------------------------------------------
document.addEventListener('pointermove', e => {
  const svg = e.target.closest?.('svg[data-read]'); document.querySelectorAll('.read').forEach(g => g.ownerSVGElement !== svg && g.remove()); if (!svg) return;
  const w = svg.viewBox.baseVal.width, box = svg.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * w, [top, foot] = svg.dataset.box.split(',').map(Number), near = JSON.parse(svg.dataset.read).reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a);
  let g = svg.querySelector('.read'); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'read'); g.innerHTML = '<path class="ln"/><text y="14" text-anchor="end"/>'; svg.append(g); }
  g.firstChild.setAttribute('d', `M${near[0]} ${top}V${foot}`); g.lastChild.setAttribute('x', w); g.lastChild.textContent = near[1];
}, { passive: true });
