/* 🔊 Ranking dos sons de ambiente (sem ouvir o som: só metadados do Freesound).
   A escolha automática é "cega", igual à das fotos: ninguém escuta a prévia. Por isso a nota
   (pontuaSom) não é só "quantas palavras do termo aparecem no título" — nome próprio pesa mais
   que palavra genérica (ambience/loop/nature), descrição apoia com peso menor, CC0 e duração
   boa para a cena ganham bônus, e voz/fala, música e efeito pontual (slam, beep, notification)
   disfarçados de ambiente perdem muito. Repetir o som de outra cena perde tudo; repetir o
   autor perde um pouco. Depois do ranking, uma chamada de IA de texto por vídeo pode julgar
   as melhores candidatas (video-sons-juiz.js). */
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
  'uma'
]);

/* Palavras que descrevem qualquer som de ambiente: combinam fácil e provam pouco. Valem menos. */
const GENERICAS = new Set([
  'ambience',
  'ambient',
  'sound',
  'sounds',
  'background',
  'loop',
  'loopable',
  'nature',
  'outdoor',
  'outdoors',
  'field',
  'recording',
  'recorded',
  'audio',
  'noise',
  'atmosphere',
  'soundscape',
  'environment',
  'real',
  'stereo'
]);

/* O que NÃO é som de ambiente (salvo se o termo pede exatamente isso): voz/fala, música e
   efeito pontual de um instante só. Conferido em título + tags, onde o Freesound marca o tipo;
   a descrição fica de fora porque costuma dizer "no music, just rain" e viraria falso positivo. */
const TIPOS_RUINS = [
  {
    penalidade: 0.45,
    palavras: [
      'voice',
      'voices',
      'speech',
      'talking',
      'spoken',
      'vocal',
      'vocals',
      'singing',
      'singer',
      'narration',
      'narrator',
      'dialogue',
      'conversation',
      'interview',
      'podcast',
      'announcer',
      'shouting',
      'screaming'
    ]
  },
  {
    penalidade: 0.4,
    palavras: [
      'music',
      'musical',
      'song',
      'melody',
      'guitar',
      'piano',
      'violin',
      'orchestra',
      'instrumental',
      'soundtrack',
      'jingle',
      'synth',
      'chord',
      'chords',
      'bassline',
      'drumbeat',
      'beatbox'
    ]
  },
  {
    penalidade: 0.35,
    palavras: [
      'slam',
      'beep',
      'notification',
      'cartoon',
      'click',
      'ding',
      'ringtone',
      'whoosh',
      'impact',
      'ui',
      'button',
      'alarm',
      'buzzer',
      'siren'
    ]
  }
];

function normaliza(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(texto) {
  return normaliza(texto)
    .split(' ')
    .filter(t => t.length > 2 && !PARADAS.has(t));
}

/* Radical simples: waves≈wave, birds≈bird, raining≈rain. Compara por sufixo removido. */
const SUFIXOS = ['mente', 'ando', 'endo', 'indo', 'ing', 'oes', 'ers', 'ed', 'er', 'ly', 'es', 's'];
function radical(palavra) {
  for (const sufixo of SUFIXOS)
    if (palavra.length - sufixo.length >= 4 && palavra.endsWith(sufixo))
      return palavra.slice(0, -sufixo.length);
  return palavra;
}
const combinaPalavra = (a, b) => a === b || radical(a) === radical(b);
const temPalavra = (conjunto, palavra) => {
  if (conjunto.has(palavra)) return true;
  for (const t of conjunto) if (combinaPalavra(t, palavra)) return true;
  return false;
};

/* Peso de cada palavra do termo: nome próprio (maiúscula fora a 1ª palavra) vale 2,
   palavra comum vale 1, genérica vale 0,35. */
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

/** Duração estimada da cena em segundos pela narração (~2,5 palavras/s), entre 3 e 20 s. */
function duracaoEstimadaCena(cena) {
  const palavras = String((cena && cena.narracao) || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (!palavras) return 0;
  return Math.max(3, Math.min(20, palavras / 2.5));
}

/** Penalidade (0 = nenhuma) por voz/música/efeito pontual, duração curta demais e repetição.
    opcoes: { duracaoCena, usadas: Set de urls já escolhidas, autoresUsados: Set } */
function penalidadeSom(som, termo, opcoes = {}) {
  let p = 0;
  const tituloTags = new Set(tokens([som && som.titulo, ...((som && som.tags) || [])].join(' ')));
  const doTermo = new Set(tokens(termo));
  for (const grupo of TIPOS_RUINS) {
    const pedeIsso = grupo.palavras.some(g => temPalavra(doTermo, g));
    if (pedeIsso) continue;
    if (grupo.palavras.some(g => temPalavra(tituloTags, g))) p += grupo.penalidade;
  }
  const dur = Number(som && som.duracao) || 0;
  if (dur > 0 && dur < 3) p += 0.25;
  else if (dur > 0 && dur < 5) p += 0.1;
  if (opcoes.usadas && som && opcoes.usadas.has(som.url))
    p += 1; // mesmo som em outra cena: fora
  else if (
    opcoes.autoresUsados &&
    som &&
    som.autor &&
    opcoes.autoresUsados.has(String(som.autor).toLowerCase())
  )
    p += 0.12;
  return p;
}

/**
 * Nota 0..1 do som para o termo buscado. Relevância ponderada de título/tags (descrição apoia
 * com peso 0,7), bônus pequeno por frase inteira, CC0, duração que cobre a cena ou loopável
 * (8–30 s) e avaliação/downloads, menos a penalidade.
 * opcoes: { duracaoCena, usadas, autoresUsados }
 */
function pontuaSom(som, termo, opcoes = {}) {
  const principal = [som && som.titulo, ...((som && som.tags) || [])].filter(Boolean).join(' ');
  const palavras = new Set(tokens(principal));
  const palavrasDescricao = new Set(tokens(som && som.descricao));
  const pesos = pesosDoTermo(termo);
  let relevancia = 0;
  if (pesos.size) {
    let total = 0,
      achado = 0;
    for (const [palavra, peso] of pesos) {
      total += peso;
      if (temPalavra(palavras, palavra)) achado += peso;
      else if (temPalavra(palavrasDescricao, palavra)) achado += peso * 0.7;
    }
    const frase = normaliza(termo);
    const bonusFrase = frase.length > 5 && normaliza(principal).includes(frase) ? 0.08 : 0;
    relevancia = Math.min(1, (achado / total) * 0.92 + bonusFrase);
  }
  let bonus = 0;
  if (String((som && som.licenca) || '') === 'CC0') bonus += 0.04;
  const dur = Number(som && som.duracao) || 0;
  const cena = Number(opcoes.duracaoCena) || 0;
  if (dur > 0 && cena > 0 && dur >= cena) bonus += 0.06;
  else if (dur >= 8 && dur <= 30) bonus += 0.04;
  else if (dur >= 5) bonus += 0.02;
  if ((Number(som && som.avaliacao) || 0) >= 4) bonus += 0.02;
  if ((Number(som && som.downloads) || 0) >= 1000) bonus += 0.01;
  const nota = relevancia + bonus - penalidadeSom(som, termo, opcoes);
  return Math.max(0, Math.min(1, nota));
}

/** Como rankearSons, mas devolve { som, score, penalidade } — a escolha e o juiz de IA usam. */
function rankearSonsComNota(sons, termo, opcoes = {}) {
  const lista = Array.isArray(sons) ? sons : [];
  const unicos = new Map();
  lista.forEach((som, i) => {
    if (!som || !som.url) return;
    const penalidade = penalidadeSom(som, termo, opcoes);
    /* posição original só desempata: no máximo +0,02 para o 1º da fonte */
    const score = Math.min(
      1,
      pontuaSom(som, termo, opcoes) + 0.02 * (1 - i / Math.max(1, lista.length))
    );
    const anterior = unicos.get(som.url);
    if (!anterior || score > anterior.score) unicos.set(som.url, { som, score, penalidade });
  });
  return [...unicos.values()].sort((a, b) => b.score - a.score);
}

function rankearSons(sons, termo, opcoes = {}) {
  return rankearSonsComNota(sons, termo, opcoes).map(x => x.som);
}

/** Ordena sem descartar nada (grade da busca manual: melhores primeiro, nenhum escondido). */
function ordenarSons(sons, termo, opcoes = {}) {
  return rankearSons(sons, termo, opcoes);
}

export {
  pontuaSom,
  penalidadeSom,
  rankearSons,
  rankearSonsComNota,
  ordenarSons,
  duracaoEstimadaCena
};
