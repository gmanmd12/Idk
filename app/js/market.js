// Money and selling sites: fees, what you keep, ranking, links, categories, the eBay drafts file.
// Fees checked December 2026. Sources are listed in README.md.

/** key: [eBay category number, words shown to the person, where else it sells] */
export const CATS = {
  phone: [9355, 'Cell phones'], tablet: [171485, 'Tablets'], laptop: [177, 'PC laptops'], macbook: [111422, 'Apple laptops'], desktop: [179, 'PC desktops'],
  monitor: [80053, 'Monitors'], keyboard_mouse: [3676, 'Keyboards and mice'], printer: [1245, 'Printers'], headphones: [112529, 'Headphones'], speaker: [111694, 'Portable speakers'],
  mp3: [73839, 'MP3 players'], tv: [11071, 'TVs'], streamer: [168058, 'Streaming players'], smartwatch: [178893, 'Smart watches'],
  camera: [31388, 'Digital cameras'], film_camera: [15230, 'Film cameras'], camcorder: [11724, 'Camcorders'], drone: [179697, 'Camera drones'], camera_gear: [15200, 'Camera accessories'],
  console: [139971, 'Game consoles'], video_game: [139973, 'Video games'], controller: [117042, 'Controllers'],
  lego: [19006, 'LEGO sets'], action_figure: [261068, 'Action figures'], board_game: [180349, 'Board games'], trading_card: [183454, 'Trading cards'], plush: [436, 'Stuffed toys'],
  diecast: [222, 'Diecast vehicles'], puzzle: [2613, 'Puzzles'], rc: [2562, 'RC models'],
  book: [261186, 'Books', 'media'], dvd: [617, 'DVDs and Blu-rays', 'media'], vhs: [309, 'VHS tapes', 'media'], vinyl: [176985, 'Vinyl records', 'media'], cd: [176984, 'CDs', 'media'],
  mens_sneakers: [15709, "Men's sneakers", 'wear'], mens_shoes: [24087, "Men's casual shoes", 'wear'], mens_boots: [11498, "Men's boots", 'wear'],
  womens_sneakers: [95672, "Women's sneakers", 'wear'], womens_heels: [55793, "Women's heels", 'wear'], womens_flats: [45333, "Women's flats", 'wear'], womens_boots: [53557, "Women's boots", 'wear'], womens_sandals: [62107, "Women's sandals", 'wear'],
  mens_tee: [15687, "Men's T-shirts", 'wear'], mens_shirt: [57990, "Men's casual shirts", 'wear'], mens_hoodie: [155183, "Men's hoodies", 'wear'], mens_jacket: [57988, "Men's coats and jackets", 'wear'], mens_jeans: [11483, "Men's jeans", 'wear'], mens_sweater: [11484, "Men's sweaters", 'wear'], mens_pants: [57989, "Men's pants", 'wear'], mens_suit: [3001, "Men's suits", 'wear'],
  womens_dress: [63861, "Women's dresses", 'wear'], womens_top: [53159, "Women's tops", 'wear'], womens_jacket: [63862, "Women's coats and jackets", 'wear'], womens_jeans: [11554, "Women's jeans", 'wear'], womens_sweater: [63866, "Women's sweaters", 'wear'],
  handbag: [169291, "Women's bags", 'wear'], watch: [31387, 'Wristwatches'], jewelry: [10968, 'Fashion and fine jewelry', 'wear'], perfume: [29585, 'Perfume'],
  hair_tool: [177659, 'Hair stylers'], clippers: [67408, 'Clippers and trimmers'],
  guitar: [3858, 'Guitars'], drums: [180012, 'Percussion'], brass: [16212, 'Brass instruments'], woodwind: [10181, 'Woodwind instruments'], dj: [48458, 'DJ equipment'], pro_audio: [180014, 'Pro audio'],
  small_appliance: [20667, 'Small kitchen appliances'], stand_mixer: [133701, 'Stand mixers'], coffee_maker: [20676, 'Coffee makers'], vacuum: [20614, 'Vacuum cleaners'], tableware: [36027, 'Tableware'], knives: [20637, 'Kitchen knives and cutlery'],
  lamp: [112581, 'Lamps'], mirror: [20580, 'Mirrors', 'big'], rug: [20571, 'Rugs', 'big'], chair: [54235, 'Chairs', 'big'], desk: [88057, 'Desks', 'big'], sofa: [38208, 'Sofas', 'big'], bookcase: [3199, 'Bookcases', 'big'],
  home_decor: [10033, 'Home decor'], candle_holder: [16102, 'Candle holders'],
  bike: [177831, 'Bicycles', 'big'], skateboard: [16262, 'Skateboarding'], fitness: [15273, 'Fitness gear'], golf: [1513, 'Golf'], tennis: [13340, 'Tennis'], camping: [16034, 'Camping'], fishing: [1492, 'Fishing'],
  power_tool: [3247, 'Power tools'], hand_tool: [3244, 'Hand tools'], sewing: [160737, 'Sewing'], stroller: [66698, 'Strollers', 'big'],
  art_print: [360, 'Art prints'], painting: [551, 'Paintings'], poster: [28009, 'Posters'], coin: [253, 'Coins'],
  other: [0, 'Something else'],
};
const kind = (it) => CATS[it.cat]?.[2] || '';

export const CONDS = { new: 'New', like: 'Like new', good: 'Good', fair: 'Fair', parts: 'For parts' };
const ROUGH = { new: 1.35, like: 1.15, good: 1, fair: 0.7, parts: 0.35 }; // only until real prices arrive

/** The price range for the condition the person picked. */
export function value(it) {
  const cond = it.cond || 'good', base = it.pricedCond || cond;
  let f = 1;
  if (cond !== base) f = it.by?.[cond] && it.by?.[base] ? it.by[cond] / it.by[base] : ROUGH[cond] / ROUGH[base];
  const r = (n) => (n * f >= 20 ? Math.round(n * f) : Math.max(1, Math.round(n * f * 2) / 2));
  return { low: r(it.low), typ: r(it.typ), high: r(it.high) };
}

// ------------------------------------------------------------------ sites

/** eBay's cut of one sale. total is everything the buyer pays: price, postage and sales tax. */
export function ebayFee(total, it, price = total, order = price) {
  if (/^(mens|womens)_sneakers$/.test(it.cat) && price >= 150) return total * 0.08; // no per-order fee on these
  const per = order <= 10 ? 0.3 : 0.4, steps = (...s) => s.reduce((sum, [from, rate], i) => sum + Math.max(0, Math.min(total, s[i + 1]?.[0] ?? Infinity) - from) * rate, 0);
  if (it.cat === 'handbag') return total * (total > 2000 ? 0.09 : 0.15) + per;
  if (it.cat === 'jewelry') return total * (total > 5000 ? 0.09 : 0.15) + per;
  if (it.cat === 'watch') return steps([0, 0.15], [1000, 0.065], [7500, 0.03]) + per;
  const rate = it.cat === 'guitar' ? 0.067 : it.cat === 'trading_card' ? 0.1325 : kind(it) === 'media' && it.cat !== 'vinyl' ? 0.153 : 0.136;
  return steps([0, rate], [7500, 0.0235]) + per;
}
const TAX = 1.08; // eBay takes its cut of what the buyer pays, sales tax included; 8% is a typical rate
const cents = (n) => Math.round(n * 100) / 100;

export const SITES = {
  ebay: {
    name: 'eBay', sell: 'https://www.ebay.com/sl/sell', note: 'Biggest crowd of buyers',
    fee: (p, ship, it) => ebayFee((p + ship) * TAX, it, p, p + ship),
  },
  facebook: { name: 'Facebook Marketplace', sell: 'https://www.facebook.com/marketplace/create/item', note: 'Local pickup, cash, no fee', local: true, fee: () => 0 },
  mercari: { name: 'Mercari', sell: 'https://www.mercari.com/sell/', note: 'Quick to list, posts anywhere in the US', fee: (p, ship) => (p + ship) * 0.1 },
  poshmark: { name: 'Poshmark', sell: 'https://poshmark.com/create-listing', note: 'Clothes, shoes and bags', only: 'wear', fee: (p) => (p < 15 ? 2.95 : p * 0.2) },
  depop: { name: 'Depop', sell: 'https://www.depop.com/products/create/', note: 'Younger buyers, streetwear and vintage', only: 'wear', fee: (p, ship) => (p + ship) * 0.033 + 0.45 },
};

export const isBig = (it) => it.bulky ?? kind(it) === 'big';

/** What each site leaves in your pocket, best place first. The buyer pays the postage. */
export function places(it) {
  const { typ } = value(it), ship = it.ship ?? 8;
  const rows = [];
  for (const [id, s] of Object.entries(SITES)) {
    if (s.only && s.only !== kind(it)) continue;
    if (isBig(it) && !s.local && id !== 'ebay') continue;
    const price = s.local && it.local && it.typ ? it.local * (typ / it.typ) : typ;
    const fee = cents(s.fee(price, ship, it));
    rows.push({ id, name: s.name, note: s.note, price: Math.round(price), fee, keep: Math.max(0, Math.round(price - fee)) });
  }
  const first = isBig(it) ? 'facebook' : 'ebay';
  return rows.sort((a, b) => (b.id === first) - (a.id === first) || b.keep - a.keep);
}
export const best = (it) => places(it)[0];

// ------------------------------------------------------------------ ranking

/** True only when the price came from real listings. A guess always looks like a guess. */
export const known = (it) => it.state === 'checked' && it.basis !== 'estimate';
export const DEMAND = { hot: 'Selling fast', steady: 'Steady demand', slow: 'Slow to sell' };
export const PACE = { hot: 'Fast', steady: 'Steady', slow: 'Slow' };
const SPEED = { hot: 1, steady: 0.85, slow: 0.6 };
export const daysOf = (it) => it.days || { hot: 4, steady: 14, slow: 45 }[it.demand] || 21;
export const score = (it) => best(it).keep * (SPEED[it.demand] || 0.8);
export const WORTH = 5; // under this the postage and the time are not worth it

export const SORTS = {
  first: ['Sell first', (a, b) => score(b) - score(a)],
  money: ['Most money', (a, b) => best(b).keep - best(a).keep],
  fast: ['Fastest', (a, b) => daysOf(a) - daysOf(b) || score(b) - score(a)],
};

/** Splits everything into what to sell (in order), what is not worth it, and what is already listed. */
export function rank(items, how = 'first') {
  const out = { sell: [], low: [], listed: [] };
  for (const it of items) (it.listed ? out.listed : it.hidden || best(it).keep < WORTH ? out.low : out.sell).push(it);
  out.sell.sort(SORTS[how][1]);
  out.low.sort((a, b) => score(b) - score(a));
  return out;
}

// ------------------------------------------------------------------ words and links

export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const cash = (n) => '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const range = ({ low, high }) => (Math.round(low) === Math.round(high) ? money(low) : `${money(low)} to ${money(high)}`);
export const wait = (d) => (d <= 1 ? 'about a day' : d < 14 ? `about ${Math.round(d)} days` : d < 60 ? `about ${Math.round(d / 7)} weeks` : `about ${Math.round(d / 30)} months`);

const q = (it) => encodeURIComponent(it.q || it.name);
export const soldLink = (it) => `https://www.ebay.com/sch/i.html?_nkw=${q(it)}&LH_Sold=1&LH_Complete=1`;

// ------------------------------------------------------------------ eBay drafts file

const HEAD = [
  '#INFO,Version=0.0.2,Template= eBay-draft-listings-template_US,,,,,,,,',
  '#INFO Action and Category ID are required fields. 1) Set Action to Draft 2) Please find the category ID for your listings here: https://pages.ebay.com/sellerinformation/news/categorychanges.html,,,,,,,,,,',
  `"#INFO After you've successfully uploaded your draft from the Seller Hub Reports tab, complete your drafts to active listings here: https://www.ebay.com/sh/lst/drafts",,,,,,,,,,`,
  '#INFO,,,,,,,,,,',
  'Action(SiteID=US|Country=US|Currency=USD|Version=1193|CC=UTF-8),Custom label (SKU),Category ID,Title,UPC,Price,Quantity,Item photo URL,Condition ID,Description,Format',
];
const cell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** eBay's number for a condition. Books, films and music use other grades, so those are left for the person. */
export const conditionId = (it) => ({ new: 1000, parts: 7000 })[it.cond] || (kind(it) === 'media' ? '' : 3000);

export function draftsFile(items) {
  const rows = items.map((it) => ['Draft', it.id, CATS[it.cat]?.[0] || '', (it.kit?.title || it.name).slice(0, 80), '', it.price ?? Math.round(value(it).typ), 1, '', conditionId(it),
    (it.kit?.desc || '').replace(/</g, '&lt;').replace(/\r?\n/g, '<br>'), 'FixedPrice'].map(cell).join(','));
  return [...HEAD, ...rows].join('\r\n') + '\r\n';
}
