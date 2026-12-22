/** Build elements. Text always goes in as text, never as markup. */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.'), el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((k) => k != null && k !== false).map((k) => (k instanceof Node ? k : String(k))));
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, props, ...kids) => { const el = document.createElementNS(NS, tag); for (const k in props) el.setAttribute(k, props[k]); el.append(...kids); return el; };

const ICONS = {
  close: 'M5 5l14 14M19 5L5 19', back: 'M15 4l-8 8 8 8', go: 'M9 4l8 8-8 8', light: 'M8 3h8v4l-2 3v11h-4V10L8 7zM12 13v2',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', done: 'M4 12.5l5.5 5.5L20 7', out: 'M8 6h10v10M18 6L6 18', edit: 'M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3', bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3',
};
export const icon = (name, size = 24) => svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));

// ------------------------------------------------------------------ the price tag

/** Outline of a string tag: two cut corners, softly rounded, with a real hole. */
function outline(w, h, hole) {
  const c = Math.min(18, w * 0.17), d = c * 0.86, r = 4, k = 2.6, m = w / 2;
  return `M${c + k} 0H${w - c - k}Q${w - c} 0 ${w - c + k * 0.8} ${k * 0.7}L${w - k * 0.8} ${d - k * 0.7}Q${w} ${d} ${w} ${d + k}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${d + k}Q0 ${d} ${k * 0.8} ${d - k * 0.7}L${c - k * 0.8} ${k * 0.7}Q${c} 0 ${c + k} 0Z`
    + `M${m - hole} ${hole + 5}a${hole} ${hole} 0 1 0 ${2 * hole} 0a${hole} ${hole} 0 1 0 ${-2 * hole} 0Z`;
}

/** One price tag. Used on things in the room, in the list, and on the item page. */
export class Tag {
  constructor({ size = 'm', name = true, as = 'span' } = {}) {
    this.size = size; this.w = 0;
    this.price = h('span.tag-price'); this.name = name ? h('span.tag-name') : null;
    this.paper = svg('svg', { class: 'tag-paper', 'aria-hidden': 'true' });
    this.el = h(`${as}.tag.${size}`, {}, this.paper, h('span.tag-ink', {}, this.price, this.name));
  }
  set({ price, name = '', hot = false, sure = true }) {
    const key = [price, name, hot, sure].join('|');
    if (key === this.key) return false;
    this.key = key;
    this.price.textContent = price;
    if (this.name) this.name.textContent = name;
    this.el.classList.toggle('hot', hot); this.el.classList.toggle('guess', !sure);
    this.cut();
    return true;
  }
  /** Cut the paper to fit the words. */
  cut() {
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    if (!w || (w === this.w && h === this.h && this.hot === this.el.classList.contains('hot'))) return;
    this.w = w; this.h = h; this.hot = this.el.classList.contains('hot');
    const hole = this.size === 's' ? 3.2 : this.hot || this.size === 'l' ? 5 : 4, d = outline(w, h, hole), id = 'p' + (Tag.n = (Tag.n || 0) + 1);
    const [a, b] = this.hot ? ['#ff6a33', '#fa5218'] : ['#ffffff', '#ebe9e4'];
    this.paper.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.paper.replaceChildren(
      svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0.5, y2: 1 }, svg('stop', { offset: 0, 'stop-color': a }), svg('stop', { offset: 1, 'stop-color': b }))),
      svg('path', { d, fill: `url(#${id})`, 'fill-rule': 'evenodd' }),
      svg('path', { d: `M1 ${h - 0.75}H${w - 1}`, stroke: '#0003', 'stroke-width': 1.5 }),
      svg('circle', { cx: w / 2, cy: hole + 5, r: hole + 0.6, fill: 'none', stroke: '#8d8f92', 'stroke-width': 2.4 }),
      svg('path', { d: `M${w / 2 - hole * 0.95} ${hole + 4.2}a${hole + 0.3} ${hole + 0.3} 0 0 1 ${hole * 1.3} ${-hole * 0.75}`, fill: 'none', stroke: '#fff', 'stroke-width': 1.3, 'stroke-linecap': 'round' }),
    );
  }
}

let toastTimer = 0;
/** One line at the bottom that says what just happened. */
export function say(text, action) {
  const el = $('#toast');
  el.replaceChildren(h('span', {}, text), action ? h('button', { onclick: () => { action.run(); el.classList.remove('on'); } }, action.label) : '');
  el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), action ? 6000 : 2600);
}
