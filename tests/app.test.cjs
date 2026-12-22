// Browser tests.  node tests/app.test.cjs <footage folder> [case …]
// The footage folder holds room.mjpeg + room.json (make_footage.py), room.webm, photo.jpg and seed.json (made by the "walk" case).
const { start } = require('./browser.cjs'), assert = require('assert/strict'), fs = require('fs');
const foot = process.argv[2], only = process.argv.slice(3), seed = foot + '/seed.json';
const text = (p, s) => p.locator(s).first().innerText(), tidy = (s) => s.replace(/\s+/g, ' ').trim();
const seeded = (o = {}) => start({ foot, camera: false, seed, hash: '#sheet', scale: 1, ...o, opt: { kitMs: 150, priceMs: 150, ...o.opt } });

const cases = {
  async walk() { // the whole thing, with a moving camera; are the tags really on the things?
    const t = await start({ foot, scale: 1 }), { p } = t; await p.click('#go'); await p.waitForTimeout(3500);
    const errs = [];
    for (let k = 0; k < 40; k++) {
      errs.push(...await p.evaluate(() => new Promise((done) => {
        const v = document.querySelector('#cam'), F = __FOOTAGE; v.requestVideoFrameCallback(() => {
          const c = new OffscreenCanvas(v.videoWidth, v.videoHeight), g = c.getContext('2d'); g.drawImage(v, 0, 0); let i = 0; for (let n = 0; n < 12; n++) if (g.getImageData(12, n * 32 + 16, 1, 1).data[1] > 128) i |= 1 << n;
          const P = F.poses[i]; if (!P) return done([]); const S = Math.max(innerWidth / F.w, innerHeight / F.h), ox = (innerWidth - F.w * S) / 2, oy = (innerHeight - F.h * S) / 2;
          const T = { 'GR9 mini PC': [560, 545, 120, 112], 'Keyboard': [420, 640, 198, 148], 'Office chair': [806, 638, 230, 320], 'Desk lamp': [200, 520, 125, 250] }, out = [];
          setTimeout(() => { for (const el of document.querySelectorAll('.hang.full')) { const b = T[el.querySelector('.tag-name').textContent]; if (!b) continue; const m = el.style.transform.match(/translate3d\(([-\d.]+)px, ?([-\d.]+)px/), s = Math.hypot(P[0][0], P[1][0]), cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
            const X = P[0][0] * cx + P[0][1] * cy + P[0][2], Y = P[1][0] * cx + P[1][1] * cy + P[1][2] - b[3] * s / 2 + Math.min(b[3] * s * 0.3, 40 * F.h / 256); out.push(Math.hypot(m[1] - (ox + X * S), m[2] - (oy + Y * S))); } done(out); }, 12);
        }); })));
      await p.waitForTimeout(260);
    }
    errs.sort((a, b) => a - b); const med = errs[errs.length >> 1], p95 = errs[Math.floor(errs.length * 0.95)];
    const s = await p.evaluate(() => ({ count: document.querySelector('#count').textContent, looks: __calls.filter((c) => c.kind === 'look').length, tiers: [...new Set(__calls.map((c) => c.kind + c.tier + c.web))] }));
    console.log(`   tag to thing, on a 390 px screen: median ${med.toFixed(1)} px, 95% under ${p95.toFixed(1)} px (${errs.length} readings); ${s.count}; asked Claude to look ${s.looks} times`);
    assert.ok(p95 < 16, 'tags drift'); assert.equal(s.count, '6 things found so far'); assert.ok(s.looks <= 5); assert.deepEqual(s.tiers.sort(), ['lookquickfalse', 'pricedefaulttrue']);
    await p.click('#finish'); await p.waitForTimeout(1800);
    assert.equal(await p.evaluate(() => document.body.dataset.screen), 'sheet');
    const names = await p.$$eval('#sheet .list li', (l) => l.map((e) => e.querySelector('h2,h3').textContent)); assert.equal(names[0], 'Minisforum GR9 mini PC'); assert.ok(names[1].startsWith('Samsung')); assert.equal(names.length, 6);
    await p.waitForTimeout(2500); await t.save(seed); await p.reload(); await p.waitForTimeout(900); assert.equal(await p.$$eval('#sheet .list li', (l) => l.length), 6, 'kept after reload');
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('#sheet img')].every((i) => i.complete && i.naturalWidth > 0)), true, 'photos kept'); return t;
  },
  async item() {
    const t = await seeded(), { p } = t; await p.waitForTimeout(500); await p.click('.first .shot'); await p.waitForTimeout(700);
    assert.equal(await text(p, '.goes b'), '$215 to $290'); await p.click('#item .seg [data-k=fair]'); await p.waitForTimeout(400); assert.equal(await text(p, '.goes b'), '$151 to $203'); await p.click('#item .seg [data-k=good]');
    await p.click('[aria-label="Fix the name"]'); await p.fill('#newname', 'Minisforum UM790 Pro'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); assert.equal(await text(p, '#item h1'), 'Minisforum UM790 Pro'); assert.equal(await p.evaluate(() => __calls.filter((c) => c.kind === 'price').length), 1);
    await p.click('text=I am keeping this'); await p.waitForTimeout(700); assert.equal(await p.$$eval('#sheet ol.list li', (l) => l.length), 5); await p.click('#toast button'); await p.waitForTimeout(500); assert.equal(await p.$$eval('#sheet ol.list li', (l) => l.length), 6);
    await p.click('#sheet ol.list li:nth-child(2) .row'); await p.waitForTimeout(500); await p.click('text=Remove'); await p.waitForTimeout(700); assert.equal(await p.$$eval('#sheet ol.list li', (l) => l.length), 5); await p.click('#toast button'); await p.waitForTimeout(500); assert.equal(await p.$$eval('#sheet ol.list li', (l) => l.length), 6);
    await p.click('[data-sort=fast]'); await p.waitForTimeout(600); const first = await text(p, '#sheet .first h2'); assert.ok(first.includes('UM790') || first.includes('chair') || first.includes('GR9'), first);
    return t;
  },
  async kit() {
    const t = await seeded(), { p } = t; await p.waitForTimeout(500); await p.click('.first .btn'); await p.waitForSelector('.box .copy'); const links = await p.$$eval('#kit a', (a) => a.map((x) => x.href)); assert.deepEqual(links, ['https://www.ebay.com/sl/sell']);
    const boxes = await p.$$eval('#kit .box', (b) => b.map((x) => ({ key: x.dataset.key, text: x.querySelector('.text').textContent, pick: x.querySelector('.copy').textContent === 'Pick this' }))); const got = [];
    for (const b of boxes) { await p.click('#kit .dock .btn'); await p.waitForTimeout(60); if (!b.pick) { const c = await p.evaluate(() => navigator.clipboard.readText()); assert.equal(c, b.text, b.key); got.push(b.key); } }
    console.log('   copied in order: ' + got.join(', ')); assert.ok(got.length >= 9); assert.equal(await text(p, '#kit .dock .btn'), 'It is listed');
    for (const s of ['mercari', 'facebook']) { await p.click(`#kit .tabs [data-k=${s}]`); await p.waitForTimeout(80); assert.ok((await p.$$('#kit .box')).length >= 5); }
    await p.click('#kit .tabs [data-k=ebay]'); await p.click('#kit .dock .btn'); await p.waitForTimeout(700); assert.ok(tidy(await text(p, '#sheet')).includes('Listed on eBay')); await p.reload(); await p.waitForTimeout(800); assert.ok(tidy(await text(p, '#sheet')).includes('Listed on eBay')); return t;
  },
  async drafts() {
    const t = await seeded(), { p } = t; await p.waitForTimeout(500); await p.click('text=Make an eBay drafts file'); await p.waitForSelector('text=Save the file.', { timeout: 9000 }); await p.click('.after button.paper'); await p.waitForTimeout(300);
    const f = (await p.evaluate(() => __saved))[0]; assert.equal(f.filename, 'ebay-drafts.csv'); const rows = f.text.trim().split('\r\n'); assert.equal(rows.length, 5 + 5); assert.ok(rows[5].startsWith('Draft,')); console.log('   ' + rows[5].slice(0, 120)); return t;
  },
  async clear() { const t = await seeded(), { p } = t; await p.waitForTimeout(500); await p.click('text=Clear this sheet'); await p.waitForTimeout(400); assert.ok((await text(p, '#sheet')).includes('Nothing on your sheet yet')); await p.click('#toast button'); await p.waitForTimeout(400); assert.equal(await p.$$eval('#sheet .list li', (l) => l.length), 6); return t; },
  async photos() {
    const t = await start({ foot, camera: false, scale: 1, opt: { lookMs: 200, priceMs: 200 } }), { p } = t; await p.setInputFiles('#files', [foot + '/photo.jpg']); await p.waitForTimeout(1500); assert.ok((await text(p, '#hint')).match(/thing/)); assert.ok((await p.$$('.hang')).length > 0, 'tags on the photo'); await p.waitForTimeout(2300);
    assert.equal(await p.evaluate(() => document.body.dataset.screen), 'sheet'); assert.ok((await p.$$('#sheet .list li')).length >= 3); return t;
  },
  async video() { const t = await start({ foot, camera: false, scale: 1, opt: { lookMs: 400, priceMs: 200 } }), { p } = t; await p.setInputFiles('#files', [foot + '/room.webm']); await p.waitForFunction(() => document.body.dataset.screen === 'sheet', null, { timeout: 30000 }); await p.waitForTimeout(500); assert.ok((await p.$$('#sheet .list li')).length >= 4); return t; },
  async refused() { // no camera allowed
    const t = await start({ foot, camera: false, scale: 1 }), { p } = t; await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }); await p.click('#go'); await p.waitForTimeout(400); assert.ok((await text(p, '#start-note')).includes('Chrome or Safari')); assert.equal(await text(p, '#go'), 'Start scanning');
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotFoundError'); }; }); await p.click('#go'); await p.waitForTimeout(300); assert.ok((await text(p, '#start-note')).includes('No camera')); return t;
  },
  async noclaude() { const t = await start({ foot, scale: 1, opt: { none: 'all' } }), { p } = t; await p.waitForTimeout(600); assert.ok((await text(p, '#start-note')).includes('not connected')); await p.click('#go'); await p.waitForTimeout(1200); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'start'); return t; },
  async busyclaude() { // Claude asks for a pause: one try, then wait, never hammer
    const t = await start({ foot, scale: 1, opt: { fail: { look: 'rate_limited' } } }), { p } = t; await p.click('#go'); await p.waitForTimeout(6000); assert.match(await text(p, '#hint'), /short break/); assert.equal(await p.evaluate(() => __calls.length), 1); await p.evaluate(() => { __OPT.fail = null; }); await p.waitForTimeout(12500); assert.ok(await p.evaluate(() => __calls.length) >= 2); await p.waitForFunction(() => document.querySelectorAll('.hang').length > 0, null, { timeout: 12000 }); return t;
  },
  async badprice() { const t = await seeded({ opt: { fail: { price: 'upstream_error', kit: 'upstream_error' } } }), { p } = t; await p.waitForTimeout(400); await p.click('.first .shot'); await p.waitForTimeout(400); await p.click('text=Check again'); await p.waitForTimeout(900); assert.ok((await text(p, '.facts')).includes('first guess')); assert.ok((await text(p, '#item .tag-price')).startsWith('~')); await p.click('#item .dock .btn'); await p.waitForTimeout(900); assert.ok((await text(p, '#kit')).includes('could not finish')); assert.equal(await text(p, '#kit .dock .btn'), 'Try again'); await p.evaluate(() => { __OPT.fail = null; }); await p.click('#kit .dock .btn'); await p.waitForSelector('.box .copy'); return t; },
  async offline() { const t = await start({ foot, scale: 1 }), { p, ctx } = t; await p.waitForTimeout(500); await ctx.setOffline(true); await p.click('#go'); await p.waitForTimeout(2500); assert.match(await text(p, '#hint'), /No connection/); assert.equal(await p.evaluate(() => __calls.length), 0); await ctx.setOffline(false); await p.waitForTimeout(3500); assert.ok(await p.evaluate(() => __calls.length) >= 1); return t; },
  async long() { // longest names, smallest phone, nothing cut off sideways
    const t = await start({ foot, scale: 1, size: { width: 320, height: 568 }, opt: { long: true, lookMs: 200, priceMs: 200 } }), { p } = t; await p.click('#go'); await p.waitForTimeout(4000); await p.screenshot({ path: foot + '/long-scan.png' }); await p.click('#finish'); await p.waitForTimeout(1500); await p.screenshot({ path: foot + '/long-sheet.png' }); await p.click('.first .shot'); await p.waitForTimeout(600); await p.screenshot({ path: foot + '/long-item.png' });
    const over = await p.evaluate(() => ['sheet', 'item'].map((i) => { const e = document.getElementById(i); return e.scrollWidth - e.clientWidth; })); assert.deepEqual(over, [0, 0]); return t;
  },
  async calm() { const t = await start({ foot, scale: 1, reduced: true, opt: { lookMs: 200, priceMs: 200 } }), { p } = t; await p.click('#go'); await p.waitForTimeout(3500); const tilt = await p.$$eval('.arm', (a) => a.map((e) => e.style.transform)); assert.ok(tilt.length && tilt.every((s) => s.startsWith('rotate(0')), tilt.join()); await p.click('#finish'); await p.waitForTimeout(80); const moving = await p.$$eval('#sheet .tag', (a) => a.filter((e) => e.style.transform).length); assert.equal(moving, 0); return t; },
  async tag() { // tap a tag in the middle of a scan, look, come back, keep scanning
    const t = await start({ foot, scale: 1, opt: { lookMs: 300, priceMs: 300 } }), { p } = t; await p.click('#go'); const el = await p.waitForSelector('.hang.full .tag', { timeout: 15000 }), n = await el.innerText(), r = await el.boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); // a tag moves with the hand, so tap where it is now await p.waitForTimeout(500); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'item'); assert.ok(n.includes(tidy(await text(p, '#item .tag-price')).replace('~', '')), n + ' is not ' + await text(p, '#item .tag-price'));
    await p.click('#item .back'); await p.waitForTimeout(1500); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'scan'); const a = await p.evaluate(() => document.querySelector('#cam').currentTime); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => document.querySelector('#cam').currentTime) > a, 'the camera runs again'); assert.ok((await p.$$('.hang')).length > 0); return t;
  },
  async clumsy() { // double taps, and leaving halfway
    const t = await seeded({ opt: { kitMs: 900 } }), { p } = t; await p.waitForTimeout(500); await p.dblclick('.first .btn'); await p.waitForTimeout(150); await p.click('#kit .round'); await p.waitForTimeout(250); assert.equal(await text(p, '.first .btn'), 'Writing the listing'); await p.waitForTimeout(1300);
    assert.equal(await p.evaluate(() => __calls.filter((c) => c.kind === 'kit').length), 1, 'asked once'); assert.equal(await text(p, '.first .btn'), 'Open the listing', 'finished while away'); 
    await p.click('.first .shot'); await p.waitForTimeout(90); await p.goBack(); await p.waitForTimeout(700); assert.equal(await p.$$eval('.ghost, .ghost-tag', (g) => g.length), 0); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.first .shot')).opacity), '1');
    await p.dblclick('#sheet ol.list li:nth-child(2) .row'); await p.waitForTimeout(700); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'item'); await p.goBack(); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'sheet'); return t;
  },
  async twice() { // press Finish twice, scan again, nothing counted twice
    const t = await start({ foot, scale: 1, opt: { lookMs: 300, priceMs: 300 } }), { p } = t; await p.click('#go'); await p.waitForTimeout(3000); await p.dblclick('#finish'); await p.waitForTimeout(1200); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'sheet'); const n = await p.$$eval('#sheet .list li', (l) => l.length); assert.ok(n >= 3);
    await p.click('text=Scan more'); await p.waitForTimeout(3500); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'scan'); await p.click('#finish'); await p.waitForTimeout(1200); const names = await p.$$eval('#sheet .list h2, #sheet .list h3', (l) => l.map((e) => e.textContent)); assert.equal(new Set(names).size, names.length, 'counted twice: ' + names); return t;
  },
  async guess() { // a price nobody could look up never looks like a fact
    const t = await seeded(), { p } = t; await p.waitForTimeout(500); assert.match(await text(p, '#sheet ol.list li:last-child .row'), /about \$5 on eBay/); assert.match(await text(p, '#sheet ol.list li:last-child .tag'), /~\$8/); assert.match(tidy(await text(p, '#sheet')), /1 price is a guess/);
    await p.click('#sheet ol.list li:last-child .row'); await p.waitForTimeout(500); assert.match(await text(p, '.facts'), /estimate, no exact match found/); return t;
  },
  async declined() { // you press Decline on the permission card
    const t = await start({ foot, scale: 1, opt: { fail: { look: 'not_granted' } } }), { p } = t; await p.click('#go'); await p.waitForTimeout(3000); assert.equal(await p.evaluate(() => document.body.dataset.screen), 'start'); assert.match(await text(p, '#start-note'), /Refresh this page/); assert.ok(await p.isDisabled('#go')); assert.equal(await p.evaluate(() => __calls.length), 1, 'never asks in a loop'); return t;
  },
  async full() { const t = await start({ foot, scale: 1, opt: { full: true, lookMs: 300, priceMs: 300 } }), { p } = t; await p.click('#go'); await p.waitForFunction(() => /Could not save/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }); await p.waitForFunction(() => document.querySelectorAll('.hang.full').length >= 3, null, { timeout: 15000 }); await p.click('#finish'); await p.waitForTimeout(900); assert.ok((await p.$$('#sheet .list li')).length >= 3); return t; },
  async badphoto() { // a photo that cannot be opened says so, and is not blamed on the room
    const t = await start({ foot, scale: 1 }), { p } = t; await p.waitForTimeout(300); await p.setInputFiles('#files', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
    await p.waitForFunction(() => /could not be opened. Try another/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 }); return t;
  },
  async touch() { // every control is at least 44 px where the finger lands
    const t = await seeded(), { p } = t; const small = []; const audit = async (where) => small.push(...await p.evaluate((w) => [...document.querySelectorAll('button, a, label, input')].filter((e) => e.offsetParent !== null && getComputedStyle(e).visibility === 'visible' && !e.closest('.ticks label input') && e.id !== 'files').map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width && (r.height < 44 || r.width < 44) && !e.closest('.steps')).map(([e, r]) => `${w}: ${(e.getAttribute('aria-label') || e.textContent).slice(0, 24)} ${Math.round(r.width)}x${Math.round(r.height)}`), where));
    await p.waitForTimeout(500); await audit('sheet'); await p.click('.first .shot'); await p.waitForTimeout(600); await audit('item'); await p.click('#item .dock .btn'); await p.waitForSelector('.box .copy'); await audit('kit'); assert.deepEqual(small, []); return t;
  },
};
(async () => {
  let bad = 0; const names = only.length ? only : Object.keys(cases);
  await Promise.all(names.map(async (n) => { const t0 = Date.now(); try { const t = await cases[n](); const e = t.errors.filter((x) => !/ERR_INTERNET_DISCONNECTED/.test(x)); await t.close(); if (e.length) throw Error('page errors: ' + e.join('\n')); console.log(`PASS ${n} (${((Date.now() - t0) / 1000).toFixed(0)}s)`); } catch (e) { bad++; console.log(`FAIL ${n}: ${e.message.slice(0, 700)}`); } }));
  process.exit(bad ? 1 : 0);
})();
