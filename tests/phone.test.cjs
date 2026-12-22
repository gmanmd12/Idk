// The page as it runs inside the phone app, with a pretend phone and a pretend Claude service.
//   node android/web/build.mjs WWW  &&  node tests/phone.test.cjs <footage folder> WWW [case …]
const { start } = require('./browser.cjs'), assert = require('assert/strict');
const foot = process.argv[2], www = process.argv[3], only = process.argv.slice(4), KEY = 'sk-ant-api03-goodgoodgoodgoodgood-AbCd';
const go = (phone = {}, o = {}) => start({ foot, scale: 1, opt: { lookMs: 300, priceMs: 100, kitMs: 100 }, ...o, phone: { www, ...phone } });
const text = (p, s) => p.locator(s).first().innerText(), at = (p) => p.evaluate(() => document.body.dataset.screen), did = (p) => p.evaluate(() => __did);
const cases = {
  async first() { // first time: connect, with every wrong turn on the way
    const t = await go({ clip: 'milk, eggs' }), { p } = t; await p.waitForTimeout(400);
    assert.equal(await text(p, '#go'), 'Connect Claude'); assert.equal(await p.isVisible('label[for=files]'), false); await p.click('#go'); assert.equal(await at(p), 'connect');
    await p.click('#connect .btn.now'); assert.match(await text(p, '#connect [role=alert]'), /not a Claude key/);
    await p.evaluate(() => { __clip = 'sk-ant-api03-badbadbadbadbadbadbad'; }); await p.click('#connect .btn.now'); await p.waitForTimeout(500); assert.match(await text(p, '#connect [role=alert]'), /did not accept/); assert.equal(await p.evaluate(() => Phone.key()), '', 'a bad key is not kept');
    await p.fill('#key', ''); await p.evaluate((k) => { __clip = ' ' + k + '\n'; }, KEY); await p.click('#connect .btn.now'); await p.waitForTimeout(700);
    assert.equal(await at(p), 'start'); assert.equal(await text(p, '#go'), 'Start scanning'); assert.equal(await p.evaluate(() => Phone.key()), KEY); assert.ok(await p.isVisible('#setup'));
    assert.equal(p.asked.at(-1).h['anthropic-dangerous-direct-browser-access'], 'true');
    t.errors = t.errors.filter((e) => !/401/.test(e)); return t;
  },
  async scan() { // the whole job, through Claude's own web address
    const t = await go({ key: KEY }), { p } = t; await p.waitForTimeout(300); await p.click('#go'); await p.waitForTimeout(13000);
    const looks = p.asked.filter((a) => a.body?.stream && !a.body.tools), price = p.asked.filter((a) => a.body?.tools);
    assert.ok(looks.length >= 1); assert.equal(looks[0].body.output_config.effort, 'low'); assert.equal(looks[0].body.messages[0].content[0].source.type, 'base64'); assert.equal(looks[0].body.fallbacks, undefined);
    assert.equal(price[0].body.fallbacks, 'default'); assert.match(price[0].h['anthropic-beta'], /server-side-fallback/); assert.equal(price[1].body.container, 'cont1'); assert.equal(price[1].body.messages[1].role, 'assistant', 'a paused search is sent back'); assert.equal(price[1].body.messages.length, 2);
    for (const a of p.asked) for (const k of ['temperature', 'top_p', 'top_k', 'thinking']) assert.ok(!a.body || !(k in a.body), k);
    assert.deepEqual((await did(p)).awake, [true], 'screen kept on'); assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--top')), '32px');
    await p.click('#finish'); await p.waitForTimeout(3500); assert.equal(await at(p), 'sheet'); assert.equal((await did(p)).awake.at(-1), false, 'and let go');
    const n = (await p.$$('#sheet .list li')).length; assert.ok(n >= 4, 'things on the sheet: ' + n); assert.match(await text(p, '#sheet .first h2'), /GR9/);
    await p.click('.first .shot'); await p.waitForTimeout(800); assert.ok((await p.$$('.sources a')).length >= 2, 'pages it found'); await p.click('#item .dock .btn'); await p.waitForTimeout(1500);
    await p.click('#kit .dock .btn'); await p.waitForTimeout(200); assert.match((await did(p)).copied[0], /GR9/); await p.click('text=Save the scan picture'); await p.waitForTimeout(300); const s = (await did(p)).saved[0]; assert.equal(s.type, 'image/jpeg'); assert.ok(s.size > 2000);
    // the phone's back button walks all the way out
    const path = []; for (let i = 0; i < 6; i++) { const more = await p.evaluate(() => phoneBack()); await p.waitForTimeout(450); path.push(more ? await at(p) : 'out'); if (!more) break; } assert.deepEqual(path, ['item', 'sheet', 'start', 'out']);
    await p.click('#setup'); await p.waitForTimeout(300); assert.match(await text(p, '.cost'), /\$0\.\d\d/); await p.click('#connect .seg [data-k=cheap]'); assert.equal(await p.getAttribute('#connect .seg [data-k=cheap]', 'aria-pressed'), 'true');
    await p.reload(); await p.waitForTimeout(900); await p.evaluate(() => phoneBack()); await p.waitForTimeout(300); assert.match(await text(p, '#resume'), /to sell/, 'kept on the phone'); return t;
  },
  async broke() { // credit runs out in the middle, then comes back
    const t = await go({ key: KEY }), { p } = t; await p.waitForTimeout(300); p.api.fail = [400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.']; await p.click('#go'); await p.waitForTimeout(3500);
    assert.equal(await at(p), 'start'); assert.match(await text(p, '#start-note'), /out of credit/); assert.equal(p.asked.length, 1, 'does not keep asking'); await p.click('#go'); await p.waitForTimeout(300); assert.match(await text(p, '#connect [role=alert]'), /out of credit/);
    await p.click('#connect .btn.now'); await p.waitForTimeout(600); assert.match(await text(p, '#connect [role=alert]'), /out of credit/); p.api.fail = null; await p.click('#connect .btn.now'); await p.waitForTimeout(700); assert.equal(await at(p), 'start'); assert.equal(await text(p, '#go'), 'Start scanning'); assert.doesNotMatch(await text(p, '#start-note'), /credit/);
    t.errors = t.errors.filter((e) => !/400/.test(e)); return t;
  },
  async busy() { const t = await go({ key: KEY }), { p } = t; await p.waitForTimeout(300); p.api.fail = [529, 'overloaded_error', 'Overloaded']; await p.click('#go'); await p.waitForTimeout(4000); assert.match(await text(p, '#hint'), /short break/); assert.equal(await at(p), 'scan'); t.errors = t.errors.filter((e) => !/529/.test(e)); return t; },
  async forget() { const t = await go({ key: KEY }), { p } = t; await p.waitForTimeout(300); await p.click('#setup'); await p.waitForTimeout(200); await p.click('text=Remove the key'); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => Phone.key()), ''); assert.ok(await p.isVisible('#key')); await p.click('#connect .round'); await p.waitForTimeout(300); assert.equal(await text(p, '#go'), 'Connect Claude'); return t; },
  async nocamera() { const t = await go({ key: KEY }), { p } = t; await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }); await p.waitForTimeout(300); await p.click('#go'); await p.waitForTimeout(400); assert.match(await text(p, '#start-note'), /not allowed yet/); await p.click('#toast button'); assert.equal((await did(p)).settings, 1); return t; },
};
(async () => {
  let bad = 0; const names = only.length ? only : Object.keys(cases), line = [...names];
  await Promise.all([1, 2].map(async () => { for (let n; (n = line.shift());) { const t0 = Date.now(); let t; try { t = await cases[n](); const e = t.errors.filter((x) => !/favicon/.test(x)); if (e.length) throw Error('page errors: ' + e.slice(0, 3).join(' | ')); console.log(`PASS ${n} (${Math.round((Date.now() - t0) / 1000)}s)`); } catch (e) { bad++; console.log(`FAIL ${n}: ${String(e.message).slice(0, 700)}`); } await t?.close(); } }));
  process.exit(bad ? 1 : 0);
})();
