// Phone app only: the page where Claude is connected, and what it has cost so far.
import { $, h, icon, say } from './dom.js';
import { Spring, SNAP } from './motion.js';
import * as brain from './brain.js';

const app = window.claude?.app, page = $('#connect');
let go = {}, trying = false, wrong = '', change = false;
export const setGo = (g) => (go = g);
export function show() { trying = false; change = false; wrong = brain.status.state === 'blocked' ? brain.status.reason : ''; paint(); page.scrollTop = 0; }

async function connect(k) {
  if (trying) return;
  if (!/^sk-ant-\S{20,}$/.test(k)) { wrong = k ? 'That is not a Claude key. A key starts with sk-\u2060ant and is one long line with no spaces.' : 'There is nothing to paste yet. Copy the key on the key page first.'; return paint(); }
  trying = true; wrong = ''; paint(k);
  try { await app.connect(k); await brain.again(); trying = false; say('Claude is connected'); if (document.body.dataset.screen === 'connect') go.done(); }
  catch (e) { trying = false; wrong = e.code === 'not_granted' || e.code === 'not_kept' ? e.message : navigator.onLine === false || e.code === 'upstream_error' ? 'Claude could not be reached. Check the connection and try again.' : e.code === 'rate_limited' ? 'Claude is busy right now. Try again in a minute.' : `Claude answered: ${e.message}`; paint(k); }
}

const bar = (title) => h('div.bar-top', {}, h('button.round', { 'aria-label': 'Back', onclick: () => (change ? ((change = false), (wrong = ''), paint()) : go.back()) }, icon('back')), h('h1', {}, title));
const out = (href, words) => h('a.link', { href, target: '_blank', rel: 'noopener' }, words, icon('out', 20));

function paint(k = '') {
  const kept = app.tail && !change;
  page.replaceChildren(...(kept ? settings() : first(k)));
}

function first(k) {
  const words = () => (trying ? 'Trying the key' : field.value.trim() ? 'Connect' : 'Paste my key');
  const field = h('input', { id: 'key', type: 'password', value: k, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', disabled: trying, oninput: () => (button.textContent = words()), onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), button.click()) });
  const button = h('button.btn.now', { disabled: trying, onclick: () => { const v = field.value.trim() || app.paste(); field.value = /^sk-ant-/.test(v) ? v : field.value; connect(v); } }); button.textContent = words();
  return [
    bar('Connect Claude'),
    h('p', {}, 'Claude tells your things apart, looks up prices and writes the listings. The app needs its own key for that. You pay for what you use, separately from any Claude plan.'),
    h('ol.steps.wide', {}, h('li', {}, 'Sign in on the key page and make a key. A new account needs some credit first, under Billing.', h('div', {}, out(app.keys, 'Open the key page'))), h('li', {}, 'Copy the key, come back here and paste it.')),
    h('div.field', {}, h('label', { for: 'key' }, 'Your key'), field, wrong ? h('p.note.bad', { role: 'alert' }, wrong) : h('p.note', {}, 'It stays on this phone, locked by Android, and is only ever sent to Claude.')),
    h('div.after', {}, h('p.why', {}, 'No key? The web version does the same job on your Claude plan, in your browser.'), out(app.web, 'Open the web version')),
    h('div.dock', {}, button),
  ];
}

const CHOICES = { sharp: ['Sharper', 'Best at exact names, prices and writing.'], cheap: ['Cheaper', 'Costs far less. Expect more mistakes in names and prices.'] };
function settings() {
  const keys = Object.keys(CHOICES), thumb = h('i.thumb', { style: 'width:calc((100% - 6px) / 2)' }), why = h('p.why'), slide = new Spring(keys.indexOf(app.choice), (x) => { thumb.style.transform = `translateX(${x * 100}%)`; }, SNAP);
  const mark = () => { why.textContent = CHOICES[app.choice][1]; for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.k === app.choice); };
  const seg = h('div.seg', { role: 'group', 'aria-label': 'Price checks and listings' }, thumb, ...keys.map((c) => h('button', { 'data-k': c, onclick: () => { app.choice = c; mark(); slide.to(keys.indexOf(c)); } }, CHOICES[c][0])));
  slide.draw(slide.x); mark();
  const s = app.spent, sum = s?.sum || 0, told = app.problem;
  return [
    bar('Claude'),
    wrong ? h('p.note.bad', { role: 'alert' }, wrong) : h('p', {}, 'Connected with the key ending in ', h('strong', {}, app.tail), '.'),
    wrong ? h('button.btn.now', { style: 'margin-top:16px', disabled: trying, onclick: retry }, trying ? 'Trying again' : 'Try again') : null,
    h('div.part', {}, h('h2', {}, 'Cost so far'), h('div.big.cost', {}, sum > 0 && sum < 0.01 ? 'under $0.01' : '$' + sum.toFixed(2)), h('p.why', {}, s ? `Since ${new Date(s.since).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}, worked out from Claude’s list prices. The exact bill is in your Claude developer account.` : 'Nothing has been used yet.')),
    h('div.part', {}, h('h2', {}, 'Price checks and listings'), seg, why),
    told && told.at > Date.now() - 864e5 ? h('div.part', {}, h('h2', {}, 'Last problem'), h('p.why', {}, told.said)) : null,
    h('div.ends', {}, h('button.link', { onclick: () => { change = true; wrong = ''; paint(); page.scrollTop = 0; } }, 'Use a different key'), h('button.link', { onclick: () => { app.forget(); brain.again(); wrong = ''; paint(); say('The key is gone from this phone'); } }, 'Remove the key')),
  ].filter(Boolean);
}
async function retry() {
  trying = true; paint();
  try { await app.again(); await brain.again(); trying = false; wrong = ''; say('Claude is connected'); if (document.body.dataset.screen === 'connect') go.done(); }
  catch (e) { trying = false; wrong = e.code === 'not_granted' ? e.message : 'Claude could not be reached. Try again in a minute.'; paint(); }
}
