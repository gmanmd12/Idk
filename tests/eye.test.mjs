// node tests/eye.test.mjs <folder made by make_walk.py>
import { readFileSync } from 'node:fs';
import { Eye } from '../app/js/vision.js';
const dir = process.argv[2], meta = JSON.parse(readFileSync(dir + '/walk.json')), raw = readFileSync(dir + '/walk.rgba'), { w, h } = meta;
// true boxes on the wall, marked by hand on the photos
const THINGS = { monitor: [325, 352, 258, 390], minipc: [560, 545, 120, 112], keyboard: [420, 640, 198, 148], mouse: [668, 676, 70, 36], chair: [806, 638, 230, 320], pillow: [1280 + 905, 330, 130, 130] };
const small = (P, [x, y, bw, bh]) => { const s = Math.hypot(P[0][0], P[1][0]), cx = x + bw / 2, cy = y + bh / 2; const X = P[0][0] * cx + P[0][1] * cy + P[0][2], Y = P[1][0] * cx + P[1][1] * cy + P[1][2]; return { x: X - bw * s / 2, y: Y - bh * s / 2, w: bw * s, h: bh * s }; };
const inside = (b) => b.x > 0 && b.y > 0 && b.x + b.w < w && b.y + b.h < h;
const eye = new Eye(), waiting = [], errs = [], late = [], asks = [], ms = []; let shown = 0, should = 0, worst = 0, known = new Set();
for (let i = 0; i < meta.n; i++) {
  const now = i * 1000 / meta.fps, px = raw.subarray(i * w * h * 4, (i + 1) * w * h * 4), t0 = performance.now();
  const s = eye.frame(px, w, h, now);
  if (s.ready) { const id = eye.remember(s.pyr); asks.push((now / 1000).toFixed(1)); waiting.push({ at: now + 1800, id, boxes: Object.entries(THINGS).map(([k, b]) => [k, small(meta.poses[i], b)]).filter(([, b]) => inside(b)) }); }
  while (waiting[0]?.at <= now) { const a = waiting.shift(); eye.answer(a.id, a.boxes); a.boxes.forEach(([k]) => known.add(k)); }
  ms.push(performance.now() - t0);
  for (const k of known) {
    const T = small(meta.poses[i], THINGS[k]); if (!inside(T) || s.moving) continue;
    should++; const L = eye.live.get(k); if (!L) { late.push([k, (now / 1000).toFixed(2)]); continue; }
    shown++; const e = Math.hypot(L.x + L.w / 2 - T.x - T.w / 2, L.y + L.h / 2 - T.y - T.h / 2) / w * 390; errs.push(e); worst = Math.max(worst, e);
  }
}
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
console.log({ asked_at_seconds: asks, tag_error_on_390px_screen: { median: +q(errs, .5).toFixed(1), p95: +q(errs, .95).toFixed(1), worst: +worst.toFixed(1) }, shown_when_it_should_be: (100 * shown / should).toFixed(1) + '%', frame_ms: { median: +q(ms, .5).toFixed(1), p95: +q(ms, .95).toFixed(1), worst: +Math.max(...ms).toFixed(1) }, missing: Object.entries(late.reduce((o, [k, t]) => ((o[k] ||= []).push(t), o), {})).map(([k, v]) => `${k} ${v[0]}-${v.at(-1)}s (${v.length})`) });
const bad = []; if (q(errs, .95) > 14) bad.push('tags drift'); if (shown / should < .85) bad.push('tags missing'); if (asks.length > 6) bad.push('asks too often'); if (asks.length < 3) bad.push('misses new views');
console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'PASS'); process.exit(bad.length ? 1 : 0);
