// The words for each box on each site's selling form.
import * as M from './market.js';

const short = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, ''));

/** Boxes in the order the form asks for them. pick: something you choose there, not paste. */
export function boxes(it, site) {
  const k = it.kit, v = M.value(it), place = M.places(it).find((p) => p.id === site), price = String(place.price), cond = M.CONDS[it.cond];
  const cat = M.CATS[it.cat], spec = (name) => k.specs.find(([n]) => n.toLowerCase() === name)?.[1], brand = spec('brand');
  const B = [], add = (key, label, text, o = {}) => { if (text) B.push({ key, label, text, ...o }); };
  const size = k.box && `${k.box.join(' × ')} in`, weight = `${k.lbs ? k.lbs + ' lb ' : ''}${k.oz ? k.oz + ' oz' : ''}`.trim();
  if (site === 'ebay') {
    add('title', 'Title', k.title, { extra: `${k.title.length} of 80 characters` });
    add('cat', 'Category', cat[1], { pick: true, extra: 'eBay usually suggests this from the title' });
    add('cond', 'Condition', it.cond === 'new' ? 'New' : it.cond === 'parts' ? 'For parts or not working' : 'Used', { pick: true, extra: it.cond === 'new' || it.cond === 'parts' ? '' : `Yours is ${cond.toLowerCase()}. Choose that if eBay offers it` });
    add('condNote', 'Condition description', k.condNote);
    for (const [n, t] of k.specs) add('spec:' + n, n, t, { group: 'Item specifics' });
    add('desc', 'Description', k.desc, { long: true });
    add('price', 'Buy It Now price', price, { extra: `Similar ones: ${M.range(v)}` });
    if (v.low < v.typ) add('offer', 'Lowest offer to accept', String(Math.round(v.low)));
    add('weight', 'Package weight', weight, { pick: true });
    add('size', 'Package size', size, { pick: true, extra: 'Buyer pays the postage eBay works out from this' });
  } else if (site === 'facebook') {
    add('title', 'Title', k.short); add('price', 'Price', price, { extra: it.local ? 'What buyers nearby usually pay' : '' });
    add('cat', 'Category', cat[1], { pick: true }); add('cond', 'Condition', { new: 'New', like: 'Used, like new', good: 'Used, good', fair: 'Used, fair', parts: 'Used, fair' }[it.cond], { pick: true });
    add('desc', 'Description', k.local, { long: true }); add('tags', 'Product tags', k.tags.join(', '));
  } else if (site === 'mercari') {
    add('title', 'Title', k.short); add('desc', 'Description', short(k.desc, 1000), { long: true }); add('cat', 'Category', cat[1], { pick: true }); add('brand', 'Brand', brand);
    add('cond', 'Condition', { new: 'New', like: 'Like new', good: 'Good', fair: 'Fair', parts: 'Poor' }[it.cond], { pick: true });
    add('weight', 'Package weight', weight, { pick: true }); add('price', 'Price', price); add('tags', 'Tags', k.tags.join(', '));
  } else if (site === 'poshmark') {
    add('title', 'Title', k.short); add('desc', 'Description', short(k.desc, 1500), { long: true }); add('cat', 'Category', cat[1], { pick: true }); add('brand', 'Brand', brand); add('size', 'Size', spec('size'));
    add('orig', 'Original price', it.fresh ? String(Math.round(it.fresh)) : ''); add('price', 'Listing price', price);
  } else if (site === 'depop') {
    add('desc', 'Description', short(`${k.short}\n\n${k.desc}`, 940) + (k.tags.length ? '\n\n' + k.tags.map((t) => '#' + t.replace(/\W+/g, '')).join(' ') : ''), { long: true });
    add('cat', 'Category', cat[1], { pick: true }); add('brand', 'Brand', brand); add('cond', 'Condition', { new: 'Brand new', like: 'Like new', good: 'Used, good', fair: 'Used, fair', parts: 'Used, fair' }[it.cond], { pick: true }); add('price', 'Price', price);
  }
  return B;
}
