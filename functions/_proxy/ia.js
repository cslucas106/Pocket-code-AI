/* Proxy das IAs: provedores e IAs personalizadas (lista fechada de domínios), formatos de pedido/resposta, streaming,
   lista de modelos e geração de imagem. Usado pelo roteador functions/api/[[path]].js. As chaves ficam como segredos do Cloudflare. */
import { J } from './resposta.js';

const GEM = 'https://generativelanguage.googleapis.com/v1beta';
// Formato (f) = como a IA espera a conversa e devolve a resposta; autenticação (a) = como a chave viaja no pedido.
// As listas são fechadas: o app só escolhe entre estas opções, nunca manda nome de cabeçalho livre.
const FMTS = ['openai', 'anthropic', 'gemini', 'cohere'];
const AUTHS = ['bearer', 'x-api-key', 'x-goog-api-key', 'api-key', 'none'];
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
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    (u.port && u.port !== '443') ||
    !u.hostname.includes('.') ||
    /^[\d.]+$/.test(u.hostname)
  )
    return { error: 'Endereço da API inválido (use https://dominio).' };
  if (!hostOk(u.hostname, env))
    return {
      error:
        'Domínio não liberado para IAs personalizadas: ' +
        u.hostname +
        '. No Cloudflare, crie a variável CUSTOM_HOSTS com esse domínio (veja o GUIA-COMPLETO.md) e faça novo deploy.'
    };
  const f = (c && c.f) || 'openai';
  if (!FMTS.includes(f)) return { error: 'Formato de IA inválido.' };
  const a = (c && c.a) || AUTH_PADRAO[f];
  if (!AUTHS.includes(a)) return { error: 'Tipo de autenticação inválido.' };
  // Sem autenticação: APIs abertas (ex.: faixa anônima da OVH) não têm segredo nem aceitam Authorization;
  // qualquer chave, mesmo inventada, é recusada por elas como chave inválida.
  if (a !== 'none' && !CK.test(String((c && c.k) || '')))
    return { error: 'Nome de segredo inválido (use CUSTOM_NOME_KEY).' };
  return { p: { k: a === 'none' ? '' : c.k, u: u.href, f, a } };
}
// Cabeçalhos do pedido: a chave vai no cabeçalho escolhido (p.a); a Anthropic ainda exige a versão da API.
function hdrs(p, key) {
  const h = { 'Content-Type': 'application/json' };
  if (p.a === 'none') {
    // Sem autenticação: nenhum cabeçalho de autorização (APIs abertas recusam qualquer um).
  } else if (p.a === 'x-api-key') h['x-api-key'] = key;
  else if (p.a === 'x-goog-api-key') h['x-goog-api-key'] = key;
  else if (p.a === 'api-key') h['api-key'] = key;
  else h.Authorization = 'Bearer ' + key;
  if (p.f === 'anthropic') h['anthropic-version'] = '2023-06-01';
  return h;
}
// Mensagem de erro do provedor, nos formatos conhecidos: {error:{message}}, {message}, {error:"texto"} e o da Cloudflare ({errors:[{message}]})
function msgErro(j, status) {
  if (Array.isArray(j)) j = j[0] || {};
  j = j || {};
  const t =
    j.error?.message ||
    (typeof j.error === 'string' && j.error) ||
    j.message ||
    j.errors?.[0]?.message ||
    '';
  return String(t || 'Erro ' + status).slice(0, 500);
}
/* Pensamento escolhido pelo usuário no app ('off' | 'low' | 'medium' | 'high'; 'auto'/inválido = não
   mandar nada, o provedor decide). Cada provedor fala uma língua; aplicaPensamento traduz e devolve
   true quando o parâmetro entrou no corpo. Se o provedor recusar o parâmetro, streamChat/chatInteiro
   tentam uma vez sem ele e marcam ignorado no fim (telemetria), em vez de quebrar a conversa. */
const PENSAMENTO_RECUSA = /thinking|reasoning|effort|budget/i;
function pensamentoValido(v) {
  return ['off', 'low', 'medium', 'high'].includes(v) ? v : '';
}
function hostDe(p) {
  try {
    return new URL(p.u || GEM).hostname.toLowerCase();
  } catch {
    return '';
  }
}
/* orçamento de pensamento (Anthropic/Cohere): sempre menor que max_tokens, senão o provedor recusa */
function orcamentoPensamento(nivel, mt) {
  const base = { low: 2048, medium: 8192, high: 24576 }[nivel] || 0;
  if (!base) return 0;
  const teto = mt ? Math.min(base, mt - 1024) : base;
  return teto >= 1024 ? teto : 0;
}
function aplicaPensamento(body, p, model, nivel, mt) {
  if (!nivel) return false;
  if (p.f === 'gemini') {
    body.generationConfig = {
      thinkingConfig:
        nivel === 'off'
          ? { thinkingBudget: 0 }
          : { thinkingLevel: nivel.toUpperCase(), includeThoughts: true }
    };
    return true;
  }
  if (p.f === 'anthropic') {
    if (nivel === 'off') body.thinking = { type: 'disabled' };
    else {
      const budget = orcamentoPensamento(nivel, mt);
      if (!budget) return false;
      body.thinking = { type: 'enabled', budget_tokens: budget };
    }
    return true;
  }
  if (p.f === 'cohere') {
    if (nivel === 'off') body.thinking = { type: 'disabled' };
    else {
      const budget = orcamentoPensamento(nivel, mt);
      if (!budget) return false;
      body.thinking = { type: 'enabled', token_budget: budget };
    }
    return true;
  }
  const host = hostDe(p);
  if (host === 'openrouter.ai') body.reasoning = { effort: nivel === 'off' ? 'none' : nivel };
  else if (host === 'api.deepseek.com' || /^deepseek/i.test(String(model || ''))) {
    /* DeepSeek: desligar é thinking disabled; nível é reasoning_effort (medium ele mapeia para high).
       Nunca os dois parâmetros juntos. */
    if (nivel === 'off') body.thinking = { type: 'disabled' };
    else body.reasoning_effort = nivel;
  } else body.reasoning_effort = nivel === 'off' ? 'none' : nivel;
  return true;
}
// Monta endereço e corpo do pedido de conversa em cada formato. messages = [{role, content, images?}]
function buildReq(p, model, system, messages, stream, mt, pensamento) {
  const nivel = pensamentoValido(pensamento);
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
    const body = {
      systemInstruction: { parts: [{ text: system || '' }] },
      contents: messages.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [
          { text: m.content },
          ...imgs(m).map(i => ({ inlineData: { mimeType: i.mime, data: i.data } }))
        ]
      }))
    };
    const pensou = aplicaPensamento(body, p, model, nivel, mt);
    return {
      url: `${(p.u || GEM).replace(/\/+$/, '')}/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
      body,
      pensou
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
    const pensou = aplicaPensamento(body, p, model, nivel, mt);
    return { url: p.u, body, pensou };
  }
  if (p.f === 'cohere') {
    const body = {
      model,
      ...(stream ? { stream: true } : {}),
      messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages.map(oa)]
    };
    const pensou = aplicaPensamento(body, p, model, nivel, mt);
    return { url: p.u, body, pensou };
  }
  const body = {
    model,
    ...(stream ? { stream: true, max_tokens: mt } : {}),
    messages: [{ role: 'system', content: system || '' }, ...messages.map(oa)]
  };
  const pensou = aplicaPensamento(body, p, model, nivel, mt);
  return { url: p.u, body, pensou };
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
      cut: j.type === 'message_delta' && d.stop_reason === 'max_tokens',
      fr: j.type === 'message_delta' ? d.stop_reason || '' : j.type === 'message_stop' ? 'stop' : ''
    };
  }
  if (f === 'cohere')
    return {
      t: j.type === 'content-delta' ? j.delta?.message?.content?.text || '' : '',
      cut: j.type === 'message-end' && j.delta?.finish_reason === 'MAX_TOKENS',
      fr: j.type === 'message-end' ? j.delta?.finish_reason || '' : ''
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
// Lê a resposta inteira (sem streaming): devolve {t: texto, rt: raciocínio, cut, fr: motivo do fim}
function fullText(f, j) {
  if (f === 'gemini') {
    const c = j.candidates?.[0];
    return {
      t:
        c?.content?.parts
          ?.filter(x => !x.thought)
          .map(x => x.text || '')
          .join('') || '',
      rt:
        c?.content?.parts
          ?.filter(x => x.thought)
          .map(x => x.text || '')
          .join('') || '',
      cut: c?.finishReason === 'MAX_TOKENS',
      fr: c?.finishReason || j.promptFeedback?.blockReason || ''
    };
  }
  if (f === 'anthropic')
    return {
      t: (j.content || [])
        .filter(x => x.type === 'text')
        .map(x => x.text || '')
        .join(''),
      rt: (j.content || [])
        .filter(x => x.type === 'thinking')
        .map(x => x.thinking || '')
        .join(''),
      cut: j.stop_reason === 'max_tokens',
      fr: j.stop_reason || ''
    };
  if (f === 'cohere')
    return {
      t: (j.message?.content || []).map(x => x.text || '').join(''),
      rt: '',
      cut: j.finish_reason === 'MAX_TOKENS',
      fr: j.finish_reason || ''
    };
  const msg = j.choices?.[0]?.message || {},
    rt = msg.reasoning_content ?? msg.reasoning;
  return {
    t: msg.content || '',
    rt: typeof rt === 'string' ? rt : '',
    cut: j.choices?.[0]?.finish_reason === 'length',
    fr: j.choices?.[0]?.finish_reason || ''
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

// Resposta em tempo real: converte o streaming do provedor em eventos simples "data: {json}":
// {t:"texto"} várias vezes, e no fim {done:true,cut:bool} (ou {error:"..."} se algo falhar).
// mt = limite de tamanho da resposta (max_tokens) para os formatos OpenAI e Anthropic. Sem ele, alguns (como a NVIDIA) usam um padrão
// pequeno, e modelos que "raciocinam" gastam tudo pensando e cortam a resposta. Se o modelo recusar o valor, tenta de novo com 4096.
const SILENCIO_MAX = 10 * 60000;
/* Limite de tamanho da resposta (max_tokens) pedido de início, para TODAS as IAs. Em modelo que raciocina (DeepSeek, Qwen, R1…) o raciocínio
   entra na conta: com 16384 ele gasta tudo pensando e a resposta vem vazia (finish_reason: length). Se o provedor recusar o valor,
   streamChat tenta de novo com o teto que ele informa (mtMenor) ou com a metade, até 4096. */
const MT_INICIAL = 65536;
const MT_RECUSA =
  /max_tokens|max_completion|too large|exceed|afford|credits|context length|maximum context/i;
function mtMenor(em, mt) {
  const m =
    /afford\D{0,10}(\d{3,7})/i.exec(em) ||
    /\[\s*1\s*,\s*(\d{3,7})\s*\]/.exec(em) ||
    /(?:maximum|max|at most|less than or equal to|limit(?: is)?)\D{0,40}?(\d{3,7})/i.exec(em);
  const n = m ? Number(m[1]) : 0;
  return n >= 1024 && n < mt ? n : Math.max(4096, Math.floor(mt / 2));
}
async function streamChat(p, key, model, system, messages, mt = MT_INICIAL, opcoes = {}) {
  const pensamento = pensamentoValido(opcoes.pensamento);
  /* ignorado: o provedor já recusou o parâmetro de pensamento; não manda de novo (sem loop) */
  const nivel = opcoes.ignorado ? '' : pensamento;
  const ac = new AbortController();
  let idle,
    silencio = false;
  // sem limite de tempo para pensar: só cancela se o provedor ficar 10 minutos sem mandar nenhum dado (nem keep-alive)
  const arm = (ms = SILENCIO_MAX) => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      silencio = true;
      ac.abort();
    }, ms);
  };
  const TMO =
    'O modelo demorou: o provedor ficou 10 minutos sem mandar nenhum dado. Tente de novo.';
  arm();
  let r;
  try {
    const q = buildReq(p, model, system, messages, true, mt, nivel);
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
    const em = msgErro(j, r.status);
    /* recusa do parâmetro de pensamento: tenta uma vez sem ele, no mesmo teto, e marca ignorado */
    if (nivel && (r.status === 400 || r.status === 422) && PENSAMENTO_RECUSA.test(em))
      return streamChat(p, key, model, system, messages, mt, { pensamento, ignorado: true });
    if (
      (p.f === 'openai' || p.f === 'anthropic') &&
      mt > 4096 &&
      (r.status === 400 || r.status === 402) &&
      MT_RECUSA.test(em)
    )
      return streamChat(p, key, model, system, messages, mtMenor(em, mt), {
        pensamento,
        ignorado: !!opcoes.ignorado
      });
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
  const fim = (cut, fr) =>
    out({
      done: true,
      cut,
      ...(fr ? { fr } : {}),
      mt,
      pensamento: pensamento || 'auto',
      ...(opcoes.ignorado ? { ignorado: 1 } : {})
    });
  /* ping a cada 15 s: mantém a conexão aberta (Cloudflare, operadora, navegador) enquanto o modelo pensa sem mandar nada */
  const ping = setInterval(() => {
    w.write(enc.encode(': ping\n\n')).catch(() => {});
  }, 15000);
  (async () => {
    let buf = '',
      cut = false,
      lastR = 0,
      fr = '',
      viuFim = false,
      viuAlgo = false;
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
          if (!d) continue;
          if (d === '[DONE]') {
            viuFim = true;
            continue;
          }
          let j;
          try {
            j = JSON.parse(d);
          } catch {
            continue;
          }
          if (j.error) throw new Error(j.error.message || JSON.stringify(j.error));
          const e = evText(p.f, j);
          if (e.t || e.rt || e.r) viuAlgo = true;
          if (e.t) await out({ t: e.t });
          if (e.rt)
            await out({ rt: e.rt }); // texto do raciocínio: o app mostra no bloco "💭 Pensando", fora da resposta
          else if (!e.t && e.r && Date.now() - lastR > 3000) {
            lastR = Date.now();
            await out({ r: 1 });
          } // sinal "a IA está raciocinando" (só para o app mostrar; não tem texto)
          if (e.cut) cut = true;
          if (e.fr) {
            fr = String(e.fr).slice(0, 40); // motivo do fim (STOP, MAX_TOKENS, SAFETY…): o app mostra quando a resposta vem vazia
            viuFim = true;
          }
        }
      }
      /* stream que acaba sem motivo de fim nem [DONE] foi cortado no caminho: marca interrupção
         em vez de fingir término normal (o app decide: texto parcial continua, vazio desce de nível) */
      if (!viuFim) {
        cut = true;
        if (!fr) fr = 'interrompido';
      }
      await fim(cut, fr);
    } catch (e) {
      if (viuAlgo && !silencio && e.name !== 'AbortError') await fim(true, 'interrompido');
      else await out({ error: e.name === 'AbortError' ? TMO : String(e.message || e) });
    } finally {
      clearInterval(ping);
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
      'Cache-Control': 'no-store, no-transform'
    }
  });
}

/* GET /api/models?provider=… */
// Workers AI (Cloudflare) como IA personalizada: o endereço é .../client/v4/accounts/<id>/ai/v1. Esse endereço não tem /models, então a lista
// vem da busca de modelos da própria Cloudflare (só os de texto) e, se ela falhar, de uma lista fixa dos que funcionam hoje.
// Os que a Cloudflare só libera no plano pago saem marcados como pagos (g:0).
const CF_CONTA = /^\/client\/v4\/accounts\/([0-9a-f]{32})\/ai(?:\/|$)/i;
const CF_PAGOS = new Set([
  '@cf/moonshotai/kimi-k2.6',
  '@cf/moonshotai/kimi-k2.7-code',
  '@cf/zai-org/glm-5.2',
  '@cf/deepseek-ai/deepseek-v4-flash-0731',
  '@cf/deepseek-ai/deepseek-v4-pro-0813'
]);
const CF_LISTA_FIXA = [
  '@cf/openai/gpt-oss-20b',
  '@cf/openai/gpt-oss-120b',
  '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/qwen/qwen3.8-27b',
  '@cf/qwen/qwen3-30b-a3b-fp8',
  '@cf/zai-org/glm-4.7-flash',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
  ...CF_PAGOS
];
function contaCloudflare(p) {
  try {
    const u = new URL(p.u);
    const m = u.hostname === 'api.cloudflare.com' && CF_CONTA.exec(u.pathname);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
async function modelosCloudflare(conta, key, p) {
  let nomes = [];
  try {
    const r = await fetch(
      'https://api.cloudflare.com/client/v4/accounts/' +
        conta +
        '/ai/models/search?task=Text%20Generation&per_page=100',
      { redirect: 'manual', headers: hdrs(p, key), signal: AbortSignal.timeout(15000) }
    );
    if (r.ok) {
      const j = await r.json();
      nomes = (j.result || []).map(m => String(m && m.name)).filter(n => /^@(cf|hf)\//.test(n));
    }
  } catch {}
  const fixa = !nomes.length;
  if (fixa) nomes = CF_LISTA_FIXA;
  const info = {};
  nomes.forEach(n => (info[n] = { g: CF_PAGOS.has(n) ? 0 : 1 }));
  return { models: [...new Set(nomes)].sort(), info, fixa };
}
async function rotaModelos(env, url) {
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
  const key = p.a === 'none' ? undefined : env[p.k];
  if (p.a !== 'none' && !key)
    return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
  const contaCf = provider === 'custom' ? contaCloudflare(p) : null;
  if (contaCf) return J(await modelosCloudflare(contaCf, key, p));
  try {
    const r = await fetch(modelsUrl(p), {
      redirect: 'manual',
      headers: hdrs(p, key),
      signal: AbortSignal.timeout(55000)
    });
    const j = await r.json();
    if (!r.ok) return J({ error: msgErro(j, r.status) }, r.status);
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
    const arr = p.f === 'cohere' ? (j.models || []).map(m => ({ ...m, id: m.name })) : j.data || [];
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
/* POST /api/chat */
/* resposta inteira (sem streaming): mesma recusa do parâmetro de pensamento do streaming —
   tenta uma vez sem ele e marca ignorado, em vez de quebrar o teste de modelo */
async function chatInteiro(p, key, model, system, messages, pensamento, ignorado) {
  const mt = 4096;
  const q = buildReq(p, model, system, messages, false, mt, ignorado ? '' : pensamento);
  const r = await fetch(q.url, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(55000),
    headers: hdrs(p, key),
    body: JSON.stringify(q.body)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const em = msgErro(j, r.status);
    if (
      pensamento &&
      !ignorado &&
      (r.status === 400 || r.status === 422) &&
      PENSAMENTO_RECUSA.test(em)
    )
      return chatInteiro(p, key, model, system, messages, pensamento, true);
    return J({ error: em }, r.status);
  }
  const x = fullText(p.f, j);
  return J({
    text: x.t || '(sem resposta)',
    cut: x.cut,
    mt,
    fr: x.fr || '',
    pensamento: x.rt || '',
    ...(ignorado ? { ignorado: 1 } : {})
  });
}
async function rotaChat(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return J({ error: 'Pedido inválido.' }, 400);
  }
  const { provider, model, system, messages, stream, custom, pensamento } = body || {};
  if (!Array.isArray(messages)) return J({ error: 'Pedido inválido: faltam as mensagens.' }, 400);
  const pr = pickProv(provider, custom, env);
  if (pr.error) return J({ error: pr.error }, 400);
  const p = pr.p;
  const key = p.a === 'none' ? undefined : env[p.k];
  if (p.a !== 'none' && !key)
    return J({ error: 'Chave não configurada no Cloudflare: ' + p.k }, 400);
  const nivel = pensamentoValido(pensamento);
  if (stream) return streamChat(p, key, model, system, messages, MT_INICIAL, { pensamento: nivel });
  try {
    return await chatInteiro(p, key, model, system, messages, nivel, false);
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
/* POST /api/image (Cloudflare Workers AI, binding "AI"). Grátis até 10.000 neurons por dia. */
/* Imagem pelo Gemini ("Nano Banana"): generateContent pedindo resposta em imagem. Usa a mesma GEMINI_API_KEY do chat.
   O modelo padrão é o gemini-3.1-flash-image (Nano Banana 2); o app pode mandar outro nome de modelo de imagem do Gemini. */
const GEMINI_IMG_PADRAO = 'gemini-3.1-flash-image';
async function imagemGemini(env, prompt, modelo) {
  if (!env.GEMINI_API_KEY)
    return J(
      { error: 'Falta a chave GEMINI_API_KEY no Cloudflare para gerar imagens pelo Gemini.' },
      400
    );
  const m = /^[\w.-]{3,80}$/.test(String(modelo || '')) ? String(modelo) : GEMINI_IMG_PADRAO;
  let r, j;
  try {
    r = await fetch(GEM + '/models/' + encodeURIComponent(m) + ':generateContent', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(90000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
      })
    });
    j = await r.json().catch(() => ({}));
  } catch (e) {
    return J(
      {
        error:
          e && e.name === 'TimeoutError'
            ? 'O Gemini demorou mais de 90s para fazer a imagem e foi cancelado. Tente de novo.'
            : 'Falha ao falar com o Gemini: ' + String((e && e.message) || e)
      },
      502
    );
  }
  if (!r.ok) {
    const em = (j && j.error && j.error.message) || 'Erro ' + r.status;
    if (r.status === 429)
      return J(
        {
          error:
            'O Gemini recusou por cota: ' +
            em +
            ' (modelos de imagem costumam pedir faturamento ligado no Google AI Studio). Troque para o Cloudflare em Ajustes, se precisar.'
        },
        429
      );
    if (r.status === 404)
      return J(
        {
          error: 'Modelo de imagem do Gemini não encontrado: ' + m + '. Escolha outro em Ajustes.'
        },
        404
      );
    return J({ error: 'O Gemini não gerou a imagem: ' + em }, r.status);
  }
  const c = (j.candidates || [])[0] || {},
    partes = (c.content && c.content.parts) || [],
    img = partes.find(x => x && x.inlineData && x.inlineData.data);
  if (!img) {
    const txt = partes
      .map(x => (x && x.text) || '')
      .join(' ')
      .trim();
    const motivo = c.finishReason || (j.promptFeedback && j.promptFeedback.blockReason) || '';
    return J(
      {
        error:
          'O Gemini não devolveu imagem' +
          (motivo ? ' (' + motivo + ')' : '') +
          (txt ? ': ' + txt.slice(0, 300) : '. Tente mudar a descrição.')
      },
      502
    );
  }
  return J({
    image: img.inlineData.data,
    mime: img.inlineData.mimeType || 'image/png',
    via: 'gemini',
    modelo: m
  });
}
async function rotaImagem(request, env) {
  let b = {};
  try {
    b = await request.json();
  } catch {}
  if (b && b.via === 'gemini') {
    const pr = String(b.prompt || '')
      .trim()
      .slice(0, 4000);
    if (!pr) return J({ error: 'Descreva a imagem.' }, 400);
    return imagemGemini(env, pr, b.modelo);
  }
  if (!env.AI)
    return J(
      {
        error:
          'Geração de imagem não está ligada. No Cloudflare: Workers e Pages → seu projeto → Configurações → Bindings → Adicionar → Workers AI, com o nome AI. Depois faça um novo deploy.'
      },
      400
    );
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
      return J({ error: 'O pedido foi recusado pelo filtro de segurança. Mude a descrição.' }, 400);
    return J({ error: 'Falha ao gerar a imagem: ' + m }, 502);
  }
}

export {
  AI,
  CK,
  hostsLiberados,
  hostOk,
  pickProv,
  hdrs,
  buildReq,
  evText,
  fullText,
  modelsUrl,
  media,
  preco,
  janela,
  infoDe,
  streamChat,
  chatInteiro,
  pensamentoValido,
  aplicaPensamento,
  orcamentoPensamento,
  rotaModelos,
  rotaChat,
  rotaImagem,
  imagemGemini,
  GEMINI_IMG_PADRAO
};
