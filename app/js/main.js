// Ties the screens together.
import { APP } from './name.js';
import { $, h, icon, say } from './dom.js';
import { Spring, fly, calm } from './motion.js';
import * as store from './store.js';
import * as brain from './brain.js';
import * as prices from './prices.js';
import * as scan from './scan.js';
import * as sheet from './sheet.js';
import * as item from './item.js';
import { money, best, rank } from './market.js';

const app = window.claude?.app, connect = app ? await import('./connect.js') : null; // only inside the phone app

document.title = APP;
const body = document.body, note = $('#start-note'), plainNote = note.textContent;
$('#leave').append(icon('close')); $('#torch').append(icon('light'));

// ------------------------------------------------------------------ the room, out of focus, behind everything

const ground = $('#ground');
function paintGround(pic, colour = 0.48) {
  const W = 45, H = Math.max(24, Math.round((W * innerHeight) / innerWidth)), a = document.createElement('canvas'); a.width = W; a.height = H;
  const g = a.getContext('2d', { willReadFrequently: true }), pw = pic.width || pic.naturalWidth, ph = pic.height || pic.naturalHeight, k = Math.max(W / pw, H / ph) * 1.1;
  g.imageSmoothingQuality = 'high'; g.drawImage(pic, (W - pw * k) / 2, (H - ph * k) / 2, pw * k, ph * k);
  const d = g.getImageData(0, 0, W, H), p = d.data, t = new Float32Array(p.length);
  for (let n = 0; n < 4; n++) for (const [sx, sy] of [[1, 0], [0, 1]]) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let i = -2; i <= 2; i++) s += p[4 * (Math.min(H - 1, Math.max(0, y + i * sy)) * W + Math.min(W - 1, Math.max(0, x + i * sx))) + c]; t[4 * (y * W + x) + c] = s / 5; }
    for (let i = 0; i < p.length; i++) if (i % 4 !== 3) p[i] = t[i];
  }
  // dark enough that white words always read, still warm from the room
  for (let i = 0; i < p.length; i += 4) { const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11), m = 26 + 46 * (l / 255); for (let c = 0; c < 3; c++) p[i + c] = m * (1 - colour + colour * (p[i + c] + 12) / (l + 12)) ; }
  g.putImageData(d, 0, 0);
  ground.width = W * 8; ground.height = H * 8; const f = ground.getContext('2d', { willReadFrequently: true }); f.imageSmoothingQuality = 'high'; f.drawImage(a, 0, 0, ground.width, ground.height);
  const e = f.getImageData(0, 0, ground.width, ground.height), q = e.data; for (let i = 0; i < q.length; i += 4) { const n = (Math.random() - 0.5) * 7; q[i] += n; q[i + 1] += n; q[i + 2] += n; } f.putImageData(e, 0, 0);
}
let grounded = false;
const heroGround = () => { if (grounded) return; const img = $('.hero img'); const go = () => { if (!grounded) paintGround(img, 0.12); }; img.complete && img.naturalWidth ? go() : img.addEventListener('load', go, { once: true }); };

// ------------------------------------------------------------------ moving between screens

let screen = 'start';
const parse = () => { const m = location.hash.match(/^#(scan|sheet|connect|item-(\w+)|list-(\w+)(?:-(\w+))?)$/); return !m ? ['start'] : m[2] ? ['item', m[2]] : m[3] ? ['kit', m[3], m[4]] : [m[1]]; };
let depth = 0;
function nav(hash, how = {}) { history.pushState({ depth: ++depth }, '', hash || location.pathname + location.search); route(how); }
function back() { if (depth > 0) { history.back(); } else { history.replaceState({ depth: 0 }, '', '#sheet'); route({ back: true }); } }
addEventListener('popstate', (e) => { depth = e.state?.depth || 0; route({ back: true }); });

function route({ quiet, from, back: isBack } = {}) {
  let [name, id, site] = parse(); const was = screen;
  if (name === 'scan' && !scan.scanning()) name = was === 'scan' ? 'sheet' : 'start';
  if ((name === 'item' || name === 'kit') && !store.items.has(id)) name = 'sheet';
  if (name === 'connect' && !connect) name = 'start';
  if (was === 'kit' && name !== 'kit') item.closeKit();
  const leaving = was === 'item' && isBack && name === 'sheet' && item.showing() ? { id: item.showing().id, from: flying?.id === item.showing().id ? flying.rects() : rectsOf(item.hero()?.closest('.hero-shot')) } : null;
  screen = name; body.dataset.screen = name;
  scan.pause(name !== 'scan');
  if (name === 'start') { scan.halt(); scan.clearTags(); delete body.dataset.source; startState(); }
  if (name !== 'start' && name !== 'scan') heroGround();
  if (name === 'sheet' && was !== 'scan') { sheet.render(true); if (leaving) morph(leaving.id, leaving.from, document.querySelector(`#sheet [data-photo="${CSS.escape(leaving.id)}"]`)); }
  if (name === 'item') { item.show(id, isBack || quiet); if (from) morph(id, from, item.hero(), () => item.swing(0, -60)); else if (!isBack && !quiet) item.swing(-9); }
  if (name === 'kit') item.openKit(id, site);
  if (name === 'connect') connect.show();
  rolled();
  const focus = { sheet: '#sheet', item: '#item .back', kit: '#kit .round', connect: '#connect .round' }[name]; if (focus && was !== name) { const el = $(focus); if (name === 'sheet') el.tabIndex = -1; el?.focus({ preventScroll: true }); }
}

function rolled() { body.classList.toggle('rolled', !['start', 'scan'].includes(screen) && $('#' + screen).scrollTop > 6); }
addEventListener('scroll', rolled, { capture: true, passive: true });
/** The keyboard lifts the button at the bottom: roll the page so the box being typed in stays above it. */
function clear() {
  const f = document.activeElement, page = f?.matches('input:not([type=checkbox]), textarea') && f.closest('.page'); if (!page) return;
  const button = page.querySelector('.dock .btn'), under = f.getBoundingClientRect().bottom + 40 - (button ? button.getBoundingClientRect().top : innerHeight);
  if (under > 0) page.scrollTop += under;
}
addEventListener('resize', clear); addEventListener('focusin', clear);

/** The photo grows from its row to the top of the page, and shrinks back. Its tag rides along on top, then swings.
    Going back halfway turns it around from where it is. */
let flying = null;
function morph(id, from, toEl, landed) {
  flying?.stop();
  const it = store.items.get(id), src = it && store.photoUrl(it); if (!src || !toEl || !from?.shot || calm()) return landed?.();
  const to = toEl.getBoundingClientRect(); if (to.bottom < 0 || to.top > innerHeight) return landed?.();
  const g = h('div.ghost', {}, h('img', { src, alt: '' })), tagEl = toEl.closest('li, .hero-shot')?.querySelector('.tag'), string = toEl.closest('li, .hero-shot')?.querySelector('.string'), hidden = [toEl, string].filter(Boolean);
  const a = from.shot, r0 = a.width < 100 ? 8 : 0, r1 = to.width < 100 ? 8 : 0, mix = (x, y, p) => y + (x - y) * p;
  let tag = null; if (tagEl && from.tag) { const r = tagEl.getBoundingClientRect(); tag = tagEl.cloneNode(true); tag.classList.add('ghost-tag'); Object.assign(tag.style, { left: r.left + 'px', top: r.top + 'px', transform: '' }); hidden.push(tagEl); fly(tag, from.tag, r, { feel: { k: 420, z: 0.92 } }); }
  body.append(g); if (tag) body.append(tag); for (const e of hidden) e.style.opacity = 0;
  const s = new Spring(1, (p) => { g.style.transform = `translate(${mix(a.left, to.left, p)}px, ${mix(a.top, to.top, p)}px)`; g.style.width = Math.max(1, mix(a.width, to.width, p)) + 'px'; g.style.height = Math.max(1, mix(a.height, to.height, p)) + 'px'; g.style.borderRadius = Math.max(0, mix(r0, r1, p)) + 'px'; }, { k: 420, z: 0.92 });
  const mine = flying = { id, rects: () => ({ shot: g.getBoundingClientRect(), tag: tag?.getBoundingClientRect() }), stop() { if (flying === mine) flying = null; for (const e of hidden) e.style.opacity = ''; g.remove(); tag?.remove(); } };
  s.draw(1); s.fine = 0.004; s.to(0).then(() => { if (flying !== mine) return; mine.stop(); if (string) string.animate([{ opacity: 0 }, { opacity: 1 }], 140); landed?.(); });
}
const rectsOf = (el) => ({ shot: el?.querySelector('.shot')?.getBoundingClientRect(), tag: el?.closest('li, .hero-shot')?.querySelector('.tag')?.getBoundingClientRect() });

const goes = {
  item: (id, el) => nav('#item-' + id, { from: flying?.id === id ? flying.rects() : rectsOf(el) }),
  kit: (id, site) => nav('#list-' + id + (site ? '-' + site : '')),
  sheet: () => nav('#sheet'), back, scan: () => begin(), ...(app ? { connect: () => nav('#connect') } : {}),
};
sheet.setGo(goes); item.setGo(goes); connect?.setGo({ back, done: back });

// ------------------------------------------------------------------ start

/** Things kept from last time take a moment to read. Their row holds its place meanwhile, so no button moves under a finger. */
let loaded = false;
const last = { get: () => { try { return localStorage['sheet.row'] === '1'; } catch { return false; } }, set: (yes) => { try { localStorage['sheet.row'] = yes ? '1' : ''; } catch { /* the row then simply appears */ } } };
function startState() {
  const { sell } = rank(store.items.values()), n = store.items.size, r = $('#resume');
  if (loaded) last.set(!!n); r.hidden = !n && (loaded || !last.get()); r.style.visibility = n ? '' : 'hidden'; if (n) r.replaceChildren(h('span', {}, sell.length ? `Your sheet, ${sell.length} to sell` : 'Your sheet'), h('b', {}, money(sell.reduce((t, i) => t + best(i).keep, 0))));
  const off = ['blocked', 'missing'].includes(brain.status.state), wait = app && off;
  if (brain.status.state === 'missing' && app) { calmNote(); note.textContent = 'This is done once. Claude is what tells your things apart and finds their prices.'; }
  else if (off) warn(brain.why()); else if (wasOff) calmNote();
  wasOff = off;
  $('#go').disabled = $('#files').disabled = !!wait || brain.status.state === 'blocked'; if (app) $('#go').disabled = false; $('#go').textContent = wait ? (brain.status.state === 'missing' ? 'Connect Claude' : 'See what is wrong') : 'Start scanning';
  $('.more').hidden = !!wait; $('#setup').hidden = !app;
}
let wasOff = false;
const warn = (text) => { note.textContent = text; note.classList.add('bad'); };
const calmNote = () => { note.textContent = plainNote; note.classList.remove('bad'); };

let starting = false;
async function begin() {
  if (app && ['blocked', 'missing'].includes(brain.status.state)) return nav('#connect');
  if (starting || brain.status.state === 'blocked') return; starting = true; calmNote(); const go = $('#go'); go.disabled = true; go.textContent = 'Opening the camera';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error(), { name: 'NotFoundError' });
    await scan.openCamera(); nav('#scan'); brain.connect().then((ok) => { if (!ok && screen === 'scan') trouble('missing'); });
  } catch (e) {
    scan.halt(); if (screen !== 'start') nav('');
    if (app && e.name === 'NotAllowedError') { warn('The camera is not allowed yet. Allow it for this app, or use photos or a video.'); say('The camera is not allowed', { label: 'Open settings', run: app.settings }); }
    else warn(e.name === 'NotAllowedError' ? 'The camera is not allowed yet. If you just said yes, press Start again. Inside the Claude app it cannot be used, so open this page in Chrome or Safari, or use photos or a video.'
      : e.name === 'NotFoundError' ? 'No camera was found on this device. You can use photos or a video instead.' : 'The camera did not start. Another app may be using it. Close it and try again, or use photos or a video.');
  } finally { starting = false; go.disabled = !app && brain.status.state === 'blocked'; go.textContent = 'Start scanning'; }
}
$('#go').onclick = begin;
$('#resume').onclick = () => nav('#sheet'); $('#setup').onclick = () => nav('#connect'); if (app) $('label[for=files]').textContent = 'Photos or video';
$('#files').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return; calmNote();
  const film = files.find((f) => f.type.startsWith('video/')), pics = files.filter((f) => f.type.startsWith('image/'));
  if (!(await brain.connect()) || brain.status.state === 'blocked') return startState();
  try {
    if (film) { await scan.openVideo(film); if (files.length > 1) say('One video at a time. The other files were left out'); nav('#scan'); }
    else if (pics.length) { scan.openPhotos(pics); nav('#scan'); }
    else warn('Pick photos or a video.');
  } catch { scan.halt(); if (screen !== 'start') nav(''); warn('That video could not be played here. Try another one, or use photos.'); }
};

// ------------------------------------------------------------------ scanning

$('#leave').onclick = () => (store.items.size ? finish() : nav(''));
$('#torch').onclick = scan.torch;
$('#finish').onclick = () => finish();
let finishing = false;
async function finish(why) {
  if (screen !== 'scan' || finishing) return; finishing = true;
  scan.pause(true); const pic = scan.picture(), kind = body.dataset.source, frame = () => new Promise(requestAnimationFrame);
  if (pic) { const s = $('#still'); s.width = pic.width; s.height = pic.height; s.getContext('2d').drawImage(pic, 0, 0); s.style.objectFit = kind === 'camera' ? 'cover' : 'contain'; body.classList.add('held'); await frame(); await frame(); } // the frozen picture is on screen before the camera goes dark
  finishing = false; body.classList.remove('held'); if (screen !== 'scan') return;
  if (pic) { body.dataset.source = 'photo'; paintGround(pic); grounded = true; }
  const places = scan.tagPlaces(); scan.halt(); scan.clearTags();
  history.replaceState({ depth }, '', '#sheet'); route(); sheet.arrive(places, scan.shownTotal());
  if (why === 'bad_photo') say('That photo could not be opened. Try another one'); else if (!store.items.size) say('Nothing to sell showed up. Try closer, with more light');
}

/** The phone's own back button. Answers false when there is nowhere further back in the app. */
if (app) window.phoneBack = () => {
  if (screen === 'start') return false;
  if (screen === 'scan') $('#leave').click(); else if (depth > 0) history.back(); else { history.replaceState({ depth: 0 }, '', location.pathname); route({ back: true }); }
  return true;
};

let slips = 0;
function trouble(code) {
  if (code === 'missing') { nav(''); return startState(); }
  if (code === 'ended') return say('The camera stopped', { label: 'Turn it on', run: begin });
  if (code === 'bad_photo') return say('That photo could not be opened');
  if (code === 'not_granted' || code === 'sampling_disabled') { if (screen === 'scan') nav(''); return startState(); }
  if (body.dataset.source === 'photo') return say(code === 'rate_limited' ? 'Claude needs a short break' : 'That one did not work', { label: 'Try again', run: scan.retryPhoto });
  if (code !== 'rate_limited' && ++slips % 3 === 0) say('Claude is having trouble answering. Still trying');
}
scan.setHooks({ tap: (it) => it && nav('#item-' + it.id), over: finish, trouble });

// ------------------------------------------------------------------ keep everything in step

store.watch((it, what) => {
  if (what === 'loaded') loaded = true;
  if (what === 'unsaved') return say('Could not save. Your sheet stays here until you close the page');
  if (screen === 'scan') scan.total();
  if (screen === 'sheet') sheet.later();
  if (screen === 'item' && it && it === item.showing()) item.refresh();
  if (screen === 'start') startState();
  if (what === 'loaded') { if (['item', 'kit', 'sheet'].includes(parse()[0]) && screen !== parse()[0]) route({ quiet: true }); }
});
addEventListener('online', () => prices.next()); addEventListener('resize', () => { if (screen === 'sheet') sheet.recut(); });
document.fonts?.ready.then(() => { sheet.recut(); });

history.replaceState({ depth: 0 }, '', location.hash || location.pathname + location.search);
route({ quiet: true }); scan.total();
setTimeout(() => { store.open(); brain.connect().then(() => { if (screen === 'start') startState(); }).finally(() => document.documentElement.classList.remove('early')); }, 0);
