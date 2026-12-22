// Shared by the browser tests: a small server, a phone-sized Chromium, and a fake camera.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const page = path.join(__dirname, '../app');
exports.start = async ({ foot, camera = true, opt = {}, size = { width: 390, height: 844 }, scale = 2, port = 0, touch = true, reduced = false, video, seed, hash = '', phone } = {}) => {
  const root = phone?.www || page;
  const blobs = seed ? JSON.parse(fs.readFileSync(seed)).blobs.map(([t, d]) => [t, Buffer.from(d, 'base64')]) : [];
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/_test/blob') { const c = []; q.on('data', (d) => c.push(d)); q.on('end', () => { blobs.push([q.headers['content-type'], Buffer.concat(c)]); r.end('b' + (blobs.length - 1)); }); return; }
    if (u.startsWith('/_blob/b')) { const b = blobs[+u.slice(8)]; if (!b) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', b[0]); return r.end(b[1]); }
    const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(port, r));
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', ...(camera ? ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${foot}/room.mjpeg`] : [])] });
  const ctx = await b.newContext({ viewport: size, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'], ...(video ? { recordVideo: { dir: video, size } } : {}) });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.stack)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text() + ' ' + (m.location().url || '')));
  await p.addInitScript(`window.__FOOTAGE=${fs.readFileSync(foot + '/room.json')};window.__OPT=${JSON.stringify(opt)};`); 
  if (seed) await p.addInitScript(`sessionStorage.__rows ||= ${JSON.stringify(JSON.stringify(JSON.parse(fs.readFileSync(seed)).rows))}`);
  const url = `http://localhost:${srv.address().port}/`; await p.addInitScript({ path: path.join(__dirname, 'stand_in.js') }); if (phone) await require('./phone_stand_in.cjs').set(p, phone); await p.goto(url + hash); await p.evaluate(() => document.fonts.ready);
  const save = async (to) => fs.writeFileSync(to, JSON.stringify({ rows: JSON.parse(await p.evaluate(() => sessionStorage.__rows)), blobs: blobs.map(([t, d]) => [t, d.toString('base64')]) }));
  return { p, ctx, b, url, errors, save, close: async () => { await ctx.close(); await b.close(); srv.close(); } };
};
