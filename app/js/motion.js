// Movement. Things that change place or size ride springs (they can be interrupted and keep
// their speed). Things that change colour or opacity use the CSS timings in app.css.

export const SETTLE = { k: 500, z: 0.82 };  // panels, tags finding their row
export const SNAP = { k: 1100, z: 0.9 };    // small answers to a touch
export const SWING = { k: 90, z: 0.16 };    // a paper tag on a string

const query = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => query.matches;

const running = new Set();
let raf = 0, last = 0;
function tick(now) {
  let dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  for (const s of running) s.advance(dt);
  raf = running.size ? requestAnimationFrame(tick) : 0;
}

export class Spring {
  constructor(value, draw, feel = SETTLE) { this.x = value; this.v = 0; this.goal = value; this.draw = draw; this.feel = feel; this.done = null; }
  advance(dt) {
    const { k, z } = this.feel, c = 2 * z * Math.sqrt(k), n = Math.ceil(dt / 0.004), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (k * (this.goal - this.x) - c * this.v) * h; this.x += this.v * h; }
    const fine = this.fine ?? 0.002;
    if (Math.abs(this.goal - this.x) < fine && Math.abs(this.v) < fine * 20) { this.x = this.goal; this.v = 0; running.delete(this); this.draw?.(this.x); const d = this.done; this.done = null; d?.(); return; }
    this.draw?.(this.x);
  }
  to(goal, feel) {
    this.goal = goal; if (feel) this.feel = feel;
    if (calm()) { this.set(goal); return Promise.resolve(); }
    if (!running.has(this)) { running.add(this); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    this.done?.();
    return new Promise((r) => (this.done = r));
  }
  set(x) { this.x = this.goal = x; this.v = 0; running.delete(this); this.draw?.(x); const d = this.done; this.done = null; d?.(); }
  stop() { running.delete(this); const d = this.done; this.done = null; d?.(); }
}

/** Slide an element from where it was to where it is now. from/to: DOMRects. */
export function fly(el, from, to, { feel = SETTLE, wait = 0, tilt = 0 } = {}) {
  if (calm()) return Promise.resolve();
  const dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2, ds = from.width / to.width;
  const at = (p) => { el.style.transform = p === 0 ? '' : `translate(${dx * p}px, ${dy * p}px) rotate(${tilt * p}deg) scale(${1 + (ds - 1) * p})`; };
  at(1); el.style.willChange = 'transform';
  const s = new Spring(1, at, feel);
  return new Promise((r) => setTimeout(() => s.to(0).then(() => { el.style.willChange = ''; r(); }), wait));
}

/** Rows that swap places: call before the change, then call what it returns after it. */
export function reorder(els, key) {
  const was = new Map(els.map((e) => [key(e), e.getBoundingClientRect().top]));
  return (now) => {
    if (calm()) return;
    for (const e of now) {
      const from = was.get(key(e));
      if (from === undefined) continue;
      const d = from - (e.getBoundingClientRect().top - (e._slide?.x || 0));
      if (Math.abs(d) < 1) continue;
      const s = (e._slide ||= new Spring(0, (y) => { e.style.transform = y ? `translateY(${y}px)` : ''; e.style.zIndex = Math.abs(y) > 2 ? 1 : ''; }));
      s.fine = 0.2; s.x = d; s.draw(d); s.to(0, SETTLE);
    }
  };
}

/** A number whose digits roll, like the counter on an old till. */
export class Rolling {
  constructor(el) { this.el = el; this.cols = []; this.text = ''; el.classList.add('roll'); }
  /** now: take the new number at once, without rolling. */
  show(text, now = false) {
    if (text === this.text) return;
    this.text = text;
    this.el.setAttribute('aria-label', text);
    const want = [...text], digits = want.filter((c) => /\d/.test(c)).length;
    let left = digits;
    const old = new Map(this.cols.map((c) => [c.key, c]));
    this.cols = want.map((ch, i) => {
      const isDigit = /\d/.test(ch), key = isDigit ? 'd' + left-- : i === 0 ? 'lead' + ch : 's' + left + ch;
      const col = old.get(key) || (isDigit ? this.wheel(key) : this.mark(key, ch));
      old.delete(key);
      if (isDigit) now ? col.spring.set(+ch) : col.spring.to(+ch, SETTLE);
      return col;
    });
    for (const c of old.values()) c.el.remove();
    this.cols.forEach((c, i) => { if (this.el.children[i] !== c.el) this.el.insertBefore(c.el, this.el.children[i] || null); });
  }
  mark(key, ch) { const el = document.createElement('span'); el.textContent = ch; el.ariaHidden = 'true'; return { key, el }; }
  wheel(key) {
    const el = document.createElement('span'), strip = document.createElement('span');
    el.className = 'wheel'; el.ariaHidden = 'true';
    for (let n = 0; n < 10; n++) { const s = document.createElement('span'); s.textContent = n; strip.append(s); }
    el.append(strip);
    const spring = new Spring(0, (x) => { strip.style.transform = `translateY(${-x * 10}%)`; });
    spring.fine = 0.004;
    return { key, el, spring };
  }
}
