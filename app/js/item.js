// One thing: what it goes for, where you keep the most, and its listing.
import { h, $, Tag, icon, say } from './dom.js';
import { Spring, SWING, calm } from './motion.js';
import { items, change, remove, add, forgetPhoto, photoUrl, photoBlob } from './store.js';
import * as M from './market.js';
import * as prices from './prices.js';
import * as brain from './brain.js';
import { boxes } from './listing.js';
import { writeKit, writing, saveFile } from './drafts.js';
import { tagWords, enter, drop } from './sheet.js';

let go = {};
export const setGo = (g) => (go = g);

// ------------------------------------------------------------------ the item page

const page = $('#item');
let now = null;

export function show(id, quiet = false) {
  const it = items.get(id); if (!it) return false;
  const tag = new Tag({ size: 'l', name: false }), hung = h('div.hung', {}, h('i.string'), tag.el), u = photoUrl(it);
  const facts = h('div.facts'), chips = h('div.seg', { role: 'group', 'aria-label': 'Condition' }), sites = h('div'), sources = h('div'), title = h('div'), ends = h('div.ends');
  const shot = h('div.shot', {}, u ? h('img', { src: u, alt: it.name }) : null), write = h('button.btn.now', { onclick: () => go.kit(it.id) });
  now = { it, tag, facts, chips, sites, sources, title, ends, shot, write };
  const body = [title, facts, h('div.part', {}, h('h2', {}, 'Condition'), chips), h('div.part', {}, h('h2', {}, 'Where to sell it, and what you get'), sites), sources, ends];
  page.replaceChildren(h('div.hero-shot', {}, h('button.round.back', { 'aria-label': 'Back', onclick: go.back }, icon('back')), shot, hung), ...body, h('div.dock', {}, write));
  heading(); refresh(); page.scrollTop = 0;
  if (!quiet) { body.forEach((e, i) => enter(e, i + 1)); }
  return true;
}
export const hero = () => now?.shot;
/** The tag swings on its string, once, as it arrives. */
export function swing(from, push = 0) { const el = page.querySelector('.hung'); if (!el || calm()) return; const s = new Spring(from, (x) => { el.style.transform = x ? `rotate(${x}deg)` : ''; }, SWING); s.fine = 0.03; s.v = push; s.draw(from); s.to(0, SWING); }
export const showing = () => now?.it;

function heading(editing = false) {
  const { it, title } = now;
  if (!editing) return title.replaceChildren(h('div.name', {}, h('h1', {}, it.name), h('button.round', { 'aria-label': 'Fix the name', onclick: () => heading(true) }, icon('edit', 22))));
  const input = h('input', { id: 'newname', value: it.name, maxlength: 80, autocomplete: 'off', enterkeyhint: 'done' });
  title.replaceChildren(h('form.rename', { onsubmit: (e) => {
    e.preventDefault(); const name = input.value.trim(); if (name && name !== it.name) { change(it, { name, short: name.slice(0, 18), q: name, named: true, kit: null, sources: [], state: 'guess' }); prices.check(it, true); }
    heading();
  } }, h('label', { for: 'newname' }, 'What is it exactly? Brand and model help most'), input, h('button.btn.paper', {}, 'Save and check the price again')));
  input.focus(); input.select();
}

export function refresh() {
  if (!now) return; const { it } = now; if (!items.has(it.id)) return;
  const v = M.value(it), sure = it.state === 'checked', first = M.rank(items.values()).sell[0]?.id === it.id;
  now.tag.set({ ...tagWords(it), hot: first }); if (!now.tag.w) now.tag.cut();
  const h1 = now.title.querySelector('h1'); if (h1) h1.textContent = it.name;
  const u = photoUrl(it); if (u && now.shot.firstChild?.getAttribute('src') !== u) now.shot.replaceChildren(h('img', { src: u, alt: it.name }));
  const basis = { sold: 'From what these sold for', asking: 'From what sellers are asking', estimate: 'Claude’s estimate, no exact match found' }[it.basis];
  now.facts.replaceChildren(
    h('p.goes', {}, h('b', {}, M.range(v)), ' used'), it.fresh ? h('p', {}, `New ones cost ${M.money(it.fresh)}`) : '',
    sure ? h('p', {}, h('strong', {}, M.DEMAND[it.demand]), `, usually gone in ${M.wait(M.daysOf(it))}. `, it.why || '') : '',
    h('p.why', { role: 'status' }, sure ? `${basis}${it.checkedAt ? `, checked ${new Date(it.checkedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}.` : it.state === 'checking' ? 'Checking today’s prices.' : 'This is Claude’s first guess. The price has not been checked.'),
    it.state === 'checking' ? '' : h('div', {}, h('button.link', { onclick: () => prices.check(it, true) }, sure ? 'Check again' : 'Check the price')));
  if (!now.chips.firstChild) {
    const thumb = h('i.thumb', { style: 'width:calc((100% - 6px) / 5)' }), keys = Object.keys(M.CONDS);
    now.slide = new Spring(keys.indexOf(it.cond), (x) => { thumb.style.transform = `translateX(${x * 100}%)`; }); now.slide.draw(now.slide.x);
    now.chips.append(thumb, ...keys.map((k) => h('button', { 'data-k': k, onclick: () => change(it, { cond: k, kit: it.kit && k !== it.cond ? null : it.kit }) }, k === 'parts' ? 'Parts' : M.CONDS[k])));
  }
  now.slide.to(Object.keys(M.CONDS).indexOf(it.cond));
  for (const c of now.chips.querySelectorAll('button')) c.setAttribute('aria-pressed', c.dataset.k === it.cond);
  const spots = M.places(it), most = Math.max(...spots.map((p) => p.keep));
  now.sites.replaceChildren(...spots.map((p, i) => h('button.site', { onclick: () => go.kit(it.id, p.id) }, h('span', {}, h('strong', {}, p.name), h('p', {}, i && p.keep === most && p.keep > spots[0].keep ? `You get the most here. ${p.note}` : p.note)), h('span', {}, h('b', {}, M.money(p.keep)), h('small', {}, p.fee ? `${M.money(p.fee)} in fees` : 'no fees')), icon('go', 20))));
  const src = it.sources || [];
  now.sources.replaceChildren(h('div.part', {}, h('h2', {}, 'See for yourself'), h('ul.sources', {},
    h('li', {}, h('a', { href: M.soldLink(it), target: '_blank', rel: 'noopener' }, h('span', {}, 'Ones that sold on eBay'), icon('out', 20))),
    ...src.map((s) => h('li', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, h('span', {}, s.title), icon('out', 20)))))));
  now.write.textContent = it.kit ? 'Open the listing' : writing.has(it.id) ? 'Writing the listing' : 'Write the listing for me'; now.write.hidden = !!it.listed;
  now.ends.replaceChildren(
    it.listed ? h('button.link', { onclick: () => change(it, { listed: null }) }, icon('undo', 20), 'It is not listed yet') : h('button.link', { onclick: () => { change(it, { hidden: !it.hidden }); if (it.hidden) { say('Kept off the sell list', { label: 'Undo', run: () => change(it, { hidden: false }) }); go.back(); } } }, it.hidden ? 'Sell it after all' : 'I am keeping this'),
    h('button.link', { onclick: () => { remove(it); drop(it.id); go.back(); const t = setTimeout(() => forgetPhoto(it), 7000); say(`Removed ${it.short || it.name}`, { label: 'Undo', run: () => { clearTimeout(t); add(it); } }); } }, icon('bin', 20), 'Remove'));
}

// ------------------------------------------------------------------ the listing page

const kitPage = $('#kit');
let k = null;

export function openKit(id, site) {
  const it = items.get(id); if (!it) return false;
  const places = M.places(it); if (!places.some((p) => p.id === site)) site = it.site || places[0].id; if (!places.some((p) => p.id === site)) site = places[0].id;
  k = { it, site, body: h('div'), dock: h('div.dock'), tabs: h('div.tabs', { role: 'group', 'aria-label': 'Site' }) };
  k.tabs.append(...places.map((p) => h('button.chip', { 'data-k': p.id, onclick: () => { k.site = p.id; change(it, { site: p.id }); paintKit(); kitPage.scrollTop = 0; } }, p.id === 'facebook' ? 'Facebook' : p.name)));
  kitPage.replaceChildren(h('div.bar-top', {}, h('button.round', { 'aria-label': 'Back', onclick: go.back }, icon('back')), h('h1', {}, it.short || it.name)), k.tabs, k.body, k.dock);
  kitPage.scrollTop = 0; paintKit(true);
  if (!it.kit) write();
  return true;
}
/** Leaving does not stop the writing. It finishes in the background and is there when you come back. */
export const closeKit = () => { k = null; };

async function write() {
  const mine = k, it = mine.it; mine.failed = '';
  const job = writeKit(it); paintKit();
  try { await job; } catch (e) {
    if (e.code === 'cancelled') return k === mine && paintKit(true);
    mine.failed = navigator.onLine === false ? 'There is no connection right now.' : { rate_limited: `Claude needs a short break. Try again in ${Math.ceil(brain.paused() / 1000) || 15} seconds.`, missing: 'Claude is not connected to this page. Open it from claude.ai while signed in.', not_granted: 'Claude was not allowed here, so the listing cannot be written. Refresh this page in your browser, then press Allow when it asks.', refused: 'Claude would not write a listing for this. Some things cannot be sold online.' }[e.code] || 'Claude could not finish the listing.';
    if (!k && items.has(it.id)) { change(it, {}); say(`The listing for ${it.short || it.name} was not finished`, { label: 'Try again', run: () => go.kit(it.id) }); }
  }
  if (k === mine) paintKit(true);
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* some browsers block it inside a page: use the old way */ }
  const t = h('textarea', { style: 'position:fixed;top:0;left:0;opacity:0;font-size:16px', readonly: true }); t.value = text; document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* no way left */ } t.remove(); return ok;
}

function paintKit(fresh = false) {
  const { it, site, body, dock } = k, s = M.SITES[site];
  for (const c of k.tabs.children) c.setAttribute('aria-pressed', c.dataset.k === site);
  if (!it.kit) {
    dock.replaceChildren();
    if (k.failed) { body.replaceChildren(h('p', { role: 'alert' }, k.failed)); if (brain.status.state !== 'blocked') dock.append(h('button.btn.now', { onclick: write }, 'Try again')); return; }
    body.replaceChildren(h('p', { role: 'status' }, 'Claude is writing the title, description and details. This takes a few seconds.'),
      h('div.slip', { 'aria-hidden': 'true' }, ...[['Title', 2], ['Condition description', 1], ['Description', 5], ['Price', 1]].map(([l, n]) => h('div.box', {}, h('div', { style: 'grid-column:1/-1' }, h('span.label', {}, l), ...Array.from({ length: n }, (_, i) => h('div.blank', { style: `width:${n === 1 ? 34 : i === n - 1 ? 55 : 96 - ((i * 7) % 12)}%` })))))));
    return;
  }
  const list = boxes(it, site), did = new Set(it.copied?.[site] || []), next = list.find((b) => !did.has(b.key));
  const mark = (b) => { const c = { ...(it.copied || {}) }; c[site] = [...new Set([...(c[site] || []), b.key])]; change(it, { copied: c }); };
  const use = async (b) => {
    if (b.pick) { mark(b); paintKit(); return true; }
    const ok = await copy(b.text); if (!ok) { say('Copying is blocked here. Press and hold the text instead'); return false; }
    mark(b); paintKit(); return true;
  };
  const slip = h('div.slip'); let group = '';
  for (const b of list) {
    const done = did.has(b.key), label = (b.group && b.group !== group ? `${b.group}: ` : '') + b.label; group = b.group || '';
    slip.append(h(`div.box${done ? '.done' : ''}${b === next ? '.next' : ''}`, { 'data-key': b.key },
      h('div', {}, h('span.label', {}, label), b.long ? null : h('span.text', {}, b.text), b.extra ? h('div.extra', {}, b.extra) : null),
      h('button.copy', { 'aria-label': `${b.pick ? 'Tick off' : 'Copy'} ${b.label}`, onclick: () => use(b) }, done ? icon('done', 20) : null, b.pick ? (done ? 'Done' : 'Pick this') : done ? 'Copied' : 'Copy'),
      b.long ? h('p.text.long', {}, b.text) : null));
  }
  const kit = it.kit, tick = (words, key) => h('ul.ticks', {}, ...words.map((w, i) => h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: !!it.ticks?.[key + i], onchange: (e) => change(it, { ticks: { ...it.ticks, [key + i]: e.target.checked } }) }), h('span', {}, w)))));
  const kids = [
    h('a.btn.paper', { href: s.sell, target: '_blank', rel: 'noopener' }, `Open ${s.name === 'Facebook Marketplace' ? 'Marketplace' : s.name} to sell`, icon('out', 22)),
    h('p.why', { style: 'margin-top:12px' }, 'Go back and forth: copy a box here, paste it there. You get about ', h('strong', { style: 'color:var(--light)' }, M.money(M.places(it).find((p) => p.id === site).keep)), '.'),
    slip,
    kit.check.length ? h('div.part', {}, h('h2', {}, 'Check before you post'), tick(kit.check, 'c')) : null,
    kit.photos.length ? h('div.part', {}, h('h2', {}, 'Photos to take'), h('p.why', {}, 'Take new ones in good light. The scan picture is too small for buyers.'), tick(kit.photos, 'p')) : null,
    h('div.ends', {}, h('button.link', { onclick: () => { change(it, { kit: null }); write(); } }, 'Write it again'), h('button.link', { onclick: async () => { const b = await photoBlob(it); if (!b) return say('There is no saved picture of this one'); try { await saveFile((it.short || 'item').replace(/\W+/g, '-').toLowerCase() + '.jpg', b); say('Picture saved'); } catch { say('The picture was not saved'); } } }, 'Save the scan picture')),
  ].filter(Boolean);
  body.replaceChildren(...kids); if (fresh) kids.forEach((e, i) => enter(e, i));
  dock.replaceChildren(next
    ? h('button.btn.now', { onclick: async () => { if (await use(next)) reveal(); } }, next.pick ? icon('done', 22) : icon('copy', 22), next.pick ? `Picked: ${next.label}` : `Copy next: ${next.label}`)
    : h('button.btn.now', { onclick: () => { change(it, { listed: { site, at: Date.now() } }); go.sheet(); say('Marked as listed', { label: 'Undo', run: () => change(it, { listed: null }) }); } }, 'It is listed'));
}
function reveal() { const n = kitPage.querySelector('.box.next'); n?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); }
