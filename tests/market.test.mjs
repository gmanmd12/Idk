// node tests/market.test.mjs
import assert from 'node:assert/strict';
import * as M from '../app/js/market.js';
const item = (o) => ({ id: 'a', name: 'Thing', cat: 'keyboard_mouse', cond: 'good', low: 80, typ: 100, high: 120, ship: 10, demand: 'steady', ...o });
const at = (it, id) => M.places(it).find((p) => p.id === id);
// (100+10)*1.08*13.6% + .40 = 16.56
assert.equal(at(item(), 'ebay').fee, 16.56);
assert.equal(at(item(), 'ebay').keep, 83);
assert.equal(at(item(), 'mercari').fee, 11);
assert.equal(at(item({ local: 85 }), 'facebook').keep, 85);
assert.equal(at(item(), 'poshmark'), undefined);
assert.equal(at(item({ cat: 'mens_jeans' }), 'poshmark').fee, 20);
assert.equal(at(item({ cat: 'mens_jeans', typ: 12, low: 10, high: 14 }), 'poshmark').fee, 2.95);
assert.equal(at(item({ cat: 'mens_sneakers', typ: 200, low: 180, high: 220 }), 'ebay').fee, 16);
assert.equal(at(item({ cat: 'book', typ: 5, low: 4, high: 6, ship: 4 }), 'ebay').fee, M.cash(0.153 * 9 * 1.08 + 0.3).slice(1) * 1);
assert.equal(M.best(item()).id, 'ebay');
assert.equal(M.best(item({ cat: 'sofa' })).id, 'facebook');
// condition: real per-condition prices win over the rough ratios
assert.equal(M.value(item({ pricedCond: 'good', cond: 'fair', by: { good: 100, fair: 60 } })).typ, 60);
assert.equal(M.value(item({ pricedCond: 'good', cond: 'fair' })).typ, 70);
// order: a fast $80 beats a slow $100
const r = M.rank([item({ id: 'slow', typ: 120, demand: 'slow' }), item({ id: 'hot', typ: 95, demand: 'hot' }), item({ id: 'tiny', low: 3, typ: 4, high: 5 }), item({ id: 'done', listed: 1 })]);
assert.deepEqual(r.sell.map((x) => x.id), ['hot', 'slow']); assert.deepEqual(r.low.map((x) => x.id), ['tiny']); assert.deepEqual(r.listed.map((x) => x.id), ['done']);
assert.equal(M.rank([item({ id: 'slow', typ: 120, demand: 'slow' }), item({ id: 'hot', typ: 95, demand: 'hot' })], 'money').sell[0].id, 'slow');
// the file: quotes, commas and line breaks survive; eleven columns in every row
const csv = M.draftsFile([item({ kit: { title: 'Desk 24" x 48", oak <b>', desc: 'Line one,\n"two" <script>' } })]);
const lines = csv.trim().split('\r\n'); assert.equal(lines.length, 6);
const cells = (l) => { let n = 1, inq = false; for (const c of l) { if (c === '"') inq = !inq; else if (c === ',' && !inq) n++; } return n; };
for (const l of lines) assert.equal(cells(l), 11, l);
assert.ok(lines[5].includes('"Line one,<br>""two"" &lt;script>"')); assert.ok(lines[5].startsWith('Draft,a,3676,"Desk 24"" x 48"", oak <b>"'));
assert.equal(M.wait(1), 'about a day'); assert.equal(M.wait(21), 'about 3 weeks'); assert.equal(M.money(1240.4), '$1,240');
assert.ok(M.soldLink(item({ q: 'Keychron K8 & case' })).includes('Keychron%20K8%20%26%20case&LH_Sold=1'));
for (const [k, c] of Object.entries(M.CATS)) assert.ok(Number.isInteger(c[0]) && c[1], k);
console.log('PASS market');
