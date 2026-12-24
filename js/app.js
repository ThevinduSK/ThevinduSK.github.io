// One canvas and one scene for the whole site. Pages are real HTML files; moving between them swaps <main> and keeps the scene alive.
import { Relief, linear } from './relief.js';

const TONES = { // five stops from the page colour (level zero) to the strongest echo
  marigold: ['#D8A03C', '#D9702F', '#AC3A3A', '#5F2348', '#1F1238'], haze: ['#B7C3CC', '#8A9FBB', '#5868A0', '#3D2F6B', '#200F33'],
  high: ['#2F4D78', '#5B83A6', '#A9BDBD', '#ECD8A4', '#FFF4D6'], laterite: ['#7D3A2B', '#B14F2D', '#DD8438', '#F2C063', '#FFF0C8'], denim: ['#86A5DE', '#A3BCE8', '#C6D6F3', '#E6EEFB', '#FFFFFF'], clay: ['#D3A596', '#C8705C', '#A23F48', '#5C2349', '#1F1238'] };
const RAMPS = Object.fromEntries(Object.entries(TONES).map(([k, v]) => [k, v.map(linear)]));
const SETS = { radar: { layers: 6, scale: .22, rings: 4.8, zero: 0 }, mesh: { layers: 3, scale: .15, rings: 1, zero: .35 }, haps: { layers: 3, scale: .11, rings: 1, zero: 0 }, link: { layers: 2, scale: .34, rings: 1, zero: 0 }, roles: { layers: 1, scale: .26, rings: 1, zero: 0 }, wave: { layers: 1, scale: .1, rings: 1, zero: 0 } };
const SPIN = 32, SWEEP = 3; // degrees the scene turns for each screen height scrolled; Home's wave turns three times as far, which makes its crests travel outwards
const deg = Math.PI / 180, CAMS = { // turn, height, distance, shift right and up, lens; second row for narrow screens
  wide: [[30, 27, 2.05, .3, -.05, 30], [30, 33, 2.95, 0, -.08, 36]], tracks: [[17, 47, 2.6, .22, -.02, 30], [17, 52, 5.9, -.06, .06, 36]],
  mesh: [[24, 43, 3.2, .3, .15, 30], [24, 50, 5.3, 0, .06, 36]], haps: [[28, 30, 3.15, .27, .06, 30], [28, 36, 5.9, 0, .06, 36]], link: [[35, 32, 3.3, .3, .1, 30], [35, 38, 6.2, 0, .06, 36]], roles: [[20, 38, 3.1, .3, .08, 30], [20, 44, 5.6, 0, .06, 36]],
  home: [[30, 27, 2.35, .36, -.1, 30], [30, 32, 4.2, 0, -.3, 36]],
  wave1: [[30, 40, 3.3, .58, .02, 30], [30, 42, 5.6, 0, .58, 36]], wave2: [[30, 17, 2.7, .6, -.12, 30], [30, 20, 4.9, 0, .5, 36]], wave3: [[30, 64, 3.5, .6, 0, 30], [30, 66, 6.4, 0, .58, 36]],
  wave4: [[30, 30, 2.5, .66, -.04, 30], [30, 32, 4.6, 0, .54, 36]], wave5: [[30, 21, 2.9, .56, -.22, 30], [30, 24, 5.2, 0, .66, 36]],
  radarside: [[17, 44, 3.3, .42, .02, 30], [17, 44, 6.4, 0, .5, 36]], meshside: [[24, 43, 3.7, .43, .02, 30], [24, 43, 5.8, 0, .56, 36]], hapsside: [[28, 34, 3.9, .41, .0, 30], [28, 34, 6.2, 0, .56, 36]] };

const root = document.documentElement, canvas = document.querySelector('#relief'), probe = document.querySelector('#probe'), nav = document.querySelector('.bar');
const still = matchMedia('(prefers-reduced-motion: reduce)'), fine = matchMedia('(hover: hover) and (pointer: fine)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), glide = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
const blend = (a, b, t) => a.map((c, i) => c.map((v, k) => mix(v, b[i][k], t))), hex = c => `rgb(${c.map(v => Math.round(Math.pow(v, 1 / 2.2) * 255)).join()})`;

let relief = null, parts = [], place = 0, cam = null, shown = null, intro = null, leaving = null, tint = null, awake = false, last = 0, tilt = [0, 0], aim = [0, 0], pointer = null, spin = 0, rise = 1;
try { relief = new Relief(canvas, innerWidth < 800 ? { map: 512, spokes: 360, hoops: 200, steps: 40 } : {}); root.classList.add('gl'); } catch (e) { root.classList.add('flat'); console.info('Still pictures instead of the live relief:', e.message); }

// ---- what the page asks for -------------------------------------------------
const narrow = () => innerWidth <= 900 && innerWidth <= innerHeight * 1.5; // the same rule as in styles.css
const shot = p => { const c = CAMS[p?.cam || 'wide']; return c[narrow() ? 1 : 0]; }, turned = () => still.matches ? 0 : scrollY / innerHeight * SPIN;
const risen = () => parts[0]?.grow && !still.matches ? ease(clamp((scrollY / innerHeight - .02) / .5)) : 1; // Home starts flat, and the first half screen of scrolling raises the wave
function read() {
  parts = [...document.querySelectorAll('main > section')].map(el => ({ el, set: el.dataset.set || null, tell: el.classList.contains('tell'), grow: 'grow' in el.dataset, layer: +(el.dataset.layer || 0), tone: el.dataset.tone, cam: el.dataset.cam, pins: [...el.querySelectorAll('.pins li')], words: el.querySelectorAll('.say > *, .result > *') }));
  measure(); for (const p of parts) if (p.set && relief) relief.load(p.set, `assets/relief/${p.set}.webp`, SETS[p.set].layers).then(wake, () => fall());
  const see = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), see.unobserve(e.target))), { threshold: .12 }); document.querySelectorAll('[data-rise], .stage .hold').forEach(e => see.observe(e));
}
function measure() { for (const p of parts) p.top = p.el.getBoundingClientRect().top + scrollY; }
function fall() { relief = null; root.classList.remove('gl'); root.classList.add('flat'); }
function target() { const lip = narrow() ? 1 : .92; let i = 0; for (let k = 1; k < parts.length; k++) if (scrollY + innerHeight * lip > parts[k].top) i = k; if (!i) return 0; return i - 1 + clamp((scrollY + innerHeight * lip - parts[i].top) / (innerHeight * (lip - .08))); }

// ---- one frame --------------------------------------------------------------
function look(P) {
  const i = Math.min(parts.length - 1, Math.floor(P)), j = Math.min(parts.length - 1, i + 1), A = parts[i], B = parts[j], m = i === j ? 0 : P - i, cut = A.tone === B.tone ? .5 : .32, s = { set: A.set || B.set, a: A.layer, b: A.layer, turn: 0, gain: [A.set ? 1 : 0, 0], beam: 0, beamOn: 0 };
  if (m > 0 && A.set && A.set === B.set) Object.assign(s, { b: B.layer, turn: m, gain: [1, 1], beam: m, beamOn: A.layer === B.layer ? 0 : clamp(Math.min(m, 1 - m) * 9) });
  else if (m > 0) { const out = A.set ? clamp(1 - m / (B.set ? cut : .6)) : 0; if (out > 0) s.gain = [ease(out), 0]; else if (B.set) { const t = clamp((m - cut) / (1 - cut)); Object.assign(s, { set: B.set, a: B.layer, b: B.layer, turn: t, gain: [0, 1], beam: t, beamOn: clamp(Math.min(t, 1 - t) * 9) }); } else s.gain = [0, 0]; }
  const e = ease(m), a = shot(A.set ? A : B), b = shot(B.set ? B : A); return { ...s, ramp: blend(RAMPS[A.tone], RAMPS[B.tone], ease(clamp((m - .2) / .24))), want: a.map((v, k) => mix(v, b[k], e)), part: m < cut ? A : B, near: 1 - Math.min(m, 1 - m) * 2 };
}
function frame(now) { // now can be a little earlier than the wake-up call, so the step is kept positive
  const dt = clamp((now - last) / 1000, .001, .05); last = now; let busy = false; const quiet = still.matches, damp = k => quiet ? 1 : 1 - Math.exp(-k * dt);
  if (wheel) busy = glideScroll(dt) || busy;
  const goal = quiet ? Math.round(target()) : target(); place += (goal - place) * damp(fine.matches ? 10 : 8); if (Math.abs(goal - place) < .0004) place = goal; else busy = true;
  const up = risen(); rise += (up - rise) * damp(8); if (Math.abs(up - rise) > .001) busy = true; else rise = up;
  const s = look(place), t = performance.now(); let ramp = s.ramp; s.gain = s.gain.map(v => v * rise);
  if (leaving) { const q = clamp((t - leaving.at) / 420); Object.assign(s, leaving.state, { gain: leaving.state.gain.map(v => v * (1 - ease(q))), beamOn: 0 }); ramp = leaving.state.ramp; busy = true; }
  else if (intro) { if (relief && !relief.sets[s.set]) intro.at = t; const q = quiet || !relief ? 1 : clamp((t - intro.at) / intro.ms); if (q >= 1 || place > .02 || !s.set) intro = null; else Object.assign(s, { gain: [0, s.gain[0]], turn: q, beam: q, beamOn: clamp((1 - q) * 9) }); busy = true; }
  if (tint) { const q = quiet ? 1 : clamp((t - tint.at) / 1100); ramp = blend(tint.from, ramp, glide(q)); if (q >= 1) tint = null; else busy = true; }
  for (let k = 0; k < 2; k++) { tilt[k] += (aim[k] - tilt[k]) * damp(4); if (Math.abs(aim[k] - tilt[k]) > .001) busy = true; }
  const facing = turned(); spin += (facing - spin) * damp(8); if (Math.abs(facing - spin) > .01) busy = true; else spin = facing;
  cam ||= [...s.want]; for (let k = 0; k < cam.length; k++) { cam[k] += (s.want[k] - cam[k]) * damp(3.5); if (Math.abs(s.want[k] - cam[k]) > .002) busy = true; }
  s.ramp = ramp; const ground = hex(ramp[0]); root.style.setProperty('--now', ground); const tone = s.part.tone; if (nav.dataset.tone !== tone) nav.dataset.tone = tone; nav.classList.toggle('solid', !s.part.set); nav.classList.toggle('half', s.part.tell);
  if (relief) {
    const conf = SETS[s.set] || SETS.radar; relief.draw({ ...conf, ...s, camera: { yaw: (cam[0] + spin * (s.set === 'wave' ? SWEEP : 1) + tilt[0]) * deg, pitch: (cam[1] + tilt[1]) * deg, dist: cam[2], x: cam[3], y: cam[4], fov: cam[5] * deg } }); pins(s);
  }
  fade(place);
  shown = s; if (busy) requestAnimationFrame(frame); else awake = false; label();
}
// Titles travel with the page. The smaller words step aside while the scene changes, so they never cross the peaks;
// and where the ground changes colour, the old words go as the new ones come. On phones, details fade as they reach the scene above them.
function fade(P) {
  const i = Math.floor(P), m = P - i; const put = (e, o) => { if (e.shade !== o) { e.shade = o; e.style.opacity = o === 1 ? '' : o; } };
  parts.forEach((p, k) => {
    const other = k === i ? parts[i + 1] : k === i + 1 ? parts[i] : null, moving = other && m > 0, turn = moving && other.tone !== p.tone;
    const tops = p.tell && narrow() ? [...p.el.children].map(c => clamp((c.getBoundingClientRect().bottom / innerHeight - .42) / .1)) : [];
    [...p.el.children].forEach((c, n) => put(c, tops[n] < 1 ? tops[n] : !turn ? 1 : k === i ? clamp(1 - (m - .12) / .2) : clamp((m - .22) / .2)));
    for (const c of p.words) put(c, !moving ? 1 : k === i ? clamp(narrow() ? 1 - m / .07 : 1 - (m - .04) / .2) : clamp((m - .74) / .2));
  });
}
function wake() { if (!awake) { awake = true; last = performance.now(); requestAnimationFrame(frame); } }
function pins(s) {
  for (const p of parts) for (const li of p.pins) { const on = p === s.part && s.near > .9 && !intro && !leaving; li.classList.toggle('on', on); if (!on) continue; const r = +li.dataset.r, a = +li.dataset.az * deg, [x, y] = relief.project(Math.sin(a) * r, (+li.dataset.h || .1), Math.cos(a) * r); li.classList.toggle('flip', x > .86); li.style.transform = `translate(${(x * innerWidth).toFixed(1)}px, ${(y * innerHeight).toFixed(1)}px)`; }
}

// ---- the value under the pointer ----------------------------------------------
const say = {
  radar: (t, r, v, layer) => layer === 5 ? '' : `${Math.round(t * 360) % 360}°, ${(r * 24).toFixed(1)} km${v > .02 ? `, ${Math.round(v * 60 + [3, 0, 0, 8.6, 0][layer])} dB over noise` : ''}`,
  mesh: (t, r, v) => r > .17 && r < .33 ? `Second ${Math.floor(t * 60)}: relay ${v > .5 ? 'talking' : 'listening'}` : r > .4 && r < .95 ? `Second ${Math.floor(t * 60)}, device ${Math.min(10, Math.floor((r - .4) / .055) + 1)}: ${v > .5 ? 'delivered' : v < .2 ? 'lost' : 'silent'}` : '',
  roles: (t, r) => { const k = Math.floor((r - .24) / .1), n = ['Astronomy', 'Mathematics tutor', 'Taekwondo', 'Student Representative', 'Raspberry Pi workshops', 'IEEE ComSoc', 'SPARK Branch'][k]; return n && (r - .24) % .1 < .055 ? `${n}, ${2020 + Math.floor(t * 7)}` : ''; },
  haps: (t, r, v) => `${Math.round(r * 80.6)} km out${v > .02 ? `, ${Math.round(v * 190)} mJ a report` : ''}` };
function label() {
  const s = shown, on = pointer && fine.matches && relief && s?.set && s.near === 1 && !intro && !leaving && Math.max(...s.gain) > .9 && say[s.set]; let text = '';
  if (on) { const g = relief.ground(pointer[0] / innerWidth, pointer[1] / innerHeight); if (g && g.r < .95) text = say[s.set](g.t, g.r, relief.level(s.set, s.a, g.t, g.r), s.a); }
  probe.classList.toggle('on', !!text); if (text) { probe.textContent = text; probe.style.transform = `translate(${pointer[0]}px, ${pointer[1]}px)`; }
}
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; pointer = e.target.closest('a, button, .bar, .sheet') ? null : [e.clientX, e.clientY]; aim = still.matches ? [0, 0] : [(e.clientX / innerWidth - .5) * -3, (e.clientY / innerHeight - .5) * 1.6]; wake(); }, { passive: true });
document.addEventListener('pointerleave', () => { pointer = null; aim = [0, 0]; wake(); });

// ---- wheel scrolling with a little weight; touch and keyboard stay native -----------
let wheel = null;
function glideScroll(dt) { if (Math.abs(scrollY - wheel.was) > 3) { wheel = null; return false; } const d = wheel.to - wheel.at; if (Math.abs(d) < .5) { scrollTo({ top: wheel.to, behavior: 'instant' }); wheel = null; return false; } wheel.at += d * (1 - Math.exp(-6.3 * dt)); scrollTo({ top: wheel.at, behavior: 'instant' }); wheel.was = scrollY; return true; }
addEventListener('wheel', e => { if (still.matches || !fine.matches || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.defaultPrevented) return; e.preventDefault(); const step = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1); wheel ||= { at: scrollY, was: scrollY, to: scrollY }; wheel.to = clamp(wheel.to + step, 0, root.scrollHeight - innerHeight); wake(); }, { passive: false });

// ---- moving between pages -------------------------------------------------------
const cache = new Map(), page = u => { const k = u.pathname; if (!cache.has(k)) cache.set(k, fetch(u.pathname).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
const inside = a => a && a.origin === location.origin && !a.target && !a.hasAttribute('download') && (/\.html$/.test(a.pathname) || a.pathname.endsWith('/'));
let trip = 0, here = location.pathname, noted = 0;
const stay = () => { if (!root.classList.contains('leaving')) return; trip++; leaving = null; root.classList.remove('leaving'); wake(); }; // changed their mind before the page changed
async function go(url, { push = true, top } = {}) {
  const id = ++trip; if (push) history.replaceState({ top: scrollY }, ''); wheel = null; let text;
  const quiet = still.matches; if (shown) leaving = { at: performance.now(), state: { ...shown } }; root.classList.add('leaving'); wake();
  try { [text] = await Promise.all([page(url), new Promise(r => setTimeout(r, quiet ? 0 : 420))]); } catch { location.href = url; return; }
  if (id !== trip) return; const doc = new DOMParser().parseFromString(text, 'text/html'), main = doc.querySelector('main'); if (!main) { location.href = url; return; }
  if (push) history.pushState({ top: 0 }, '', url); here = url.pathname; document.querySelector('meta[name=theme-color]').content = doc.querySelector('meta[name=theme-color]').content; document.querySelector('main').replaceWith(main); document.title = doc.title;
  const menu = doc.querySelectorAll('.bar a'); document.querySelectorAll('.bar a').forEach((a, i) => { const v = menu[i]?.getAttribute('aria-current'); v ? a.setAttribute('aria-current', v) : a.removeAttribute('aria-current'); });
  if (shown) tint = { from: shown.ramp, at: performance.now() }; leaving = null; root.classList.remove('leaving'); root.dataset.tone = doc.documentElement.dataset.tone; read(); const spot = url.hash && document.getElementById(url.hash.slice(1)); scrollTo({ top: top ?? (spot ? spot.getBoundingClientRect().top + scrollY : 0), behavior: 'instant' }); measure(); place = target(); spin = turned(); rise = risen(); cam = null; intro = { at: performance.now(), ms: 1500 }; nav.classList.remove('away');
  const h = top === undefined && spot ? spot.querySelector('h1, h2') || spot : main.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } wake();
}
document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (!inside(a) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; if (a.pathname === location.pathname && a.pathname === here) { stay(); if (!a.hash) { e.preventDefault(); scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' }); } return; } e.preventDefault(); go(new URL(a.href)); });
document.addEventListener('pointerover', e => { const a = e.target.closest?.('a[href]'); if (inside(a) && a.pathname !== location.pathname) page(new URL(a.href)).catch(() => {}); });
addEventListener('popstate', e => { if (location.pathname === here) { stay(); if (e.state) scrollTo({ top: e.state.top, behavior: 'instant' }); return; } go(new URL(location.href), { push: false, top: e.state?.top }); });
history.scrollRestoration = 'manual'; addEventListener('pagehide', () => history.replaceState({ top: scrollY }, ''));
addEventListener('scroll', () => { clearTimeout(noted); noted = setTimeout(() => location.pathname === here && !leaving && history.replaceState({ top: scrollY }, ''), 150); }, { passive: true });

// ---- size, visibility, start ---------------------------------------------------
let wide = 0, slim = null; function fit() { const d = Math.min(devicePixelRatio, narrow() ? 1.5 : 2, 2600 / innerWidth), h = canvas.clientHeight; canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(h * d); if (wide !== innerWidth || slim !== narrow()) { wide = innerWidth; slim = narrow(); cam = null; } measure(); wake(); }
let before = 0; addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - before) > 8) { nav.classList.toggle('away', y > before && y > 140); before = y; } wake(); }, { passive: true });
addEventListener('resize', fit); still.addEventListener('change', wake); new ResizeObserver(() => { measure(); wake(); }).observe(document.body);
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fall(); });
read(); fit(); const back = history.state?.top; if (back) scrollTo({ top: back, behavior: 'instant' }); else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); measure(); place = target(); spin = turned(); rise = risen(); intro = { at: performance.now(), ms: 2280 }; if (!history.state) history.replaceState({ top: scrollY }, ''); wake();
window.__site = { get state() { return { place, spin, rise, set: shown?.set, layer: shown?.a, gain: shown?.gain, intro: !!intro, awake, gl: !!relief, loaded: Object.keys(relief?.sets || {}) }; } };

// ---- reading a value off a chart ----------------------------------------------
document.addEventListener('pointermove', e => {
  const svg = e.target.closest?.('svg[data-read]'); document.querySelectorAll('.read').forEach(g => g.ownerSVGElement !== svg && g.remove()); if (!svg) return;
  const w = svg.viewBox.baseVal.width, box = svg.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * w, [top, foot] = svg.dataset.box.split(',').map(Number), near = JSON.parse(svg.dataset.read).reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a);
  let g = svg.querySelector('.read'); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'read'); g.innerHTML = '<path class="ln"/><text y="14" text-anchor="end"/>'; svg.append(g); }
  g.firstChild.setAttribute('d', `M${near[0]} ${top}V${foot}`); g.lastChild.setAttribute('x', w); g.lastChild.textContent = near[1];
}, { passive: true });
