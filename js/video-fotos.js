/* 📷 Fotos reais para o fundo das cenas do vídeo: Wikimedia Commons (padrão), Pixabay e NASA (tela de busca da cena).
   A IA sugere um termo de busca por cena ("fotoBusca"); o app procura no Commons pelo /api/dados (commons.wikimedia.org é
   fonte liberada), fica só com licença livre (CC0, domínio público, CC BY, CC BY-SA) e guarda na cena o endereço, o autor,
   a licença e a página da foto. Ao gravar o pedido, o app baixa cada foto pelo /api/foto (o Cloudflare busca no Commons) e grava em
   videos/<nome>/fundos/foto-N.jpg: o GitHub Actions baixando direto recebe 429 (a Wikimedia limita os servidores do GitHub).
   Foto que o app não conseguir baixar fica só com o endereço, e o scripts/fotos.mjs do meus-videos ainda tenta. O crédito aparece
   na cena, no fim do vídeo, nas notas e no post. */
import { cabecalhosApp, offMsg, servidor } from './base.js';
import { MAX_FOTOS, fotoValida } from './video-regras.js';
import { buscaFotoComFallback } from './video-fotos-fallback.js';

const LARGURA = 1280, // tamanho da foto que o vídeo usa (a miniatura do Commons nessa largura)
  POR_BUSCA = 12;

/* Fontes da busca de fotos: o Commons o app busca pelo /api/dados; Pixabay (com a chave no Cloudflare) e NASA pelo /api/fotos */
const FONTES_FOTO = [
  { id: 'commons', nome: 'Wikimedia' },
  { id: 'pixabay', nome: 'Pixabay' },
  { id: 'nasa', nome: 'NASA' }
];

/** Endereço da busca de imagens no Commons (arquivos de imagem, com autor e licença); pagina começa em 1 */
function urlBuscaCommons(/** @type {string} */ termo, pagina = 1) {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: String(POR_BUSCA),
    gsroffset: String((Math.max(1, pagina) - 1) * POR_BUSCA),
    gsrsearch: String(termo || '').trim() + ' filetype:bitmap',
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(LARGURA),
    iiextmetadatafilter: 'LicenseShortName|Artist|Credit|LicenseUrl|ObjectName|ImageDescription',
    iiextmetadatalanguage: 'pt'
  });
  return 'https://commons.wikimedia.org/w/api.php?' + q.toString();
}

/** Texto puro de um campo do Commons (o autor vem em HTML, com links) */
const semHtml = (/** @type {any} */ v) =>
  String(v || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Licença livre que dá para usar em vídeo, com crédito */
const LICENCA_LIVRE = /^(cc0|cc[ -]by(-sa)?(\s|$|-)|public domain|pd\b|domínio público)/i;

/**
 * Lê a resposta da busca do Commons e devolve as fotos que servem, na ordem da busca:
 * [{ url, pagina, autor, licenca, titulo, largura, altura }]. Fica de fora: licença não livre, sem autor, menor que 800 px,
 * e o que não for JPEG/PNG.
 */
function fotosDaResposta(/** @type {string} */ corpo) {
  let j;
  try {
    j = JSON.parse(corpo);
  } catch {
    return [];
  }
  const pags = (j && j.query && j.query.pages) || [];
  return (Array.isArray(pags) ? pags : Object.values(pags))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => (a.index || 0) - (b.index || 0))
    .map((/** @type {any} */ p) => {
      const ii = (p.imageinfo || [])[0] || {};
      const m = ii.extmetadata || {};
      const licenca = semHtml(m.LicenseShortName && m.LicenseShortName.value);
      const autor = semHtml(m.Artist && m.Artist.value).slice(0, 120);
      const url = String(ii.thumburl || ii.url || '');
      return {
        url,
        /* miniatura para a grade: a mesma foto em 330 px (tamanho padrão das miniaturas do Commons) */
        miniatura: url.replace(/\/\d+px-([^/]+)$/, '/330px-$1'),
        fonte: 'Wikimedia Commons',
        pagina: String(ii.descriptionurl || ''),
        autor: autor || '',
        licenca: licenca.slice(0, 40),
        titulo: semHtml(
          (m.ObjectName && m.ObjectName.value) || String(p.title || '').replace(/^File:/, '')
        ),
        descricao: semHtml(m.ImageDescription && m.ImageDescription.value).slice(0, 500),
        largura: Number(ii.width) || 0,
        altura: Number(ii.height) || 0,
        mime: String(ii.mime || '')
      };
    })
    .filter(
      f =>
        /^image\/(jpeg|png)$/.test(f.mime) &&
        f.largura >= 800 &&
        LICENCA_LIVRE.test(f.licenca) &&
        fotoValida(f)
    )
    .map(({ mime, ...f }) => f);
}

/** Procura fotos para um termo numa fonte (commons, pixabay ou nasa), na página pedida. Devolve a lista (pode ser vazia).
    erro = true: erros da fonte viram exceção (para a tela de busca mostrar o motivo); senão viram lista vazia. */
async function buscaFotos(
  /** @type {string} */ termo,
  fonte = 'commons',
  pagina = 1,
  erro = false,
  idioma = 'auto'
) {
  if (!termo || servidor.ok === false || servidor.locked) {
    if (servidor.locked) throw Error(offMsg());
    return [];
  }
  try {
    if (fonte === 'commons') {
      const r = await fetch(
        '/api/dados?url=' + encodeURIComponent(urlBuscaCommons(termo, pagina)),
        {
          headers: cabecalhosApp()
        }
      );
      const j = await r.json();
      if (!r.ok || !j.ok)
        throw Error(j.error || 'O Commons respondeu ' + (j.status || r.status) + '.');
      return fotosDaResposta(String(j.corpo || ''));
    }
    const q = new URLSearchParams({ fonte, q: termo, pagina: String(pagina), idioma });
    const r = await fetch('/api/fotos?' + q.toString(), { headers: cabecalhosApp() });
    const j = await r
      .json()
      .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
    if (!r.ok) throw Error(j.error || String(r.status));
    return (j.fotos || []).filter((/** @type {any} */ f) => fotoValida(f));
  } catch (e) {
    if (erro) throw e;
    return [];
  }
}

/** Baixa a foto pelo proxy: { image (base64), mime }. Erro vira exceção. */
async function baixaFoto(/** @type {string} */ url) {
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), 30000);
  try {
    const r = await fetch('/api/foto?url=' + encodeURIComponent(url), {
      headers: cabecalhosApp(),
      signal: ac.signal
    });
    const j = await r
      .json()
      .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
    if (!r.ok || !j.image) throw Error(j.error || String(r.status));
    return j;
  } finally {
    clearTimeout(tm);
  }
}

/** Fontes que dá para usar agora (o Pixabay só com o segredo PIXABAY_API_KEY no Cloudflare) */
const fontesFotoLiberadas = () => FONTES_FOTO.filter(f => f.id !== 'pixabay' || servidor.pixabay);

/**
 * Para cada cena com "fotoBusca" (até MAX_FOTOS), procura no Commons e põe a 1ª foto boa em cena.foto.
 * Devolve { pedido, opcoes } — opcoes[i] = todas as fotos achadas para a cena i.
 * aviso(txt) mostra o andamento.
 */
async function poeFotos(
  /** @type {any} */ pedido,
  /** @type {(t:string)=>void} */ aviso = () => {}
) {
  const opcoes = /** @type {Record<number, any[]>} */ ({});
  const cenas = [...(pedido.cenas || [])];
  const alvo = cenas
    .map((c, i) => [c, i])
    .filter(
      ([c]) => c && typeof c.fotoBusca === 'string' && c.fotoBusca.trim() && !fotoValida(c.foto)
    )
    .slice(0, MAX_FOTOS);
  for (const [k, [c, i]] of alvo.entries()) {
    aviso(`Procurando fotos (${k + 1} de ${alvo.length}): ${c.fotoBusca}`);
    /* Wikimedia primeiro; Pixabay se configurado; NASA como fallback público, sem chave. */
    const l = await buscaFotoComFallback(
      { en: c.fotoBusca, pt: c.fotoBuscaPt },
      buscaFotos,
      !!servidor.pixabay
    );
    opcoes[i] = l;
    const { foto, ...resto } = c;
    cenas[i] = l.length ? { ...resto, foto: l[0] } : resto;
  }
  return { pedido: { ...pedido, cenas }, opcoes };
}

export {
  FONTES_FOTO,
  LICENCA_LIVRE,
  urlBuscaCommons,
  fotosDaResposta,
  buscaFotos,
  baixaFoto,
  fontesFotoLiberadas,
  poeFotos
};
