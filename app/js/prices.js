// Checks prices one after another in the background. It only runs for things the person scanned,
// can be stopped at any time, and backs off when Claude asks for a pause.
import { items, change, photoBlob } from './store.js';
import * as brain from './brain.js';

const line = [];                 // ids waiting
let running = 0, stopper = new AbortController(), timer = 0, failures = 0;
export const work = { slots: 1, stopped: false, done: 0, total: 0, problem: '' };
const listen = new Set();
export const onWork = (fn) => listen.add(fn);
const tell = () => { for (const fn of listen) fn(work); };
export const busy = () => running > 0 || line.length > 0;

const WORTH_CHECKING = 12; // a search costs more of the person's plan than it could change on a $6 thing

export function check(it, now = false) {
  if (line.includes(it.id) || it.state === 'checking') return;
  if (!now && (it.state === 'checked' || it.high < WORTH_CHECKING || it.hidden || it.listed)) return;
  if (now) { work.stopped = false; line.unshift(it.id); } else line.push(it.id);
  work.total++; next();
}
/** Put back everything that never got a real price. */
export function checkAll() { work.stopped = false; work.problem = ''; failures = 0; for (const it of items.values()) check(it); next(); tell(); }
export const unchecked = () => [...items.values()].filter((it) => it.state !== 'checked' && it.state !== 'checking' && it.high >= WORTH_CHECKING && !it.hidden && !it.listed);

export function stop() {
  work.stopped = true; line.length = 0; stopper.abort(); stopper = new AbortController(); clearTimeout(timer); timer = 0; finish();
}
function finish() { if (!busy()) { work.done = work.total = 0; } tell(); }

export async function next() {
  tell();
  if (work.stopped || running >= work.slots || !line.length || timer) return;
  if (brain.paused()) { timer = setTimeout(() => { timer = 0; next(); }, brain.paused() + 200); return; }
  // the best things first, one search each; small ones share a search
  line.sort((a, b) => (items.get(b)?.typ || 0) - (items.get(a)?.typ || 0));
  const group = [];
  while (line.length && group.length < 4) {
    const it = items.get(line[0]);
    if (!it || it.hidden) { line.shift(); work.done++; continue; }
    if (group.length && it.typ >= 40) break;
    group.push(it); line.shift();
    if (it.typ >= 40) break;
  }
  if (!group.length) return finish();
  running++; next();
  const signal = stopper.signal;
  for (const it of group) change(it, { state: 'checking' });
  try {
    const crops = await Promise.all(group.map(photoBlob)), got = await brain.price(group, crops, signal);
    for (const { it, patch } of got) change(it, { ...patch, name: it.named ? it.name : patch.name, state: 'checked', checkedAt: Date.now() });
    failures = 0; work.problem = '';
  } catch (e) {
    if (e.code === 'rate_limited' && !signal.aborted) { line.unshift(...group.map((g) => g.id)); work.done -= group.length; }
    else if (e.code !== 'cancelled') { failures++; work.problem = e.code; if (failures >= 3 || ['missing', 'not_granted', 'sampling_disabled'].includes(e.code)) { line.length = 0; work.stopped = true; } }
  }
  for (const it of group) if (it.state === 'checking') change(it, { state: 'guess' });
  running--; work.done += group.length;
  finish(); next();
}
