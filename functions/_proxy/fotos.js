/* /api/fotos?fonte=pixabay|nasa&q=...&pagina=N: busca fotos para as cenas do modo Vídeo e devolve uma lista no mesmo formato
   das fotos do Wikimedia Commons (que o app busca sozinho pelo /api/dados):
     [{ url, miniatura, pagina, autor, licenca, titulo, largura, altura, fonte }]
   - Pixabay: precisa do segredo PIXABAY_API_KEY no Cloudflare (a chave nunca vai para o app). Licença Pixabay: livre, sem crédito
     obrigatório; o app mostra o crédito mesmo assim.
   - NASA (images-api.nasa.gov): sem chave. Imagens da NASA em geral não têm direito autoral; ficam de fora as que dizem ser de
     terceiros (©, copyright, agências de foto).
   Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';

const POR_PAGINA = 24,
  TEMPO = 15000,
  Q_MAX = 100;

/** Texto curto e limpo (sem tags HTML) */
const limpo = (/** @type {any} */ v, n = 120) =>
  String(v || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);

/** Lê a página pedida (1 a 20) */
const paginaDe = (/** @type {any} */ v) => Math.max(1, Math.min(20, Math.floor(Number(v)) || 1));

async function pegaJson(url, sinal) {
  const r = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'pocketcode-ai/1.0 (fotos para video)' },
    redirect: 'manual',
    signal: sinal
  });
  if (!r.ok) throw Object.assign(Error('A fonte respondeu ' + r.status + '.'), { st: r.status });
  return r.json();
}

/* ---------- Pixabay ---------- */
/** Resposta da API do Pixabay → lista de fotos */
function fotosDoPixabay(/** @type {any} */ j) {
  return ((j && j.hits) || [])
    .map((/** @type {any} */ h) => ({
      url: String(h.largeImageURL || h.webformatURL || ''),
      miniatura: String(h.webformatURL || h.previewURL || ''),
      pagina: String(h.pageURL || ''),
      autor: limpo(h.user, 80) || 'Pixabay',
      licenca: 'Licença Pixabay',
      titulo: limpo(h.tags, 120),
      largura: Number(h.imageWidth) || 0,
      altura: Number(h.imageHeight) || 0,
      fonte: 'Pixabay'
    }))
    .filter(
      (/** @type {any} */ f) =>
        /^https:\/\/(cdn\.)?pixabay\.com\//.test(f.url) &&
        /^https:\/\/pixabay\.com\//.test(f.pagina)
    );
}
async function buscaPixabay(q, pagina, env, sinal, idioma = 'auto') {
  const chave = String((env && env.PIXABAY_API_KEY) || '').trim();
  if (!chave)
    throw Object.assign(
      Error('Falta o segredo PIXABAY_API_KEY no Cloudflare (Settings > Variables and Secrets).'),
      { st: 501 }
    );
  const pede = async (/** @type {string} */ lang) => {
    const p = new URLSearchParams({
      key: chave,
      q,
      lang,
      image_type: 'photo',
      safesearch: 'true',
      per_page: String(POR_PAGINA),
      page: String(pagina)
    });
    return fotosDoPixabay(await pegaJson('https://pixabay.com/api/?' + p.toString(), sinal));
  };
  if (idioma === 'en' || idioma === 'pt') return pede(idioma);
  /* Busca manual: mantém o comportamento automático para termos digitados pela pessoa. */
  const ingles = await pede('en');
  return ingles.length ? ingles : pede('pt');
}

/* ---------- NASA ---------- */
/** Foto de terceiros (com direito autoral) que aparece na biblioteca da NASA */
const DE_TERCEIROS =
  /©|\(c\)\s|copyright|getty|reuters|associated press|\bap photo|afp\b|shutterstock|all rights reserved/i;
/** Resposta da API da NASA → lista de fotos (a foto grande é a versão ~large; o /api/foto tenta ~medium e ~small se faltar) */
function fotosDaNasa(/** @type {any} */ j) {
  const itens = (j && j.collection && j.collection.items) || [];
  return itens
    .map((/** @type {any} */ it) => {
      const d = (it.data || [])[0] || {},
        mini = String(
          ((it.links || []).find((/** @type {any} */ l) => l.render === 'image') || {}).href || ''
        ),
        id = String(d.nasa_id || '');
      const autor = limpo(d.photographer || d.secondary_creator, 80);
      return {
        url: mini.replace(/~(thumb|small|medium|large|orig)\.(jpe?g|png)$/i, '~large.jpg'),
        miniatura: mini,
        pagina: id ? 'https://images.nasa.gov/details/' + encodeURIComponent(id) : '',
        autor: autor ? autor + ' / NASA' : 'NASA' + (d.center ? ' / ' + limpo(d.center, 20) : ''),
        licenca: 'Domínio público (NASA)',
        titulo: limpo(d.title, 120),
        descricao: limpo(d.description, 800),
        largura: 0,
        altura: 0,
        fonte: 'NASA',
        _texto: [
          d.title,
          d.description,
          d.photographer,
          d.secondary_creator,
          (d.keywords || []).join(' ')
        ].join(' ')
      };
    })
    .filter(
      (/** @type {any} */ f) =>
        !!f.pagina &&
        /^https:\/\/images-assets\.nasa\.gov\/image\//.test(f.url) &&
        /~large\.jpg$/.test(f.url) &&
        !DE_TERCEIROS.test(f._texto)
    )
    .map(({ _texto, ...f }) => f);
}
async function buscaNasa(q, pagina, sinal) {
  const p = new URLSearchParams({
    q,
    media_type: 'image',
    page: String(pagina),
    page_size: String(POR_PAGINA)
  });
  return fotosDaNasa(await pegaJson('https://images-api.nasa.gov/search?' + p.toString(), sinal));
}

async function rotaFotos(request, env, url) {
  if (request.method !== 'GET') return J({ error: 'Use GET.' }, 405);
  const fonte = url.searchParams.get('fonte'),
    q = limpo(url.searchParams.get('q'), Q_MAX),
    pagina = paginaDe(url.searchParams.get('pagina')),
    idioma = url.searchParams.get('idioma') === 'pt' ? 'pt' : url.searchParams.get('idioma') === 'en' ? 'en' : 'auto';
  if (!q) return J({ error: 'Escreva o que procurar.' }, 400);
  if (fonte !== 'pixabay' && fonte !== 'nasa')
    return J({ error: 'Fonte desconhecida: use pixabay ou nasa.' }, 400);
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), TEMPO);
  try {
    const fotos =
      fonte === 'pixabay'
        ? await buscaPixabay(q, pagina, env, ac.signal, idioma)
        : await buscaNasa(q, pagina, ac.signal);
    return J({ fotos, pagina, mais: fotos.length >= POR_PAGINA / 2 });
  } catch (e) {
    const st = e && e.st;
    return J(
      {
        error:
          e && e.name === 'AbortError'
            ? 'A busca demorou demais. Tente de novo.'
            : st === 429
              ? 'Muitas buscas seguidas: espere um minuto.'
              : (e && e.message) || String(e)
      },
      st === 501 ? 501 : 502
    );
  } finally {
    clearTimeout(tm);
  }
}

export { rotaFotos, fotosDoPixabay, fotosDaNasa, DE_TERCEIROS };
