/* Classifica fotos pelo assunto pedido, usando só metadados (título, descrição, tags, site, dimensões).
   A escolha automática é "cega": ninguém olha a imagem. Por isso a nota (pontuaFoto) não é só
   "quantas palavras do termo aparecem no título" — nome próprio pesa mais que palavra genérica,
   site de stock com marca d'água e logo/mapa/ilustração perdem ponto, foto pequena ou na proporção
   errada perde um pouco, e repetir a imagem de outra cena perde muito. Depois do ranking, uma
   chamada de IA de texto por vídeo pode julgar as melhores candidatas (video-fotos-juiz.js). */
const PARADAS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'over',
  'under',
  'near',
  'at',
  'in',
  'on',
  'of',
  'a',
  'an',
  'to',
  'by',
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'com',
  'sem',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'para',
  'por',
  'um',
  'uma',
  'uns',
  'umas',
  'sobre',
  'vista',
  'foto',
  'imagem',
  'real',
  'photography',
  'photo',
  'image'
]);

/* Palavras que descrevem qualquer foto: combinam fácil e provam pouco. Valem menos na nota. */
const GENERICAS = new Set([
  'aerial',
  'beach',
  'praia',
  'view',
  'city',
  'cidade',
  'town',
  'nature',
  'natureza',
  'landscape',
  'paisagem',
  'sunset',
  'sunrise',
  'sky',
  'ceu',
  'sea',
  'mar',
  'ocean',
  'oceano',
  'river',
  'rio',
  'mountain',
  'montanha',
  'forest',
  'floresta',
  'street',
  'rua',
  'building',
  'predio',
  'people',
  'pessoas',
  'beautiful',
  'bonita',
  'travel',
  'turismo',
  'tourism',
  'background',
  'wallpaper',
  'scenic',
  'panorama',
  'panoramic',
  'coast',
  'costa',
  'island',
  'ilha',
  'lake',
  'lago',
  'park',
  'parque',
  'bridge',
  'ponte',
  'church',
  'igreja',
  'night',
  'noite',
  'day',
  'dia',
  'water',
  'agua',
  'green',
  'verde',
  'blue',
  'azul',
  'old',
  'antiga',
  'new',
  'nova',
  'famous',
  'famosa',
  'historic',
  'historica',
  'historico',
  'center',
  'centro',
  'downtown',
  'aerea',
  'aereo'
]);

/* Sites de stock cuja imagem de busca vem com marca d'água/preview ou licença paga: penalidade forte. */
const STOCK = [
  'magnific',
  'freepik',
  'shutterstock',
  'dreamstime',
  'alamy',
  '123rf',
  'depositphotos',
  'istockphoto',
  'istock',
  'adobestock',
  'stock.adobe',
  'vectorstock',
  'pngtree',
  'envato',
  'elements.envato',
  'bigstock',
  'canstockphoto',
  'fotolia',
  'colourbox',
  'agefotostock',
  'pond5',
  'storyblocks',
  'rawpixel',
  'vecteezy',
  'dreamstime',
  'stockfresh',
  'yayimages',
  'panthermedia',
  'zoonar',
  'imago-images',
  'dpa-picture'
];

/* Tipos de imagem que não são foto da cena (salvo se o termo pede exatamente isso). */
const TIPOS_RUINS = [
  ['logo', 'logotipo', 'logotype'],
  ['brasao', 'coat of arms', 'escudo'],
  ['mapa', 'map', 'mapas', 'maps'],
  ['screenshot', 'captura de tela', 'print'],
  ['banner'],
  ['ilustracao', 'illustration', 'ilustrado'],
  ['vetor', 'vector', 'clipart', 'clip art'],
  ['icone', 'icon', 'icons'],
  ['desenho', 'drawing', 'cartoon'],
  ['infografico', 'infographic'],
  ['watermark', 'marca dagua', 'marca d agua']
];

function tokens(texto) {
  return (
    String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .match(/[a-z0-9]+/g) || []
  ).filter(t => t.length > 2 && !PARADAS.has(t));
}

function normaliza(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/* Radical simples: praias≈praia, orbiting≈orbit, cidades≈cidade. Compara por prefixo comum longo. */
const SUFIXOS = [
  'mente',
  'ando',
  'endo',
  'indo',
  'ados',
  'adas',
  'ado',
  'ada',
  'idos',
  'idas',
  'ido',
  'ida',
  'ing',
  'oes',
  'ers',
  'ed',
  'er',
  'ly',
  'es',
  's'
];
function radical(palavra) {
  for (const sufixo of SUFIXOS)
    if (palavra.length - sufixo.length >= 4 && palavra.endsWith(sufixo))
      return palavra.slice(0, -sufixo.length);
  return palavra;
}
function combinaPalavra(a, b) {
  /* só variação de sufixo conta: erro de digitação ("coffe" por "coffee") não vira combinação */
  return a === b || radical(a) === radical(b);
}
const temPalavra = (conjunto, palavra) => {
  if (conjunto.has(palavra)) return true;
  for (const t of conjunto) if (combinaPalavra(t, palavra)) return true;
  return false;
};

/* Peso de cada palavra do termo: nome próprio (maiúscula no termo original, fora a 1ª palavra)
   vale 2, palavra comum vale 1, genérica vale 0,35. "Acaraú" decide; "praia" só ajuda. */
function pesosDoTermo(termo) {
  const brutas = String(termo || '').match(/[\p{L}0-9]+/gu) || [];
  const pesos = new Map();
  brutas.forEach((bruta, i) => {
    const t = normaliza(bruta);
    if (t.length <= 2 || PARADAS.has(t)) return;
    const proprio = i > 0 && /^\p{Lu}/u.test(bruta);
    const peso = GENERICAS.has(t) ? 0.35 : proprio ? 2 : 1;
    pesos.set(t, Math.max(pesos.get(t) || 0, peso));
  });
  return pesos;
}

/** Host/site da foto a partir de autor, página e endereço (para reconhecer stock e repetição). */
function siteDaFoto(foto) {
  for (const v of [foto && foto.pagina, foto && foto.url]) {
    try {
      return new URL(String(v || '')).hostname.replace(/^www\./, '').toLowerCase();
    } catch {}
  }
  return normaliza(foto && foto.autor).replace(/ /g, '');
}

/** Penalidade (0 = nenhuma) por stock com marca d'água, tipo errado, tamanho e proporção.
    opcoes: { formato: 'vertical'|'horizontal', usadas: Set de urls já escolhidas, sitesUsados: Set } */
function penalidadeFoto(foto, consultas, opcoes = {}) {
  let p = 0;
  const site = siteDaFoto(foto);
  const autorNorm = normaliza(foto && foto.autor).replace(/ /g, '');
  if (STOCK.some(s => site.includes(s) || autorNorm.includes(s.replace('.', '')))) p += 0.45;
  const texto = normaliza(
    [foto && foto.titulo, foto && foto.descricao, foto && foto.tags].filter(Boolean).join(' ')
  );
  const urlNorm = normaliza(foto && foto.url);
  const termosTxt = consultas.map(c => normaliza(typeof c === 'string' ? c : c.termo)).join(' ');
  for (const grupo of TIPOS_RUINS) {
    const pedeIsso = grupo.some(g => termosTxt.includes(normaliza(g)));
    if (pedeIsso) continue;
    if (
      grupo.some(
        g => texto.includes(normaliza(g)) || urlNorm.includes(normaliza(g).replace(/ /g, ''))
      )
    ) {
      p += 0.3;
      break;
    }
  }
  const larg = Number(foto && foto.largura) || 0,
    alt = Number(foto && foto.altura) || 0;
  if (larg && alt) {
    const menorLado = Math.min(larg, alt),
      maiorLado = Math.max(larg, alt);
    if (maiorLado < 500) p += 0.18;
    else if (maiorLado < 800) p += 0.08;
    else if (maiorLado >= 1600 && menorLado >= 900) p -= 0.02; // foto grande: bônus pequeno
    const alvo = opcoes.formato === 'horizontal' ? 16 / 9 : 9 / 16;
    const desvio = Math.abs(Math.log(larg / alt / alvo));
    p += Math.min(0.12, desvio * 0.05); // proporção longe do formato: corte maior, perde um pouco
  }
  if (opcoes.usadas && foto && opcoes.usadas.has(foto.url))
    p += 1; // mesma imagem em outra cena: fora
  else if (opcoes.sitesUsados && site && opcoes.sitesUsados.has(site)) p += 0.08;
  return p;
}

/**
 * Nota 0..1 da foto para as consultas (termos en/pt). Relevância ponderada do título/descrição/tags,
 * com autor/página/endereço como apoio fraco, bônus pequeno por palavras da cena e pela frase inteira,
 * menos a penalidade. opcoes: { formato, cenaTxt, usadas, sitesUsados }.
 */
function pontuaFoto(foto, consultas, opcoes = {}) {
  const principal = [foto && foto.titulo, foto && foto.descricao, foto && foto.tags]
    .filter(Boolean)
    .join(' ');
  const apoio = [foto && foto.autor, foto && foto.pagina, foto && foto.url, foto && foto.fonte]
    .filter(Boolean)
    .join(' ');
  const textoNormal = normaliza(principal);
  const palavras = new Set(tokens(principal));
  const palavrasApoio = new Set(tokens(apoio));
  const cena = new Set(tokens(opcoes.cenaTxt || ''));
  const relevancia = Math.max(
    0,
    ...consultas.map(consulta => {
      const termo = typeof consulta === 'string' ? consulta : consulta.termo;
      const pesos = pesosDoTermo(termo);
      if (!pesos.size) return 0;
      let total = 0,
        achado = 0;
      for (const [palavra, peso] of pesos) {
        total += peso;
        if (temPalavra(palavras, palavra)) achado += peso;
        else if (temPalavra(palavrasApoio, palavra)) achado += peso * 0.5;
      }
      const frase = normaliza(termo);
      const bonusFrase = frase.length > 5 && textoNormal.includes(frase) ? 0.1 : 0;
      return Math.min(1, (achado / total) * 0.9 + bonusFrase);
    })
  );
  let bonusCena = 0;
  if (cena.size) {
    const doTermo = new Set(consultas.flatMap(c => tokens(typeof c === 'string' ? c : c.termo)));
    const extras = [...cena].filter(t => !doTermo.has(t) && !GENERICAS.has(t));
    if (extras.length)
      bonusCena = 0.08 * (extras.filter(t => temPalavra(palavras, t)).length / extras.length);
  }
  const nota = relevancia + bonusCena - penalidadeFoto(foto, consultas, opcoes);
  return Math.max(0, Math.min(1, nota));
}

/** Como rankearFotos, mas devolve { foto, score, penalidade } — a parada antecipada e o juiz de IA usam. */
function rankearComNota(fotos, consultas, minimo = 0.3, opcoes = {}) {
  const lista = Array.isArray(fotos) ? fotos : [];
  const unicas = new Map();
  lista.forEach((foto, i) => {
    if (!foto || !foto.url) return;
    const penalidade = penalidadeFoto(foto, consultas, opcoes);
    /* posição original só desempata: no máximo +0,02 para a 1ª da fonte */
    const score = Math.min(
      1,
      pontuaFoto(foto, consultas, opcoes) + 0.02 * (1 - i / Math.max(1, lista.length))
    );
    if (score < minimo) return;
    const anterior = unicas.get(foto.url);
    if (!anterior || score > anterior.score) unicas.set(foto.url, { foto, score, penalidade });
  });
  return [...unicas.values()].sort((a, b) => b.score - a.score);
}

function rankearFotos(fotos, consultas, minimo = 0.3, opcoes = {}) {
  return rankearComNota(fotos, consultas, minimo, opcoes).map(x => x.foto);
}

/** Ordena sem descartar nada (grade da busca manual: melhores primeiro, nenhuma escondida). */
function ordenarFotos(fotos, consultas, opcoes = {}) {
  return rankearComNota(fotos, consultas, 0, opcoes).map(x => x.foto);
}

/**
 * Procura em idiomas e fontes, preferindo correspondência real em vez da primeira resposta.
 * Ordem: Brave (motor principal, quando há a chave) → Wikimedia Commons → Pixabay (quando há a chave) → NASA.
 * O fallback dispara sozinho quando o Brave falha, não retorna nada ou nada combina com a cena: as fontes
 * seguintes são procuradas do mesmo jeito, acumulando o que já veio. disponivel = { brave, pixabay }
 * (um booleano antigo vale como o Pixabay, para não quebrar chamadas/testes antigos).
 * opcoes: { formato, cenaTxt, usadas, sitesUsados } — vão para a nota de cada candidata.
 * A busca para cedo só com nota alta E sem penalidade grande: stock com título espelho não encerra
 * a procura, o português e o fallback ainda competem.
 */
async function buscaFotoComFallback(
  /** @type {string|{en?:string, pt?:string}} */ termos,
  /** @type {(termo:string, fonte:string, pagina:number, erro:boolean, idioma:string)=>Promise<any[]>} */ buscar,
  /** @type {boolean|{brave?:boolean, pixabay?:boolean}} */ disponivel = false,
  /** @type {any} */ opcoes = {}
) {
  const consultas = (
    typeof termos === 'string'
      ? [{ termo: termos, idioma: 'en' }]
      : [
          { termo: String((termos && termos.en) || '').trim(), idioma: 'en' },
          { termo: String((termos && termos.pt) || '').trim(), idioma: 'pt' }
        ]
  ).filter(x => x.termo);
  if (!consultas.length) return [];

  const disp =
    disponivel && typeof disponivel === 'object'
      ? disponivel
      : { brave: false, pixabay: !!disponivel };
  const fontes = [
    ...(disp.brave ? ['brave'] : []),
    'commons',
    ...(disp.pixabay ? ['pixabay'] : []),
    'nasa'
  ];
  const acumuladas = [];
  for (const fonte of fontes) {
    for (const consulta of consultas) {
      const fotos = await buscar(consulta.termo, fonte, 1, false, consulta.idioma);
      acumuladas.push(...(Array.isArray(fotos) ? fotos : []));
      const classificadas = rankearComNota(acumuladas, consultas, 0.3, opcoes);
      if (
        classificadas.length &&
        classificadas[0].score >= 0.68 &&
        classificadas[0].penalidade < 0.1
      )
        return classificadas.slice(0, 12).map(x => x.foto);
    }
  }
  return rankearFotos(acumuladas, consultas, 0.3, opcoes).slice(0, 12);
}

export {
  tokens,
  pontuaFoto,
  penalidadeFoto,
  siteDaFoto,
  rankearFotos,
  rankearComNota,
  ordenarFotos,
  buscaFotoComFallback
};
