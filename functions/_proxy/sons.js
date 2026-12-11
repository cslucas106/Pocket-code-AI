/* 🔊 Sons de ambiente do modo Vídeo (Freesound). Precisa do segredo FREESOUND_API_KEY no Cloudflare (a chave nunca vai para o app).
     /api/sons?q=...&pagina=N  busca sons curtos (1 a 30 s) com licença CC0 ou CC BY (sem as "não comercial") e devolve
                               [{ url (prévia MP3 de alta qualidade), pagina, autor, licenca, titulo, duracao, fonte,
                                  tags, descricao, avaliacao, downloads }] — os metadados alimentam o ranking
                               de ambiente do app (js/video-sons-ranking.js), que não ouve o som
     /api/som?url=...          baixa a prévia escolhida (só cdn.freesound.org, só MP3, até SOM_MAX) e devolve { audio (base64), mime }
   O app grava o MP3 em videos/<nome>/sons/som-N.mp3 e o juntar.py do meus-videos mistura baixinho na cena.
   Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';

const POR_PAGINA = 15,
  /* 30 s: alinhado com os 30 s do app (baixaSom, js/video-sons.js). Com 15 s o proxy abortava antes do app e o som caía sem retry. */
  TEMPO = 30000,
  SOM_MAX = 3 * 1024 * 1024,
  Q_MAX = 100;

const limpo = (/** @type {any} */ v, n = 120) =>
  String(v || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);

/** Endereço da licença do Freesound → nome curto; null = licença que não serve (não comercial, Sampling+) */
function licencaDoSom(/** @type {any} */ url) {
  const u = String(url || '').toLowerCase();
  if (/publicdomain\/zero/.test(u)) return 'CC0';
  const m = /creativecommons\.org\/licenses\/by\/(\d(?:\.\d)?)/.exec(u);
  return m ? 'CC BY ' + m[1] : null;
}

/** Resposta da busca do Freesound → lista de sons que servem */
function sonsDoFreesound(/** @type {any} */ j) {
  return ((j && j.results) || [])
    .map((/** @type {any} */ s) => ({
      url: String(
        (s.previews && (s.previews['preview-hq-mp3'] || s.previews['preview-lq-mp3'])) || ''
      ),
      pagina: String(s.url || ''),
      autor: limpo(s.username, 80),
      licenca: licencaDoSom(s.license),
      titulo: limpo(s.name, 100),
      duracao: Math.round((Number(s.duration) || 0) * 10) / 10,
      fonte: 'Freesound',
      tags: (Array.isArray(s.tags) ? s.tags : [])
        .map(tag => limpo(tag, 40))
        .filter(Boolean)
        .slice(0, 20),
      descricao: limpo(s.description, 300),
      avaliacao:
        Number.isFinite(Number(s.avg_rating)) && Number(s.avg_rating) > 0
          ? Math.round(Math.min(5, Number(s.avg_rating)) * 10) / 10
          : null,
      downloads: Math.max(0, Math.floor(Number(s.num_downloads) || 0))
    }))
    .filter(
      (/** @type {any} */ s) =>
        s.licenca &&
        s.autor &&
        s.duracao >= 1 &&
        s.duracao <= 30 &&
        /^https:\/\/cdn\.freesound\.org\/previews\/[\w/.-]+\.mp3$/.test(s.url) &&
        /^https:\/\/freesound\.org\/people\//.test(s.pagina)
    );
}

async function rotaSons(request, env, url) {
  if (request.method !== 'GET') return J({ error: 'Use GET.' }, 405);
  const chave = String((env && env.FREESOUND_API_KEY) || '').trim();
  if (!chave)
    return J(
      {
        error: 'Falta o segredo FREESOUND_API_KEY no Cloudflare (Settings > Variables and Secrets).'
      },
      501
    );
  const q = limpo(url.searchParams.get('q'), Q_MAX),
    pagina = Math.max(1, Math.min(20, Math.floor(Number(url.searchParams.get('pagina'))) || 1));
  if (!q) return J({ error: 'Escreva o que procurar.' }, 400);
  const p = new URLSearchParams({
    query: q,
    filter: 'duration:[1 TO 30] license:("Creative Commons 0" OR "Attribution")',
    fields:
      'id,name,username,license,duration,previews,url,tags,description,avg_rating,num_downloads',
    page_size: String(POR_PAGINA),
    page: String(pagina),
    token: chave
  });
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), TEMPO);
  try {
    const r = await fetch('https://freesound.org/apiv2/search/text/?' + p.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'pocketcode-ai/1.0 (sons para video)' },
      redirect: 'manual',
      signal: ac.signal
    });
    if (r.status === 404) return J({ sons: [], pagina, mais: false }); // página depois da última
    if (!r.ok)
      return J(
        {
          error:
            r.status === 401
              ? 'O Freesound recusou a chave (confira o FREESOUND_API_KEY).'
              : r.status === 429
                ? 'Muitas buscas seguidas no Freesound: espere um minuto.'
                : 'O Freesound respondeu ' + r.status + '.'
        },
        502
      );
    const j = await r.json();
    const sons = sonsDoFreesound(j);
    return J({ sons, pagina, mais: !!(j && j.next) });
  } catch (e) {
    return J(
      {
        error:
          e && e.name === 'AbortError'
            ? 'O Freesound demorou demais. Tente de novo.'
            : 'Não consegui falar com o Freesound: ' + ((e && e.message) || e)
      },
      502
    );
  } finally {
    clearTimeout(tm);
  }
}

/** Prévia do Freesound aceita para baixar, ou null */
function urlSomLiberada(/** @type {any} */ txt) {
  let u;
  try {
    u = new URL(String(txt || ''));
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.hostname !== 'cdn.freesound.org' || u.username || u.password)
    return null;
  if (u.port && u.port !== '443') return null;
  if (!/^\/previews\/[\w/.-]+\.mp3$/.test(u.pathname)) return null;
  u.hash = '';
  u.search = '';
  return u;
}

function base64De(/** @type {Uint8Array} */ b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

async function rotaSom(request, url) {
  if (request.method !== 'GET') return J({ error: 'Use GET.' }, 405);
  const alvo = urlSomLiberada(url.searchParams.get('url'));
  if (!alvo) return J({ error: 'Só prévias MP3 de https://cdn.freesound.org.' }, 403);
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), TEMPO);
  try {
    const r = await fetch(alvo.href, { redirect: 'error', signal: ac.signal });
    if (!r.ok) {
      /* 429: o app espera mais antes de tentar de novo — devolve o Retry-After do Freesound (segundos, até 60) ou 10 s. */
      if (r.status === 429) {
        const espera = Math.max(
          1,
          Math.min(60, Math.floor(Number(r.headers.get('retry-after')) || 10))
        );
        return J(
          { error: 'O Freesound respondeu 429 (muitas requisições).', retryAfter: espera },
          502
        );
      }
      return J({ error: 'O Freesound respondeu ' + r.status + '.' }, 502);
    }
    const leitor = r.body && r.body.getReader();
    if (!leitor) return J({ error: 'Resposta vazia.' }, 502);
    const partes = [];
    let n = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      n += value.length;
      if (n > SOM_MAX) {
        try {
          await leitor.cancel();
        } catch {}
        return J({ error: 'Som grande demais.' }, 413);
      }
      partes.push(value);
    }
    const tudo = new Uint8Array(n);
    let o = 0;
    for (const p of partes) {
      tudo.set(p, o);
      o += p.length;
    }
    /* MP3: começa com "ID3" ou com o sincronismo de quadro (0xFF 0xEx/0xFx) */
    const mp3 =
      (tudo[0] === 0x49 && tudo[1] === 0x44 && tudo[2] === 0x33) ||
      (tudo[0] === 0xff && (tudo[1] & 0xe0) === 0xe0);
    if (!mp3) return J({ error: 'Não é um MP3.' }, 502);
    return J({ audio: base64De(tudo), mime: 'audio/mpeg' });
  } catch (e) {
    return J(
      {
        error:
          e && e.name === 'AbortError'
            ? 'O Freesound demorou demais para mandar o som.'
            : 'Não consegui baixar o som: ' + ((e && e.message) || e)
      },
      502
    );
  } finally {
    clearTimeout(tm);
  }
}

export { rotaSons, rotaSom, sonsDoFreesound, licencaDoSom, urlSomLiberada, TEMPO };
