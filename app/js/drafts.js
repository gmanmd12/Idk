// The eBay drafts file: writes any listings that are missing, then saves one file for eBay.
import { h, say } from './dom.js';
import { change, photoBlob } from './store.js';
import * as M from './market.js';
import * as brain from './brain.js';

const MOST = 12; // listings written in one go
let job = null, file = null, shown = '';

export const writing = new Map();
/** One writer per thing: asking again while it is being written waits for the same answer. */
export function writeKit(it, signal) {
  if (writing.has(it.id)) return writing.get(it.id);
  const job = (async () => {
    const v = M.value(it), cond = it.cond, kit = await brain.kit(it, await photoBlob(it), Math.round(v.low), Math.round(v.high), M.CONDS[cond], signal);
    writing.delete(it.id); return change(it, { kit, copied: {} });
  })().finally(() => { writing.delete(it.id); });
  writing.set(it.id, job); return job;
}

export async function saveFile(name, data) {
  const d = await Promise.race([window.claude?.use('downloads').catch(() => null), new Promise((r) => setTimeout(r, 4000, null))]);
  if (d) { await d.save({ filename: name, data }); return; }
  const a = h('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/csv' })), download: name }); document.body.append(a); a.click(); a.remove();
}

export function render(box, list, clear) {
  const top = list.slice(0, MOST), left = top.filter((it) => !it.kit).length;
  const key = [top.map((i) => i.id + (i.kit ? 1 : 0)).join(), job?.n, job?.of, file?.key].join('|');
  if (key === shown && box.firstChild) return; shown = key;
  const again = () => { shown = ''; render(box, list, clear); };
  const kids = [];
  if (top.length) {
    kids.push(h('h2', { style: 'font-size:1.125rem' }, 'Do several at once'));
    if (job) kids.push(h('p.why', { role: 'status' }, `Writing listing ${job.n} of ${job.of}`), h('button.btn.quiet', { onclick: () => job.stop.abort() }, 'Stop'));
    else if (file && file.ids === top.map((i) => i.id).join()) kids.push(
      h('p.why', {}, `${file.count} ${file.count === 1 ? 'listing is' : 'listings are'} in the file. On a computer:`),
      h('ol.steps', {}, h('li', {}, 'Save the file.'), h('li', {}, h('a', { href: 'https://www.ebay.com/sh/reports/uploads', target: '_blank', rel: 'noopener' }, 'Open Reports in eBay Seller Hub'), ' and upload it.'), h('li', {}, 'Open your drafts, add photos, and publish each one.')),
      h('button.btn.paper', { onclick: async () => { try { await saveFile('ebay-drafts.csv', M.draftsFile(top.filter((i) => i.kit))); say('File saved'); } catch { say('The file was not saved'); } } }, 'Save the file'));
    else kids.push(h('p.why', {}, `eBay can turn one file into drafts for ${top.length === 1 ? 'this thing' : `${top.length === list.length ? 'all' : 'the top'} ${top.length} things`}${left ? '. Claude writes the listings first' : ''}.`),
      h('button.btn.quiet', { onclick: async () => {
        const need = top.filter((it) => !it.kit); job = { n: 1, of: need.length, stop: new AbortController() }; again();
        try { for (const it of need) { await writeKit(it, job.stop.signal); job.n = Math.min(job.n + 1, job.of); again(); } }
        catch (e) { if (e.code !== 'cancelled') say(e.code === 'rate_limited' ? 'Claude needs a short break. Try again in a minute' : 'Claude could not write one of the listings'); }
        job = null; const done = top.filter((i) => i.kit); if (done.length) file = { ids: top.map((i) => i.id).join(), count: done.length, key: Date.now() }; again();
      } }, 'Make an eBay drafts file'));
  }
  kids.push(h('button.link', { onclick: clear }, 'Clear this sheet'));
  box.replaceChildren(...kids);
}
