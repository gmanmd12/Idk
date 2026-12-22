// A stand-in for Claude and for saving, used only by the tests. The answers are written by hand for one test photo.
(() => {
  const F = window.__FOOTAGE, opt = window.__OPT || {}, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const THINGS = [
    { b: [325, 352, 258, 390], n: 'Samsung Odyssey G5 32" curved gaming monitor', s: 'Curved monitor', c: 'monitor', cond: 'good', lo: 90, hi: 150, p: { new: 249, lo: 105, typ: 130, hi: 155, local: 120, demand: 'steady', days: 12, why: 'Curved 32 inch screens sell all year, most often as local pickup.', ship: 32, basis: 'sold', big: false } },
    { b: [560, 545, 120, 112], n: 'Minisforum GR9 mini PC', s: 'GR9 mini PC', c: 'desktop', cond: 'good', lo: 160, hi: 260, p: { new: 429, lo: 215, typ: 248, hi: 290, local: 220, demand: 'hot', days: 4, why: 'Small PCs with this chip are sold out new, so used ones go fast.', ship: 12, basis: 'sold', big: false } },
    { b: [420, 640, 198, 148], n: 'Retro colorway mechanical keyboard, 98 key', s: 'Keyboard', c: 'keyboard_mouse', cond: 'good', lo: 25, hi: 45, p: { new: 69, lo: 32, typ: 42, hi: 55, local: 35, demand: 'steady', days: 9, why: 'Beige and blue keycaps are popular with collectors.', ship: 11, basis: 'sold', big: false } },
    { b: [668, 676, 70, 36], n: 'White wireless mouse', s: 'Mouse', c: 'keyboard_mouse', cond: 'good', lo: 8, hi: 15, p: { new: 19, lo: 7, typ: 10, hi: 14, local: 8, demand: 'slow', days: 40, why: 'Plain mice are common, so buyers pick the cheapest.', ship: 5, basis: 'asking', big: false } },
    { b: [806, 638, 230, 320], n: 'Ergonomic mesh office chair with headrest', s: 'Office chair', c: 'chair', cond: 'good', lo: 40, hi: 80, p: { new: 159, lo: 45, typ: 60, hi: 85, local: 60, demand: 'steady', days: 8, why: 'Desk chairs sell quickly nearby but cost too much to post.', ship: 60, basis: 'asking', big: true } },
    { b: [0, 655, 200, 305], n: 'HP LaserJet P1050 printer', s: 'Laser printer', c: 'printer', cond: 'fair', lo: 25, hi: 50, p: { new: null, lo: 28, typ: 38, hi: 50, local: 30, demand: 'slow', days: 35, why: 'Works with cheap toner, but it is heavy to post.', ship: 24, basis: 'asking', big: false } },
    { b: [200, 520, 125, 250], n: 'White LED desk lamp', s: 'Desk lamp', c: 'lamp', cond: 'good', lo: 5, hi: 12, p: { new: 18, lo: 5, typ: 8, hi: 12, local: 6, demand: 'slow', days: 50, why: 'New ones are cheap.', ship: 9, basis: 'estimate', big: false } },
  ];
  const by = (t) => ({ new: Math.round(t * 1.4), like: Math.round(t * 1.15), good: t, fair: Math.round(t * 0.7), parts: Math.round(t * 0.3) });
  async function where(blob) {
    const b = await createImageBitmap(blob), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0);
    const k = b.height / F.h; let i = 0; for (let n = 0; n < 12; n++) if (g.getImageData(Math.round(12 * k), Math.round((n * 32 + 16) * k), 1, 1).data[1] > 128) i |= 1 << n;
    return { P: F.poses[Math.min(i, F.poses.length - 1)], k, w: b.width, h: b.height, i };
  }
  const calls = (window.__calls = []);
  async function sample(text, o = {}) {
    const kind = text.includes('"b":[left') ? 'look' : text.includes('Search the web') ? 'price' : 'kit', call = { kind, at: performance.now(), images: (o.images || []).map((b) => b.size), tier: o.modelTier, web: !!o.webSearch, text }; calls.push(call);
    if (opt.fail?.[kind]) { await wait(300); throw { code: opt.fail[kind], message: 'test' }; }
    const cut = () => { if (o.signal?.aborted) throw { code: 'cancelled' }; };
    if (kind === 'look') {
      const at = await where(o.images[0]); call.frame = at.i; await wait(opt.lookMs ?? 1300); cut();
      const known = [...text.matchAll(/^(\d+)\. (.+)$/gm)].map((m) => m[2]); let out = '```json\n';
      for (const t of THINGS) {
        const [x, y, w, h] = t.b, s = Math.hypot(at.P[0][0], at.P[1][0]), cx = x + w / 2, cy = y + h / 2, X = at.P[0][0] * cx + at.P[0][1] * cy + at.P[0][2], Y = at.P[1][0] * cx + at.P[1][1] * cy + at.P[1][2];
        const B = [X - w * s / 2, Y - h * s / 2, X + w * s / 2, Y + h * s / 2].map((v) => Math.round(v * at.k));
        const seen = Math.max(0, Math.min(B[2], at.w) - Math.max(B[0], 0)) * Math.max(0, Math.min(B[3], at.h) - Math.max(B[1], 0)) / ((B[2] - B[0]) * (B[3] - B[1])); if (seen < 0.6) continue;
        const is = known.findIndex((k) => k === (opt.long ? t.n + ' ' + LONG : t.n)) + 1;
        out += JSON.stringify({ n: opt.long ? t.n + ' ' + LONG : t.n, s: t.s, q: t.n, b: B, c: t.c, cond: t.cond, lo: t.lo, hi: t.hi, sure: 74, is: is || null }) + '\n';
        o.onText?.({ text: out, delta: '' }); await wait(180); cut();
      }
      return { text: out + '```', truncated: false };
    }
    if (kind === 'price') {
      await wait(opt.priceMs ?? 1400); cut(); const names = [...text.matchAll(/^(\d+)\. (.+?)\. Condition/gm)]; let out = 'Here is what I found.\n'; const sources = [];
      for (const [, i, n] of names) { const t = THINGS.find((t) => n.startsWith(t.n)) || { n, p: { new: 50, lo: 20, typ: 26, hi: 34, local: 20, demand: 'steady', days: 12, why: '', ship: 8, basis: 'asking', big: false } };
        const u = 'https://www.ebay.com/p/' + n.length; sources.push({ url: u, title: `${n.slice(0, 44)} for sale | eBay` }, { url: 'https://swappa.com/prices/' + n.length, title: 'Used price history | Swappa' });
        out += JSON.stringify({ i: +i, n, q: t.n, ...t.p, by: by(t.p.typ), urls: [u] }) + '\n'; }
      return { text: out, truncated: false, sources };
    }
    await wait(opt.kitMs ?? 1500); cut();
    const n = text.match(/^Item: (.+)$/m)[1].slice(0, 60);
    return { text: '```json\n' + JSON.stringify({ title: `${n} Tested Desktop Computer`.slice(0, 80), desc: `This is a ${n}. It has been used at a desk in a clean home and shows light wear on the top panel.\n\nYou get the unit shown in the photos. Any cable or adapter I have for it is included, please check the photos.\n\nI pack it in a sturdy box with padding and post it within two working days. Ask me anything before you buy.`, condNote: 'Used, with light marks on the case. See photos.', specs: [['Brand', 'Minisforum'], ['Model', 'GR9'], ['Form Factor', 'Mini PC'], ['Color', 'Black'], ['Connectivity', 'Wi-Fi, HDMI, USB-C']], local: `${n} in good used shape. Pick up near me, cash or app payment. First come, first served, happy to show it running.`, short: n, tags: ['mini pc', 'desktop', 'home office'], lbs: 3, oz: 8, box: [12, 9, 6], photos: ['Front with the logo in focus', 'All the ports on the back', 'The model label underneath', 'It switched on, showing the desktop', 'Any scratches, close up'], check: ['It starts up, and which processor it has', 'How much memory and storage is inside', 'Whether you still have the power adapter', 'Your own files are wiped'] }) + '\n```', truncated: false };
  }
  const LONG = 'with original box and every accessory';
  window.__sample = sample; // the phone tests answer Claude's own web address with it
  sample.limits = async () => ({ images: opt.noImages ? false : true, webSearch: true });
  const rows = new Map(JSON.parse(sessionStorage.__rows || '[]')), keep = () => (sessionStorage.__rows = JSON.stringify([...rows]));
  const doc = (p) => ({ set: async (v) => { if (opt.full) throw { code: 'quota_exceeded' }; rows.set(p, v); keep(); }, delete: async () => { rows.delete(p); keep(); }, get: async () => ({ exists: rows.has(p), data: () => rows.get(p) }) });
  const db = { doc, collection: (c) => ({ doc: (i) => doc(c + '/' + i), get: async () => ({ docs: [...rows].filter(([p]) => p.startsWith(c + '/')).map(([p, v]) => ({ id: p.split('/').pop(), exists: true, data: () => Object.freeze(v) })) }) }) };
  const assets = { upload: async (b) => { const r = await fetch('/_test/blob', { method: 'POST', body: b, headers: { 'content-type': b.type } }); return { id: await r.text(), url: '' }; }, delete: async () => {} };
  const downloads = { save: async ({ filename, data }) => { (window.__saved ||= []).push({ filename, text: typeof data === 'string' ? data : await data.text?.() }); } };
  const have = { sample, db, assets, downloads, user: { id: async () => 'u1' } };
  window.claude = { use: async (n) => { await wait(120); return opt.none?.includes(n) || opt.none === 'all' ? null : have[n] || null; } };
})();
