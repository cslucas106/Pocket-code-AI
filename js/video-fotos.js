/* 📷 Fotos reais para o fundo das cenas do vídeo: Brave (motor principal), Wikimedia Commons, Pixabay e NASA (fallback).
   A IA sugere um termo de busca por cena ("fotoBusca"); o app procura primeiro no Brave pelo /api/fotos (a chave BRAVE_API_KEY
   fica no Cloudflare) e, se o Brave falhar, não retornar nada ou nada combinar com a cena, cai sozinho para o Commons (pelo
   /api/dados, só licença livre), o Pixabay e a NASA, nessa ordem. O Safe Search do Brave tem botão na tela de busca (ligado é o
   padrão; a escolha fica guardada no aparelho, prefs.safeSearch). No Brave dá para usar qualquer imagem dos resultados: a licença
   não é garantida (o aviso fica só na tela de busca; a licenca vai vazia para não marcar o vídeo), o autor é o site
   de origem e a página da foto fica guardada na cena.
   Ao gravar o pedido, o app baixa cada foto pelo /api/foto e grava em videos/<nome>/fundos/foto-N.jpg: o GitHub Actions baixando
   direto recebe 429 (a Wikimedia limita os servidores do GitHub). Foto que o app não conseguir baixar fica só com o endereço, e o
   scripts/fotos.mjs do meus-videos ainda tenta. O crédito aparece na cena, no fim do vídeo, nas notas e no post. */
import { cabecalhosApp, offMsg, prefs, servidor } from './base.js';
import { pedeIa } from './chamada-ia.js';
import { MAX_FOTOS, fotoValida } from './video-regras.js';
import { buscaFotoComFallback, siteDaFoto } from './video-fotos-fallback.js';
import { julgaFotos } from './video-fotos-juiz.js';

const LARGURA = 1280, // tamanho da foto que o vídeo usa (a miniatura do Commons nessa largura)
  POR_BUSCA = 12;

/* Fontes da busca de fotos, na ordem de preferência: Brave é o motor principal; Wikimedia, Pixabay e NASA são o fallback.
   O Commons o app busca pelo /api/dados; Brave e Pixabay (com as chaves no Cloudflare) e NASA pelo /api/fotos. */
const FONTES_FOTO = [
  { id: 'brave', nome: 'Brave' },
  { id: 'commons', nome: 'Wikimedia' },
  { id: 'pixabay', nome: 'Pixabay' },
  { id: 'nasa', nome: 'NASA' }
];
/** Safe Search do Brave ligado? Ligado é o padrão; o botão da tela de busca guarda a escolha em prefs.safeSearch */
const safeSearchLigado = () => prefs.safeSearch !== false;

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

/** Procura fotos para um termo numa fonte (brave, commons, pixabay ou nasa), na página pedida. Devolve a lista (pode ser vazia).
    erro = true: erros da fonte viram exceção (para a tela de busca mostrar o motivo); senão viram lista vazia. */
async function buscaFotos(
  /** @type {string} */ termo,
  fonte = 'brave',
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
    if (fonte === 'brave') q.set('safesearch', safeSearchLigado() ? '1' : '0');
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

/** Baixa a foto pelo proxy: { image (base64), mime }. Erro vira exceção.
    Aceita o endereço ou a foto inteira: na foto do Brave, tenta a imagem original (com a assinatura do servidor) e, se ela
    falhar (site fora do ar, formato que não é JPEG/PNG, grande demais), tenta a miniatura do Brave — assim qualquer imagem
    escolhida nos resultados dá para usar, sem travar nas que falham. */
async function baixaFoto(/** @type {any} */ foto) {
  const tentativas =
    typeof foto === 'string'
      ? [{ url: foto }]
      : [
          { url: foto && foto.url, assinatura: foto && foto.assinatura },
          ...(foto && foto.miniatura && foto.miniatura !== foto.url
            ? [{ url: foto.miniatura }]
            : [])
        ].filter(t => t.url);
  let ultimoErro;
  for (const t of tentativas) {
    const ac = new AbortController(),
      tm = setTimeout(() => ac.abort(), 30000);
    try {
      const q = new URLSearchParams({ url: t.url });
      if (t.assinatura) q.set('assinatura', t.assinatura);
      const r = await fetch('/api/foto?' + q.toString(), {
        headers: cabecalhosApp(),
        signal: ac.signal
      });
      const j = await r
        .json()
        .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
      if (!r.ok || !j.image) throw Error(j.error || String(r.status));
      return j;
    } catch (e) {
      ultimoErro = e;
    } finally {
      clearTimeout(tm);
    }
  }
  throw ultimoErro || Error('Não consegui baixar a foto.');
}

/** Fontes que dá para usar agora (Brave e Pixabay só com os segredos BRAVE_API_KEY/PIXABAY_API_KEY no Cloudflare) */
const fontesFotoLiberadas = () =>
  FONTES_FOTO.filter(
    f => (f.id !== 'brave' || servidor.brave) && (f.id !== 'pixabay' || servidor.pixabay)
  );

/**
 * Para cada cena com "fotoBusca" (até MAX_FOTOS), procura no Brave (fallback: Commons, Pixabay, NASA),
 * classifica as candidatas pelo ranking de metadados (sem repetir imagem/site de outra cena) e põe a
 * melhor em cena.foto. Depois, se houver dúvida real em alguma cena, uma única chamada de IA de texto
 * por vídeo julga as melhores candidatas contra a narração (video-fotos-juiz.js); se ela falhar,
 * vale o ranking. Devolve { pedido, opcoes } — opcoes[i] = todas as fotos achadas para a cena i.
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
  /* imagens/sites já escolhidos (inclusive fotos que a cena já tinha): não repetir no mesmo vídeo */
  const usadas = new Set(cenas.filter(c => c && fotoValida(c.foto)).map(c => c.foto.url));
  const sitesUsados = new Set(
    cenas
      .filter(c => c && fotoValida(c.foto))
      .map(c => siteDaFoto(c.foto))
      .filter(Boolean)
  );
  for (const [k, [c, i]] of alvo.entries()) {
    aviso(`Procurando fotos (${k + 1} de ${alvo.length}): ${c.fotoBusca}`);
    /* Brave primeiro (motor principal); se falhar, não retornar nada ou nada combinar, Wikimedia, Pixabay e NASA de fallback. */
    const l = await buscaFotoComFallback(
      { en: c.fotoBusca, pt: c.fotoBuscaPt },
      buscaFotos,
      { brave: !!servidor.brave, pixabay: !!servidor.pixabay },
      {
        formato: pedido.formato,
        cenaTxt: [c.titulo, c.narracao].filter(Boolean).join(' '),
        usadas,
        sitesUsados
      }
    );
    opcoes[i] = l;
    const { foto, ...resto } = c;
    cenas[i] = l.length ? { ...resto, foto: l[0] } : resto;
    if (l.length) {
      usadas.add(l[0].url);
      const site = siteDaFoto(l[0]);
      if (site) sitesUsados.add(site);
    }
  }
  /* Juiz de IA de texto (1 chamada por vídeo, só com dúvida real): pode trocar a foto da cena.
     Nunca repete imagem de outra cena: se o juiz escolher uma já usada, fica a do ranking. */
  const julgadas = await julgaFotos(cenas, opcoes, pedeIa, { formato: pedido.formato, aviso });
  const finais = new Set();
  for (const [i, c] of cenas.entries()) {
    const escolhida = julgadas[i];
    if (escolhida && fotoValida(escolhida) && !finais.has(escolhida.url))
      cenas[i] = { ...c, foto: escolhida };
    if (cenas[i] && fotoValida(cenas[i].foto)) finais.add(cenas[i].foto.url);
  }
  return { pedido: { ...pedido, cenas }, opcoes };
}

export {
  FONTES_FOTO,
  safeSearchLigado,
  LICENCA_LIVRE,
  urlBuscaCommons,
  fotosDaResposta,
  buscaFotos,
  baixaFoto,
  fontesFotoLiberadas,
  poeFotos
};
