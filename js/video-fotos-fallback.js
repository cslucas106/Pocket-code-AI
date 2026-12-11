/* Classifica fotos pelo assunto pedido, usando títulos, tags e descrições das fontes. */
const PARADAS = new Set([
  'the','and','for','with','from','into','over','under','near','at','in','on','of','a','an','to','by',
  'de','da','do','das','dos','e','com','sem','em','no','na','nos','nas','para','por','um','uma','uns','umas',
  'sobre','vista','foto','imagem','real','photography','photo','image'
]);

function tokens(texto) {
  return (String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g) || [])
    .filter(t => t.length > 2 && !PARADAS.has(t));
}

function normaliza(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pontuaFoto(foto, consultas) {
  const conteudo = [
    foto && foto.titulo,
    foto && foto.descricao,
    foto && foto.tags,
    foto && foto.fonte
  ].filter(Boolean).join(' ');
  const textoNormal = normaliza(conteudo);
  const palavras = new Set(tokens(conteudo));
  return Math.max(0, ...consultas.map(consulta => {
    const termo = typeof consulta === 'string' ? consulta : consulta.termo;
    const palavrasBusca = [...new Set(tokens(termo))];
    if (!palavrasBusca.length) return 0;
    const cobertura = palavrasBusca.filter(p => palavras.has(p)).length / palavrasBusca.length;
    const frase = normaliza(termo);
    const bonus = frase.length > 5 && textoNormal.includes(frase) ? 0.2 : 0;
    return Math.min(1, cobertura * 0.8 + bonus);
  }));
}

function rankearFotos(fotos, consultas, minimo = 0.3) {
  const unicas = new Map();
  for (const foto of Array.isArray(fotos) ? fotos : []) {
    if (!foto || !foto.url) continue;
    const score = pontuaFoto(foto, consultas);
    if (score < minimo) continue;
    const anterior = unicas.get(foto.url);
    if (!anterior || score > anterior.score) unicas.set(foto.url, { foto, score });
  }
  return [...unicas.values()].sort((a, b) => b.score - a.score).map(x => x.foto);
}

/**
 * Procura em idiomas e fontes, preferindo correspondência real em vez da primeira resposta.
 * Ordem: Brave (motor principal, quando há a chave) → Wikimedia Commons → Pixabay (quando há a chave) → NASA.
 * O fallback dispara sozinho quando o Brave falha, não retorna nada ou nada combina com a cena: as fontes
 * seguintes são procuradas do mesmo jeito, acumulando o que já veio. disponivel = { brave, pixabay }
 * (um booleano antigo vale como o Pixabay, para não quebrar chamadas/testes antigos).
 */
async function buscaFotoComFallback(
  /** @type {string|{en?:string, pt?:string}} */ termos,
  /** @type {(termo:string, fonte:string, pagina:number, erro:boolean, idioma:string)=>Promise<any[]>} */ buscar,
  /** @type {boolean|{brave?:boolean, pixabay?:boolean}} */ disponivel = false
) {
  const consultas = (typeof termos === 'string'
    ? [{ termo: termos, idioma: 'en' }]
    : [
        { termo: String(termos && termos.en || '').trim(), idioma: 'en' },
        { termo: String(termos && termos.pt || '').trim(), idioma: 'pt' }
      ]).filter(x => x.termo);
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
      const classificadas = rankearFotos(acumuladas, consultas);
      if (classificadas.length && pontuaFoto(classificadas[0], consultas) >= 0.68)
        return classificadas.slice(0, 12);
    }
  }
  return rankearFotos(acumuladas, consultas).slice(0, 12);
}

export { tokens, pontuaFoto, rankearFotos, buscaFotoComFallback };
