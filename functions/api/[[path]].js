// Proxy seguro: as chaves ficam como segredos do Cloudflare e nunca chegam ao navegador.
const AI = {
  gemini: { k: 'GEMINI_API_KEY' },
  groq: { k: 'GROQ_API_KEY', u: 'https://api.groq.com/openai/v1/chat/completions' },
  openrouter: { k: 'OPENROUTER_API_KEY', u: 'https://openrouter.ai/api/v1/chat/completions' }
};
// IAs personalizadas: o app manda o endereço e o NOME do segredo. Só vale segredo no formato CUSTOM_XXX_KEY,
// para ninguém conseguir usar o proxy para ler GITHUB_TOKEN, APP_PASSWORD etc.
const CK = /^CUSTOM_[A-Z0-9_]+_KEY$/;
function pickProv(provider, c) {
  if (provider !== 'custom') return AI[provider] ? { p: AI[provider] } : { error: 'Provedor inválido' };
  let u;
  try { u = new URL(String((c && c.u) || '')); } catch { return { error: 'Endereço da API inválido.' }; }
  if (u.protocol !== 'https:' || !u.hostname.includes('.') || /^[\d.]+$/.test(u.hostname)) return { error: 'Endereço da API inválido (use https://dominio).' };
  if (!CK.test(String((c && c.k) || ''))) return { error: 'Nome de segredo inválido (use CUSTOM_NOME_KEY).' };
  return { p: { k: c.k, u: u.href } };
}
// Identifica modelos que geram imagem/vídeo. Usa o que o provedor informa (modalidades de saída do OpenRouter,
// métodos do Gemini, "type" de algumas APIs) e, na falta disso, o nome do modelo. Não gasta cota.
const IMG = /imagen|dall-?e|flux|sdxl|stable-?diffusion|nano-banana|(^|[\/\-_.:])image([\/\-_.:\d]|$)/i;
const VID = /(^|[\/\-_.:])(veo|sora|kling|luma|runway|wan|video|hailuo|seedance|pika)([\/\-_.:\d]|$)/i;
// devolve {i:imagem, v:vídeo, c:serve para conversar} ou null se não for modelo de mídia
function media(id, m) {
  m = m || {};
  const g = m.supportedGenerationMethods || [], om = (m.architecture && m.architecture.output_modalities) || [];
  const i = IMG.test(id) || om.includes('image') || m.type === 'image';
  const v = VID.test(id) || om.includes('video') || g.includes('predictLongRunning') || m.type === 'video';
  if (!i && !v) return null;
  const c = om.length ? om.includes('text') : g.length ? g.includes('generateContent') : !(m.type === 'image' || m.type === 'video');
  return { i: +i, v: +v, c: +c };
}
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });

// Resposta em tempo real: converte o streaming do provedor em eventos simples "data: {json}":
// {t:"texto"} várias vezes, e no fim {done:true,cut:bool} (ou {error:"..."} se algo falhar).
// mt = limite de tamanho da resposta (max_tokens) para provedores no formato OpenAI. Sem ele, alguns (como a NVIDIA) usam um padrão
// pequeno, e modelos que "raciocinam" gastam tudo pensando e cortam a resposta. Se o modelo recusar o valor, tenta de novo com 4096.
async function streamChat(provider, p, key, model, system, messages, mt = 16384) {
  const ac = new AbortController();
  let idle;
  // até 125 s para chegar o 1º dado (modelos que pensam demoram; o app espera 120 s) e 55 s sem dados depois disso
  const arm = (ms = 55000) => { clearTimeout(idle); idle = setTimeout(() => ac.abort(), ms); };
  const TMO = 'O modelo demorou demais para responder e foi cancelado. Tente outro modelo.';
  arm(125000);
  let r;
  try {
    r = provider === 'gemini'
      ? await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        signal: ac.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system || '' }] },
          contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }, ...(m.images || []).map(i => ({ inlineData: { mimeType: i.mime, data: i.data } }))] }))
        })
      })
      : await fetch(p.u, {
        method: 'POST',
        signal: ac.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, stream: true, max_tokens: mt, messages: [{ role: 'system', content: system || '' }, ...messages.map(m => (m.images && m.images.length) ? { role: m.role, content: [{ type: 'text', text: m.content }, ...m.images.map(i => ({ type: 'image_url', image_url: { url: 'data:' + i.mime + ';base64,' + i.data } }))] } : { role: m.role, content: m.content })] })
      });
  } catch (e) {
    clearTimeout(idle);
    return J({ error: e.name === 'AbortError' ? TMO : String(e.message || e) }, 502);
  }
  if (!r.ok) {
    clearTimeout(idle);
    let j = {};
    try { j = await r.json(); } catch {}
    if (Array.isArray(j)) j = j[0] || {};
    const em = j.error?.message || j.message || 'Erro ' + r.status;
    if (provider !== 'gemini' && mt > 4096 && r.status === 400 && /max_tokens|max_completion|too large|exceed/i.test(em)) return streamChat(provider, p, key, model, system, messages, 4096);
    return J({ error: em }, r.status);
  }
  const enc = new TextEncoder(), dec = new TextDecoder();
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  const out = async o => { try { await w.write(enc.encode('data: ' + JSON.stringify(o) + '\n\n')); } catch {} };
  (async () => {
    let buf = '', cut = false, lastR = 0;
    try {
      const rd = r.body.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        arm();
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).replace(/\r$/, '');
          buf = buf.slice(i + 1);
          if (!line.startsWith('data:')) continue;
          const d = line.slice(5).trim();
          if (!d || d === '[DONE]') continue;
          let j;
          try { j = JSON.parse(d); } catch { continue; }
          if (j.error) throw new Error(j.error.message || JSON.stringify(j.error));
          const t = provider === 'gemini' ? (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('') : (j.choices?.[0]?.delta?.content || '');
          const fr = provider === 'gemini' ? j.candidates?.[0]?.finishReason : j.choices?.[0]?.finish_reason;
          if (t) await out({ t });
          else if (provider !== 'gemini' && (j.choices?.[0]?.delta?.reasoning_content || j.choices?.[0]?.delta?.reasoning) && Date.now() - lastR > 3000) { lastR = Date.now(); await out({ r: 1 }); } // sinal "a IA está raciocinando" (só para o app mostrar; não tem texto)
          if (fr === 'MAX_TOKENS' || fr === 'length') cut = true;
        }
      }
      await out({ done: true, cut });
    } catch (e) {
      await out({ error: e.name === 'AbortError' ? TMO : String(e.message || e) });
    } finally {
      clearTimeout(idle);
      ac.abort();
      try { await w.close(); } catch {}
    }
  })();
  return new Response(readable, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' } });
}

export async function onRequest({ request, env, params }) {
  // Trava de segurança (fecha por padrão): senha do app (APP_PASSWORD) ou e-mail via Cloudflare Access (ALLOWED_EMAIL).
  const allow = (env.ALLOWED_EMAIL || '').trim().toLowerCase();
  const pw = (env.APP_PASSWORD || '').trim();
  let sent = '';
  try { sent = decodeURIComponent(request.headers.get('X-App-Password') || ''); } catch {}
  const eq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  const emailOk = !!allow && (request.headers.get('Cf-Access-Authenticated-User-Email') || '').toLowerCase() === allow;
  const authed = emailOk || (!!pw && eq(sent, pw));

  // Limite de tentativas: 5 senhas erradas seguidas bloqueiam o IP por 15 minutos.
  // Precisa do KV ligado ao projeto com o nome LOCK. Sem ele, tudo funciona como antes (sem limite).
  if (env.LOCK && pw && sent && !emailOk) {
    const MAX = 5, WAIT = 900;
    const lk = 'fail:' + (request.headers.get('CF-Connecting-IP') || 'desconhecido');
    let n = 0;
    try { n = parseInt(await env.LOCK.get(lk), 10) || 0; } catch {}
    if (n >= MAX) return J({ error: 'Muitas tentativas de senha. Espere 15 minutos e tente de novo.' }, 429);
    try {
      if (!authed) await env.LOCK.put(lk, String(n + 1), { expirationTtl: WAIT });
      else if (n > 0) await env.LOCK.delete(lk);
    } catch {}
  }

  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);

  if (path === 'config' && !authed) return J({ locked: true, setup: !allow && !pw });
  if (!authed) return J({ error: 'Não autorizado' }, 401);
  if (path === 'config')
    return J({ github: !!env.GITHUB_TOKEN, protected: true, image: !!env.AI, ai: Object.fromEntries(Object.entries(AI).map(([n, p]) => [n, !!env[p.k]])), custom: Object.keys(env).filter(k => CK.test(k) && env[k]) });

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
    const rh = { 'Content-Type': r.headers.get('Content-Type') || 'text/plain' };
    const ex = r.headers.get('github-authentication-token-expiration');
    if (ex) rh['X-Token-Expiry'] = ex;
    return new Response(r.body, { status: r.status, headers: rh });
  }

  if (path === 'models') {
    const provider = url.searchParams.get('provider');
    const pr = pickProv(provider, { u: url.searchParams.get('u'), k: url.searchParams.get('k') });
    if (pr.error) return J({ error: pr.error }, 400);
    const p = pr.p;
    const key = env[p.k];
    if (!key) return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
    try {
      if (provider === 'gemini') {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
        const j = await r.json();
        if (!r.ok) return J({ error: j.error?.message || 'Erro ' + r.status }, r.status);
        const ms = (j.models || []).filter(m => { const g = m.supportedGenerationMethods || []; return g.includes('generateContent') || (/imagen|veo/i.test(m.name) && (g.includes('predict') || g.includes('predictLongRunning'))); });
        const info = {};
        ms.forEach(m => { const id = m.name.replace('models/', ''), x = media(id, m); if (x) info[id] = x; });
        return J({ models: ms.map(m => m.name.replace('models/', '')), info });
      }
      const r = await fetch(p.u.replace('/chat/completions', '/models'), { headers: { Authorization: 'Bearer ' + key } });
      const j = await r.json();
      if (!r.ok) return J({ error: j.error?.message || j.message || 'Erro ' + r.status }, r.status);
      const info = {};
      (j.data || []).forEach(m => { const x = media(m.id, m); if (x) info[m.id] = x; });
      return J({ models: (j.data || []).map(m => m.id).sort(), info });
    } catch (e) {
      return J({ error: e.name === 'TimeoutError' ? 'O modelo demorou mais de 55s e foi cancelado. Tente outro modelo.' : String(e.message || e) }, 502);
    }
  }

  if (path === 'chat' && request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return J({ error: 'Pedido inválido.' }, 400); }
    const { provider, model, system, messages, stream, custom } = body || {};
    if (!Array.isArray(messages)) return J({ error: 'Pedido inválido: faltam as mensagens.' }, 400);
    const pr = pickProv(provider, custom);
    if (pr.error) return J({ error: pr.error }, 400);
    const p = pr.p;
    const key = env[p.k];
    if (!key) return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
    if (stream) return streamChat(provider, p, key, model, system, messages);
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
  // Gerar imagem (Cloudflare Workers AI, binding "AI"). Grátis até 10.000 neurons por dia.
  if (path === 'image' && request.method === 'POST') {
    if (!env.AI) return J({ error: 'Geração de imagem não está ligada. No Cloudflare: Workers e Pages → seu projeto → Configurações → Bindings → Adicionar → Workers AI, com o nome AI. Depois faça um novo deploy.' }, 400);
    let b = {};
    try { b = await request.json(); } catch {}
    const prompt = String((b && b.prompt) || '').trim().slice(0, 2000);
    if (!prompt) return J({ error: 'Descreva a imagem.' }, 400);
    const steps = Math.min(8, Math.max(1, parseInt(b.steps, 10) || 4));
    try {
      const r = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt, steps });
      const img = r && r.image;
      if (!img || typeof img !== 'string') return J({ error: 'O modelo não devolveu imagem. Tente de novo ou mude o pedido.' }, 502);
      return J({ image: img, mime: img.startsWith('iVBOR') ? 'image/png' : 'image/jpeg' });
    } catch (e) {
      const m = String((e && e.message) || e);
      if (/3036|neuron|allocation|daily|quota/i.test(m)) return J({ error: 'A cota grátis de imagens de hoje acabou. Ela volta às 00:00 UTC (21h no horário de Brasília).' }, 429);
      if (/3040|capacity|overload/i.test(m)) return J({ error: 'O Cloudflare está sem capacidade agora. Tente de novo em alguns segundos.' }, 503);
      if (/flag|nsfw|safety|moderat/i.test(m)) return J({ error: 'O pedido foi recusado pelo filtro de segurança. Mude a descrição.' }, 400);
      return J({ error: 'Falha ao gerar a imagem: ' + m }, 502);
    }
  }
  return J({ error: 'Rota não encontrada' }, 404);
}
