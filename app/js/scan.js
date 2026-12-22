// Live scanning: camera (or a video, or photos) in, price tags on things out.
import { Eye, LONG_SIDE } from './vision.js';
import { Spring, Rolling, SWING, SETTLE, SNAP, calm } from './motion.js';
import { $, h, Tag } from './dom.js';
import { items, add, change, keepPhoto, newId } from './store.js';
import { value, money, score, known } from './market.js';
import * as brain from './brain.js';
import * as prices from './prices.js';

const MAX_LOOKS = 40;            // one walk; more is another press of the button
const video = $('#cam'), still = $('#still'), layer = $('#tags'), hint = $('#hint');

// Two ways to shrink a camera frame. Which is quicker depends on the phone, so both are timed at the
// start of a scan and the better one is kept.
const ways = [true, false].map((cpu) => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d', { willReadFrequently: cpu }), ms: 0, n: 0 }; });
let way = null;
function shrink() {
  const u = way || ways[ways[0].n <= ways[1].n ? 0 : 1], t0 = performance.now();
  if (u.c.width !== W || u.c.height !== H) { u.c.width = W; u.c.height = H; }
  u.g.drawImage(video, 0, 0, W, H);
  const d = u.g.getImageData(0, 0, W, H);
  if (!way && ++u.n > 3) u.ms += performance.now() - t0; // the first few include setting up
  if (!way && ways[1].n >= 15) way = ways[0].ms <= ways[1].ms ? ways[0] : ways[1];
  return d;
}
let room = { width: 1, height: 1 };
new ResizeObserver(() => { room = layer.getBoundingClientRect(); }).observe(layer);

let eye = new Eye(), src = null, W = 1, H = 1, S = 1, ox = 0, oy = 0; // small-frame pixels to screen
let asking = 0, looks = 0, abort = null, loop = 0, seen = [], paused = false, dark = 0;
let hooks = { tap() {}, over() {}, trouble() {} };
export const setHooks = (h) => Object.assign(hooks, h);
export const scanning = () => !!src;
export const seenNow = () => seen;

// ------------------------------------------------------------------ start and stop

export async function openCamera() {
  const eyes = (width, height, more) => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: width }, height: { ideal: height }, ...more } });
  let stream; try { stream = await eyes(1920, 1080, { frameRate: { ideal: 30 }, resizeMode: { ideal: 'none' } }); } catch (e) {
    if (['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(e.name)) throw e;
    await new Promise((r) => setTimeout(r, 400)); stream = await eyes(1280, 720); // some phones cannot start at full size, or were still letting go of the camera
  }
  video.srcObject = stream; video.src = '';
  await video.play();
  begin({ kind: 'camera', stream, el: video, cover: true });
  const track = stream.getVideoTracks()[0];
  track.addEventListener('ended', () => { if (src?.stream === stream) hooks.trouble('ended'); });
  $('#torch').hidden = !track.getCapabilities?.().torch;
}
export async function openVideo(file) {
  video.srcObject = null; video.src = URL.createObjectURL(file); video.muted = true;
  await video.play();
  begin({ kind: 'video', el: video, cover: false });
  video.onended = () => { if (src?.kind === 'video') { src.finished = true; settle(); } };
}
export function openPhotos(files) {
  begin({ kind: 'photo', el: still, cover: false, files: [...files], at: 0 });
  nextPhoto();
}

function begin(source) {
  halt();
  src = source; eye = new Eye(); looks = 0; seen = []; paused = false; abort = new AbortController(); asking = 0;
  document.body.dataset.source = source.kind; still.style.objectFit = '';
  for (const t of tags.values()) t.el.remove(); tags.clear();
  prices.work.slots = 1; prices.work.stopped = false;
  $('#torch').hidden = true; $('#torch').setAttribute('aria-pressed', 'false');
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (src === source) source.lock = l; else l.release(); }).catch(() => { source.sleepy = performance.now() + 18000; });
  if (!navigator.wakeLock) source.sleepy = performance.now() + 18000;
  total(); run();
}
/** Let go of the camera. Tags stay where they are so they can fly to the sheet. */
export function halt() {
  if (!src) return;
  cancelAnimationFrame(loop); if (src.vfc) video.cancelVideoFrameCallback?.(src.vfc);
  src.stream?.getTracks().forEach((t) => t.stop()); src.lock?.release?.().catch?.(() => {});
  if (src.kind === 'video') { video.pause(); URL.revokeObjectURL(video.src); }
  abort?.abort(); src = null; prices.work.slots = 2; prices.next(); look.hide();
}
export function pause(on) {
  if (!src || paused === on) return;
  paused = on;
  if (on) video.pause(); else { if (src.kind !== 'photo') video.play().catch(() => {}); run(); }
}
export async function torch() {
  const track = src?.stream?.getVideoTracks()[0], on = $('#torch').getAttribute('aria-pressed') !== 'true';
  try { await track.applyConstraints({ advanced: [{ torch: on }] }); $('#torch').setAttribute('aria-pressed', on); } catch { $('#torch').hidden = true; }
}
document.addEventListener('visibilitychange', () => {
  if (!src) return;
  if (document.hidden) return;
  if (src.kind === 'camera' && src.stream.getVideoTracks()[0].readyState === 'ended') hooks.trouble('ended'); else if (!paused && src.kind !== 'photo') video.play().catch(() => {});
});

/** The picture on screen right now, for the sheet's background. */
export function picture() {
  if (!src) return null;
  const c = document.createElement('canvas'), [vw, vh] = natural(); if (!vw) return null;
  const k = Math.min(1, 1000 / Math.max(vw, vh)); c.width = vw * k; c.height = vh * k; c.getContext('2d').drawImage(src.el, 0, 0, c.width, c.height);
  return c;
}

// ------------------------------------------------------------------ every frame

const natural = () => (src.el === video ? [video.videoWidth, video.videoHeight] : [still.width, still.height]);
function run() {
  if (!src || paused) return;
  const go = () => { try { step(performance.now()); } finally { run(); } };
  if (src.el === video && video.requestVideoFrameCallback && !document.hidden) src.vfc = video.requestVideoFrameCallback(go);
  else loop = requestAnimationFrame(go);
}
function measure() {
  const [vw, vh] = natural(), box = room;
  const k = LONG_SIDE / Math.max(vw, vh); W = Math.max(8, Math.round((vw * k) / 8) * 8); H = Math.max(8, Math.round((vh * k) / 8) * 8);
  S = (src.cover ? Math.max : Math.min)(box.width / W, box.height / H); ox = (box.width - W * S) / 2; oy = (box.height - H * S) / 2;
}
let lastPixels = null;
function step(now) {
  const [vw, vh] = natural(); if (!vw || (src.el === video && video.readyState < 2)) return;
  measure();
  if (src.kind === 'photo') return draw(now);
  lastPixels = shrink();
  const s = eye.frame(lastPixels.data, W, H, now);
  if (s.ready && look.may()) look.start(s.pyr);
  else if (s.ready && src.kind === 'video' && asking) { src.held = true; video.pause(); } // a film can wait for the answer; a room cannot
  look.follow();
  say(s, now); draw(now);
}

// ------------------------------------------------------------------ asking what is in view

const corners = $('#looking');
const look = {
  view: 0,
  may: () => asking < 1 && looks < MAX_LOOKS && navigator.onLine !== false && !brain.paused() && !['blocked', 'missing'].includes(brain.status.state),
  start(pyr) { const id = eye.remember(pyr); this.ask(id); },
  hide() { this.view = 0; corners.classList.remove('on'); },
  /** Marks pinned to the patch of room being looked at, until its tags arrive. */
  follow() {
    if (!this.view) return;
    const T = eye.views.find((v) => v.id === this.view)?.T;
    if (!T) { corners.style.visibility = 'hidden'; return; }
    corners.style.visibility = '';
    corners.style.transform = `matrix(${T.a},${T.b},${-T.b},${T.a},${ox - T.a * ox + T.b * oy + S * T.tx},${oy - T.b * ox - T.a * oy + S * T.ty})`;
  },
  async ask(viewId) {
    const mine = src, [vw, vh] = natural(), k = Math.min(1, 1440 / Math.max(vw, vh), Math.sqrt(1.15e6 / (vw * vh)));
    const shot = document.createElement('canvas'); shot.width = Math.round(vw * k); shot.height = Math.round(vh * k);
    shot.getContext('2d').drawImage(src.el, 0, 0, shot.width, shot.height);
    asking++; looks++; this.view = viewId;
    const inset = 0.13;
    corners.style.setProperty('--x', `${Math.max(24, ox + W * S * inset)}px`); corners.style.setProperty('--y', `${Math.max(130, oy + H * S * inset)}px`);
    corners.style.transform = ''; corners.classList.add('on');
    const known = [...items.values()].slice(-40), f = W / shot.width, g = H / shot.height;
    try {
      const blob = await new Promise((r) => shot.toBlob(r, 'image/jpeg', 0.82));
      await brain.look(blob, shot.width, shot.height, known.map((i) => i.name), (o) => {
        if (src !== mine) return;
        const box = { x: o.box.x * f, y: o.box.y * g, w: o.box.w * f, h: o.box.h * g };
        const it = same(o, known, box, viewId) || make(o, shot);
        if (mine.kind === 'photo') { mine.boxes.set(it.id, box); if (!seen.includes(it.id)) seen.push(it.id); }
        else { eye.found(viewId, it.id, box); if (!seen.includes(it.id)) seen.push(it.id); }
        this.hide();
      }, abort.signal);
      if (src === mine) eye.answer(viewId, []);
      return true;
    } catch (e) {
      if (src !== mine) return false;
      eye.answer(viewId, null); // not remembered, so it is asked again when the camera is steady
      if (e.code !== 'cancelled') hooks.trouble(e.code);
      return false;
    } finally {
      if (src === mine) { asking--; if (this.view === viewId) this.hide(); if (mine.held) { mine.held = false; if (!paused) video.play().catch(() => {}); } settle(); }
    }
  },
};

/** Is this a thing we already have? */
function same(o, known, box, viewId) {
  if (o.same !== null && items.has(known[o.same]?.id)) return better(known[o.same], o);
  const v = src.kind === 'photo' ? null : eye.views.find((x) => x.id === viewId);
  for (const [id, b] of v ? v.items : []) {
    const it = items.get(id); if (!it || it.cat !== o.cat) continue;
    const w = Math.min(b.x + b.w, box.x + box.w) - Math.max(b.x, box.x), t = Math.min(b.y + b.h, box.y + box.h) - Math.max(b.y, box.y);
    if (w > 0 && t > 0 && (w * t) / (b.w * b.h + box.w * box.h - w * t) > 0.4) return better(it, o);
  }
  const name = o.name.toLowerCase();
  return known.find((it) => it.name.toLowerCase() === name && items.has(it.id));
}
/** A closer look can name it better, as long as nothing was checked or changed by hand yet. */
function better(it, o) {
  if (o.sure > it.sure + 12 && it.state === 'guess' && !it.named) change(it, { name: o.name, short: o.short, q: o.q, low: o.low, high: o.high, typ: o.typ, sure: o.sure });
  return it;
}
function make(o, shot) {
  const { box, same: _, ...keep } = o, it = add({ id: newId(), at: Date.now(), state: 'guess', ...keep });
  const pad = Math.max(box.w, box.h) * 0.22, x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad), w = Math.min(shot.width, box.x + box.w + pad) - x, t = Math.min(shot.height, box.y + box.h + pad) - y;
  const k = Math.min(1, 720 / Math.max(w, t)), c = document.createElement('canvas'); c.width = Math.max(1, w * k); c.height = Math.max(1, t * k);
  c.getContext('2d').drawImage(shot, x, y, w, t, 0, 0, c.width, c.height);
  c.toBlob((b) => { if (b) keepPhoto(it, b); prices.check(it); }, 'image/jpeg', 0.84);
  total(); navigator.vibrate?.(8);
  return it;
}

/** Some phones hand over a photo that cannot be drawn straight away. Its bytes usually can. */
async function openPhoto(file) {
  const how = { imageOrientation: 'from-image' };
  try { return await createImageBitmap(file, how); } catch { await new Promise((r) => setTimeout(r, 250)); return createImageBitmap(new Blob([await file.arrayBuffer()], { type: file.type }), how); }
}
async function nextPhoto() {
  const mine = src; if (!mine) return;
  if (mine.at >= mine.files.length) return hooks.over(mine.bad === mine.files.length ? 'bad_photo' : '');
  const file = mine.files[mine.at++];
  let pic; try { pic = await openPhoto(file); } catch { mine.bad = (mine.bad || 0) + 1; hooks.trouble('bad_photo'); return nextPhoto(); }
  if (src !== mine) return;
  const k = Math.min(1, 1600 / Math.max(pic.width, pic.height)); still.width = pic.width * k; still.height = pic.height * k; still.getContext('2d').drawImage(pic, 0, 0, still.width, still.height);
  mine.boxes = new Map(); for (const t of tags.values()) t.leave(); measure();
  hint.textContent = mine.files.length > 1 ? `Looking at photo ${mine.at} of ${mine.files.length}` : 'Looking at your photo';
  const ok = await look.ask(0);
  if (src !== mine) return;
  if (!ok) { mine.stuck = true; return; }
  hint.textContent = mine.boxes.size ? `${mine.boxes.size} ${mine.boxes.size === 1 ? 'thing' : 'things'} in this photo` : 'Nothing worth selling in this one';
  setTimeout(() => src === mine && nextPhoto(), mine.at < mine.files.length ? 1500 : 1800);
}
export function retryPhoto() { if (src?.kind === 'photo' && src.stuck) { src.stuck = false; src.at--; nextPhoto(); } }
function settle() { if (src?.finished && !asking) { const mine = src; setTimeout(() => src === mine && hooks.over(), 900); } }

// ------------------------------------------------------------------ the one line that tells you what to do

let saying = '', since = 0;
function say(s, now) {
  let t;
  if (now - (say.lit || 0) > 500) { say.lit = now; let m = 0; for (let i = 0; i < lastPixels.data.length; i += 164) m += lastPixels.data[i + 1]; dark = m / (lastPixels.data.length / 164); }
  const wait = Math.ceil(brain.paused() / 1000);
  if (navigator.onLine === false) t = 'No connection. New tags will wait until it is back';
  else if (wait) t = `Claude needs a short break. Back in ${wait} seconds`;
  else if (looks >= MAX_LOOKS && !asking) t = 'That is plenty for one go. Finish, then scan more';
  else if (dark < 26) t = 'Too dark to see. Turn on a light';
  else if (asking && s.fresh && !s.waiting) t = 'One moment, still working on the last spot';
  else if (asking) t = 'Looking';
  else if (s.fresh && s.moving) t = 'Slow down a little';
  else if (s.flat) t = 'Point at some of your things';
  else if (s.fresh) t = 'Hold steady';
  else if (src.sleepy && now > src.sleepy && now < src.sleepy + 5000) t = 'Tap the screen now and then to keep it on'; // said once, only where the page may not do it itself
  else t = 'Got this. Keep walking';
  if (t === saying || (now - since < 700 && !wait)) return;
  saying = t; since = now; hint.textContent = t;
}

const roll = new Rolling($('#total'));
export const shownTotal = () => roll.text;
export function total() {
  const list = [...items.values()].filter((i) => !i.hidden && !i.listed);
  roll.show(money(list.reduce((n, i) => n + value(i).typ, 0)));
  $('#count').textContent = list.length ? `${list.length} ${list.length === 1 ? 'thing' : 'things'} found so far` : 'Nothing found yet';
  $('#finish').disabled = !list.length;
}

// ------------------------------------------------------------------ tags on things

const tags = new Map();
const STRING = 26;

class Hanging {
  constructor(it) {
    this.id = it.id; this.x = this.y = null; this.vx = 0; this.full = false; this.gone = false;
    this.tag = new Tag({ size: 's' });
    this.arm = h('span.arm', {}, h('i.string'), this.tag.el);
    this.el = h('button.hang', { onclick: () => hooks.tap(items.get(this.id), this.tag.el.getBoundingClientRect()) }, h('i.dot'), h('i.pin'), this.arm);
    layer.append(this.el);
    this.swing = new Spring(0, null, SWING); this.swing.fine = 0.02;
    this.size = new Spring(0, null, SETTLE);
    this.write(it);
  }
  write(it, top) {
    const v = value(it), sure = known(it);
    const was = this.tag.price.textContent, changed = this.tag.set({ price: (sure ? '' : '~') + money(v.typ), name: it.short || it.name, hot: top, sure });
    if (changed) { this.el.setAttribute('aria-label', `${it.name}, ${sure ? '' : 'about '}${money(v.typ)}`); if (was && !calm()) this.swing.v += 260; } // a small tug when the price changes
    this.w = Math.max(72, this.tag.el.offsetWidth); this.h = this.tag.el.offsetHeight + STRING;
  }
  leave() { if (this.gone) return; this.gone = true; this.el.classList.add('gone'); tags.delete(this.id); setTimeout(() => this.el.remove(), 180); }
}

function topId() { let id = null, n = 0; for (const it of items.values()) if (!it.hidden && !it.listed) { const s = score(it); if (s > n) { n = s; id = it.id; } } return id; }
let hot = null, hotAt = 0;

function draw(now) {
  const boxes = src.kind === 'photo' ? src.boxes || new Map() : eye.live, view = room, dt = Math.min(0.06, (now - (draw.last || now)) / 1000) || 0.016; draw.last = now;
  if (now - hotAt > 300) { hotAt = now; hot = topId(); }
  const list = [];
  for (const [id, b] of boxes) {
    const it = items.get(id); if (!it || it.hidden) continue;
    const x = ox + (b.x + b.w / 2) * S, y = oy + (b.y + Math.min(b.h * 0.3, 40)) * S;
    if (x < -20 || y < 40 || x > view.width + 20 || y > view.height - 30) continue;
    let t = tags.get(id); if (!t) tags.set(id, (t = new Hanging(it)));
    if (t.stamp !== it || t.rev !== rev(it) || t.hot !== (id === hot)) { t.stamp = it; t.rev = rev(it); t.hot = id === hot; t.write(it, t.hot); }
    t.tx = x; t.ty = y; t.worth = value(it).typ + (id === hot ? 1e7 : 0); list.push(t);
  }
  for (const [id, t] of tags) if (!list.includes(t)) t.leave();
  // the most valuable things get the room; the rest wait as dots
  list.sort((a, b) => b.worth - a.worth);
  const taken = [];
  for (const t of list) {
    const pad = t.full ? -6 : 8, x = Math.min(view.width - t.w / 2 - 8, Math.max(t.w / 2 + 8, t.tx)), r = { l: x - t.w / 2 - pad, r: x + t.w / 2 + pad, t: t.ty - pad, b: t.ty + t.h + pad };
    const ok = taken.length < 7 && r.b < view.height - 96 && r.t > 96 && Math.abs(x - t.tx) < 26 && !taken.some((q) => r.l < q.r && r.r > q.l && r.t < q.b && r.b > q.t);
    if (ok) taken.push(r);
    if (ok !== t.full) { t.full = ok; t.el.classList.toggle('full', ok); t.size.to(ok ? 1 : 0, ok ? SETTLE : SNAP); if (ok && !calm()) t.swing.v += t.tx > view.width / 2 ? -220 : 220; }
  }
  for (const t of list) {
    if (t.x === null) { t.x = t.tx; t.y = t.ty; }
    const d = Math.hypot(t.tx - t.x, t.ty - t.y), k = Math.min(1, 0.4 + d / 9), nx = t.x + (t.tx - t.x) * k, ny = t.y + (t.ty - t.y) * k, vx = (nx - t.x) / dt;
    if (!calm()) { t.swing.v = Math.max(-420, Math.min(420, t.swing.v + (vx - t.vx) * 0.16)); t.swing.advance(dt); t.swing.x = Math.max(-24, Math.min(24, t.swing.x)); }
    t.vx = vx; t.x = nx; t.y = ny;
    t.el.style.transform = `translate3d(${nx.toFixed(1)}px,${ny.toFixed(1)}px,0)`;
    t.arm.style.transform = `rotate(${t.swing.x.toFixed(2)}deg) scale(${Math.max(0, t.size.x).toFixed(3)})`;
  }
}
const rev = (it) => `${it.state}|${it.typ}|${it.cond}|${it.short}`;

/** Where each tag is now, so it can fly to its row. */
export function tagPlaces() {
  const out = new Map();
  for (const [id, t] of tags) out.set(id, (t.full ? t.tag.el : t.el.firstChild).getBoundingClientRect());
  return out;
}
export function clearTags() { for (const t of [...tags.values()]) t.el.remove(); tags.clear(); }
