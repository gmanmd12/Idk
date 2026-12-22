// The eye. Runs on every camera frame, on the phone, in plain JavaScript.
//
//  - follows how the camera moves, so a price tag stays stuck to its thing
//  - decides when a view is new, steady and sharp enough to be worth identifying
//  - recognises a view it has already looked at, so panning back brings the tags
//    back instead of asking about the same shelf twice
//
// Everything works on a small grey copy of the frame (about 144 x 256). Positions are in
// pixels of that small frame. A pose is a similarity: x' = a*x - b*y + tx, y' = b*x + a*y + ty.

export const LONG_SIDE = 256;

export const identity = () => ({ a: 1, b: 0, tx: 0, ty: 0 });
export const apply = (T, x, y) => ({ x: T.a * x - T.b * y + T.tx, y: T.b * x + T.a * y + T.ty });
/** First P, then Q. */
export const then = (P, Q) => ({
  a: Q.a * P.a - Q.b * P.b,
  b: Q.b * P.a + Q.a * P.b,
  tx: Q.a * P.tx - Q.b * P.ty + Q.tx,
  ty: Q.b * P.tx + Q.a * P.ty + Q.ty,
});
export const invert = (T) => {
  const d = T.a * T.a + T.b * T.b || 1e-9;
  const a = T.a / d, b = -T.b / d;
  return { a, b, tx: -(a * T.tx - b * T.ty), ty: -(b * T.tx + a * T.ty) };
};
export const scaleOf = (T) => Math.hypot(T.a, T.b);
export const applyBox = (T, B) => {
  const c = apply(T, B.x + B.w / 2, B.y + B.h / 2), s = scaleOf(T);
  return { x: c.x - (B.w * s) / 2, y: c.y - (B.h * s) / 2, w: B.w * s, h: B.h * s };
};

// ---------------------------------------------------------------- pictures

const halve = ({ d, w, h }) => {
  const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0, j = 2 * y * w; x < W; x++, i++, j += 2) o[i] = (d[j] + d[j + 1] + d[j + w] + d[j + w + 1] + 2) >> 2;
  return { d: o, w: W, h: H };
};

/** Grey pyramid from camera pixels (RGBA). */
export function pyramid(rgba, w, h) {
  const d = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (rgba[j] * 77 + rgba[j + 1] * 151 + rgba[j + 2] * 28) >> 8;
  const l0 = { d, w, h }, l1 = halve(l0), l2 = halve(l1), l3 = halve(l2);
  return { w, h, levels: [l0, l1, l2, l3] };
}

/** How much fine detail a frame holds. Drops when the camera shakes or hunts for focus. */
export function sharpness({ levels: [{ d, w, h }] }) {
  let s = 0, n = 0;
  for (let y = 2; y < h - 2; y += 2)
    for (let x = 2, i = y * w + 2; x < w - 2; x += 2, i += 2) {
      const v = 4 * d[i] - d[i - 1] - d[i + 1] - d[i - w] - d[i + w];
      s += v * v; n++;
    }
  return s / n;
}

/** Well-spread corners: the best one in each cell of a grid. */
export function corners({ levels: [{ d, w, h }] }, size = 14) {
  const out = [], m = 7;
  for (let cy = m; cy < h - m; cy += size)
    for (let cx = m; cx < w - m; cx += size) {
      let best = 120, bx = 0, by = 0;
      for (let y = cy; y < Math.min(cy + size, h - m); y += 2)
        for (let x = cx; x < Math.min(cx + size, w - m); x += 2) {
          let xx = 0, yy = 0, xy = 0;
          for (let v = -2; v <= 2; v += 2)
            for (let u = -2; u <= 2; u += 2) {
              const i = (y + v) * w + x + u, gx = d[i + 1] - d[i - 1], gy = d[i + w] - d[i - w];
              xx += gx * gx; yy += gy * gy; xy += gx * gy;
            }
          const t = (xx + yy) / 2, e = t - Math.sqrt(Math.max(0, t * t - (xx * yy - xy * xy)));
          if (e > best) { best = e; bx = x; by = y; }
        }
      if (bx) out.push({ x: bx, y: by });
    }
  return out;
}

// ---------------------------------------------------------------- following points

const R = 4, SIDE = 2 * R + 1, N = SIDE * SIDE;
const tpl = new Float32Array(N), gxs = new Float32Array(N), gys = new Float32Array(N);

function sampleInto(out, { d, w, h }, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  if (x0 < R + 1 || y0 < R + 1 || x0 > w - R - 3 || y0 > h - R - 3) return false;
  const fx = x - x0, fy = y - y0, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
  for (let v = -R, k = 0; v <= R; v++)
    for (let u = -R, i = (y0 + v) * w + x0 - R; u <= R; u++, i++, k++) out[k] = a * d[i] + b * d[i + 1] + c * d[i + w] + e * d[i + w + 1];
  return true;
}
const cur = new Float32Array(N), l = new Float32Array(N), r = new Float32Array(N), up = new Float32Array(N), dn = new Float32Array(N);

/** Where did point p of frame A go in frame B? guess: where to start looking. */
function follow(A, B, p, guess, top) {
  let dx = (guess.x - p.x) / (1 << top), dy = (guess.y - p.y) / (1 << top), err = 1e9;
  for (let L = top; L >= 0; L--) {
    const s = 1 / (1 << L), a = A.levels[L], b = B.levels[L], px = p.x * s, py = p.y * s;
    const ok = sampleInto(tpl, a, px, py) && sampleInto(l, a, px - 1, py) && sampleInto(r, a, px + 1, py) && sampleInto(up, a, px, py - 1) && sampleInto(dn, a, px, py + 1);
    if (ok) {
      let xx = 0, yy = 0, xy = 0, mean = 0;
      for (let k = 0; k < N; k++) {
        const gx = (gxs[k] = (r[k] - l[k]) / 2), gy = (gys[k] = (dn[k] - up[k]) / 2);
        xx += gx * gx; yy += gy * gy; xy += gx * gy; mean += tpl[k];
      }
      const det = xx * yy - xy * xy;
      if (det > 1e3) {
        for (let it = 0; it < 7; it++) {
          if (!sampleInto(cur, b, px + dx, py + dy)) { if (L === 0) return null; break; }
          let m2 = 0;
          for (let k = 0; k < N; k++) m2 += cur[k];
          const bias = (m2 - mean) / N; // exposure changes as you walk past a window
          let ex = 0, ey = 0; err = 0;
          for (let k = 0; k < N; k++) { const e = cur[k] - bias - tpl[k]; ex += e * gxs[k]; ey += e * gys[k]; err += e < 0 ? -e : e; }
          const ux = (yy * ex - xy * ey) / det, uy = (xx * ey - xy * ex) / det;
          dx -= ux; dy -= uy;
          if (ux * ux + uy * uy < 0.0009) break;
        }
      } else if (L === 0) return null;
    } else if (L === 0) return null;
    if (L) { dx *= 2; dy *= 2; }
  }
  const x = p.x + dx, y = p.y + dy;
  if (err / N > 14 || x < 1 || y < 1 || x > B.w - 2 || y > B.h - 2) return null;
  return { x, y };
}

let seed = 7;
const rnd = (n) => ((seed = (seed * 16807) % 2147483647) % n);
const from2 = (p, q, P, Q) => {
  const ux = q.x - p.x, uy = q.y - p.y, d = ux * ux + uy * uy;
  if (d < 100) return null;
  const vx = Q.x - P.x, vy = Q.y - P.y, a = (ux * vx + uy * vy) / d, b = (ux * vy - uy * vx) / d;
  return { a, b, tx: P.x - a * p.x + b * p.y, ty: P.y - b * p.x - a * p.y };
};

/** The one camera movement most points agree on. */
export function fit(pairs, tol = 1.6) {
  if (pairs.length < 8) return null;
  let best = null, count = 0;
  for (let k = 0; k < 60; k++) {
    const i = pairs[rnd(pairs.length)], j = pairs[rnd(pairs.length)], T = from2(i.p, j.p, i.q, j.q);
    if (!T) continue;
    const s = scaleOf(T);
    if (s < 0.5 || s > 2) continue;
    let c = 0;
    for (const m of pairs) { const o = apply(T, m.p.x, m.p.y); if (Math.abs(o.x - m.q.x) + Math.abs(o.y - m.q.y) < tol * 2) c++; }
    if (c > count) { count = c; best = T; }
  }
  if (!best || count < 7) return null;
  const inl = pairs.filter((m) => { const o = apply(best, m.p.x, m.p.y); return Math.abs(o.x - m.q.x) + Math.abs(o.y - m.q.y) < tol * 2; });
  let mx = 0, my = 0, qx = 0, qy = 0;
  for (const { p, q } of inl) { mx += p.x; my += p.y; qx += q.x; qy += q.y; }
  const n = inl.length; mx /= n; my /= n; qx /= n; qy /= n;
  let sa = 0, sb = 0, sd = 0;
  for (const { p, q } of inl) { const x = p.x - mx, y = p.y - my, X = q.x - qx, Y = q.y - qy; sa += x * X + y * Y; sb += x * Y - y * X; sd += x * x + y * y; }
  if (sd < 1) return null;
  const a = sa / sd, b = sb / sd;
  return { T: { a, b, tx: qx - a * mx + b * my, ty: qy - b * mx - a * my }, ratio: n / pairs.length, n, inl };
}

/** Movement from frame A to frame B, starting from a guess. */
export function align(A, B, pts, guess = identity(), top = 3) {
  const pairs = [];
  for (const p of pts) {
    const q = follow(A, B, p, apply(guess, p.x, p.y), top);
    if (q) pairs.push({ p, q });
  }
  const f = fit(pairs);
  return f && { ...f, pairs, seen: pairs.length / Math.max(1, pts.length) };
}

// ---------------------------------------------------------------- recognising a view

/** A tiny, exposure-free picture of a view, used only to guess which one this might be. */
function thumb({ levels }) {
  const s = levels[3], o = new Float32Array(s.d.length);
  let m = 0;
  for (const v of s.d) m += v;
  m /= o.length;
  let q = 0;
  for (let i = 0; i < o.length; i++) { o[i] = s.d[i] - m; q += o[i] * o[i]; }
  q = Math.sqrt(q) || 1;
  for (let i = 0; i < o.length; i++) o[i] /= q;
  return { d: o, w: s.w, h: s.h };
}
function alike(a, b) {
  if (a.w !== b.w || a.h !== b.h) return { score: -1, x: 0, y: 0 };
  let best = { score: -1, x: 0, y: 0 };
  const X = a.w >> 1, Y = a.h >> 1;
  for (let sy = -Y; sy <= Y; sy += 2)
    for (let sx = -X; sx <= X; sx += 2) {
      let s = 0, p = 0, q = 0;
      for (let y = Math.max(0, sy); y < Math.min(a.h, a.h + sy); y += 1)
        for (let x = Math.max(0, sx), i = (y - sy) * a.w + x - sx, j = y * a.w + x; x < Math.min(a.w, a.w + sx); x++, i++, j++) { s += a.d[i] * b.d[j]; p += a.d[i] * a.d[i]; q += b.d[j] * b.d[j]; }
      const area = ((a.w - Math.abs(sx)) * (a.h - Math.abs(sy))) / (a.w * a.h);
      const c = (s / Math.sqrt(p * q + 1e-9)) * (0.55 + 0.45 * area);
      if (c > best.score) best = { score: c, x: sx * 8, y: sy * 8 };
    }
  return best;
}

/** Share of the current view that a remembered view already covers. */
function covered(T, w, h) {
  const I = invert(T);
  let c = 0;
  for (let v = 0; v < 8; v++) for (let u = 0; u < 6; u++) { const p = apply(I, ((u + 0.5) * w) / 6, ((v + 0.5) * h) / 8); if (p.x >= 0 && p.y >= 0 && p.x < w && p.y < h) c++; }
  return c / 48;
}

export const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
};

// ---------------------------------------------------------------- putting it together

export class Eye {
  constructor() { this.reset(); }

  reset() {
    this.views = [];          // views we have looked at: {id, pyr, thumb, pts, items: Map(id -> box), T (pose now) or null}
    this.live = new Map();    // things in sight now: id -> box
    this.prev = null; this.pts = []; this.step = identity();
    this.lost = 0; this.still = 0; this.speed = 0; this.best = 0; this.tick = 0; this.nextId = 1; this.hunt = null;
  }

  /** Feed one camera frame. Returns what the screen needs to know. */
  frame(rgba, w, h, now) {
    const P = pyramid(rgba, w, h), sharp = sharpness(P);
    this.best = Math.max(this.best * 0.995, sharp);
    this.tick++;
    let moved = null;
    if (this.prev && this.prev.w === w && this.prev.h === h) {
      const dt = Math.max(8, now - this.at) / 1000;
      const guess = this.lost ? identity() : { a: 1, b: 0, tx: this.step.tx, ty: this.step.ty };
      moved = align(this.prev, P, this.pts, guess);
      if (moved && (moved.ratio < 0.3 || moved.n < 8)) moved = null;
      if (moved) {
        const T = moved.T, c = apply(T, w / 2, h / 2);
        this.step = T;
        const sp = Math.hypot(c.x - w / 2, c.y - h / 2) / w / dt;
        this.speed += (sp - this.speed) * 0.35;
        for (const v of this.views) if (v.T) v.T = then(v.T, T);
        for (const [id, b] of this.live) this.live.set(id, this.carry(b, moved));
        this.lost = 0;
      } else {
        this.step = identity(); this.speed += (2 - this.speed) * 0.3; this.lost++;
        if (this.lost === 3) { for (const v of this.views) v.T = null; this.live.clear(); }
      }
    } else { this.live.clear(); for (const v of this.views) v.T = null; this.lost = 3; }
    this.pts = corners(P); this.prev = P; this.at = now;

    const steady = this.speed < 0.32 && sharp > this.best * 0.3;
    if (steady && !this.still) this.since = now;
    this.still = steady ? this.still + 1 : 0;
    const held = this.still >= 7 || (this.still >= 3 && now - this.since >= 240); // a slow phone sees fewer frames, so time counts as well

    for (const [id, b] of this.live) if (b.x + b.w < -w * 0.6 || b.y + b.h < -h * 0.6 || b.x > w * 1.6 || b.y > h * 1.6 || b.w > w * 4 || b.w < 3) this.live.delete(id);
    if (this.still === 0) this.hunt = null;
    else if (this.still >= 3) this.relocate(P);

    let cover = 0, detail = 1, waiting = false;
    for (const v of this.views) if (v.T) {
      const c = covered(v.T, w, h);
      if (c > cover) { cover = c; detail = scaleOf(v.T); }
      if (v.waiting && c > 0.3) waiting = true;
    }
    const flat = this.pts.length < 9; // a bare wall: nothing to look at
    const fresh = !flat && (cover < 0.6 || detail > 1.75);
    // give relocate() a chance to recognise the view before calling it new
    const ready = fresh && !waiting && held && (this.hunt ? this.hunt.done : this.views.length === 0 || cover > 0);
    return { w, h, moving: this.speed > 0.55, steady: this.still >= 3, fresh, ready, flat, waiting, cover, pyr: P };
  }

  /** Move a box with the points around it, falling back to the whole camera's movement. */
  carry(b, { T, pairs }) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = Math.max(14, b.w * 0.6), ry = Math.max(14, b.h * 0.6);
    const G = apply(T, cx, cy), xs = [], ys = [];
    for (const { p, q } of pairs) if (Math.abs(p.x - cx) < rx && Math.abs(p.y - cy) < ry) {
      const o = apply(T, p.x, p.y), ex = q.x - o.x, ey = q.y - o.y;
      if (Math.abs(ex) + Math.abs(ey) < 5) { xs.push(ex); ys.push(ey); }
    }
    let ox = 0, oy = 0;
    if (xs.length >= 5) { xs.sort((a, c) => a - c); ys.sort((a, c) => a - c); ox = xs[xs.length >> 1]; oy = ys[ys.length >> 1]; }
    const s = scaleOf(T);
    return { x: G.x + ox - (b.w * s) / 2, y: G.y + oy - (b.h * s) / 2, w: b.w * s, h: b.h * s };
  }

  /** Remember this view and hand back its number, for when the answer comes. */
  remember(pyr = this.prev) {
    const v = { id: this.nextId++, pyr, thumb: thumb(pyr), pts: corners(pyr, 12), items: new Map(), T: identity(), waiting: true };
    const w = pyr.w, h = pyr.h;
    for (const [id, b] of this.live) if (b.x > -b.w * 0.4 && b.y > -b.h * 0.4 && b.x + b.w * 0.6 < w && b.y + b.h * 0.6 < h) v.items.set(id, { ...b });
    this.views.push(v);
    if (this.views.length > 60) this.views.splice(0, this.views.length - 60);
    return v.id;
  }

  /** One thing in a view has just been named, while the rest of the answer is still coming. */
  found(viewId, id, box) {
    const v = this.views.find((x) => x.id === viewId);
    if (!v) return;
    v.items.set(id, box);
    if (v.T) this.live.set(id, applyBox(v.T, box));
  }

  /** Stop following a thing for good. */
  forget(id) { this.live.delete(id); for (const v of this.views) v.items.delete(id); }

  /** The answer for a view has arrived (or failed: pass null). boxes: [[id, box in that view]] */
  answer(viewId, boxes) {
    const v = this.views.find((x) => x.id === viewId);
    if (!v) return;
    v.waiting = false;
    if (!boxes) { this.views.splice(this.views.indexOf(v), 1); return; }
    for (const [id, b] of boxes) v.items.set(id, b);
    if (v.T && this.prev) { // walk may have drifted since: check against the picture itself
      const f = align(v.pyr, this.prev, v.pts, v.T, 2);
      this.pin(v, f && f.ratio > 0.45 && f.n > 12 ? f.T : v.T);
    } else if (this.prev && !this.lost) this.tryView(v, this.prev);
  }


  tryView(v, P, g = alike(v.thumb, thumb(P))) {
    if (g.score < 0.42) return false;
    const f = align(v.pyr, P, v.pts, { a: 1, b: 0, tx: g.x, ty: g.y });
    if (!f || f.n < 16 || f.ratio < 0.5) return false;
    this.pin(v, f.T);
    return true;
  }

  /** A view's true pose is known: put it and its things back, and correct the views around it. */
  pin(v, T) {
    const fix = v.T && then(invert(v.T), T);
    for (const u of this.views) if (u !== v && u.T) u.T = fix ? then(u.T, fix) : null;
    v.T = T; v.off = 0; this.hunt = null;
    const { w, h } = this.prev;
    for (const u of this.views) if (u.T && (u === v || covered(u.T, w, h) > 0.2))
      for (const [id, b] of u.items) {
        const t = applyBox(u.T, b), n = this.live.get(id);
        if (n ? u === v && Math.hypot(n.x - t.x, n.y - t.y) > 1 : t.x + t.w > 0 && t.y + t.h > 0 && t.x < w && t.y < h) this.live.set(id, t);
      }
  }

  /** Snap to remembered views: corrects slow drift, and finds them again after a fast pan. */
  relocate(P) {
    if (!this.hunt && this.tick % 6) return;
    let v = null, c = 0.35;
    for (const u of this.views) if (u.T) { const k = covered(u.T, P.w, P.h); if (k > c) { c = k; v = u; } }
    if (v && !this.hunt) {
      const f = align(v.pyr, P, v.pts, v.T, v.off ? 3 : 1);
      if (f && f.n > 18 && f.ratio > 0.55) return this.pin(v, f.T);
      if ((v.off = (v.off || 0) + 1) < 2) return;
    }
    // Where are we? Compare with every view we remember, a few per frame, then check the best.
    const H = (this.hunt ||= { left: this.views.filter((u) => !u.waiting), found: [], thumb: null, done: false });
    if (H.done) { if (this.tick % 30 === 0) this.hunt = null; return; }
    if (H.left.length) {
      const t = thumb(P);
      for (const u of H.left.splice(0, 6)) { const g = alike(u.thumb, t); if (g.score >= 0.42) H.found.push({ u, s: g.score }); }
      H.found.sort((p, q) => q.s - p.s); H.found.length = Math.min(H.found.length, 4);
      return;
    }
    const next = H.found.shift();
    if (next) { this.tryView(next.u, P); return; }
    H.done = true; // truly somewhere new: forget the drifted poses
    for (const u of this.views) if (!u.waiting) u.T = null;
  }
}
