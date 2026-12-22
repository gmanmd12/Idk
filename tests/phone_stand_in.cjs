// A stand-in for the Android side and for Claude's own web address, used by phone.test.cjs.
// It answers in the same event format the real service streams, built from the same hand-written answers as the other tests.
exports.set = async (p, o) => {
  await p.addInitScript(`(() => { const o = ${JSON.stringify({ key: '', clip: '', edges: '32,24', ...o })}; let k = sessionStorage.__key ?? o.key;
    window.__did = { copied: [], saved: [], awake: [], settings: 0 }; window.__clip = o.clip;
    window.Phone = { key: () => k, setKey: (v) => { if (o.locked) return 'no'; sessionStorage.__key = k = v; return ''; }, paste: () => window.__clip, copy: (t) => { __did.copied.push(t); return true; },
      save: (name, type, data) => { if (o.full) return 'full'; __did.saved.push({ name, type, size: data.length }); return ''; }, awake: (on) => { __did.awake.push(on); }, edges: () => o.edges, settings: () => { __did.settings++; } }; })()`);
  const asked = (p.asked = []); p.api = { ...(o.api || {}) };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const no = (r, status, type, message) => r.fulfill({ status, headers: { ...cors, 'content-type': 'application/json', 'x-should-retry': 'false' }, body: JSON.stringify({ type: 'error', error: { type, message } }) });
  await p.route('https://api.anthropic.com/**', async (r) => {
    const q = r.request(), url = new URL(q.url()); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const h = q.headers(), body = q.postDataJSON?.() || null; asked.push({ path: url.pathname, h, body });
    if (h.authorization !== 'Bearer sk-ant-api03-goodgoodgoodgoodgood-AbCd') return no(r, 401, 'authentication_error', 'invalid API key');
    if (p.api.fail) return no(r, ...p.api.fail);
    if (url.pathname.startsWith('/v1/models/')) return r.fulfill({ headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'model', id: url.pathname.split('/').pop(), display_name: 'x', created_at: '2026-01-01T00:00:00Z' }) });
    const usage = { input_tokens: 2000, output_tokens: 400 };
    if (!body.stream) return r.fulfill({ headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: 'Hi.' }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } }) });
    const parts = body.messages[0].content, text = parts.find((c) => c.type === 'text').text, pics = parts.filter((c) => c.type === 'image').map((c) => [c.source.media_type, c.source.data]);
    const blocks = [{ type: 'thinking', thinking: '', signature: 'abc' }]; let stop = 'end_turn';
    if (body.tools && body.messages.length === 1) { blocks.push({ type: 'server_tool_use', id: 'srv1', name: 'web_search', input: { query: 'x' } }); stop = 'pause_turn'; }
    else {
      const a = await p.evaluate(async ({ text, pics, web, quick }) => __sample(text, { images: await Promise.all(pics.map(([t, d]) => new Blob([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], { type: t }))), webSearch: web, modelTier: quick ? 'quick' : 'default' }), { text, pics, web: !!body.tools, quick: !body.tools && text.includes('"b":[left') });
      if (body.tools) { blocks.push({ type: 'web_search_tool_result', tool_use_id: 'srv1', content: a.sources.map((s) => ({ type: 'web_search_result', url: s.url, title: s.title, encrypted_content: 'e', page_age: null })) }); usage.server_tool_use = { web_search_requests: 1, web_fetch_requests: 0 }; }
      const half = a.text.length >> 1; blocks.push({ type: 'text', text: a.text.slice(0, half) }, { type: 'text', text: a.text.slice(half) }); // quoted sources split the text like this
    }
    const ev = [['message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: usage.input_tokens, output_tokens: 1 }, ...(body.tools ? { container: { id: 'cont1', expires_at: '2026-12-31T00:00:00Z' } } : {}) } }]];
    blocks.forEach((b, index) => {
      ev.push(['content_block_start', { index, content_block: b.type === 'text' ? { type: 'text', text: '' } : b.type === 'server_tool_use' ? { ...b, input: {} } : b }]);
      if (b.type === 'text') for (let i = 0; i < b.text.length; i += 60) ev.push(['content_block_delta', { index, delta: { type: 'text_delta', text: b.text.slice(i, i + 60) } }]);
      if (b.type === 'server_tool_use') ev.push(['content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } }]);
      ev.push(['content_block_stop', { index }]);
    });
    ev.push(['message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage }], ['message_stop', {}]);
    await r.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: ev.map(([t, d]) => `event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`).join('') }).catch(() => {});
  });
};
