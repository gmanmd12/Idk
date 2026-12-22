// What the page gets inside the phone app, in place of what claude.ai gives it on the web:
// Claude itself (with the person's own key), saving files, copying, and keeping the screen on.
// `Phone` is the small set of functions the Android side offers. See Phone.java.
import Anthropic from '@anthropic-ai/sdk';

const P = window.Phone;
const SHARP = 'claude-opus-5-6', QUICK = 'claude-haiku-5-5';
const LIST = { [SHARP]: [4, 20], [QUICK]: [0.1, 0.5] }; // dollars per million tokens, in and out, December 2026
const SEARCH = 0.01; // dollars per web search
const WEB_VERSION = 'https://claude.ai/artifact/TT19JWKb1SihuprG47tbEc';

// ------------------------------------------------------------------ small things kept on the phone

const box = {
  get(k, or) { try { return JSON.parse(localStorage.getItem('phone.' + k)) ?? or; } catch { return or; } },
  set(k, v) { try { localStorage.setItem('phone.' + k, JSON.stringify(v)); } catch { /* full: only the running total is lost */ } },
};

// ------------------------------------------------------------------ Claude

let key = P.key(), client = null;
const open = (k) => new Anthropic({ apiKey: k, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 180000 }); // safe here: the key is the person's own and only their phone has it
if (key) client = open(key);

function spend(m, model) {
  const u = m.usage || {}, [i, o] = LIST[m.model] || LIST[model], s = box.get('spent', { since: Date.now(), sum: 0 });
  s.sum += ((u.input_tokens || 0) * i + (u.cache_creation_input_tokens || 0) * i * 1.25 + (u.cache_read_input_tokens || 0) * i * 0.1 + (u.output_tokens || 0) * o) / 1e6 + (u.server_tool_use?.web_search_requests || 0) * SEARCH;
  box.set('spent', s);
}

const LIMITS = ['contract_spend_limit_reached', 'enforced_spend_limit_reached'];
/** Turns what went wrong into one of the page's own codes, with words for the person where they can fix it. */
function trouble(e, text) {
  let code = 'upstream_error', words = '';
  if (e instanceof Anthropic.APIUserAbortError) code = 'cancelled';
  else if (e instanceof Anthropic.AuthenticationError) [code, words] = ['not_granted', 'Claude did not accept the key. It may have been removed or copied only in part. Paste it again, or make a new one.'];
  else if (e instanceof Anthropic.PaymentRequiredError || e.type === 'billing_error' || (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message))) [code, words] = ['not_granted', 'Your Claude developer account is out of credit. Add some under Billing, then try again.'];
  else if (LIMITS.includes(e.errorCode)) [code, words] = ['not_granted', 'Your Claude developer account has reached its spending limit. Raise it there, then try again.'];
  else if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) [code, words] = ['not_granted', 'This key is not allowed to do what the app needs. Make a new key with full access.'];
  else if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.OverloadedError) code = 'rate_limited';
  else if (e instanceof Anthropic.BadRequestError || e instanceof Anthropic.ContentTooLargeError) code = 'invalid_request';
  if (code !== 'cancelled') box.set('problem', { at: Date.now(), said: String(e.apiMessage || e.message || e).slice(0, 300) });
  return Object.assign(new Error(words || e.message), { code, text });
}

const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const picture = async (b) => ({ type: 'image', source: { type: 'base64', media_type: b.type || 'image/jpeg', data: await base64(b) } });

/** Same shape as the web version's call, so the rest of the page does not know the difference. */
async function sample(text, o = {}) {
  if (!client) throw Object.assign(new Error('no key'), { code: 'missing' });
  const live = o.modelTier === 'quick', model = live || box.get('choice', 'sharp') === 'cheap' ? QUICK : SHARP;
  const messages = [{ role: 'user', content: [...await Promise.all((o.images || []).map(picture)), { type: 'text', text }] }];
  const req = { model, max_tokens: live ? 8000 : 16000, output_config: { effort: live ? 'low' : 'medium' } };
  if (o.webSearch) req.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }];
  let whole = '';
  try {
    const parts = [];
    for (let turn = 0; ; turn++) {
      // the sharper model can hand a declined request to another one by itself; the quick one has no such option
      const s = model === SHARP ? client.beta.messages.stream({ ...req, messages, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal: o.signal }) : client.messages.stream({ ...req, messages }, { signal: o.signal });
      s.on('text', (delta) => { whole += delta; o.onText?.({ text: whole, delta }); });
      const m = await s.finalMessage(); spend(m, model); parts.push(...m.content);
      if (m.stop_reason === 'refusal') throw Object.assign(new Error('declined'), { code: 'refused' });
      if (m.stop_reason !== 'pause_turn') { box.set('problem', null); return { text: join(parts), truncated: m.stop_reason === 'max_tokens', sources: pages(parts) }; }
      if (turn >= 4) throw Object.assign(new Error('paused too often'), { code: 'upstream_error' });
      messages.push({ role: 'assistant', content: m.content }); if (m.container?.id) req.container = m.container.id; // a long search stops for breath: send it back as it is and it carries on
    }
  } catch (e) { throw e.code && !(e instanceof Anthropic.APIError) ? e : trouble(e, whole); }
}
sample.limits = async () => ({ images: true, webSearch: true });

/** Text that was only split by quoted sources belongs together; text on either side of a search does not. */
function join(parts) { let t = '', gap = false; for (const b of parts) { if (b.type !== 'text') { gap = true; continue; } t += (gap && t ? '\n' : '') + b.text; gap = false; } return t; }
function pages(parts) {
  const seen = new Map();
  for (const b of parts) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url && !seen.has(r.url)) seen.set(r.url, { url: r.url, title: r.title });
    if (b.type === 'text') for (const c of b.citations || []) if (c.url && !seen.has(c.url)) seen.set(c.url, { url: c.url, title: c.title });
  }
  return [...seen.values()];
}

// ------------------------------------------------------------------ the page's side of the bargain

const downloads = { async save({ filename, data }) { const b = data instanceof Blob ? data : new Blob([data], { type: 'text/csv' }), bad = P.save(filename, b.type, await base64(b)); if (bad) throw new Error(bad); } };

window.claude = {
  use: async (n) => (n === 'sample' ? (client ? sample : null) : n === 'downloads' ? downloads : null), // finds are saved on the phone, so no db here
  app: {
    get tail() { return key ? key.slice(-4) : ''; },
    /** Tries the key before keeping it: one tiny question shows it works and has credit. */
    async connect(k) {
      const c = open(k);
      try {
        const [, m] = await Promise.all([c.models.retrieve(SHARP), c.messages.create({ model: QUICK, max_tokens: 200, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Say hi.' }] })]);
        spend(m, QUICK);
      } catch (e) { throw trouble(e); }
      const bad = P.setKey(k); if (bad) throw Object.assign(new Error('The key works, but this phone would not store it.'), { code: 'not_kept' });
      key = k; client = c; box.set('problem', null);
    },
    again() { return this.connect(key); },
    forget() { P.setKey(''); key = ''; client = null; },
    paste: () => P.paste().trim(),
    get choice() { return box.get('choice', 'sharp'); }, set choice(v) { box.set('choice', v); },
    get spent() { return box.get('spent', null); }, get problem() { return box.get('problem', null); },
    settings: () => P.settings(), web: WEB_VERSION, keys: 'https://platform.claude.com/keys/api-keys',
  },
};

Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { P.awake(true); return { release: async () => P.awake(false) }; } } });
Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { if (!P.copy(t)) throw new Error('not copied'); } } });

document.documentElement.classList.add('early'); // the first screen's buttons wait until it is known which ones they are

// the parts of the screen under the clock and the gesture bar, in page pixels
window.phoneEdges = (top, bottom) => { const s = document.documentElement.style; s.setProperty('--top', top + 'px'); s.setProperty('--bottom', bottom + 'px'); };
const [top, bottom] = P.edges().split(','); window.phoneEdges(+top, +bottom);
