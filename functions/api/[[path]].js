// Proxy seguro: as chaves ficam como segredos do Cloudflare e nunca chegam ao navegador.
const GEM = 'https://generativelanguage.googleapis.com/v1beta';
// Formato (f) = como a IA espera a conversa e devolve a resposta; autenticação (a) = como a chave viaja no pedido.
// As listas são fechadas: o app só escolhe entre estas opções, nunca manda nome de cabeçalho livre.
const FMTS = ['openai', 'anthropic', 'gemini', 'cohere'];
const AUTHS = ['bearer', 'x-api-key', 'x-goog-api-key', 'api-key'];
const AUTH_PADRAO = {
  openai: 'bearer',
  anthropic: 'x-api-key',
  gemini: 'x-goog-api-key',
  cohere: 'bearer'
};
const AI = {
  gemini: { k: 'GEMINI_API_KEY', f: 'gemini', a: 'x-goog-api-key' },
  groq: {
    k: 'GROQ_API_KEY',
    u: 'https://api.groq.com/openai/v1/chat/completions',
    f: 'openai',
    a: 'bearer'
  },
  openrouter: {
    k: 'OPENROUTER_API_KEY',
    u: 'https://openrouter.ai/api/v1/chat/completions',
    f: 'openai',
    a: 'bearer'
  }
};
// IAs personalizadas: o app manda o endereço, o NOME do segredo, o formato e o tipo de autenticação. Só vale segredo no formato
// CUSTOM_XXX_KEY, para ninguém conseguir usar o proxy para ler GITHUB_TOKEN, APP_PASSWORD etc.
const CK = /^CUSTOM_[A-Z0-9_]+_KEY$/;
// Domínios liberados para IAs personalizadas. Sem isso, quem tivesse a senha do app poderia mandar a chave de uma IA para um servidor
// qualquer. Nome começando com ponto vale para todos os subdomínios. Para liberar outro domínio, crie no Cloudflare a variável
// CUSTOM_HOSTS (texto comum) com os domínios separados por vírgula, ex.: api.exemplo.com, *.minhaia.com.
const HOSTS_PADRAO = [
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'api.deepseek.com',
  'api.x.ai',
  'api.mistral.ai',
  'codestral.mistral.ai',
  'api.together.xyz',
  'api.together.ai',
  'api.perplexity.ai',
  'api.cohere.com',
  'api.cohere.ai',
  'api.groq.com',
  'openrouter.ai',
  'integrate.api.nvidia.com',
  'api.cerebras.ai',
  'api.fireworks.ai',
  'api.sambanova.ai',
  'api.deepinfra.com',
  'api.moonshot.ai',
  'api.hyperbolic.xyz',
  'router.huggingface.co',
  '.openai.azure.com',
  '.cognitiveservices.azure.com',
  '.services.ai.azure.com'
];
function hostsExtra(env) {
  return String((env && env.CUSTOM_HOSTS) || '')
    .toLowerCase()
    .split(/[\s,;]+/)
    .map(h =>
      h
        .replace(/^https?:\/\//, '')
        .replace(/[\/:].*$/, '')
        .replace(/^\*\./, '.')
    )
    .filter(Boolean);
}
const hostsLiberados = env => [...HOSTS_PADRAO, ...hostsExtra(env)];
function hostOk(host, env) {
  host = String(host).toLowerCase();
  return hostsLiberados(env).some(h =>
    h.startsWith('.') ? host.endsWith(h) && host.length > h.length : host === h
  );
}
function pickProv(provider, c, env) {
  if (provider !== 'custom')
    return AI[provider] ? { p: AI[provider] } : { error: 'Provedor inválido' };
  let u;
  try {
    u = new URL(String((c && c.u) || ''));
  } catch {
    return { error: 'Endereço da API inválido.' };
  }
  if (u.protocol !== 'https:' || !u.hostname.includes('.') || /^[\d.]+$/.test(u.hostname))
    return { error: 'Endereço da API inválido (use https://dominio).' };
  if (!hostOk(u.hostname, env))
    return {
      error:
        'Domínio não liberado para IAs personalizadas: ' +
        u.hostname +
        '. No Cloudflare, crie a variável CUSTOM_HOSTS com esse domínio (veja o GUIA-COMPLETO.md) e faça novo deploy.'
    };
  if (!CK.test(String((c && c.k) || '')))
    return { error: 'Nome de segredo inválido (use CUSTOM_NOME_KEY).' };
  const f = (c && c.f) || 'openai';
  if (!FMTS.includes(f)) return { error: 'Formato de IA inválido.' };
  const a = (c && c.a) || AUTH_PADRAO[f];
  if (!AUTHS.includes(a)) return { error: 'Tipo de autenticação inválido.' };
  return { p: { k: c.k, u: u.href, f, a } };
}
// Cabeçalhos do pedido: a chave vai no cabeçalho escolhido (p.a); a Anthropic ainda exige a versão da API.
function hdrs(p, key) {
  const h = { 'Content-Type': 'application/json' };
  if (p.a === 'x-api-key') h['x-api-key'] = key;
  else if (p.a === 'x-goog-api-key') h['x-goog-api-key'] = key;
  else if (p.a === 'api-key') h['api-key'] = key;
  else h.Authorization = 'Bearer ' + key;
  if (p.f === 'anthropic') h['anthropic-version'] = '2023-06-01';
  return h;
}
// Monta endereço e corpo do pedido de conversa em cada formato. messages = [{role, content, images?}]
function buildReq(p, model, system, messages, stream, mt) {
  const imgs = m => m.images || [];
  const oa = m =>
    imgs(m).length
      ? {
          role: m.role,
          content: [
            { type: 'text', text: m.content },
            ...imgs(m).map(i => ({
              type: 'image_url',
              image_url: { url: 'data:' + i.mime + ';base64,' + i.data }
            }))
          ]
        }
      : { role: m.role, content: m.content };
  if (p.f === 'gemini') {
    return {
      url: `${(p.u || GEM).replace(/\/+$/, '')}/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
      body: {
        systemInstruction: { parts: [{ text: system || '' }] },
        contents: messages.map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [
            { text: m.content },
            ...imgs(m).map(i => ({ inlineData: { mimeType: i.mime, data: i.data } }))
          ]
        }))
      }
    };
  }
  if (p.f === 'anthropic') {
    // a Anthropic exige que a conversa comece pelo usuário e recusa texto vazio
    let ms = messages.filter(m => m.content || imgs(m).length);
    while (ms.length && ms[0].role !== 'user') ms = ms.slice(1);
    const body = {
      model,
      max_tokens: mt,
      messages: ms.map(m => ({
        role: m.role,
        content: imgs(m).length
          ? [
              ...imgs(m).map(i => ({
                type: 'image',
                source: { type: 'base64', media_type: i.mime, data: i.data }
              })),
              ...(m.content ? [{ type: 'text', text: m.content }] : [])
            ]
          : m.content
      }))
    };
    if (system) body.system = system;
    if (stream) body.stream = true;
    return { url: p.u, body };
  }
  if (p.f === 'cohere') {
    return {
      url: p.u,
      body: {
        model,
        ...(stream ? { stream: true } : {}),
        messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages.map(oa)]
      }
    };
  }
  return {
    url: p.u,
    body: {
      model,
      ...(stream ? { stream: true, max_tokens: mt } : {}),
      messages: [{ role: 'system', content: system || '' }, ...messages.map(oa)]
    }
  };
}
// Lê um evento do streaming: devolve {t: texto, rt: texto do raciocínio (quando o provedor manda), r: "raciocinando", cut: resposta cortada}
function evText(f, j) {
  if (f === 'gemini') {
    const c = j.candidates?.[0];
    return {
      t: (c?.content?.parts || [])
        .filter(x => !x.thought)
        .map(x => x.text || '')
        .join(''),
      rt: (c?.content?.parts || [])
        .filter(x => x.thought)
        .map(x => x.text || '')
        .join(''),
      cut: c?.finishReason === 'MAX_TOKENS',
      fr: c?.finishReason || j.promptFeedback?.blockReason || ''
    };
  }
  if (f === 'anthropic') {
    const d = j.delta || {},
      cd = j.type === 'content_block_delta';
    return {
      t: cd && d.type === 'text_delta' ? d.text || '' : '',
      rt: cd && d.type === 'thinking_delta' ? d.thinking || '' : '',
      r: cd && d.type === 'thinking_delta',
      cut: j.type === 'message_delta' && d.stop_reason === 'max_tokens'
    };
  }
  if (f === 'cohere')
    return {
      t: j.type === 'content-delta' ? j.delta?.message?.content?.text || '' : '',
      cut: j.type === 'message-end' && j.delta?.finish_reason === 'MAX_TOKENS'
    };
  const c = j.choices?.[0] || {},
    d = c.delta || {};
  const rt = d.reasoning_content ?? d.reasoning;
  return {
    t: d.content || '',
    rt: typeof rt === 'string' ? rt : '',
    r: !!rt,
    cut: c.finish_reason === 'length',
    fr: c.finish_reason || ''
  };
}
// Lê a resposta inteira (sem streaming): devolve {t: texto, cut}
function fullText(f, j) {
  if (f === 'gemini') {
    const c = j.candidates?.[0];
    return {
      t: c?.content?.parts?.map(x => x.text || '').join('') || '',
      cut: c?.finishReason === 'MAX_TOKENS'
    };
  }
  if (f === 'anthropic')
    return {
      t: (j.content || [])
        .filter(x => x.type === 'text')
        .map(x => x.text || '')
        .join(''),
      cut: j.stop_reason === 'max_tokens'
    };
  if (f === 'cohere')
    return {
      t: (j.message?.content || []).map(x => x.text || '').join(''),
      cut: j.finish_reason === 'MAX_TOKENS'
    };
  return {
    t: j.choices?.[0]?.message?.content || '',
    cut: j.choices?.[0]?.finish_reason === 'length'
  };
}
// Endereço da lista de modelos de cada formato (derivado do endereço de conversa)
function modelsUrl(p) {
  if (p.f === 'gemini') return (p.u || GEM).replace(/\/+$/, '') + '/models?pageSize=200';
  if (p.f === 'anthropic') return p.u.replace(/\/messages\/?$/, '/models') + '?limit=1000';
  if (p.f === 'cohere') return p.u.replace(/\/v2\/chat\/?$/, '/v1/models') + '?endpoint=chat';
  return p.u.replace('/chat/completions', '/models');
}
// Identifica modelos que geram imagem/vídeo. Usa o que o provedor informa (modalidades de saída do OpenRouter,
// métodos do Gemini, "type" de algumas APIs) e, na falta disso, o nome do modelo. Não gasta cota.
const IMG =
  /imagen|dall-?e|flux|sdxl|stable-?diffusion|nano-banana|(^|[\/\-_.:])image([\/\-_.:\d]|$)/i;
const VID =
  /(^|[\/\-_.:])(veo|sora|kling|luma|runway|wan|video|hailuo|seedance|pika)([\/\-_.:\d]|$)/i;
// devolve {i:imagem, v:vídeo, c:serve para conversar} ou null se não for modelo de mídia
function media(id, m) {
  m = m || {};
  const g = m.supportedGenerationMethods || [],
    om = (m.architecture && m.architecture.output_modalities) || [];
  const i = IMG.test(id) || om.includes('image') || m.type === 'image';
  const v =
    VID.test(id) || om.includes('video') || g.includes('predictLongRunning') || m.type === 'video';
  if (!i && !v) return null;
  const c = om.length
    ? om.includes('text')
    : g.length
      ? g.includes('generateContent')
      : !(m.type === 'image' || m.type === 'video');
  return { i: +i, v: +v, c: +c };
}
// Livre ou pago, pelo preço que o provedor informa (OpenRouter manda pricing.prompt e pricing.completion em texto, "0" = grátis).
// 1 = livre, 0 = pago, null = o provedor não informa (Gemini, Groq…).
function preco(m) {
  const p = m && m.pricing;
  if (!p || typeof p !== 'object') return null;
  const v = [p.prompt, p.completion].map(x =>
    x === undefined || x === null || x === '' ? NaN : Number(x)
  );
  if (v.some(isNaN)) return null;
  return v.every(x => x === 0) ? 1 : 0;
}
// Informação extra de um modelo para o menu: imagem/vídeo/conversa (media) e livre/pago (g). null = nada a dizer.
// Janela de contexto do modelo em tokens (o app usa para decidir quanto de cada arquivo mandar), ou 0 se o provedor não informa.
// Gemini: inputTokenLimit; OpenRouter, Cohere e outros: context_length; Groq: context_window; Mistral: max_context_length;
// Anthropic: max_input_tokens. Valores absurdos (fora de 1 mil a 10 milhões) são ignorados.
function janela(m) {
  m = m || {};
  const v =
    +(
      m.inputTokenLimit ||
      m.context_length ||
      m.context_window ||
      m.max_context_length ||
      m.max_input_tokens ||
      (m.top_provider && m.top_provider.context_length)
    ) || 0;
  return v >= 1000 && v <= 1e7 ? Math.round(v) : 0;
}
function infoDe(id, m) {
  const x = media(id, m) || {},
    g = preco(m),
    ctx = janela(m);
  if (g !== null) x.g = g;
  if (ctx) x.ctx = ctx;
  return Object.keys(x).length ? x : null;
}
const J = (o, s = 200, h = {}) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { 'Content-Type': 'application/json', ...h }
  });

// Resposta em tempo real: converte o streaming do provedor em eventos simples "data: {json}":
// {t:"texto"} várias vezes, e no fim {done:true,cut:bool} (ou {error:"..."} se algo falhar).
// mt = limite de tamanho da resposta (max_tokens) para os formatos OpenAI e Anthropic. Sem ele, alguns (como a NVIDIA) usam um padrão
// pequeno, e modelos que "raciocinam" gastam tudo pensando e cortam a resposta. Se o modelo recusar o valor, tenta de novo com 4096.
async function streamChat(p, key, model, system, messages, mt = 16384) {
  const ac = new AbortController();
  let idle;
  // até 125 s para chegar o 1º dado (modelos que pensam demoram; o app espera 120 s) e 55 s sem dados depois disso
  const arm = (ms = 55000) => {
    clearTimeout(idle);
    idle = setTimeout(() => ac.abort(), ms);
  };
  const TMO = 'O modelo demorou demais para responder e foi cancelado. Tente outro modelo.';
  arm(125000);
  let r;
  try {
    const q = buildReq(p, model, system, messages, true, mt);
    r = await fetch(q.url, {
      method: 'POST',
      redirect: 'manual',
      signal: ac.signal,
      headers: hdrs(p, key),
      body: JSON.stringify(q.body)
    });
  } catch (e) {
    clearTimeout(idle);
    return J({ error: e.name === 'AbortError' ? TMO : String(e.message || e) }, 502);
  }
  if (!r.ok) {
    clearTimeout(idle);
    let j = {};
    try {
      j = await r.json();
    } catch {}
    if (Array.isArray(j)) j = j[0] || {};
    const em = j.error?.message || j.message || 'Erro ' + r.status;
    if (
      (p.f === 'openai' || p.f === 'anthropic') &&
      mt > 4096 &&
      r.status === 400 &&
      /max_tokens|max_completion|too large|exceed/i.test(em)
    )
      return streamChat(p, key, model, system, messages, 4096);
    return J({ error: em }, r.status);
  }
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  const out = async o => {
    try {
      await w.write(enc.encode('data: ' + JSON.stringify(o) + '\n\n'));
    } catch {}
  };
  (async () => {
    let buf = '',
      cut = false,
      lastR = 0,
      fr = '';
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
          try {
            j = JSON.parse(d);
          } catch {
            continue;
          }
          if (j.error) throw new Error(j.error.message || JSON.stringify(j.error));
          const e = evText(p.f, j);
          if (e.t) await out({ t: e.t });
          if (e.rt)
            await out({ rt: e.rt }); // texto do raciocínio: o app mostra no bloco "💭 Pensando", fora da resposta
          else if (!e.t && e.r && Date.now() - lastR > 3000) {
            lastR = Date.now();
            await out({ r: 1 });
          } // sinal "a IA está raciocinando" (só para o app mostrar; não tem texto)
          if (e.cut) cut = true;
          if (e.fr) fr = String(e.fr).slice(0, 40); // motivo do fim (STOP, MAX_TOKENS, SAFETY…): o app mostra quando a resposta vem vazia
        }
      }
      await out({ done: true, cut, ...(fr ? { fr } : {}) });
    } catch (e) {
      await out({ error: e.name === 'AbortError' ? TMO : String(e.message || e) });
    } finally {
      clearTimeout(idle);
      ac.abort();
      try {
        await w.close();
      } catch {}
    }
  })();
  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform'
    }
  });
}

// ---------- GitHub: lista fechada do que o app faz ----------
// O proxy usa o seu token, então só repassa as chamadas que o app realmente usa (método + caminho). Todo o resto (apagar repositório,
// mudar configurações, colaboradores, segredos, webhooks...) é recusado com 403. Se criar uma função nova que chame outra rota, acrescente-a aqui.
const GHR = 'repos/[\\w.-]+/[\\w.-]+';
const GH_ROTAS = Object.fromEntries(
  Object.entries({
    GET: [
      'user',
      'user/repos',
      GHR,
      GHR + '/branches',
      GHR + '/git/trees/.+',
      GHR + '/contents/.+',
      GHR + '/git/ref/heads/.+',
      GHR + '/git/commits/[0-9a-f]{7,40}',
      GHR + '/pulls',
      GHR + '/pulls/\\d+',
      GHR + '/pulls/\\d+/files',
      GHR + '/pages',
      GHR + '/actions/runs/\\d+',
      GHR + '/actions/runs/\\d+/jobs',
      GHR + '/actions/jobs/\\d+/logs',
      GHR + '/actions/workflows/[\\w.-]+',
      GHR + '/actions/workflows/[\\w.-]+/runs'
    ],
    POST: [
      'user/repos',
      GHR + '/git/trees',
      GHR + '/git/commits',
      GHR + '/git/refs',
      GHR + '/git/blobs',
      GHR + '/pulls',
      GHR + '/pages',
      GHR + '/actions/workflows/[\\w.-]+/dispatches'
    ],
    PUT: [GHR + '/contents/.+', GHR + '/pulls/\\d+/merge'],
    PATCH: [GHR + '/git/refs/heads/.+', GHR + '/pulls/\\d+'],
    // main/master nunca são apagadas por aqui; a branch principal de verdade (qualquer nome) é conferida no GitHub antes de apagar (refApagada)
    DELETE: [GHR + '/git/refs/heads/(?!(?:main|master)$).+']
  }).map(([m, l]) => [m, l.map(x => new RegExp('^(?:' + x + ')$'))])
);
function ghPermitido(method, sub) {
  const l = GH_ROTAS[method === 'HEAD' ? 'GET' : method];
  return !!l && l.some(r => r.test(sub));
}
// true se o corpo de um PATCH pede force (qualquer valor "verdadeiro", como o GitHub aceitaria)
const temForce = j => !!j && typeof j === 'object' && !Array.isArray(j) && !!j.force;
// DELETE de branch: devolve {repo:'dono/nome', branch:'nome-da-branch'} (já decodificado) ou null se o caminho não for de branch
function refApagada(sub) {
  const m = /^repos\/([\w.-]+\/[\w.-]+)\/git\/refs\/heads\/(.+)$/.exec(sub);
  if (!m) return null;
  try {
    return { repo: m[1], branch: decodeURIComponent(m[2]) };
  } catch {
    return null;
  }
}
// Chamada ao GitHub seguindo os redirecionamentos à mão (até 3). O token (Authorization) só vai para o próprio api.github.com:
// o log do Actions, por exemplo, redireciona para um endereço temporário de outro domínio, que já traz a permissão no próprio link,
// e não deve receber o token. Só https. 301/302/303 viram GET sem corpo (como o navegador faz); 307/308 repetem o pedido.
const GH_API = 'api.github.com',
  GH_SALTOS = 3;
async function ghBuscar(url, init, h) {
  let r = await fetch(url, { ...init, headers: h, redirect: 'manual' });
  for (let n = 0; n < GH_SALTOS; n++) {
    const onde = r.headers.get('Location');
    if (r.status < 300 || r.status > 399 || !onde) return r;
    let dest;
    try {
      dest = new URL(onde, url);
    } catch {
      return r;
    }
    if (dest.protocol !== 'https:') return r;
    const repete = r.status === 307 || r.status === 308,
      cab = { ...h };
    if (dest.hostname !== GH_API) {
      delete cab.Authorization;
      delete cab['X-GitHub-Api-Version'];
    }
    if (!repete) delete cab['Content-Type'];
    url = dest.href;
    r = await fetch(url, {
      method: repete ? init.method || 'GET' : 'GET',
      headers: cab,
      body: repete ? init.body : undefined,
      redirect: 'manual'
    });
  }
  return r;
}
// Caminho cru depois de /api/github/ (sem decodificar), recusando trechos vazios, "." e ".." e barras escondidas (%2F)
function ghCaminho(pn) {
  const m = /^\/api\/github\/(.+)$/.exec(pn);
  if (!m) return null;
  for (const s of m[1].split('/')) {
    let d;
    try {
      d = decodeURIComponent(s);
    } catch {
      return null;
    }
    if (!s || d === '.' || d === '..' || /[\\\/\x00-\x1f]/.test(d)) return null;
  }
  return m[1];
}

// ---------- Sessão por cookie ----------
// Depois de acertar a senha em POST /api/login, o servidor entrega um cookie HttpOnly (o JavaScript do app não consegue ler) assinado
// com HMAC-SHA256. Dura 30 dias. A chave da assinatura vem de chaveSessao(): com SESSION_SECRET (32+ caracteres, texto aleatório) ela é
// SESSION_SECRET + APP_PASSWORD, então quem copiar um cookie não consegue descobrir a senha por tentativa offline (falta o segredo) e
// trocar a APP_PASSWORD ou o SESSION_SECRET encerra todas as sessões. Sem SESSION_SECRET (ou com menos de 32 caracteres) a chave é só a
// APP_PASSWORD, como nas versões antigas: funciona, mas uma senha curta pode ser adivinhada a partir de um cookie copiado.
const SESS = 'pc_session',
  SESS_DIAS = 30,
  SEG_MIN = 32;
const segredoSessao = env => String((env && env.SESSION_SECRET) || '').trim();
const chaveSessao = (env, pw) => {
  const s = segredoSessao(env);
  return s.length >= SEG_MIN ? s + '\n' + pw : pw;
};
// estado do SESSION_SECRET para o painel do app: 'ok' (em uso), 'curto' (existe mas tem menos de 32 caracteres, ignorado) ou 'nenhum'
const estadoSegredo = env => {
  const n = segredoSessao(env).length;
  return n >= SEG_MIN ? 'ok' : n ? 'curto' : 'nenhum';
};
const eq = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
async function assina(pw, msg) {
  const te = new TextEncoder();
  const k = await crypto.subtle.importKey(
    'raw',
    te.encode(pw),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, te.encode(msg)))]
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');
}
// Formatos do cookie: "validade.assinatura" (antigo, sem id) ou "validade.id.assinatura" (com id, desde a lista de aparelhos).
// O id (16 letras hex, sorteado no login) identifica a sessão no KV (sess:<id>), para listar e encerrar aparelhos à distância.
async function novaSessao(pw, id) {
  const exp = Date.now() + SESS_DIAS * 864e5;
  if (!id) return exp + '.' + (await assina(pw, 'pc1.' + exp));
  return exp + '.' + id + '.' + (await assina(pw, 'pc2.' + exp + '.' + id));
}
// {exp, id} se o cookie é válido (assinatura certa e dentro da validade); id = null no formato antigo. Senão null.
async function lerSessao(c, pw) {
  let m = /^(\d{10,16})\.([0-9a-f]{64})$/.exec(c || '');
  if (m)
    return +m[1] > Date.now() && eq(m[2], await assina(pw, 'pc1.' + m[1]))
      ? { exp: +m[1], id: null }
      : null;
  m = /^(\d{10,16})\.([0-9a-f]{16})\.([0-9a-f]{64})$/.exec(c || '');
  if (m)
    return +m[1] > Date.now() && eq(m[3], await assina(pw, 'pc2.' + m[1] + '.' + m[2]))
      ? { exp: +m[1], id: m[2] }
      : null;
  return null;
}
async function sessaoOk(c, pw) {
  return !!(await lerSessao(c, pw));
}

// ---------- Aparelhos conectados (precisa do KV LOCK; sem ele, as sessões valem só pela assinatura, como antes) ----------
// sess:<id> = {c: criada, u: último uso, a: aparelho, p: país}, com validade de 30 dias. Apagar a chave encerra a sessão
// (o Cloudflare espalha a mudança em até ~1 minuto). sess-corte = hora do "encerrar os outros": cookies do formato antigo
// (sem id) criados antes dela deixam de valer. KV fora do ar (erro ao ler ou gravar): vale só a assinatura do cookie, como sem KV,
// igual ao limite de tentativas (o app não fica inacessível por uma falha do Cloudflare; o cookie continua exigindo a senha certa).
const SESS_KV = 'sess:',
  SESS_CORTE = 'sess-corte',
  SESS_TOQUE = 3600e3;
const novoId = () =>
  [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');
function aparelhoDe(request) {
  const ua = request.headers.get('User-Agent') || '';
  const so = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iPhone/iPad'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X/.test(ua)
          ? 'Mac'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Outro';
  const nav = /EdgA?\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /OPR\//.test(ua)
          ? 'Opera'
          : /CriOS|Chrome/.test(ua)
            ? 'Chrome'
            : /Safari/.test(ua)
              ? 'Safari'
              : 'navegador';
  return so + ' · ' + nav;
}
async function criaSessao(env, request, chave) {
  if (!env.LOCK) return novaSessao(chave);
  const id = novoId(),
    agora = Date.now();
  const p = (request.headers.get('CF-IPCountry') || '').slice(0, 2);
  try {
    await env.LOCK.put(
      SESS_KV + id,
      JSON.stringify({ c: agora, u: agora, a: aparelhoDe(request), p }),
      { expirationTtl: SESS_DIAS * 86400 }
    );
  } catch {
    return novaSessao(chave);
  }
  return novaSessao(chave, id);
}
// a sessão do pedido, já conferida no KV: {exp, id, dados} ou null
async function sessaoDoPedido(env, request, chave) {
  const s = await lerSessao(cookieDe(request, SESS), chave);
  if (!s || !env.LOCK) return s;
  try {
    if (!s.id) {
      const corte = +(await env.LOCK.get(SESS_CORTE)) || 0;
      return corte && s.exp - SESS_DIAS * 864e5 <= corte ? null : s; // <= : cookie criado no mesmo milissegundo do corte também cai
    }
    const v = await env.LOCK.get(SESS_KV + s.id);
    if (!v) return null;
    const dados = JSON.parse(v);
    if (Date.now() - (dados.u || 0) > SESS_TOQUE) {
      dados.u = Date.now();
      await env.LOCK.put(SESS_KV + s.id, JSON.stringify(dados), {
        expirationTtl: Math.max(60, Math.round((s.exp - Date.now()) / 1000))
      });
    }
    return { ...s, dados };
  } catch {
    return s;
  }
}
async function listaSessoes(env, atual) {
  const r = await env.LOCK.list({ prefix: SESS_KV, limit: 100 });
  const out = [];
  for (const k of r.keys) {
    let d = {};
    try {
      d = JSON.parse((await env.LOCK.get(k.name)) || '{}');
    } catch {}
    const id = k.name.slice(SESS_KV.length);
    out.push({
      id,
      criada: d.c || 0,
      uso: d.u || 0,
      aparelho: d.a || '?',
      pais: d.p || '',
      atual: id === atual
    });
  }
  return out.sort((a, b) => b.atual - a.atual || b.uso - a.uso);
}
function cookieDe(request, nome) {
  for (const p of (request.headers.get('Cookie') || '').split(';')) {
    const i = p.indexOf('=');
    if (i > 0 && p.slice(0, i).trim() === nome) return p.slice(i + 1).trim();
  }
  return '';
}
const setCookie = (v, age) =>
  SESS + '=' + v + '; Path=/api; Max-Age=' + age + '; HttpOnly; Secure; SameSite=Strict';

// Limite de tentativas: 5 senhas erradas seguidas bloqueiam o IP por 15 minutos.
// Precisa do KV ligado ao projeto com o nome LOCK. Sem ele, tudo funciona como antes (sem limite). ok = a senha desta tentativa estava certa.
async function limite(env, request, ok) {
  if (!env.LOCK) return null;
  const MAX = 5,
    WAIT = 900;
  const lk = 'fail:' + (request.headers.get('CF-Connecting-IP') || 'desconhecido');
  let n = 0;
  try {
    n = parseInt(await env.LOCK.get(lk), 10) || 0;
  } catch {}
  if (n >= MAX)
    return J({ error: 'Muitas tentativas de senha. Espere 15 minutos e tente de novo.' }, 429);
  try {
    if (!ok) await env.LOCK.put(lk, String(n + 1), { expirationTtl: WAIT });
    else if (n > 0) await env.LOCK.delete(lk);
  } catch {}
  return null;
}

export async function onRequest({ request, env, params }) {
  // Trava de segurança (fecha por padrão): só entra quem tem a sessão por cookie criada em POST /api/login com a senha do app (APP_PASSWORD).
  // Não existem outras portas: o cabeçalho antigo X-App-Password e o e-mail do Cloudflare Access (ALLOWED_EMAIL) foram removidos. O e-mail
  // vinha num cabeçalho comum (Cf-Access-Authenticated-User-Email), que qualquer um pode mandar se o Access não estiver mesmo na frente do app.
  const pw = (env.APP_PASSWORD || '').trim();
  const chave = chaveSessao(env, pw);
  const sessao = pw ? await sessaoDoPedido(env, request, chave) : null;
  const authed = !!sessao;

  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);

  // Login e saída da sessão (não exigem estar autenticado)
  if (path === 'login' && request.method === 'POST') {
    if (!pw)
      return J({ error: 'Defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy.' }, 400);
    let b = {};
    try {
      b = await request.json();
    } catch {}
    const ok = eq(String((b && b.password) || '').trim(), pw);
    const lim = await limite(env, request, ok);
    if (lim) return lim;
    if (!ok) return J({ error: 'Senha incorreta.' }, 401);
    return J({ ok: true }, 200, {
      'Set-Cookie': setCookie(await criaSessao(env, request, chave), SESS_DIAS * 86400),
      'Cache-Control': 'no-store'
    });
  }
  if (path === 'logout' && request.method === 'POST') {
    if (sessao && sessao.id && env.LOCK)
      try {
        await env.LOCK.delete(SESS_KV + sessao.id);
      } catch {}
    return J({ ok: true }, 200, { 'Set-Cookie': setCookie('', 0), 'Cache-Control': 'no-store' });
  }

  if (path === 'config' && !authed) return J({ locked: true, setup: !pw });
  if (!authed) return J({ error: 'Não autorizado' }, 401);
  // O cookie é enviado sozinho pelo navegador: para mudar algo (POST, PUT...) o app precisa mandar este cabeçalho,
  // que um site de fora não consegue incluir.
  if (
    !['GET', 'HEAD'].includes(request.method) &&
    request.headers.get('X-Requested-With') !== 'PocketCode'
  )
    return J(
      {
        error: 'Pedido recusado: falta o cabeçalho do app. Atualize a página (🔄) e tente de novo.'
      },
      403
    );
  // Aparelhos conectados: listar, encerrar um, encerrar todos os outros
  if (path === 'sessoes' && request.method === 'GET') {
    if (!env.LOCK) return J({ kv: false, sessoes: [] });
    try {
      return J({ kv: true, antiga: !sessao.id, sessoes: await listaSessoes(env, sessao.id) });
    } catch (e) {
      return J({ error: 'Não consegui ler as sessões no KV: ' + String(e.message || e) }, 502);
    }
  }
  if (path === 'sessoes/encerrar' && request.method === 'POST') {
    if (!env.LOCK)
      return J({ error: 'Ligue o KV LOCK no Cloudflare para encerrar sessões à distância.' }, 400);
    let b = {};
    try {
      b = await request.json();
    } catch {}
    const id = String((b && b.id) || '');
    if (!/^[0-9a-f]{16}$/.test(id)) return J({ error: 'Sessão inválida.' }, 400);
    await env.LOCK.delete(SESS_KV + id);
    const minha = id === sessao.id;
    return J({ ok: true, minha }, 200, minha ? { 'Set-Cookie': setCookie('', 0) } : {});
  }
  if (path === 'sessoes/outras' && request.method === 'POST') {
    if (!env.LOCK)
      return J({ error: 'Ligue o KV LOCK no Cloudflare para encerrar sessões à distância.' }, 400);
    const agora = Date.now();
    let n = 0;
    for (const x of await listaSessoes(env, sessao.id))
      if (!x.atual) {
        await env.LOCK.delete(SESS_KV + x.id);
        n++;
      }
    await env.LOCK.put(SESS_CORTE, String(agora), { expirationTtl: SESS_DIAS * 86400 });
    // quem está com cookie antigo (sem id) ganha um novo, para não cair junto com os outros
    const h = sessao.id
      ? {}
      : { 'Set-Cookie': setCookie(await criaSessao(env, request, chave), SESS_DIAS * 86400) };
    return J({ ok: true, encerradas: n }, 200, h);
  }
  if (path === 'config') {
    // cookie do formato antigo com o KV ligado: troca por um com id, para este aparelho aparecer na lista
    const novo =
      env.LOCK && !sessao.id
        ? { 'Set-Cookie': setCookie(await criaSessao(env, request, chave), SESS_DIAS * 86400) }
        : {};
    return J(
      {
        github: !!env.GITHUB_TOKEN,
        protected: true,
        image: !!env.AI,
        ai: Object.fromEntries(Object.entries(AI).map(([n, p]) => [n, !!env[p.k]])),
        custom: Object.keys(env).filter(k => CK.test(k) && env[k]),
        hosts: hostsLiberados(env),
        session: true,
        segredoSessao: estadoSegredo(env),
        sessoes: !!env.LOCK
      },
      200,
      novo
    );
  }

  if (path.startsWith('github/')) {
    if (!env.GITHUB_TOKEN)
      return J({ message: 'GITHUB_TOKEN não configurado no Cloudflare.' }, 400);
    const sub = ghCaminho(url.pathname);
    if (sub === null) return J({ message: 'Caminho inválido para o GitHub.' }, 400);
    if (!ghPermitido(request.method, sub))
      return J(
        {
          message:
            'O proxy não permite esta chamada ao GitHub: ' +
            request.method +
            ' /' +
            sub.split('/').slice(0, 4).join('/')
        },
        403
      );
    const h = {
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      Accept: request.headers.get('Accept') || 'application/vnd.github+json',
      'User-Agent': 'pocketcode-ai',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    const ct = request.headers.get('Content-Type');
    if (ct) h['Content-Type'] = ct;
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text();
    // atualizar branch à força (force) reescreve o histórico: o app nunca faz isso. O corpo é lido como JSON (igual o GitHub lê), porque
    // procurar o texto "force":true deixava passar formas equivalentes, como "\u0066orce":true (o mesmo campo escrito com código de letra).
    if (request.method === 'PATCH') {
      let j;
      try {
        j = JSON.parse(body || '{}');
      } catch {
        return J({ message: 'Corpo do pedido inválido (não é JSON).' }, 400);
      }
      if (temForce(j))
        return J({ message: 'O proxy não permite atualizar branch com force.' }, 403);
    }
    // a branch principal do repositório (seja qual for o nome) nunca é apagada: o proxy pergunta ao GitHub qual é ela antes de repassar
    if (request.method === 'DELETE') {
      const alvo = refApagada(sub);
      if (alvo) {
        let principal;
        try {
          const ri = await ghBuscar(
            'https://api.github.com/repos/' + alvo.repo,
            {},
            { ...h, Accept: 'application/vnd.github+json' }
          );
          if (ri.ok) principal = (await ri.json()).default_branch;
        } catch {}
        if (!principal)
          return J(
            {
              message:
                'Não consegui conferir qual é a branch principal do repositório. Nada foi apagado; tente de novo.'
            },
            502
          );
        if (alvo.branch === principal)
          return J(
            { message: 'O proxy não apaga a branch principal do repositório (' + principal + ').' },
            403
          );
      }
    }
    const r = await ghBuscar(
      'https://api.github.com/' + sub + url.search,
      { method: request.method, body },
      h
    );
    const rh = { 'Content-Type': r.headers.get('Content-Type') || 'text/plain' };
    const ex = r.headers.get('github-authentication-token-expiration');
    if (ex) rh['X-Token-Expiry'] = ex;
    return new Response(r.body, { status: r.status, headers: rh });
  }

  if (path === 'models') {
    const provider = url.searchParams.get('provider');
    const pr = pickProv(
      provider,
      {
        u: url.searchParams.get('u'),
        k: url.searchParams.get('k'),
        f: url.searchParams.get('f'),
        a: url.searchParams.get('a')
      },
      env
    );
    if (pr.error) return J({ error: pr.error }, 400);
    const p = pr.p;
    const key = env[p.k];
    if (!key) return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
    try {
      const r = await fetch(modelsUrl(p), {
        redirect: 'manual',
        headers: hdrs(p, key),
        signal: AbortSignal.timeout(55000)
      });
      const j = await r.json();
      if (!r.ok) return J({ error: j.error?.message || j.message || 'Erro ' + r.status }, r.status);
      if (p.f === 'gemini') {
        const ms = (j.models || []).filter(m => {
          const g = m.supportedGenerationMethods || [];
          return (
            g.includes('generateContent') ||
            (/imagen|veo/i.test(m.name) &&
              (g.includes('predict') || g.includes('predictLongRunning')))
          );
        });
        const info = {};
        ms.forEach(m => {
          const id = m.name.replace('models/', ''),
            x = infoDe(id, m);
          if (x) info[id] = x;
        });
        return J({ models: ms.map(m => m.name.replace('models/', '')), info });
      }
      const arr =
        p.f === 'cohere' ? (j.models || []).map(m => ({ ...m, id: m.name })) : j.data || [];
      const info = {};
      arr.forEach(m => {
        const x = infoDe(m.id, m);
        if (x) info[m.id] = x;
      });
      return J({ models: arr.map(m => m.id).sort(), info });
    } catch (e) {
      return J(
        {
          error:
            e.name === 'TimeoutError'
              ? 'O modelo demorou mais de 55s e foi cancelado. Tente outro modelo.'
              : String(e.message || e)
        },
        502
      );
    }
  }

  if (path === 'chat' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return J({ error: 'Pedido inválido.' }, 400);
    }
    const { provider, model, system, messages, stream, custom } = body || {};
    if (!Array.isArray(messages)) return J({ error: 'Pedido inválido: faltam as mensagens.' }, 400);
    const pr = pickProv(provider, custom, env);
    if (pr.error) return J({ error: pr.error }, 400);
    const p = pr.p;
    const key = env[p.k];
    if (!key) return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
    if (stream) return streamChat(p, key, model, system, messages);
    try {
      const q = buildReq(p, model, system, messages, false, 4096);
      const r = await fetch(q.url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(55000),
        headers: hdrs(p, key),
        body: JSON.stringify(q.body)
      });
      const j = await r.json();
      if (!r.ok) return J({ error: j.error?.message || j.message || 'Erro ' + r.status }, r.status);
      const x = fullText(p.f, j);
      return J({ text: x.t || '(sem resposta)', cut: x.cut });
    } catch (e) {
      return J(
        {
          error:
            e.name === 'TimeoutError'
              ? 'O modelo demorou mais de 55s e foi cancelado. Tente outro modelo.'
              : String(e.message || e)
        },
        502
      );
    }
  }
  // Gerar imagem (Cloudflare Workers AI, binding "AI"). Grátis até 10.000 neurons por dia.
  if (path === 'image' && request.method === 'POST') {
    if (!env.AI)
      return J(
        {
          error:
            'Geração de imagem não está ligada. No Cloudflare: Workers e Pages → seu projeto → Configurações → Bindings → Adicionar → Workers AI, com o nome AI. Depois faça um novo deploy.'
        },
        400
      );
    let b = {};
    try {
      b = await request.json();
    } catch {}
    const prompt = String((b && b.prompt) || '')
      .trim()
      .slice(0, 2000);
    if (!prompt) return J({ error: 'Descreva a imagem.' }, 400);
    const steps = Math.min(8, Math.max(1, parseInt(b.steps, 10) || 4));
    try {
      const r = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt, steps });
      const img = r && r.image;
      if (!img || typeof img !== 'string')
        return J({ error: 'O modelo não devolveu imagem. Tente de novo ou mude o pedido.' }, 502);
      return J({ image: img, mime: img.startsWith('iVBOR') ? 'image/png' : 'image/jpeg' });
    } catch (e) {
      const m = String((e && e.message) || e);
      if (/3036|neuron|allocation|daily|quota/i.test(m))
        return J(
          {
            error:
              'A cota grátis de imagens de hoje acabou. Ela volta às 00:00 UTC (21h no horário de Brasília).'
          },
          429
        );
      if (/3040|capacity|overload/i.test(m))
        return J(
          { error: 'O Cloudflare está sem capacidade agora. Tente de novo em alguns segundos.' },
          503
        );
      if (/flag|nsfw|safety|moderat/i.test(m))
        return J(
          { error: 'O pedido foi recusado pelo filtro de segurança. Mude a descrição.' },
          400
        );
      return J({ error: 'Falha ao gerar a imagem: ' + m }, 502);
    }
  }
  return J({ error: 'Rota não encontrada' }, 404);
}
