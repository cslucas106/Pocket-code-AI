// Proxy seguro: as chaves ficam como segredos do Cloudflare e nunca chegam ao navegador.
const AI = {
  gemini: { k: 'GEMINI_API_KEY' },
  groq: { k: 'GROQ_API_KEY', u: 'https://api.groq.com/openai/v1/chat/completions' },
  openrouter: { k: 'OPENROUTER_API_KEY', u: 'https://openrouter.ai/api/v1/chat/completions' },
  mistral: { k: 'MISTRAL_API_KEY', u: 'https://api.mistral.ai/v1/chat/completions' },
  cerebras: { k: 'CEREBRAS_API_KEY', u: 'https://api.cerebras.ai/v1/chat/completions' }
};
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });

export async function onRequest({ request, env, params }) {
  // Trava de segurança (fecha por padrão): senha do app (APP_PASSWORD) ou e-mail via Cloudflare Access (ALLOWED_EMAIL).
  const allow = (env.ALLOWED_EMAIL || '').trim().toLowerCase();
  const pw = (env.APP_PASSWORD || '').trim();
  let sent = '';
  try { sent = decodeURIComponent(request.headers.get('X-App-Password') || ''); } catch {}
  const eq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  const authed = (!!allow && (request.headers.get('Cf-Access-Authenticated-User-Email') || '').toLowerCase() === allow) || (!!pw && eq(sent, pw));

  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);

  if (path === 'config' && !authed) return J({ locked: true, setup: !allow && !pw });
  if (!authed) return J({ error: 'Não autorizado' }, 401);
  if (path === 'config')
    return J({ github: !!env.GITHUB_TOKEN, protected: true, ai: Object.fromEntries(Object.entries(AI).map(([n, p]) => [n, !!env[p.k]])) });

  if (path.startsWith('github/')) {
    if (!env.GITHUB_TOKEN) return J({ message: 'GITHUB_TOKEN não configurado no Cloudflare.' }, 400);
    const h = {
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      Accept: request.headers.get('Accept') || 'application/vnd.github+json',
      'User-Agent': 'pocketcode-ai',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    const ct = request.headers.get('Content-Type');
    if (ct) h['Content-Type'] = ct;
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text();
    const r = await fetch('https://api.github.com/' + path.slice(7) + url.search, { method: request.method, headers: h, body });
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'text/plain' } });
  }

  if (path === 'models') {
    const provider = url.searchParams.get('provider');
    const p = AI[provider];
    if (!p) return J({ error: 'Provedor inválido' }, 400);
    const key = env[p.k];
    if (!key) return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
    try {
      if (provider === 'gemini') {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
        const j = await r.json();
        if (!r.ok) return J({ error: j.error?.message || 'Erro ' + r.status }, r.status);
        return J({ models: (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', '')) });
      }
      const r = await fetch(p.u.replace('/chat/completions', '/models'), { headers: { Authorization: 'Bearer ' + key } });
      const j = await r.json();
      if (!r.ok) return J({ error: j.error?.message || j.message || 'Erro ' + r.status }, r.status);
      return J({ models: (j.data || []).map(m => m.id).sort() });
    } catch (e) {
      return J({ error: e.name === 'TimeoutError' ? 'O modelo demorou mais de 55s e foi cancelado. Tente outro modelo.' : String(e.message || e) }, 502);
    }
  }

  if (path === 'chat' && request.method === 'POST') {
    const { provider, model, system, messages } = await request.json();
    const p = AI[provider];
    if (!p) return J({ error: 'Provedor inválido' }, 400);
    const key = env[p.k];
    if (!key) return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
    try {
      if (provider === 'gemini') {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          signal: AbortSignal.timeout(55000),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system || '' }] },
            contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }, ...(m.images || []).map(i => ({ inlineData: { mimeType: i.mime, data: i.data } }))] }))
          })
        });
        const j = await r.json();
        if (!r.ok) return J({ error: j.error?.message || 'Erro ' + r.status }, r.status);
        return J({ text: j.candidates?.[0]?.content?.parts?.map(x => x.text || '').join('') || '(sem resposta)', cut: j.candidates?.[0]?.finishReason === 'MAX_TOKENS' });
      }
      const r = await fetch(p.u, {
        method: 'POST',
        signal: AbortSignal.timeout(55000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: system || '' }, ...messages.map(m => (m.images && m.images.length) ? { role: m.role, content: [{ type: 'text', text: m.content }, ...m.images.map(i => ({ type: 'image_url', image_url: { url: 'data:' + i.mime + ';base64,' + i.data } }))] } : { role: m.role, content: m.content })] })
      });
      const j = await r.json();
      if (!r.ok) return J({ error: j.error?.message || j.message || 'Erro ' + r.status }, r.status);
      return J({ text: j.choices?.[0]?.message?.content || '(sem resposta)', cut: j.choices?.[0]?.finish_reason === 'length' });
    } catch (e) {
      return J({ error: e.name === 'TimeoutError' ? 'O modelo demorou mais de 55s e foi cancelado. Tente outro modelo.' : String(e.message || e) }, 502);
    }
  }
  return J({ error: 'Rota não encontrada' }, 404);
}
