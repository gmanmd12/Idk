// The functionality critic's tool: from a fresh start, press every control on every screen and see whether anything happens.
//   node tests/press.cjs <footage folder> [screen …]
// Everything Claude, the camera and the saving do here is a stand-in, so this proves the page's own side only.
const { start } = require('./browser.cjs'), foot = process.argv[2], only = process.argv.slice(3);
const LIST = `(() => [...document.querySelectorAll('button, a[href], input, label, textarea, .hang.full .tag')].filter((e) => { const r = e.getBoundingClientRect(); return e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.width > 1 && !e.disabled && !(e.matches('input') && e.closest('label')); }).sort((a, b) => a.matches('.tag') - b.matches('.tag')))()`;
const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.id).replace(/\s+/g, ' ').trim().slice(0, 60) || e.className;
const screens = {
  start: { hash: '' }, sheet: { hash: '#sheet' }, item: { hash: '#sheet', then: async (p) => { await p.click('.first .shot'); await p.waitForTimeout(650); } },
  name: { hash: '#sheet', then: async (p) => { await p.click('.first .shot'); await p.waitForTimeout(650); await p.click('[aria-label="Fix the name"]'); } , pick: '#item form *, #newname' },
  listing: { hash: '#sheet', then: async (p) => { await p.click('.first .btn'); await p.waitForSelector('.box .copy'); await p.waitForTimeout(250); } },
  camera: { camera: true, hash: '', then: async (p) => { await p.click('#go'); await p.waitForTimeout(3300); } },
};
async function run(key) {
  const s = screens[key], t = await start({ foot, seed: foot + '/seed.json', camera: !!s.camera, scale: 1, hash: s.hash, opt: { kitMs: 60, priceMs: 400, lookMs: 500 } }), { p, ctx } = t, out = [];
  await ctx.route(/^https:/, (r) => r.fulfill({ body: 'outside' })); let left = null, chooser = 0; ctx.on('page', async (q) => { await q.waitForLoadState().catch(() => {}); left = q.url(); q.close().catch(() => {}); }); p.on('filechooser', () => chooser++);
  const ready = async () => { await p.waitForTimeout(350); if (s.then) await s.then(p); };
  await ready(); const count = await p.evaluate(`${LIST}.length`);
  for (let i = 0; i < count; i++) {
    if (i) { await p.evaluate(() => { const k = 'x'; sessionStorage.clear(); navigator.clipboard.writeText(k); }); await p.goto('about:blank'); await p.goto(t.url + s.hash); await ready(); }
    left = null; chooser = 0; const el = await p.evaluateHandle(`${LIST}[${i}]`), label = await el.evaluate(name).catch(() => null), already = label && await el.evaluate((e) => e.getAttribute('aria-pressed') === 'true' || document.activeElement === e || (e.matches('label') && document.activeElement === e.control)); if (!label) { out.push({ label: `#${i}`, what: '(gone on this try)' }); continue; }
    await el.evaluate((e) => {
      const sig = () => { const b = document.body, live = document.querySelector('#' + b.dataset.screen); return { where: location.hash + b.dataset.screen, words: live?.innerText.replace(/[~$\d,]+/g, '#'), numbers: live?.innerText, pressed: [...document.querySelectorAll('[aria-pressed]')].map((x) => x.getAttribute('aria-pressed')).join(), ticks: [...document.querySelectorAll('input')].map((x) => x.checked + x.value).join(), message: document.querySelector('#toast.on')?.innerText, asked: __calls.length, saved: (window.__saved || []).length, focus: document.activeElement?.matches('input,textarea') ? document.activeElement.id : '' }; };
      const a = sig(); window.__hit = {}; e.addEventListener('click', () => { const t0 = performance.now(); const look = () => { const b = sig(); for (const k in b) if (b[k] !== a[k] && !(k in __hit)) __hit[k] = Math.round(performance.now() - t0); if (performance.now() - t0 < 650) requestAnimationFrame(look); }; requestAnimationFrame(look); }, { capture: true, once: true });
    });
    try { if (await el.evaluate((e) => e.matches('.tag'))) { const r = await el.boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); } else await el.click({ timeout: 2500 }); } catch (e) { out.push({ label, what: 'COULD NOT BE PRESSED: ' + e.message.split('\n').slice(0, 1) + (e.message.match(/<.*intercepts.*/)?.[0] || '') }); continue; }
    await p.waitForTimeout(700); const hit = await p.evaluate(() => window.__hit).catch(() => ({ where: 0 })), clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    if (s.camera) delete hit.numbers, delete hit.words, delete hit.asked; if (left) hit.opened = left; if (chooser) hit.filePicker = 0; if (clip && clip !== 'x' && i) hit.copied = clip.slice(0, 30);
    out.push({ label, what: Object.keys(hit).length ? Object.entries(hit).map(([k, v]) => k + (typeof v === 'number' ? '' : '=' + v)).join(' ') : already ? '(already chosen)' : 'NOTHING HAPPENED', ms: Math.min(...Object.values(hit).filter((v) => typeof v === 'number' && v > 0)) });
  }
  const errors = t.errors.filter((e) => !/ERR_ABORTED|'sessionStorage' property/.test(e)); await t.close(); return { key, out, errors };
}
(async () => {
  const all = await Promise.all((only.length ? only : Object.keys(screens)).map(run)); let bad = 0, n = 0, slow = 0;
  for (const { key, out, errors } of all) { console.log(`\n${key}`); for (const o of out) { n++; const dead = /NOTHING|COULD NOT/.test(o.what); bad += dead; if (o.ms > 100 && Number.isFinite(o.ms)) slow++; console.log(`  ${dead ? 'DEAD' : ' ok '} ${o.label.padEnd(46)} ${o.what}${Number.isFinite(o.ms) ? `  (${o.ms} ms)` : ''}`); } if (errors.length) { bad++; console.log('  ERRORS', errors.slice(0, 3)); } }
  console.log(`\n${n} controls pressed, ${bad} dead or broken, ${slow} answered later than 100 ms`); process.exit(bad ? 1 : 0);
})();
