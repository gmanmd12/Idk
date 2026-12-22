// The sell sheet: everything found, best thing to sell first.
import { h, $, Tag, say } from './dom.js';
import { Rolling, Spring, reorder, fly, calm } from './motion.js';
import { items, remove, add, forgetPhoto, photoUrl } from './store.js';
import * as M from './market.js';
import * as prices from './prices.js';
import * as drafts from './drafts.js';

const page = $('#sheet');
let sort = 'first', go = {}, parts = null, cache = new Map(), queued = false;
export const setGo = (g) => (go = g);

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const photo = (it) => { const u = photoUrl(it); return h('span.shot', { 'data-photo': it.id }, u ? h('img', { src: u, alt: '', decoding: 'async' }) : null); };
export const speed = (it, words = M.PACE) => (it.state === 'checked' ? `${words[it.demand]}, ${M.wait(M.daysOf(it))}` : it.state === 'checking' ? 'Checking the price' : 'Not checked yet');
const keeps = (it) => { const b = M.best(it); return `You get ${M.known(it) ? '' : 'about '}${M.money(b.keep)} on ${b.id === 'facebook' ? 'Facebook' : b.name}`; };
export const tagWords = (it) => ({ price: (M.known(it) ? '' : '~') + M.money(M.value(it).typ), sure: M.known(it) });

// ------------------------------------------------------------------ rows

class First {
  constructor(it) {
    this.tag = new Tag({ size: 'l', name: false });
    this.h2 = h('h2'); this.line = h('p'); this.why = h('p.why');
    this.shot = h('button', { 'aria-label': 'Open details', style: 'display:block;width:100%', onclick: () => go.item(it.id, this.shot) }, photo(it));
    this.write = h('button.btn.now', { onclick: () => go.kit(it.id) });
    this.el = h('li.first', { 'data-id': it.id }, this.shot, h('span.hung', {}, h('i.string'), this.tag.el), h('div', {}, this.h2, this.line, this.why, this.write));
  }
  set(it) {
    this.tag.set({ ...tagWords(it), hot: true });
    this.h2.textContent = it.name; this.line.textContent = `${keeps(it)}. ${speed(it, M.DEMAND)}.`; this.why.textContent = it.why || ''; this.why.hidden = !it.why;
    this.write.textContent = it.kit ? 'Open the listing' : drafts.writing.has(it.id) ? 'Writing the listing' : 'Write the listing for me';
    swapPhoto(this.shot, it);
  }
  cut() { this.tag.w = 0; this.tag.cut(); }
}
class Row {
  constructor(it) {
    this.tag = new Tag({ size: 'm', name: false }); this.no = h('span.no'); this.h3 = h('h3'); this.line = h('p'); this.sub = h('p');
    this.tilt = [...it.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 5 - 2;
    this.el = h('li', { 'data-id': it.id }, h('button.row', { onclick: () => go.item(it.id, this.el) }, this.no, photo(it), h('span', { style: 'min-width:0' }, this.h3, this.line, this.sub), h('span', { style: `transform:rotate(${this.tilt}deg);display:block;position:relative;z-index:4` }, this.tag.el)));
  }
  set(it, n) {
    this.no.textContent = n; this.h3.textContent = it.name; this.line.textContent = keeps(it); this.sub.textContent = speed(it);
    this.tag.set(tagWords(it)); swapPhoto(this.el, it);
  }
  cut() { this.tag.w = 0; this.tag.cut(); }
}
class Small {
  constructor(it) {
    this.h3 = h('h3'); this.line = h('p'); this.price = h('b');
    this.el = h('li', { 'data-id': it.id }, h('button.row.small', { onclick: () => go.item(it.id, this.el) }, photo(it), h('span', { style: 'min-width:0' }, this.h3, this.line), this.price));
  }
  set(it) {
    this.h3.textContent = it.name; this.price.textContent = M.money(M.value(it).typ);
    this.line.textContent = it.listed ? `Listed on ${M.SITES[it.listed.site]?.name || 'a site'}, ${new Date(it.listed.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : it.hidden ? 'You are keeping this' : `${M.money(M.best(it).keep)} after fees`;
    swapPhoto(this.el, it);
  }
  cut() {}
}
function swapPhoto(root, it) { const s = root.querySelector('.shot'), u = photoUrl(it), img = s.firstChild; if (u && img?.getAttribute('src') !== u) { if (img) img.src = u; else s.append(h('img', { src: u, alt: '', decoding: 'async' })); } }
const rowFor = (it, Kind) => { const old = cache.get(it.id); if (old instanceof Kind) return old; const r = new Kind(it); cache.set(it.id, r); return r; };

// ------------------------------------------------------------------ the page

function build() {
  const total = h('div.big'), lead = h('p.lead'), prog = h('div'), thumb = h('i.thumb');
  const seg = h('div.seg', { role: 'group', 'aria-label': 'Order' }, thumb, ...Object.entries(M.SORTS).map(([k, [name]]) => h('button', { 'data-sort': k, onclick: () => { sort = k; render(); slide(); } }, name)));
  const slider = new Spring(0, (x) => { thumb.style.transform = `translateX(${x * 100}%)`; });
  const slide = () => slider.to(Object.keys(M.SORTS).indexOf(sort));
  thumb.style.width = `calc((100% - 6px) / ${Object.keys(M.SORTS).length})`;
  const list = h('ol.list'), low = h('ul.list'), listed = h('ul.list');
  parts = {
    total: new Rolling(total), lead, prog, seg, list, low, listed,
    lowBox: h('div', {}, h('div.group', {}, h('h2', {}, 'Not worth posting'), h('p', {}, 'Less than $5 after fees, or things you are keeping. Sell small ones together or give them away.')), low),
    listedBox: h('div', {}, h('div.group', {}, h('h2', {}, 'Already listed')), listed),
    after: h('div.after'), empty: h('div.empty', {}, h('h2', {}, 'Nothing on your sheet yet'), h('p', {}, 'Scan a room and the things worth selling will line up here, best one first.')),
  };
  const more = h('button.btn.paper', { onclick: () => go.scan() }, 'Scan more');
  parts.main = h('div', {}, h('header', {}, total, lead), prog, seg, list, parts.lowBox, parts.listedBox, parts.after);
  page.replaceChildren(parts.main, parts.empty, h('div.dock', {}, more)); parts.more = more;
}

export function later() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (parts) render(); }); } }

export function render(quiet = false) {
  if (!parts) build();
  const { sell, low, listed } = M.rank(items.values(), sort), any = items.size > 0;
  parts.empty.hidden = any; parts.main.hidden = !any; parts.more.textContent = any ? 'Scan more' : 'Start scanning';
  if (!any) return;
  const keep = sell.reduce((n, i) => n + M.best(i).keep, 0);
  parts.total.show(M.money(keep));
  const loose = sell.filter((i) => !M.known(i)).length;
  parts.lead.textContent = sell.length ? `yours after fees, if ${sell.length === 1 ? 'this one sells' : `all ${sell.length} of these sell`}${!loose ? '' : loose === sell.length ? '. These are still guesses' : `. ${plural(loose, 'price')} ${loose === 1 ? 'is a guess' : 'are guesses'}`}` : 'Nothing here is worth posting on its own';
  for (const b of parts.seg.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.sort === sort);
  parts.seg.hidden = sell.length < 3;

  const move = quiet ? null : reorder([...parts.list.children], (e) => e.dataset.id);
  place(parts.list, sell.map((it, i) => { const r = rowFor(it, i ? Row : First); r.set(it, i + 1); return r.el; }));
  move?.([...parts.list.children]);
  place(parts.low, low.map((it) => { const r = rowFor(it, Small); r.set(it); return r.el; }));
  place(parts.listed, listed.map((it) => { const r = rowFor(it, Small); r.set(it); return r.el; }));
  parts.lowBox.hidden = !low.length; parts.listedBox.hidden = !listed.length;
  for (const it of sell) cache.get(it.id).cut();
  progress(); drafts.render(parts.after, sell.filter((it) => M.best(it).id === 'ebay'), clear);
}
const place = (box, els) => { els.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); while (box.children.length > els.length) box.lastChild.remove(); };

function progress() {
  const w = prices.work, on = prices.busy(), left = prices.unchecked().length; let kids;
  if (on) {
    const all = Math.max(w.total, 1), done = Math.min(w.done, all);
    if (parts.bar) { parts.bar.firstChild.style.transform = `scaleX(${done / all})`; parts.barText.textContent = barWords(done, all); return; }
    parts.barText = h('span', {}, barWords(done, all)); parts.bar = h('div.bar', {}, h('i', { style: `transform:scaleX(${done / all})` }));
    kids = [h('div.progress', {}, parts.barText, h('button', { onclick: () => prices.stop() }, 'Stop')), parts.bar];
  } else {
    parts.bar = null;
    if (left) kids = [h('div.progress', {}, h('span', {}, w.problem ? `Claude could not check ${plural(left, 'price')}. A ~ marks a guess.` : `${plural(left, 'price')} still a guess, marked with ~`), h('button', { onclick: () => prices.checkAll() }, 'Check now'))];
    else kids = [];
  }
  parts.prog.replaceChildren(...kids);
}
const barWords = (done, all) => (navigator.onLine === false ? 'No connection. Price checks will carry on when it is back' : `Checking today’s prices, ${done} of ${all} done`);
prices.onWork(() => later());

function clear() {
  const all = [...items.values()]; prices.stop(); for (const it of all) remove(it); cache.clear(); render();
  const t = setTimeout(() => all.forEach(forgetPhoto), 7000);
  say(`Cleared ${plural(all.length, 'thing')}`, { label: 'Undo', run: () => { clearTimeout(t); all.forEach(add); render(); } });
}
export function drop(id) { cache.delete(id); }

/** After a scan: the tags leave the things they hung on and take their places in the list. */
export function arrive(places, was) {
  document.body.classList.add('arriving'); setTimeout(() => document.body.classList.remove('arriving'), calm() ? 0 : 420);
  render(true); page.scrollTop = 0;
  const got = parts.total.text; if (was && !calm()) { parts.total.show(was, true); setTimeout(() => parts.total.show(got), 200); } // the same number, now counting down to what is left after fees
  const seenRows = [...parts.list.children].slice(0, 9);
  seenRows.forEach((el, i) => {
    const r = cache.get(el.dataset.id), to = r.tag.el.getBoundingClientRect(), from = places.get(el.dataset.id);
    if (to.top > innerHeight) return;
    if (from?.width) fly(r.tag.el, from, to, { wait: 60 + i * 40, tilt: from.left > to.left ? 9 : -9 }); else enter(r.tag.el, i + 9);
    const string = el.querySelector('.string'); if (string) enter(string, 14);
    for (const [k, part] of [...(el.querySelector('.row') || el).children].entries()) if (!part.contains(r.tag.el)) enter(part, i * 2 + 6 + (k > 1 ? 1 : 0));
  });
  for (const [i, e] of [parts.lead, parts.prog, parts.seg].entries()) enter(e, i + 4);
}
export function enter(el, n = 0) { el.style.setProperty('--n', n); el.classList.add('in'); el.addEventListener('animationend', () => { el.classList.remove('in'); el.style.removeProperty('--n'); }, { once: true }); }
export const recut = () => { for (const r of cache.values()) r.cut(); };
