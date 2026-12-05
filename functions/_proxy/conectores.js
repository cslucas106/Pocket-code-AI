/* Central de conectores: catálogo fechado, aprovações por projeto e execução somente no servidor.
   Implementações executáveis: Open-Meteo (somente leitura, público), Wikipédia (somente leitura,
   público) e Freesound (somente leitura, privado).
   Nenhuma URL, host ou segredo vem do projeto.
   O KV CONNECTORS guarda concessões; sem ele, a central fecha por padrão.
   Limite público: Durable Object LIMITE_CONECTORES (um por projeto, atômico) quando o
   binding existe; sem ele, o limite por KV (melhor esforço), como antes.
   Identidade de visitante (Passo 3): cada concessão pública tem um token por projeto
   (`pk_...`), gerado na aprovação e guardado só como hash SHA-256 no KV. O projeto
   publicado envia o token no cabeçalho X-PocketCode-Token; o gateway confere token +
   origem exata + cota atômica. O token não é segredo de API: é uma credencial de
   projeto, revogável — girar o token invalida o anterior e revogar a concessão
   bloqueia tudo. Concessões públicas aprovadas antes do Passo 3 não têm token e
   continuam valendo só com origem + cota, até o dono gerar um na tela de gestão. */
import { J } from './resposta.js';
import { sonsDoFreesound } from './sons.js';

const PREFIXO = 'grant:',
  MAX_BODY = 8192,
  MAX_RESPOSTA = 100_000,
  TEMPO = 8000,
  TEMPO_FREESOUND = 15000,
  LIMITE_PROJETO_HORA = 20,
  LIMITE_IP_HORA = 10,
  TOKEN_PREFIXO = 'pk_',
  TOKEN_BYTES = 32;

/* Token de visitante: 32 bytes aleatórios em base64url com prefixo `pk_`.
   O valor bruto nunca é guardado nem registrado: o KV guarda só o hash SHA-256
   (`tokenHash`) e a data de criação (`tokenCriadoEm`). */
async function gerarToken() {
  const bytes = new Uint8Array(TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  const base64 = btoa(String.fromCharCode(...bytes));
  return TOKEN_PREFIXO + base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
async function hashToken(token) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
/* Comparação em tempo constante entre dois hashes hexadecimais do mesmo tamanho. */
function hashIgual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function tokenConfere(token, hash) {
  if (typeof token !== 'string' || !token || !hash) return false;
  return hashIgual(await hashToken(token), hash);
}
/* Visão da concessão que pode ir ao navegador: nunca inclui o hash do token. */
const grantPublico = g => ({
  projeto: g.projeto,
  conector: g.conector,
  operacoes: g.operacoes,
  publico: g.publico,
  origens: g.origens,
  aprovadoEm: g.aprovadoEm,
  temToken: !!g.tokenHash,
  tokenCriadoEm: g.tokenCriadoEm || null
});

const CATALOGO = Object.freeze({
  'open-meteo': Object.freeze({
    id: 'open-meteo',
    nome: 'Open-Meteo',
    descricao: 'Previsão meteorológica por coordenadas',
    documentacao: 'https://open-meteo.com/en/docs',
    estado: 'disponivel',
    operacoes: Object.freeze({
      previsao: Object.freeze({ escopo: 'ler', publico: true, descricao: 'Consultar previsão para latitude e longitude' })
    })
  }),
  wikipedia: Object.freeze({
    id: 'wikipedia',
    nome: 'Wikipédia',
    descricao: 'Resumo de artigo da Wikipédia em português',
    documentacao: 'https://www.mediawiki.org/wiki/Wikimedia_REST_API',
    estado: 'disponivel',
    operacoes: Object.freeze({
      resumo: Object.freeze({ escopo: 'ler', publico: true, descricao: 'Consultar o resumo de um artigo da Wikipédia em português' })
    })
  }),
  freesound: Object.freeze({
    id: 'freesound',
    nome: 'Freesound',
    descricao: 'Buscar prévias de áudio CC0 ou CC BY para vídeos',
    documentacao: 'https://freesound.org/docs/api/',
    estado: 'disponivel',
    operacoes: Object.freeze({
      buscar: Object.freeze({ escopo: 'ler', publico: false, descricao: 'Buscar prévias de áudio por palavra-chave' })
    })
  })
});
const slugOk = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(s);
const origemOk = s => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.origin === s && !u.username && !u.password;
  } catch {
    return false;
  }
};
const jsonBody = async request => {
  const tamanho = Number(request.headers.get('Content-Length')) || 0;
  if (tamanho > MAX_BODY) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const partes = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY) { await reader.cancel(); return null; }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const parte of partes) { bytes.set(parte, offset); offset += parte.byteLength; }
  const t = new TextDecoder().decode(bytes);
  try {
    const v = JSON.parse(t);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
const grantKey = (projeto, conector) => PREFIXO + projeto + ':' + conector;
async function lerGrant(kv, projeto, conector) {
  try {
    const s = await kv.get(grantKey(projeto, conector));
    if (!s) return null;
    const g = JSON.parse(s);
    return g && g.projeto === projeto && g.conector === conector ? g : null;
  } catch {
    return null;
  }
}
function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-PocketCode-Token',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin'
  };
}
const respostaPublica = (dados, status, origin) =>
  J(dados, status, { ...corsHeaders(origin), 'Cache-Control': 'no-store' });
async function limitesPublicos(kv, projeto, ipHash) {
  const chaveProjeto = 'rate:project:' + projeto;
  const chaveIp = 'rate:ip:' + projeto + ':' + ipHash;
  // Leia os dois contadores antes de gravar qualquer um: atingir uma cota não deve consumir a outra.
  // KV não oferece incremento atômico; concorrência e propagação continuam sendo melhor esforço.
  const [p, i] = await Promise.all([kv.get(chaveProjeto), kv.get(chaveIp)]);
  const totalProjeto = Math.max(0, Number(p) || 0);
  const totalIp = Math.max(0, Number(i) || 0);
  if (totalProjeto >= LIMITE_PROJETO_HORA || totalIp >= LIMITE_IP_HORA) return false;
  await Promise.all([
    kv.put(chaveProjeto, String(totalProjeto + 1), { expirationTtl: 3600 }),
    kv.put(chaveIp, String(totalIp + 1), { expirationTtl: 3600 })
  ]);
  return true;
}
/* Limite público atômico via Durable Object (um por projeto, em do-limite/): o objeto
   verifica as duas cotas e incrementa numa só operação, sem a condição de corrida do
   KV. Qualquer falha do objeto (inclusive cota gratuita esgotada) lança erro e o
   chamador falha fechado com 503 — nunca cai de volta para o KV em silêncio. */
async function limitesPublicosDO(env, projeto, ipHash) {
  const id = env.LIMITE_CONECTORES.idFromName('projeto:' + projeto);
  const stub = env.LIMITE_CONECTORES.get(id);
  const r = await stub.fetch(
    new Request('https://limite/consumir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ipHash })
    })
  );
  if (!r.ok) throw new Error('limite indisponível');
  const j = await r.json();
  if (!j || typeof j.permitido !== 'boolean') throw new Error('limite inválido');
  return j.permitido;
}
async function textoLimitado(response, maximo) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const partes = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await reader.cancel();
      return null;
    }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const parte of partes) { bytes.set(parte, offset); offset += parte.byteLength; }
  return new TextDecoder().decode(bytes);
}
async function hashIp(ip) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip || 'desconhecido'));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}
function validaEntrada(id, op, entrada) {
  if (!entrada || typeof entrada !== 'object') return null;
  if (id === 'open-meteo' && op === 'previsao') {
    const latitude = Number(entrada.latitude), longitude = Number(entrada.longitude);
    const dias = entrada.dias == null ? 3 : Number(entrada.dias);
    if (Object.keys(entrada).some(k => !['latitude', 'longitude', 'dias'].includes(k))) return null;
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    if (!Number.isInteger(dias) || dias < 1 || dias > 7) return null;
    return { latitude, longitude, dias };
  }
  if (id === 'wikipedia' && op === 'resumo') {
    const titulo = typeof entrada.titulo === 'string' ? entrada.titulo.trim() : '';
    if (Object.keys(entrada).some(k => k !== 'titulo')) return null;
    if (!titulo || titulo.length > 200) return null;
    return { titulo };
  }
  if (id === 'freesound' && op === 'buscar') {
    const q = typeof entrada.q === 'string' ? entrada.q.trim() : '';
    const pagina = entrada.pagina == null ? 1 : Number(entrada.pagina);
    if (Object.keys(entrada).some(k => !['q', 'pagina'].includes(k))) return null;
    if (!q || q.length > 100) return null;
    if (!Number.isInteger(pagina) || pagina < 1 || pagina > 20) return null;
    return { q, pagina };
  }
  return null;
}
async function executarOpenMeteo(entrada) {
  const q = new URLSearchParams({
    latitude: String(entrada.latitude),
    longitude: String(entrada.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    forecast_days: String(entrada.dias),
    timezone: 'auto'
  });
  const r = await fetch('https://api.open-meteo.com/v1/forecast?' + q, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(TEMPO),
    headers: { Accept: 'application/json' }
  });
  if (r.status >= 300 && r.status < 400) return { erro: 'redirecionamento_recusado', status: 502 };
  if (!r.ok) return { erro: r.status === 429 ? 'limite_do_servico' : 'servico_indisponivel', status: 502 };
  const tipo = r.headers.get('Content-Type') || '';
  if (!/application\/json/i.test(tipo)) return { erro: 'resposta_invalida', status: 502 };
  const texto = await textoLimitado(r, MAX_RESPOSTA);
  if (texto === null) return { erro: 'resposta_muito_grande', status: 502 };
  let j;
  try { j = JSON.parse(texto); } catch { return { erro: 'resposta_invalida', status: 502 }; }
  if (!j || typeof j !== 'object' || !j.current || !j.daily) return { erro: 'resposta_invalida', status: 502 };
  const pega = (obj, campos) => Object.fromEntries(campos.filter(k => Object.hasOwn(obj, k)).map(k => [k, obj[k]]));
  return {
    dados: {
      latitude: j.latitude,
      longitude: j.longitude,
      timezone: String(j.timezone || ''),
      current: pega(j.current, ['time', 'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation', 'weather_code', 'wind_speed_10m']),
      current_units: pega(j.current_units || {}, ['time', 'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation', 'weather_code', 'wind_speed_10m']),
      daily: pega(j.daily, ['time', 'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max']),
      daily_units: pega(j.daily_units || {}, ['time', 'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max'])
    }
  };
}
/* Resumo de artigo da Wikipédia em português (REST API, sem chave, somente leitura).
   A API redireciona títulos para a forma canônica (ex.: "brasil" → "Brasil"); o
   adaptador segue no máximo um redirecionamento, e só para o mesmo host e caminho
   fixo — qualquer outro destino é recusado como nos demais adaptadores. */
async function executarWikipedia(entrada) {
  const titulo = encodeURIComponent(entrada.titulo.replaceAll(' ', '_'));
  const url = 'https://pt.wikipedia.org/api/rest_v1/page/summary/' + titulo;
  const opcoes = {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(TEMPO),
    headers: { Accept: 'application/json', 'User-Agent': 'pocketcode-ai/1.0 (resumo wikipedia)' }
  };
  let r = await fetch(url, opcoes);
  if (r.status >= 300 && r.status < 400) {
    const destino = r.headers.get('Location') || '';
    if (!destino.startsWith('https://pt.wikipedia.org/api/rest_v1/page/summary/'))
      return { erro: 'redirecionamento_recusado', status: 502 };
    r = await fetch(destino, opcoes);
  }
  if (r.status >= 300 && r.status < 400) return { erro: 'redirecionamento_recusado', status: 502 };
  if (r.status === 404) return { erro: 'nao_encontrado', status: 404 };
  if (!r.ok) return { erro: r.status === 429 ? 'limite_do_servico' : 'servico_indisponivel', status: 502 };
  const tipo = r.headers.get('Content-Type') || '';
  if (!/application\/json/i.test(tipo)) return { erro: 'resposta_invalida', status: 502 };
  const texto = await textoLimitado(r, MAX_RESPOSTA);
  if (texto === null) return { erro: 'resposta_muito_grande', status: 502 };
  let j;
  try { j = JSON.parse(texto); } catch { return { erro: 'resposta_invalida', status: 502 }; }
  if (!j || typeof j !== 'object' || typeof j.extract !== 'string' || !j.extract.trim() || typeof j.title !== 'string')
    return { erro: 'resposta_invalida', status: 502 };
  const pagina = j.content_urls && j.content_urls.desktop && typeof j.content_urls.desktop.page === 'string'
    ? j.content_urls.desktop.page : '';
  const miniatura = j.thumbnail && typeof j.thumbnail.source === 'string' ? j.thumbnail.source : '';
  return {
    dados: {
      titulo: j.title,
      descricao: typeof j.description === 'string' ? j.description : null,
      resumo: j.extract,
      ...(pagina.startsWith('https://pt.wikipedia.org/wiki/') ? { url: pagina } : {}),
      ...(miniatura.startsWith('https://upload.wikimedia.org/') ? { miniatura } : {}),
      desambiguacao: j.type === 'disambiguation'
    }
  };
}
/* Busca de prévias no Freesound com a chave do servidor (FREESOUND_API_KEY, nunca sai do servidor).
   Reusa o filtro e a normalização de /api/sons: só prévias CC0/CC BY de 1 a 30 s, em cdn.freesound.org. */
async function executarFreesound(entrada, env) {
  const chave = String((env && env.FREESOUND_API_KEY) || '').trim();
  if (!chave) return { erro: 'segredo_ausente', status: 501 };
  const p = new URLSearchParams({
    query: entrada.q,
    filter: 'duration:[1 TO 30] license:("Creative Commons 0" OR "Attribution")',
    fields: 'id,name,username,license,duration,previews,url',
    page_size: '15',
    page: String(entrada.pagina),
    token: chave
  });
  const r = await fetch('https://freesound.org/apiv2/search/text/?' + p, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(TEMPO_FREESOUND),
    headers: { Accept: 'application/json', 'User-Agent': 'pocketcode-ai/1.0 (sons para video)' }
  });
  if (r.status >= 300 && r.status < 400) return { erro: 'redirecionamento_recusado', status: 502 };
  if (!r.ok) return { erro: r.status === 401 ? 'chave_recusada' : r.status === 429 ? 'limite_do_servico' : 'servico_indisponivel', status: 502 };
  const tipo = r.headers.get('Content-Type') || '';
  if (!/application\/json/i.test(tipo)) return { erro: 'resposta_invalida', status: 502 };
  const texto = await textoLimitado(r, MAX_RESPOSTA);
  if (texto === null) return { erro: 'resposta_muito_grande', status: 502 };
  let j;
  try { j = JSON.parse(texto); } catch { return { erro: 'resposta_invalida', status: 502 }; }
  if (!j || typeof j !== 'object' || !Array.isArray(j.results)) return { erro: 'resposta_invalida', status: 502 };
  return { dados: { sons: sonsDoFreesound(j), pagina: entrada.pagina, mais: !!j.next } };
}
async function executar(kv, grant, op, entrada, request, publico, env) {
  if (!grant || !Array.isArray(grant.operacoes) || !grant.operacoes.includes(op))
    return { error: 'Operação não aprovada para este projeto.' , status: 403 };
  const adaptador = CATALOGO[grant.conector];
  if (!adaptador || !Object.hasOwn(adaptador.operacoes, op))
    return { error: 'Operação não disponível.', status: 400 };
  if (publico && grant.publico !== true) return { error: 'Acesso público não autorizado.', status: 403 };
  if (publico && adaptador.operacoes[op].publico !== true)
    return { error: 'Operação não permite uso público.', status: 403 };
  const validada = validaEntrada(grant.conector, op, entrada);
  if (!validada) return { error: grant.conector === 'freesound'
    ? 'Parâmetros inválidos. Informe o termo da busca (até 100 caracteres) e a página entre 1 e 20.'
    : grant.conector === 'wikipedia'
    ? 'Parâmetros inválidos. Informe o título do artigo (até 200 caracteres).'
    : 'Parâmetros inválidos. Informe latitude, longitude e dias entre 1 e 7.', status: 400 };
  if (publico) {
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const h = await hashIp(ip);
    try {
      const permitido = env.LIMITE_CONECTORES
        ? await limitesPublicosDO(env, grant.projeto, h)
        : await limitesPublicos(kv, grant.projeto, h);
      if (!permitido)
        return { error: 'Limite temporário de consultas atingido. Tente novamente mais tarde.', status: 429 };
    } catch {
      return { error: 'Não consegui verificar os limites de uso agora. Tente novamente mais tarde.', status: 503 };
    }
  }
  const nomeAcao = grant.conector === 'freesound' ? 'buscar os sons'
    : grant.conector === 'wikipedia' ? 'resumir o artigo' : 'consultar a previsão';
  let r;
  try {
    r = grant.conector === 'freesound' ? await executarFreesound(validada, env)
      : grant.conector === 'wikipedia' ? await executarWikipedia(validada)
      : await executarOpenMeteo(validada);
  } catch {
    return { error: grant.conector === 'freesound'
      ? 'O Freesound não respondeu no tempo esperado.'
      : grant.conector === 'wikipedia'
      ? 'A Wikipédia não respondeu no tempo esperado.'
      : 'O serviço de previsão não respondeu no tempo esperado.', status: 502 };
  }
  if (r.erro) {
    if (r.erro === 'nao_encontrado')
      return { error: 'Artigo não encontrado na Wikipédia em português.', status: 404 };
    if (r.erro === 'segredo_ausente')
      return { error: 'Falta o segredo FREESOUND_API_KEY no Cloudflare (Settings > Variables and Secrets).', status: 501 };
    if (r.erro === 'chave_recusada')
      return { error: 'O Freesound recusou a chave (confira o FREESOUND_API_KEY).', status: 502 };
    return { error: 'Não foi possível ' + nomeAcao + ' (' + r.erro + ').', status: r.status };
  }
  return { ok: true, dados: r.dados, metadados: { conector: grant.conector, operacao: op } };
}
async function rotaConectores(path, request, env) {
  const kv = env.CONNECTORS;
  if (!kv) return J({ error: 'Central de conectores indisponível: falta configurar o binding KV CONNECTORS.' }, 503);
  if (path === 'conectores' && request.method === 'GET') {
    const grants = [];
    try {
      const lista = await kv.list({ prefix: PREFIXO, limit: 100 });
      for (const item of lista.keys) {
        const g = await lerGrant(kv, ...item.name.slice(PREFIXO.length).split(':'));
        if (g) grants.push(grantPublico(g));
      }
    } catch {
      return J({ error: 'Não consegui ler as aprovações agora.' }, 503);
    }
    return J({ catalogo: Object.values(CATALOGO), grants }, 200);
  }
  if (path === 'conectores/aprovar' && request.method === 'POST') {
    const b = await jsonBody(request);
    if (!b || Object.keys(b).some(k => !['projeto', 'conector', 'operacoes', 'publico', 'origens'].includes(k)) || !slugOk(b.projeto) || !Object.hasOwn(CATALOGO, b.conector) || !Array.isArray(b.operacoes) || !b.operacoes.length || b.operacoes.some(x => typeof x !== 'string' || !Object.hasOwn(CATALOGO[b.conector].operacoes, x)))
      return J({ error: 'Projeto, conector ou operações inválidas.' }, 400);
    if (b.publico !== true && b.publico !== false) return J({ error: 'Informe explicitamente se o projeto terá acesso público.' }, 400);
    if (b.publico && b.operacoes.some(x => CATALOGO[b.conector].operacoes[x].publico !== true)) return J({ error: 'Uma ou mais operações não permitem uso público.' }, 403);
    if (!Array.isArray(b.origens) || b.origens.length > 5 || b.origens.some(x => !origemOk(x)) || (b.publico && !b.origens.length))
      return J({ error: 'Informe até 5 origens HTTPS exatas; acesso público exige ao menos uma origem.' }, 400);
    const g = {
      projeto: b.projeto,
      conector: b.conector,
      operacoes: [...new Set(b.operacoes)],
      publico: b.publico,
      origens: [...new Set(b.origens)],
      aprovadoEm: new Date().toISOString()
    };
    /* Concessão pública ganha um token de visitante. Reaprovar preserva o token
       existente (o projeto publicado não quebra); só gera um novo quando não há
       nenhum. Concessão privada não tem token: o acesso privado usa a sessão. */
    let token = null;
    if (g.publico) {
      const anterior = await lerGrant(kv, g.projeto, g.conector);
      if (anterior && anterior.tokenHash) {
        g.tokenHash = anterior.tokenHash;
        g.tokenCriadoEm = anterior.tokenCriadoEm;
      } else {
        token = await gerarToken();
        g.tokenHash = await hashToken(token);
        g.tokenCriadoEm = new Date().toISOString();
      }
    }
    try { await kv.put(grantKey(g.projeto, g.conector), JSON.stringify(g)); }
    catch { return J({ error: 'Não consegui salvar a aprovação. Nenhuma permissão foi concedida.' }, 503); }
    return J({ ok: true, grant: grantPublico(g), ...(token ? { token } : {}) }, 200);
  }
  if (path === 'conectores/revogar' && request.method === 'POST') {
    const b = await jsonBody(request);
    if (!b || !slugOk(b.projeto) || !Object.hasOwn(CATALOGO, b.conector)) return J({ error: 'Projeto ou conector inválido.' }, 400);
    try { await kv.delete(grantKey(b.projeto, b.conector)); }
    catch { return J({ error: 'Não consegui revogar agora.' }, 503); }
    return J({ ok: true, revogado: true }, 200);
  }
  /* Gira o token de visitante de uma concessão pública: o token anterior deixa de
     valer na hora (após a propagação do KV) e o novo só aparece nesta resposta.
     Revogar a concessão também revoga o token; não há "remover token" — sem ele a
     concessão voltaria ao modo antigo, só com origem e cota. */
  if (path === 'conectores/token' && request.method === 'POST') {
    const b = await jsonBody(request);
    if (!b || Object.keys(b).some(k => !['projeto', 'conector'].includes(k)) || !slugOk(b.projeto) || !Object.hasOwn(CATALOGO, b.conector))
      return J({ error: 'Projeto ou conector inválido.' }, 400);
    const g = await lerGrant(kv, b.projeto, b.conector);
    if (!g) return J({ error: 'Concessão não encontrada.' }, 404);
    if (g.publico !== true) return J({ error: 'O token de visitante só existe para concessões públicas.' }, 403);
    const token = await gerarToken();
    g.tokenHash = await hashToken(token);
    g.tokenCriadoEm = new Date().toISOString();
    try { await kv.put(grantKey(g.projeto, g.conector), JSON.stringify(g)); }
    catch { return J({ error: 'Não consegui gerar o token agora.' }, 503); }
    return J({ ok: true, token }, 200);
  }
  if (path === 'conectores/executar' && request.method === 'POST') {
    const b = await jsonBody(request);
    if (!b || !slugOk(b.projeto) || typeof b.operacao !== 'string') return J({ error: 'Pedido inválido.' }, 400);
    const g = await lerGrant(kv, b.projeto, b.conector);
    if (!g) return J({ error: 'Conector não aprovado para este projeto.' }, 403);
    const r = await executar(kv, g, b.operacao, b.entrada, request, false, env);
    return J(r.ok ? r : { error: r.error }, r.ok ? 200 : r.status);
  }
  if (path === 'publico/conectores/executar' && request.method === 'OPTIONS') {
    const params = new URL(request.url).searchParams;
    const projeto = params.get('projeto') || '', conector = params.get('conector') || '';
    if (!slugOk(projeto) || !Object.hasOwn(CATALOGO, conector)) return J({ error: 'Projeto ou conector inválido.' }, 400);
    const g = await lerGrant(kv, projeto, conector);
    const origin = request.headers.get('Origin') || '';
    if (!g || g.publico !== true || !g.origens.includes(origin)) return J({ error: 'Origem não autorizada.' }, 403);
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (path === 'publico/conectores/executar' && request.method === 'POST') {
    const b = await jsonBody(request);
    if (!b || !slugOk(b.projeto) || typeof b.operacao !== 'string') return J({ error: 'Pedido inválido.' }, 400);
    const origin = request.headers.get('Origin') || '';
    const g = await lerGrant(kv, b.projeto, b.conector);
    if (!g || g.publico !== true || !g.origens.includes(origin))
      return respostaPublica({ error: 'Projeto, conector ou origem não autorizados.' }, 403, origemOk(origin) ? origin : 'null');
    /* Token de visitante: só vale junto com a origem exata e a cota atômica.
       Concessão sem token (aprovada antes do Passo 3) segue só com origem e cota.
       Token errado não consome cota: a conferência vem antes da execução. */
    if (g.tokenHash) {
      const apresentado = request.headers.get('X-PocketCode-Token') || '';
      if (!await tokenConfere(apresentado, g.tokenHash))
        return respostaPublica({ error: 'Token de visitante inválido.' }, 403, origin);
    }
    const r = await executar(kv, g, b.operacao, b.entrada, request, true, env);
    return respostaPublica(r.ok ? r : { error: r.error }, r.ok ? 200 : r.status, origin);
  }
  return null;
}

export { CATALOGO, slugOk, origemOk, validaEntrada, executarOpenMeteo, executarWikipedia, executarFreesound, limitesPublicosDO, gerarToken, hashToken, tokenConfere, rotaConectores };
