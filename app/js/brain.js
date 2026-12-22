// Everything that is asked of Claude: what is in the picture, what it is worth, and the listing text.
import { CATS } from './market.js';

let sample = null, limits = {}, opening = null;
export const status = { state: 'opening', pausedUntil: 0, reason: '' }; // opening | ready | missing | blocked
const PAUSE = [15000, 30000, 60000, 120000];
let strikes = 0;

/** Connect to Claude. Safe to call many times. */
export function connect() {
  return (opening ||= (async () => {
    try { sample = await window.claude?.use('sample'); } catch { sample = null; }
    if (!sample) { status.state = 'missing'; return false; }
    try { limits = (await sample.limits()) || {}; } catch { limits = {}; }
    if (limits.images === false) { status.state = 'missing'; return false; }
    status.state = 'ready'; return true;
  })());
}

/** After the person connects, changes or removes their key in the phone app. */
export function again() { opening = null; strikes = 0; Object.assign(status, { state: 'opening', pausedUntil: 0, reason: '' }); return connect(); }

const inApp = !!window.claude?.app;
/** Why Claude cannot be asked at all, and what to do about it. */
export const why = () => (status.state === 'missing'
  ? (inApp ? 'Claude is not connected yet, so nothing can be identified.' : 'Claude is not connected here, so nothing can be identified. Open this page from claude.ai, signed in, in your phone’s browser.')
  : inApp ? status.reason : 'Claude was not allowed here, so nothing can be identified. Refresh this page in your browser, then press Allow when it asks.'); // on the web only a refresh brings the question back

export const paused = () => Math.max(0, status.pausedUntil - Date.now());
export const canSearch = () => limits.webSearch !== false;

export class Trouble extends Error { constructor(code, message) { super(message || code); this.code = code; } }

async function ask(text, opts) {
  if (!(await connect())) throw new Trouble('missing');
  if (paused()) throw new Trouble('rate_limited');
  try {
    const r = await sample(text, opts);
    strikes = 0;
    if (status.state === 'blocked') status.state = 'ready';
    return r;
  } catch (e) {
    const code = e?.code || (e?.name === 'AbortError' ? 'cancelled' : 'upstream_error');
    if (code === 'rate_limited') status.pausedUntil = Date.now() + PAUSE[Math.min(strikes++, PAUSE.length - 1)];
    if (code === 'not_granted' || code === 'sampling_disabled') { status.state = 'blocked'; status.reason = e?.message || ''; }
    const t = new Trouble(code, e?.message); t.partial = e?.text;
    throw t;
  }
}

/** Reads one JSON object per line while the answer is still arriving. */
export function lines(onItem) {
  let done = 0;
  return (text, final = false) => {
    const end = final ? text.length : text.lastIndexOf('\n') + 1;
    if (end <= done) return;
    for (const raw of text.slice(done, end).split('\n')) {
      const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
      if (a < 0 || b < a) continue;
      try { onItem(JSON.parse(raw.slice(a, b + 1))); } catch { /* a broken line is skipped, the rest still counts */ }
    }
    done = end;
  };
}

const num = (v, lo = 0, hi = 1e6) => { const n = typeof v === 'string' ? parseFloat(v.replace(/[$,]/g, '')) : +v; return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const oneOf = (v, set, or) => (Object.hasOwn(set, v) ? v : or);
const COND = { new: 1, like: 1, good: 1, fair: 1, parts: 1 };

// ------------------------------------------------------------------ 1. what is this?

export function lookPrompt(w, h, known) {
  return `This is one frame from a phone camera. Someone is walking through their own home to find things they could resell. The picture is ${w} pixels wide and ${h} pixels tall.

List every separate thing that could sell second-hand for $5 or more. Include things partly hidden or in the background if you can tell what they are. Read any brand, logo or model number you can see and use it: "Keychron K8 keyboard" is useful, "keyboard" is not. If you cannot tell the model, name what you can see and price it as a plain one. A set that sells together is one thing.
Leave out people, pets, food, rubbish, medicine, opened toiletries, and anything fixed to the building.

Write one JSON object per line, best value first, and nothing else:
{"n":"name with brand and model, 50 characters at most","s":"2 or 3 word short name, 16 characters at most","q":"words to search on eBay","b":[left,top,right,bottom],"c":"category","cond":"new|like|good|fair|parts","lo":10,"hi":20,"sure":70,"is":null}
b is in pixels of this picture and fits the thing tightly. lo and hi are what used ones really sell for in US dollars, not the asking price. sure is 0 to 100: how sure you are of exactly what it is.
c is one of: ${Object.keys(CATS).join(' ')}
${known.length ? `\nAlready found in this home. If something here is one of these same objects, still list it, with "is" set to its number:\n${known.map((k, i) => `${i + 1}. ${k}`).join('\n')}\n` : ''}
If nothing qualifies, write NONE.`;
}

/** onItem gets each thing the moment its line arrives. */
export async function look(blob, w, h, known, onItem, signal) {
  const read = lines((o) => {
    const b = Array.isArray(o.b) ? o.b.map((v) => num(v, -50, 9999)) : [], lo = num(o.lo, 0, 1e5), hi = num(o.hi, 0, 1e5), name = str(o.n, 80);
    if (b.length !== 4 || b.includes(null) || b[2] - b[0] < 8 || b[3] - b[1] < 8 || lo === null || hi === null || !name) return;
    const x = Math.max(0, b[0]), y = Math.max(0, b[1]);
    onItem({
      name, short: str(o.s, 18) || name.slice(0, 18), q: str(o.q, 100) || name, box: { x, y, w: Math.min(w, b[2]) - x, h: Math.min(h, b[3]) - y },
      cat: oneOf(o.c, CATS, 'other'), cond: oneOf(o.cond, COND, 'good'), low: Math.min(lo, hi), high: Math.max(lo, hi), typ: (lo + hi) / 2, sure: num(o.sure, 0, 100) ?? 50,
      same: Number.isInteger(o.is) && o.is > 0 && o.is <= known.length ? o.is - 1 : null,
    });
  });
  const r = await ask(lookPrompt(w, h, known), { images: [blob], modelTier: 'quick', cache: false, signal, onText: ({ text }) => read(text) });
  read(r.text || '', true);
}

// ------------------------------------------------------------------ 2. what is it worth today?

export function pricePrompt(items) {
  return `Find what ${items.length > 1 ? 'these used items sell' : 'this used item sells'} for in the United States right now. Search the web. Prefer prices that things actually sold for (eBay sold listings, price guides, PriceCharting, Swappa and similar), then current asking prices. ${items.length > 1 ? 'The pictures are in the same order as the list.' : 'The picture shows it.'} If the picture shows the name is wrong or could be more exact, correct it.

${items.map((it, i) => `${i + 1}. ${it.name}. Condition: ${it.cond}. First guess: $${Math.round(it.low)} to $${Math.round(it.high)}.`).join('\n')}

Write one JSON object per line, one line per item, in order, and nothing else:
{"i":1,"n":"exact name","q":"words to search on eBay","new":99,"lo":40,"typ":50,"hi":60,"by":{"new":80,"like":60,"good":50,"fair":35,"parts":15},"local":40,"basis":"sold|asking|estimate","demand":"hot|steady|slow","days":7,"why":"one short plain sentence on demand right now, 90 characters at most","ship":9,"big":false,"urls":["https://…"]}
All money is US dollars. new is what a new one costs in a shop today, null if it is no longer sold. lo, typ, hi are for the condition given. by is the usual price in each condition. local is what a cash buyer nearby would pay. basis says what the numbers rest on: estimate if you found no real prices for this item. days is how long one usually takes to sell at typ. ship is the postage in dollars. big is true if it is too large to post. urls are pages you found the prices on.`;
}

export async function price(items, crops, signal) {
  const out = [], names = new Map();
  const read = lines((o) => {
    const it = items[(num(o.i, 1, items.length) ?? out.length + 1) - 1], typ = num(o.typ, 0.5, 1e5);
    if (!it || typ === null || names.has(it)) return;
    names.set(it, 1);
    const by = {}; for (const k in COND) { const v = num(o.by?.[k], 0, 1e5); if (v) by[k] = v; }
    const lo = num(o.lo, 0, 1e5) ?? typ * 0.8, hi = num(o.hi, 0, 1e5) ?? typ * 1.2;
    out.push({ it, urls: Array.isArray(o.urls) ? o.urls.filter((u) => /^https:\/\//.test(u)) : [], patch: {
      name: str(o.n, 80) || it.name, q: str(o.q, 100) || it.q, fresh: num(o.new, 1, 1e5), low: Math.min(lo, typ), typ, high: Math.max(hi, typ), by, pricedCond: it.cond, local: num(o.local, 1, 1e5),
      basis: oneOf(o.basis, { sold: 1, asking: 1, estimate: 1 }, 'estimate'), demand: oneOf(o.demand, { hot: 1, steady: 1, slow: 1 }, 'steady'), days: num(o.days, 0.5, 400), why: str(o.why, 140), ship: num(o.ship, 0, 500), bulky: typeof o.big === 'boolean' ? o.big : null,
    } });
  });
  const opts = { modelTier: 'default', signal, webSearch: canSearch() };
  let r;
  try { r = await ask(pricePrompt(items), { ...opts, images: crops.filter(Boolean) }); }
  catch (e) { if (e.code !== 'invalid_request' && e.code !== 'image_rejected') throw e; r = await ask(pricePrompt(items), opts); } // some accounts cannot mix pictures and search
  read(r.text || '', true);
  const found = (r.sources || []).filter((s) => /^https:\/\//.test(s?.url)).map((s) => ({ url: s.url, title: str(s.title, 90) || new URL(s.url).hostname }));
  const bare = (u) => u.replace(/[?#].*$/, '').replace(/\/$/, '');
  for (const o of out) {
    // only pages the search really returned are shown; with one item they are all about it
    const mine = found.filter((s) => o.urls.some((u) => bare(u) === bare(s.url)));
    o.patch.sources = (mine.length ? mine : items.length === 1 ? found : []).slice(0, 5);
    if (!o.patch.sources.length) o.patch.basis = 'estimate';
  }
  return out;
}

// ------------------------------------------------------------------ 3. the listing, ready to paste

export function kitPrompt(it, low, high, condName) {
  return `Write the text for selling this used item online in the United States. The picture is from a quick walk past it, so describe only what you can see or what is true of every one of this exact model. Never claim it was tested, works perfectly, or includes something you cannot see.

Item: ${it.name}
Condition the seller picked: ${condName}
Price range: $${low} to $${high}

Answer with one JSON object and nothing else:
{"title":"eBay title, at most 80 characters, the words buyers search for, brand and model first, no symbols or hype",
"desc":"eBay description, 60 to 120 words, plain and friendly, short paragraphs split by \\n\\n: what it is, its condition, what the buyer gets, how it is posted",
"condNote":"one sentence about its condition, at most 150 characters",
"specs":[["Brand","…"],["Model","…"]],
"local":"Facebook Marketplace description, 30 to 60 words, pickup in person",
"short":"Mercari title, at most 60 characters",
"tags":["three","search","words"],
"lbs":2,"oz":4,"box":[12,9,6],
"photos":["four to six photos this buyer will want, 8 words each at most"],
"check":["up to four things the seller must check before posting because the picture cannot show them, 12 words each at most"]}
specs: 5 to 9 item specifics eBay asks for in this category, only ones you are sure of. lbs and oz are the packed weight, box is length, width, height in inches.`;
}

export async function kit(it, crop, low, high, condName, signal) {
  const r = await ask(kitPrompt(it, low, high, condName), { modelTier: 'default', signal, ...(crop ? { images: [crop] } : {}) });
  const t = r.text || '', a = t.indexOf('{'), b = t.lastIndexOf('}');
  let o; try { o = JSON.parse(t.slice(a, b + 1)); } catch { throw new Trouble('invalid_json'); }
  const para = (v, n) => (typeof v === 'string' ? v.replace(/\\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n) : '');
  const list = (v, n, m) => (Array.isArray(v) ? v.map((x) => str(x, m)).filter(Boolean).slice(0, n) : []);
  const title = trim(str(o.title, 200) || it.name, 80), desc = para(o.desc, 4000);
  if (!desc) throw new Trouble('invalid_json');
  return {
    title, desc, condNote: str(o.condNote, 300), specs: (Array.isArray(o.specs) ? o.specs : []).filter((p) => Array.isArray(p) && p[0] && p[1]).map((p) => [str(p[0], 40), str(p[1], 65)]).slice(0, 10),
    local: para(o.local, 2000) || desc, short: trim(str(o.short, 120) || title, 60), tags: list(o.tags, 3, 24),
    lbs: Math.floor(num(o.lbs, 0, 300) ?? 1), oz: Math.round(num(o.oz, 0, 15.9) ?? 0), box: Array.isArray(o.box) && o.box.length === 3 && o.box.every((n) => num(n, 0.5, 200)) ? o.box.map((n) => Math.ceil(n)) : null,
    photos: list(o.photos, 6, 80), check: list(o.check, 4, 120),
  };
}
/** Shorten at a word, never in the middle of one. */
export const trim = (s, n) => (s.length <= n ? s : s.slice(0, n + 1).replace(/\s+\S*$/, '').slice(0, n));
