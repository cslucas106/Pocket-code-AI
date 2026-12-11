/* Modo Vídeo, parte da IA: planeja as buscas, busca os dados nas fontes liberadas (/api/dados), escreve o roteiro e confere.
   A regra de ouro: todo número do vídeo vem de uma resposta de fonte que o app buscou de verdade.
   - checaPedido confere duas coisas: as regras do pedido (video-regras.js, as mesmas do GitHub Actions)
     e se cada valor da tabela aparece mesmo na resposta da fonte indicada (valorNaFonte). */
import { cabecalhosApp, offMsg, servidor } from './base.js';
import { pedeIa, tiraThink } from './chamada-ia.js';
import { fontesTxt } from './video-fontes.js';
import {
  EFEITOS,
  MAX_CENAS,
  MAX_FOTOS,
  MAX_SONS,
  TRANSICOES,
  fotoValida,
  somValido,
  validaPedido
} from './video-regras.js';

const BUSCAS_MAX = 6, // por rodada
  RODADAS_MAX = 3, // rodadas de busca no total (plano + até 2 pedidos de "mais_buscas")
  FONTE_GUARDA = 120000, // caracteres guardados de cada resposta (para conferir os valores)
  FONTE_IA = 12000, // caracteres de cada resposta que vão para a IA
  LISTA_IA = 40; // listas maiores que isso são resumidas para a IA (começo + fim)

/* cenas curtas (2 a 4 s de fala cada) dão ritmo de vídeo, e não de slide */
const DURACOES = { 30: 10, 60: 16, 90: 22, 120: 24 };
const cenasPara = dur => Math.min(MAX_CENAS, DURACOES[dur] || 16);
const FUNDOS_MAX = 6; // imagens geradas (FLUX/Gemini): teto pela cota do gerador, não vale para foto buscada/upload

/* ---------- Busca nas fontes ---------- */
async function buscaFonte(url) {
  if (servidor.ok === false || servidor.locked) throw Error(offMsg());
  const r = await fetch('/api/dados?url=' + encodeURIComponent(url), { headers: cabecalhosApp() });
  const j = await r
    .json()
    .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
  if (!r.ok) return { pedida: url, url, erro: j.error || 'erro ' + r.status };
  if (!j.ok)
    return {
      pedida: url,
      url: j.url || url,
      erro: 'a fonte respondeu ' + j.status,
      corpo: String(j.corpo || '').slice(0, 400)
    };
  return {
    pedida: url,
    url: j.url || url,
    corpo: String(j.corpo || '').slice(0, FONTE_GUARDA),
    cortado: !!j.cortado || String(j.corpo || '').length > FONTE_GUARDA,
    em: j.em || new Date().toISOString()
  };
}

/* Resume JSON grande para a IA sem mudar nenhum valor: listas longas ficam com o começo e o fim. */
function compacta(texto) {
  let o;
  try {
    o = JSON.parse(texto);
  } catch {
    return texto.length > FONTE_IA ? texto.slice(0, FONTE_IA) + '\n…(cortado)' : texto;
  }
  /* artigo da Wikipédia (action=query&prop=extracts): o texto vai inteiro para a IA (os anos estão no meio dele) */
  const pags = o && o.query && o.query.pages;
  if (pags) {
    const t = (Array.isArray(pags) ? pags : Object.values(pags))
      .map((/** @type {any} */ x) => (x && x.extract ? `# ${x.title}\n${x.extract}` : ''))
      .filter(Boolean)
      .join('\n\n');
    if (t) return t.length > FONTE_IA ? t.slice(0, FONTE_IA) + '\n…(cortado)' : t;
  }
  const anda = (v, fundo) => {
    if (Array.isArray(v)) {
      const l =
        v.length > LISTA_IA
          ? [...v.slice(0, 5), `…(${v.length - 35} itens omitidos)…`, ...v.slice(-30)]
          : v;
      return l.map(x => anda(x, fundo + 1));
    }
    if (v && typeof v === 'object') {
      const r = {};
      for (const [k, x] of Object.entries(v)) r[k] = anda(x, fundo + 1);
      return r;
    }
    if (typeof v === 'string' && v.length > 300) return v.slice(0, 300) + '…';
    return v;
  };
  const s = JSON.stringify(anda(o, 0));
  return s.length > FONTE_IA
    ? s.slice(0, FONTE_IA) + '\n…(cortado: peça um recorte menor se precisar do resto)'
    : s;
}

/* Todos os números escritos na resposta, lidos dos jeitos possíveis (10.50, 10,50, 1.234.567, 1,234,567). */
function numerosDaFonte(corpo) {
  const achados = new Set();
  for (const t of String(corpo || '').match(/\d+(?:[.,]\d+)*/g) || []) {
    const jeitos = [
      t, // 10.50
      t.replace(/\./g, '').replace(',', '.'), // 1.234,5
      t.replace(/,/g, '') // 1,234.5
    ];
    for (const j of jeitos) {
      const n = Number(j);
      if (Number.isFinite(n)) {
        achados.add(n);
        achados.add(-n);
      }
    }
  }
  return achados;
}
function valorNaFonte(valor, corpo, cache) {
  const nums = (cache && cache.get(corpo)) || numerosDaFonte(corpo);
  if (cache) cache.set(corpo, nums);
  if (nums.has(valor)) return true;
  for (const n of nums) if (Math.abs(n - valor) <= Math.abs(valor) * 1e-9) return true;
  return false;
}

/* ---------- Conversa com a IA ---------- */
function extraiJson(txt) {
  const t = tiraThink(String(txt || ''));
  const m = /```(?:json)?\s*\n([\s\S]*?)```/i.exec(t);
  const bruto = m ? m[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  try {
    return JSON.parse(bruto);
  } catch {
    throw Error('A IA não devolveu um JSON válido. Toque em "Tentar de novo" ou troque o modelo.');
  }
}

const SYS_PLANO = () =>
  [
    'Você planeja vídeos curtos com dados públicos. Só pode usar estas fontes (só https, só leitura):',
    '',
    fontesTxt(),
    '',
    `Responda SÓ com um bloco \`\`\`json no formato {"buscas":[{"url":"...","para":"o que espera achar"}]}, no máximo ${BUSCAS_MAX} buscas.`,
    'Use filtros (últimos N, período, localidades) para respostas pequenas.',
    'Se não tiver certeza do código de uma tabela do IBGE, busque primeiro os /metadados dela.',
    'Se nenhuma fonte liberada serve para o pedido, devolva {"buscas":[],"impossivel":"motivo em uma frase"}.',
    'Se o tema não tem números nem estatísticas (filosofia, história, dicas, curiosidades, uma pessoa), devolva {"buscas":[],"impossivel":"sem dados: …","semDados":true}: o app oferece o roteiro livre.'
  ].join('\n');

/* Modelos prontos: uma estrutura de vídeo que a IA segue (vale no vídeo com dados e no roteiro livre) */
const MODELOS = [
  { id: '', nome: 'Livre escolha', emoji: '✨' },
  {
    id: 'top5',
    nome: 'Top 5',
    emoji: '🏆',
    dica: 'MODELO TOP 5: abertura com a pergunta "quais são os 5…?"; mostre do 5º ao 1º, com suspense (o 1º por último). Com números da tabela use uma cena ranking (5 dados); sem números, uma cena lista com os 5 itens (o 1º lugar por último). Termine com uma conclusão curta.'
  },
  {
    id: 'antesDepois',
    nome: 'Antes e depois',
    emoji: '↔️',
    dica: 'MODELO ANTES E DEPOIS: mostre como era e como ficou. Com números, o centro do vídeo é uma cena comparacao (antes x depois, o mesmo indicador em dois momentos) e uma cena com a variação calculada; sem números, use lista ou linhaTempo para o antes e o depois. Termine dizendo o que mudou.'
  },
  {
    id: 'voceSabia',
    nome: 'Você sabia?',
    emoji: '💡',
    dica: 'MODELO VOCÊ SABIA?: abertura "Você sabia…?"; depois 3 a 5 curiosidades curtas e surpreendentes, uma por cena (texto, numero ou lista), cada uma começando a narração com "E…" ou "Mais:" para dar ritmo. Termine convidando a comentar.'
  },
  {
    id: 'linhaTempo',
    nome: 'Linha do tempo',
    emoji: '🗓️',
    dica: 'MODELO LINHA DO TEMPO: conte a história em ordem cronológica. O centro do vídeo é uma ou duas cenas linhaTempo (4 a 6 eventos cada), com os anos como dados de unidade "ano" tirados das respostas. Termine com o que isso significa hoje.'
  }
];
/* Temas visuais (cores e fonte no Remotion, src/estilo.js do meus-videos) e o estilo que vai junto no pedido das imagens do FLUX,
   para todas as imagens do vídeo combinarem */
const TEMAS_VIDEO = [
  {
    id: 'escuro',
    nome: 'Escuro',
    emoji: '🌙',
    estilo: 'cinematic, dramatic dark lighting, deep shadows, orange highlights'
  },
  {
    id: 'neon',
    nome: 'Neon',
    emoji: '⚡',
    estilo: 'neon synthwave style, purple and cyan glow, night, futuristic'
  },
  {
    id: 'jornal',
    nome: 'Jornal',
    emoji: '📰',
    estilo: 'vintage editorial photo, warm paper tones, soft natural light, film grain'
  },
  {
    id: 'natureza',
    nome: 'Natureza',
    emoji: '🌿',
    estilo: 'soft natural daylight, lush green tones, documentary photography'
  },
  {
    id: 'pop',
    nome: 'Pop',
    emoji: '🍭',
    estilo: 'bold colorful pop art, flat vivid shapes, yellow and pink palette'
  }
];
/* "🤖 IA decide": a IA escolhe o tema e o estilo dos efeitos pelo assunto (e pelo estilo de direção, se houver) */
const TEMA_TXT = TEMAS_VIDEO.map(t => t.id).join(', ');
const TEMAS_DICA =
  'escuro (cinematográfico, mistério, economia), neon (tecnologia, futuro, games), jornal (notícia, história, política), natureza (meio ambiente, comida, saúde, animais) ou pop (curiosidades leves, divertido)';
const EFEITOS_DICA =
  'completo (whoosh nas trocas, pops nas listas e contagem nos números), suave (discretos, para assuntos sérios), transicoes (só nas trocas de cena) ou arcade (bipes de videogame, para assuntos leves)';
const estiloDoTema = (/** @type {string} */ t) =>
  (TEMAS_VIDEO.find(x => x.id === t) || TEMAS_VIDEO[0]).estilo;

const dicaModelo = o => {
  const m = MODELOS.find(x => x.id === o.modelo && x.dica);
  return m ? ['', m.dica] : [];
};

/** Campos que a IA escolhe quando a pessoa deixou "IA decide" */
const extrasJson = (/** @type {any} */ o) =>
  (o.tema === 'ia' ? '"tema",' : '') + (o.efeitos === 'ia' ? '"efeitos",' : '');

/* Partes comuns do roteiro (com dados e livre) */
const TIPOS_TXT = [
  'Tipos de cena:',
  '- {"tipo":"titulo","titulo","subtitulo"}: abertura, de preferência uma pergunta-gancho.',
  '- {"tipo":"numero","dado":"id","titulo"(opcional)}: um número forte.',
  '- {"tipo":"comparacao","titulo","dados":[2 ids]}: antes x depois, A x B.',
  '- {"tipo":"ranking","titulo","dados":[3 a 10 ids]}: quem é maior.',
  '- {"tipo":"barras","titulo","dados":[2 a 8 ids]}: poucos valores lado a lado.',
  '- {"tipo":"linha","titulo","dados":[2 a 12 ids em ordem do tempo]}: evolução de um VALOR; cada dado com "x" = rótulo do eixo, ex. "2019".',
  '- {"tipo":"mapa","titulo","dados":[ids]}: estados do Brasil (cada dado com "uf" = sigla, ex. "CE") OU municípios de UM estado (até 30; cada dado com "mun" = código IBGE de 7 dígitos, ex. 2304400 = Fortaleza, que vem em localidade.id na resposta do IBGE por N6). Não misture estados e municípios no mesmo mapa.',
  '- {"tipo":"icones","dado":"id","titulo"}: uma porcentagem de 0 a 100 (dado com unidade "%"), mostrada em 100 bonequinhos.',
  '- {"tipo":"linhaTempo","titulo","eventos":[{"dado":"id de um ano","texto":"o que aconteceu (até 80 letras)"}, …2 a 6]}: acontecimentos em ordem, sem gráfico.',
  '- {"tipo":"lista","titulo","itens":["…", …2 a 6 textos curtos]}: dicas, curiosidades, passos, um Top 5 em texto.',
  '- {"tipo":"texto","texto"}: frase de impacto ou conclusão.',
  'Em "dados", "dado" e "eventos[].dado" vão SÓ os ids da tabela, como texto: "dados":["pop2010","pop2022"]. Nunca objetos.',
  'ANOS: ano é um dado com "unidade":"ano" (ex. {"id":"a1904","valor":1904,"unidade":"ano",…}). Ano NUNCA é valor de gráfico (nada de linha, barras, comparacao, ranking ou numero com anos): acontecimentos com data vão na cena linhaTempo. Para a evolução de um número ao longo dos anos, o valor é o número e o ano vai em "x".'
];
const direcaoTxt = o => [
  '',
  'DIREÇÃO (pense como quem edita vídeo curto, não slide):',
  '- Uma ideia por cena: "narracao" com UMA frase curta (2 a 4 segundos falando, até 200 letras). Frase longa vira 2 ou 3 cenas.',
  '- Nunca duas cenas seguidas do mesmo tipo. Comece com gancho e termine com conclusão curta.',
  '- A voz não tem emoção: não escreva indicações de tom entre colchetes ([animado], [sussurrando]) nem emojis na narração.',
  '- "ganchos": 3 aberturas diferentes para a cena 1, cada {"titulo","subtitulo","narracao"}: uma pergunta, um número ou fato surpreendente e um desafio ou curiosidade. Mesmas regras dos números. A cena 1 usa o primeiro gancho.',
  o.post === false
    ? '- Não escreva "post" (o usuário desligou o texto para as redes).'
    : '- "post": o texto para postar o vídeo nas redes, {"texto":"2 a 3 frases que dão vontade de assistir (até 500 letras, mesmas regras dos números)","hashtags":["#…", 3 a 6, sem espaço]}.',
  ...(o.tema === 'ia'
    ? [
        `- "tema": o visual do vídeo que combina com o assunto e com o estilo de direção: ${TEMAS_DICA}. Escreva só o id.`
      ]
    : []),
  ...(o.efeitos === 'ia'
    ? [
        `- "efeitos": o estilo dos efeitos sonoros que combina com o assunto: ${EFEITOS_DICA}. Escreva só o id.`
      ]
    : []),
  ...(o.sons === 'ia'
    ? [
        `- "som" (opcional, no máximo ${MAX_SONS} cenas): termo de busca EM INGLÊS, curto e concreto, de um SOM DE AMBIENTE real que combine com o que a cena fala (ex. "rain forest", "ocean waves", "stadium crowd", "city traffic", "crackling fire", "birds morning"). Só quando a narração fala de algo concreto que faz som; nunca em cenas de número, gráfico, ranking ou mapa. Na dúvida, não use: o vídeo já tem efeitos nas trocas de cena.`
      ]
    : []),
  '- Escreva o número (ou o ano) na narração da MESMA cena que o mostra: a animação começa quando a voz fala.',
  TRANSICOES.includes(o.transicao)
    ? `- "transicao" em TODAS as cenas: "${o.transicao}" (o usuário escolheu essa; não varie).`
    : '- "transicao" em cada cena: "corte" (impacto), "zoom" (revelar número), "deslizar" (próximo assunto) ou "subir" (conclusão). Varie.',
  o.imagens === 'fotos'
    ? `- "foto" (opcional, até ${MAX_FOTOS} cenas, de preferência titulo, texto e lista): termo EM INGLÊS para a cena exata, com assunto + ação/ambiente/detalhe visual (5 a 10 palavras); evite termos genéricos como "space" ou "nature". Se o assunto é um lugar, comece pelo NOME PRÓPRIO EXATO dele e junte cidade/estado/país para não cair em homônimo (ex.: foto="Acaraú Ceará Brazil aerial beach town"). Crie também "fotoPt", a tradução natural em PORTUGUÊS com o mesmo significado, também com o nome próprio exato e a localização. Ex.: foto="International Space Station orbiting Earth at night"; fotoPt="Estação Espacial Internacional orbitando a Terra à noite". Não invente elementos que a narração não menciona. Lugares, objetos, natureza e monumentos; evite pessoas vivas. Não use "fundo".`
    : o.fundos
      ? `- "fundo" (opcional, até ${FUNDOS_MAX} cenas, de preferência titulo, texto e lista): descrição EM INGLÊS de uma imagem de fundo, ex. "aerial view of Fortaleza beach at sunset, no text". Sem pessoas reais, marcas, bandeiras nem texto na imagem. Não use "foto".`
      : '- Não use "fundo" nem "foto" (sem imagens de fundo neste vídeo).',
  `- Faça ${cenasPara(o.duracao)} cenas (vídeo de uns ${o.duracao || 60} segundos). A primeira é titulo; a última, texto.`,
  ...dicaModelo(o),
  ...(o.animacoes ? ANIMACAO_TXT : []),
  ...(o.animacoes && o.remotionTxt
    ? [
        '',
        'SKILL DE REMOTION escolhida pelo usuário (como ele quer as cenas animadas): siga ao escrever o "codigo" das cenas de animação, mas NUNCA quebre as regras do código acima (o que é proibido continua proibido, e todo número na tela vem da tabela):',
        String(o.remotionTxt).slice(0, 6000)
      ]
    : []),
  ...(o.estiloTxt
    ? [
        '',
        'ESTILO DE DIREÇÃO escolhido pelo usuário (uma skill dele): siga o tom, o ritmo e a estrutura, mas NUNCA quebre as regras dos números nem o formato do JSON:',
        String(o.estiloTxt).slice(0, 8000)
      ]
    : [])
];

/* 🧪 Cena animação: só quando a pessoa liga "Cenas animadas pela IA". As regras são as de checaCodigo (video-regras.js). */
const ANIMACAO_TXT = [
  '',
  'CENA ANIMAÇÃO (opcional, até 2 por vídeo, só quando nenhuma cena pronta mostra bem a ideia: um copo enchendo, moedas empilhando, um foguete subindo junto com o número):',
  '{"tipo":"animacao","titulo":"…","dados":[ids usados],"codigo":"…","narracao":"…"}. "codigo" é o CORPO de uma função JavaScript que roda a cada quadro e termina com return h(…).',
  'Pode usar só: h(tag, atributos, ...filhos) com as peças div span b i p svg g path circle rect line polyline polygon ellipse text tspan defs linearGradient radialGradient stop clipPath mask (sem imagens, links nem eventos);',
  'f (quadro da cena, de 0), fps, dur (quadros da cena), p (progresso de 0 a 1), L e A (largura e altura da área em px), cor (fundo, cartao, borda, texto, suave, destaque, brilho, barras[lista]);',
  'dados (os da cena), valor(id), texto(id) (valor formatado), rotulo(id), conta(id, k) (o valor formatado contando de 0 até ele, k de 0 a 1);',
  'entre(a, b, ini, fim) (vai de a a b enquanto p vai de ini a fim, suave), mola(atraso) (0 a 1 com mola), onda(vel) (seno de -1 a 1), faixa(n) (lista 0…n-1, até 200), pega(lista, i), Math, const, let, =>, ?:, ... e textos com crase.',
  'PROIBIDO (o app recusa): laços (for, while: use faixa(n).map), function (use =>), this, new, class, import, eval, try, acessar com colchetes (lista[i] ou obj["x"]: use pega(lista, i) e obj.nome), window, document, fetch, Object, Array.',
  'Todo número escrito na tela precisa estar na tabela: mostre com texto(id) ou conta(id, k), nunca escrito à mão. Desenhe num h("svg", {viewBox:"0 0 1000 1000", width:L, height:A}, …). O titulo aparece em cima da área e é o que fica se a animação falhar.',
  'Exemplo (copo enchendo até a porcentagem de "parte"): const k = mola(8); const nivel = 760 * k * valor("parte") / 100; return h("svg", {viewBox:"0 0 1000 1000", width:L, height:A}, h("rect", {x:318, y:900 - nivel, width:364, height:nivel, fill:cor.destaque, rx:16}), h("text", {x:500, y:870 - nivel, fill:cor.texto, fontSize:90, textAnchor:"middle"}, conta("parte", entre(0, 1, 0.05, 0.6))));'
];

/* Roteiro livre: curiosidades, dicas e histórias, sem buscar estatística. Números só os do usuário; anos só os da Wikipédia. */
const SYS_LIVRE = o =>
  [
    'Você escreve roteiros de vídeos curtos (curiosidades, dicas, histórias), em português do Brasil, para narração.',
    o.avisoIA === false
      ? 'É um ROTEIRO LIVRE: você escreve com o que sabe, sem buscar estatísticas. Seja correto e não invente fatos.'
      : 'É um ROTEIRO LIVRE: você escreve com o que sabe, sem buscar estatísticas. O vídeo vai avisar no final: "texto escrito com IA, sem fonte conferida". Mesmo assim, seja correto e não invente fatos.',
    '',
    'REGRAS DOS NÚMEROS (o app confere; se quebrar, o vídeo não sai):',
    '1. Na narração e nos textos NÃO escreva números (quantidades, porcentagens, medidas, idades, datas exatas), a não ser:',
    '   - contagens pequenas (até 10), ordinais (1º, 2ª), séculos ("século 19", "século XIX") e décadas ("anos 90");',
    '   - dados da tabela com "manual": true (informados pelo usuário): use como estão e nunca marque outro dado como manual;',
    o.wiki
      ? '   - ANOS que aparecem nos ARTIGOS DA WIKIPÉDIA da conversa: cada ano vira um dado {"id","rotulo","valor":ano,"unidade":"ano","fonte":"Wikipédia · <título do artigo>","url":EXATAMENTE o endereço do artigo na conversa,"data":"consultado em <mês/ano>"}. Ano que não está nos artigos: não use (diga "no começo do século 20", por exemplo).'
      : '   - (não há artigos conferidos: sem anos exatos; use séculos e décadas).',
    '2. A tabela "dados" só tem esses dados (manuais e, se houver, anos da Wikipédia).',
    '',
    `Resposta: SÓ um bloco \`\`\`json com {"titulo",${extrasJson(o)}"dados":[…],"cenas":[…],"ganchos":[…]${o.post === false ? '' : ',"post":{…}'}}.`,
    'Prefira as cenas titulo, texto, lista e linhaTempo (esta só com anos da tabela). As cenas de gráfico precisam de números da tabela.',
    ...TIPOS_TXT,
    ...direcaoTxt(o)
  ].join('\n');

/* Sem conferência: a pessoa quer liberdade. A IA escreve com o que sabe, com números e datas; o app não pede fonte nem checa. */
const SYS_SEMCONF = o =>
  [
    'Você escreve roteiros de vídeos curtos (curiosidades, dicas, histórias, análises, opinião), em português do Brasil, para narração.',
    'É um ROTEIRO SEM CONFERÊNCIA: o usuário quer liberdade. Escreva com o que você sabe, pode usar números, datas, nomes e comparações. Nada será checado em fontes' +
      (o.avisoIA === false
        ? '.'
        : '; o vídeo avisa no final que o texto foi escrito com IA, sem fonte conferida.'),
    'Mesmo assim, não invente fatos que você não conhece e evite números muito específicos de que não tem certeza (prefira \"cerca de\" e \"mais de\").',
    '',
    'REGRAS:',
    '1. A tabela \"dados\" é OPCIONAL: use só se uma cena de gráfico, número, ícones ou mapa precisar de valores. Cada dado: id (letras e números), rotulo, valor (número), unidade; fonte, url e data são opcionais (pode omitir).',
    '2. Dados com \"manual\": true foram informados pelo usuário: use como estão. Nunca marque outro dado como manual.',
    '3. Números na narração e nos textos podem ser escritos livremente (não precisam estar na tabela).',
    '',
    `Resposta: SÓ um bloco \`\`\`json com {"titulo",${extrasJson(o)}"dados":[…],"cenas":[…],"ganchos":[…]${o.post === false ? '' : ',"post":{…}'}}.`,
    ...TIPOS_TXT,
    ...direcaoTxt(o)
  ].join('\n');

/* Roteiro livre com conferência na Wikipédia: a IA diz quais artigos ler (o app busca) */
const SYS_WIKI = () =>
  [
    'Você vai escrever um vídeo curto sobre o pedido do usuário. Antes, diga quais artigos da Wikipédia em português têm as datas e os nomes desse assunto.',
    'Responda SÓ com um bloco ```json no formato {"artigos":["Título exato do artigo", …]}: de 1 a 3 artigos, com o título como aparece na Wikipédia (ex. "Aleister Crowley").'
  ].join('\n');
const WIKI_MAX = 3;
/** Endereço da API da Wikipédia que devolve o texto do artigo (o app busca pelo /api/dados; pt.wikipedia.org é fonte liberada) */
const urlWiki = (/** @type {string} */ titulo) =>
  'https://pt.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&formatversion=2&titles=' +
  encodeURIComponent(String(titulo).trim().replace(/\s+/g, ' '));

const SYS_ROTEIRO = (o, rodadasRestantes) =>
  [
    'Você escreve roteiros de vídeos curtos com dados públicos, em português do Brasil, para narração.',
    '',
    'REGRAS QUE NÃO PODEM SER QUEBRADAS (o app confere cada uma; se quebrar, o vídeo não sai):',
    '1. Todo número da tabela vem das RESPOSTAS DAS FONTES da conversa. No campo "valor", copie o número exatamente como está na resposta, sem arredondar. Nunca use número de memória.',
    '2. Cada dado: id (letras e números, ex. pop2022), rotulo, rotuloCurto (até 18 letras, opcional), valor (número), unidade (ex. habitantes, %, R$, pessoas), casas (opcional: casas decimais para mostrar), fonte (instituição + pesquisa, ex. "IBGE · Censo 2022"), url (EXATAMENTE o endereço da resposta usada), data (período a que o dado se refere: 2022, 2024-10…).',
    '3. Contas (variação %, diferença, soma) viram dados com "calculo" usando os ids, ex. "(b - a) / a * 100", fonte "Cálculo com dados do …" e sem url.',
    '4. Na narração e nos textos só aparecem números da tabela. Pode arredondar ao falar (203 milhões, 6,5%, 2 milhões e 400 mil). Anos e contagens pequenas podem. Use vírgula decimal. "Mais de", "menos de" e "quase" só se for verdade e perto do valor (até 25%): para 2.428.708, "mais de 2 milhões e 400 mil" pode, "mais de 2 milhões e 500 mil" não.',
    '4b. Dados com "manual": true foram informados pelo usuário: use como estão (não mude valor, fonte nem data) e nunca marque outro dado como manual.',
    '5. O que o usuário pediu e NÃO está nas respostas: não invente. Liste em "faltando": [{"o_que":"…","motivo":"…"}] e faça o vídeo com o que tem.',
    rodadasRestantes > 0
      ? `6. Se precisar buscar mais antes de escrever, responda só {"mais_buscas":[{"url":"…","para":"…"}]} (até ${BUSCAS_MAX}, só nas fontes liberadas). Você ainda pode fazer isso ${rodadasRestantes} vez(es).`
      : '6. Não há mais buscas: escreva com o que tem.',
    '',
    `Resposta: SÓ um bloco \`\`\`json com {"titulo",${extrasJson(o)}"dados":[…],"cenas":[…],"ganchos":[…]${o.post === false ? '' : ',"post":{…}'},"faltando":[…]}.`,
    ...TIPOS_TXT,
    ...direcaoTxt(o),
    '',
    'Fontes liberadas, caso precise de mais buscas:',
    fontesTxt()
  ].join('\n');

const respostasTxt = respostas =>
  respostas
    .map(
      (r, i) =>
        `[${i + 1}] ${r.url}\n` +
        (r.erro
          ? `ERRO: ${r.erro}`
          : `buscado em ${r.em}${r.cortado ? ' (resposta cortada no fim)' : ''}\n${compacta(r.corpo)}`)
    )
    .join('\n\n');

const pedidoTxt = o =>
  `Pedido do usuário: ${o.pedido}\nFormato: ${o.formato}. Duração: ~${o.duracao}s.` +
  (o.nota ? `\nObservação: ${o.nota}` : '');

/**
 * Faz o caminho inteiro: plano → buscas → roteiro (com até 2 rodadas extras de busca).
 * o = { pedido, formato, duracao, voz, velocidade, nota? }; aviso(txt) mostra o andamento.
 * Devolve { pedido, respostas, faltando, impossivel? }.
 */
async function montaRoteiro(o, aviso, anteriores = []) {
  if (o.livre) return montaLivre(o, aviso);
  const respostas = [...anteriores];
  aviso('Escolhendo as fontes…');
  const plano = extraiJson(
    await pedeIa(
      [
        {
          role: 'user',
          content:
            pedidoTxt(o) +
            (anteriores.length
              ? '\n\nJá buscado antes (não repita):\n' +
                anteriores.map(r => '- ' + r.url).join('\n')
              : '')
        }
      ],
      SYS_PLANO(),
      undefined,
      { k: 'video' }
    )
  );
  if (plano.impossivel && !(plano.buscas || []).length)
    return {
      impossivel: String(plano.impossivel),
      semDados: !!plano.semDados || /^sem dados/i.test(String(plano.impossivel)),
      respostas,
      faltando: []
    };
  await buscaTodas(plano.buscas, respostas, aviso);
  for (let rodada = 1; ; rodada++) {
    aviso('Escrevendo o roteiro com os dados encontrados…');
    const j = extraiJson(
      await pedeIa(
        [
          {
            role: 'user',
            content: pedidoTxt(o) + '\n\nRESPOSTAS DAS FONTES:\n\n' + respostasTxt(respostas)
          }
        ],
        SYS_ROTEIRO(o, RODADAS_MAX - rodada),
        undefined,
        { k: 'video' }
      )
    );
    if (j.mais_buscas && rodada < RODADAS_MAX) {
      await buscaTodas(j.mais_buscas, respostas, aviso);
      continue;
    }
    return {
      pedido: completa(j, o),
      respostas,
      faltando: Array.isArray(j.faltando) ? j.faltando : [],
      ganchos: limpaGanchos(j.ganchos)
    };
  }
}

/** Roteiro livre: (se pedido) busca os artigos da Wikipédia que a IA indicar e escreve o roteiro sem estatísticas. */
async function montaLivre(o, aviso) {
  const respostas = [];
  if (o.wiki && !o.semConf) {
    aviso('Escolhendo os artigos da Wikipédia…');
    let artigos = [];
    try {
      const j = extraiJson(
        await pedeIa([{ role: 'user', content: pedidoTxt(o) }], SYS_WIKI(), undefined, {
          k: 'video'
        })
      );
      artigos = (Array.isArray(j.artigos) ? j.artigos : [])
        .map(x => String(x || '').trim())
        .filter(Boolean)
        .slice(0, WIKI_MAX);
    } catch {}
    for (const [i, t] of artigos.entries()) {
      aviso(`Lendo a Wikipédia (${i + 1} de ${artigos.length}): ${t}`);
      try {
        const r = await buscaFonte(urlWiki(t));
        if (
          !r.erro &&
          /"missing"\s*:\s*true/.test(r.corpo || '') &&
          !/"extract"/.test(r.corpo || '')
        )
          continue; // artigo que não existe
        respostas.push(r);
      } catch (e) {
        respostas.push({
          pedida: urlWiki(t),
          url: urlWiki(t),
          erro: String((e && e.message) || e)
        });
      }
    }
  }
  aviso('Escrevendo o roteiro…');
  const lidos = respostas.filter(r => !r.erro);
  const j = extraiJson(
    await pedeIa(
      [
        {
          role: 'user',
          content:
            pedidoTxt(o) +
            (lidos.length ? '\n\nARTIGOS DA WIKIPÉDIA:\n\n' + respostasTxt(lidos) : '')
        }
      ],
      o.semConf ? SYS_SEMCONF(o) : SYS_LIVRE({ ...o, wiki: !!lidos.length }),
      undefined,
      { k: 'video' }
    )
  );
  return {
    pedido: completa(j, o),
    respostas,
    faltando: [],
    ganchos: limpaGanchos(j.ganchos)
  };
}

async function buscaTodas(lista, respostas, aviso) {
  const novas = (Array.isArray(lista) ? lista : [])
    .map(b => String((b && b.url) || b || ''))
    .filter(u => /^https:\/\//.test(u) && !respostas.some(r => r.pedida === u))
    .slice(0, BUSCAS_MAX);
  for (const [i, u] of novas.entries()) {
    aviso(`Buscando dados (${i + 1} de ${novas.length}): ${new URL(u).hostname}`);
    try {
      respostas.push(await buscaFonte(u));
    } catch (e) {
      respostas.push({ pedida: u, url: u, erro: String((e && e.message) || e) });
    }
  }
}

const soId = (/** @type {any} */ x) =>
  x && typeof x === 'object' && typeof x.id === 'string' ? x.id : x;

/** As 3 aberturas que a IA propôs (gancho = {titulo, subtitulo, narracao}); o que vier torto fica de fora. */
const limpaGanchos = (/** @type {any} */ g) =>
  (Array.isArray(g) ? g : [])
    .filter(x => x && typeof x === 'object' && typeof x.narracao === 'string' && x.narracao.trim())
    .slice(0, 3)
    .map(x => ({
      titulo: String(x.titulo || '').slice(0, 120),
      subtitulo: String(x.subtitulo || '').slice(0, 160),
      narracao: String(x.narracao).slice(0, 600)
    }));

/** Texto e hashtags do post (kit para postar): hashtags sem espaço e com #; o que vier torto fica de fora */
function limpaPost(/** @type {any} */ x) {
  if (!x || typeof x !== 'object' || typeof x.texto !== 'string' || !x.texto.trim()) return null;
  const tags = (Array.isArray(x.hashtags) ? x.hashtags : [])
    .map(h =>
      String(h || '')
        .replace(/\s+/g, '')
        .replace(/^#*/, '#')
    )
    .filter(h => /^#[\p{L}\p{N}_]{2,40}$/u.test(h))
    .filter((h, i, a) => a.indexOf(h) === i)
    .slice(0, 8);
  return { texto: x.texto.trim().slice(0, 700), hashtags: tags };
}

/** Tema do vídeo: o escolhido; com "IA decide" (ia), o que a IA escreveu (se for um tema que existe) */
const temaFinal = (/** @type {any} */ escolhido, /** @type {any} */ daIa) =>
  TEMAS_VIDEO.some(t => t.id === escolhido)
    ? escolhido
    : TEMAS_VIDEO.some(t => t.id === daIa)
      ? daIa
      : 'escuro';
/** Efeitos: false (sem), o estilo escolhido, ou com "IA decide" o que a IA escreveu (senão completo) */
const efeitosFinal = (/** @type {any} */ escolhido, /** @type {any} */ daIa) =>
  escolhido === false || escolhido == null
    ? false
    : EFEITOS.includes(escolhido)
      ? escolhido
      : escolhido === 'ia' && EFEITOS.includes(daIa)
        ? daIa
        : 'completo';
/** Transição: a escolhida na gaveta vale para todas as cenas; com "IA decide", a que a IA escreveu em cada cena */
const transicaoFinal = (/** @type {any} */ escolhido, /** @type {any} */ daIa) =>
  TRANSICOES.includes(escolhido) ? escolhido : daIa;

/* O que o usuário escolheu na tela vale mais que o que a IA pôs */
const completa = (j, o) => ({
  versao: 1,
  titulo: String(j.titulo || o.pedido).slice(0, 120),
  formato: o.formato,
  voz: o.voz,
  /* voz do Fish Audio: só quando o provedor é fish; o voz continua sendo o nome Edge de fallback */
  ...(o.provedorVoz === 'fish' ? { provedorVoz: 'fish', vozFish: o.vozFish ?? null } : {}),
  velocidade: o.velocidade || '+0%',
  musica: o.musica || 'nenhuma',
  ...(o.musica && o.musica !== 'nenhuma' && Number.isInteger(o.musicaVolume)
    ? { musicaVolume: Math.max(0, Math.min(100, o.musicaVolume)) }
    : {}),
  legenda: o.legenda === false ? false : o.legenda || 'animada',
  ...(o.livre ? { livre: true, avisoIA: o.avisoIA !== false } : {}),
  ...(o.livre && o.semConf ? { semConferencia: true } : {}),
  falarFontes: !!o.falarFontes,
  mostrarFontes: o.mostrarFontes !== false,
  tema: temaFinal(o.tema, j.tema),
  efeitos: efeitosFinal(o.efeitos, j.efeitos),
  ...(o.post !== false && limpaPost(j.post) ? { post: limpaPost(j.post) } : {}),
  // sem conferência: fonte e data são opcionais e ficam como a IA mandou, sem preencher padrão; a revisão não
  // mostra selo nem linha de fonte nesse modo, e o vídeo não imprime "Fonte:" nas cenas sem fonte
  dados: Array.isArray(j.dados) ? j.dados : [],
  cenas: (Array.isArray(j.cenas) ? j.cenas : []).map(
    (/** @type {any} */ c, /** @type {number} */ i, /** @type {any[]} */ l) => {
      if (!c || typeof c !== 'object') return c;
      const { imagem, foto, fotoPt, som, somArquivo, ...resto } = c; // os nomes dos arquivos (imagem, som) é o app que põe, na hora de gerar
      resto.transicao = transicaoFinal(o.transicao, c.transicao);
      // "som" da IA é só o termo de busca: vira somBusca, e o app troca pelo som do Freesound (video-sons.js)
      if (
        o.sons === 'ia' &&
        typeof som === 'string' &&
        som.trim() &&
        l.slice(0, i).filter(x => x && typeof x.som === 'string').length < MAX_SONS
      )
        resto.somBusca = som.trim().slice(0, 60);
      // numa correção, o som já escolhido volta como objeto: continua se ainda for válido
      if (o.sons === 'ia' && som && typeof som === 'object' && somValido(som)) resto.som = som;
      if (typeof resto.somBusca === 'string') resto.somBusca = resto.somBusca.trim().slice(0, 60);
      if (o.sons !== 'ia') {
        delete resto.somBusca;
        delete resto.som;
      }
      // "foto" da IA é só o termo de busca: vira fotoBusca, e o app troca pela foto de verdade (video-fotos.js)
      if (
        o.imagens === 'fotos' &&
        typeof foto === 'string' &&
        foto.trim() &&
        l.slice(0, i).filter(x => x && typeof x.foto === 'string').length < MAX_FOTOS
      )
        resto.fotoBusca = foto.trim().slice(0, 100);
      if (o.imagens === 'fotos' && typeof fotoPt === 'string' && fotoPt.trim())
        resto.fotoBuscaPt = fotoPt.trim().slice(0, 100);
      // numa correção, a foto já escolhida volta da IA como objeto: continua (com o crédito) se ainda for válida
      if (o.imagens === 'fotos' && foto && typeof foto === 'object' && fotoValida(foto))
        resto.foto = foto;
      if (typeof resto.fotoBusca === 'string')
        resto.fotoBusca = resto.fotoBusca.trim().slice(0, 100);
      if (typeof resto.fotoBuscaPt === 'string')
        resto.fotoBuscaPt = resto.fotoBuscaPt.trim().slice(0, 100);
      if (o.imagens !== 'fotos') {
        delete resto.fotoBusca;
        delete resto.fotoBuscaPt;
      }
      // a IA às vezes manda o dado inteiro em vez do id: fica só o id (senão aparecia "[object Object]")
      if (Array.isArray(resto.dados)) resto.dados = resto.dados.map(soId);
      if (resto.dado != null) resto.dado = soId(resto.dado);
      if (Array.isArray(resto.eventos))
        resto.eventos = resto.eventos.map((/** @type {any} */ x) =>
          x && typeof x === 'object' ? { ...x, dado: soId(x.dado) } : x
        );
      // só as primeiras FUNDOS_MAX descrições de fundo valem, e só com a opção ligada
      if (!o.fundos || l.slice(0, i).filter(x => x && x.fundo).length >= FUNDOS_MAX)
        delete resto.fundo;
      return resto;
    }
  )
});

/** Pede à IA para corrigir o roteiro (problemas da conferência e/ou instrução do usuário). */
async function corrigeRoteiro(o, atual, respostas, problemas, instrucao, aviso) {
  aviso('Pedindo a correção à IA…');
  const j = extraiJson(
    await pedeIa(
      [
        {
          role: 'user',
          content:
            pedidoTxt(o) +
            (respostas.some(r => !r.erro)
              ? (o.livre ? '\n\nARTIGOS DA WIKIPÉDIA:\n\n' : '\n\nRESPOSTAS DAS FONTES:\n\n') +
                respostasTxt(o.livre ? respostas.filter(r => !r.erro) : respostas)
              : '')
        },
        { role: 'assistant', content: '```json\n' + JSON.stringify(atual) + '\n```' },
        {
          role: 'user',
          content:
            (problemas.length
              ? 'A conferência do app achou estes problemas:\n- ' + problemas.join('\n- ') + '\n\n'
              : '') +
            (instrucao ? 'O usuário pediu: ' + instrucao + '\n\n' : '') +
            'Devolva o JSON completo corrigido, seguindo as mesmas regras. Se um número não existe nas respostas, tire-o (não invente).'
        }
      ],
      o.livre
        ? o.semConf
          ? SYS_SEMCONF(o)
          : SYS_LIVRE({ ...o, wiki: respostas.some(r => !r.erro) })
        : SYS_ROTEIRO(o, 0),
      undefined,
      { k: 'video' }
    )
  );
  return {
    pedido: completa(j, o),
    faltando: Array.isArray(j.faltando) ? j.faltando : [],
    ganchos: limpaGanchos(j.ganchos)
  };
}

/**
 * Dados informados pela pessoa (manuais): só valem os que ela digitou. A IA não pode criar um "manual" (o selo some e o
 * valor volta a ser conferido na fonte) nem mudar o valor, a fonte ou a data de um que existe (volta o original).
 */
function aplicaManuais(p, manuais) {
  if (!p || !Array.isArray(p.dados)) return p;
  const meus = new Map((manuais || []).map((/** @type {any} */ m) => [m.id, m]));
  const dados = p.dados.map((/** @type {any} */ d) => {
    if (d && meus.has(d.id)) return { ...meus.get(d.id) };
    if (d && d.manual) {
      const { manual, ...resto } = d;
      return resto;
    }
    return d;
  });
  for (const m of meus.values())
    if (!dados.some((/** @type {any} */ d) => d && d.id === m.id)) dados.push({ ...m });
  return { ...p, dados };
}

/**
 * Confere o pedido: regras + cada valor está na resposta da fonte indicada (menos os dados que a pessoa informou).
 * Devolve { erros, ok: {idDoDado: true|false} }.
 */
function checaPedido(p, respostas) {
  const { erros } = validaPedido(p);
  const ok = /** @type {Record<string, boolean>} */ ({});
  const cache = new Map();
  const semConf = !!(p && p.semConferencia === true); // sem conferência: não há busca de fonte para comparar
  for (const d of (p && p.dados) || []) {
    if (!d || !d.id || d.calculo != null || d.manual || semConf) continue;
    const r = respostas.find(x => !x.erro && (x.url === d.url || x.pedida === d.url));
    if (!r) {
      ok[d.id] = false;
      erros.push(`dado ${d.id}: o link não é de nenhuma busca que o app fez`);
    } else if (typeof d.valor === 'number' && !valorNaFonte(d.valor, r.corpo, cache)) {
      ok[d.id] = false;
      erros.push(`dado ${d.id}: o valor ${d.valor} não aparece na resposta da fonte`);
    } else ok[d.id] = true;
  }
  return { erros, ok };
}

export {
  direcaoTxt,
  ANIMACAO_TXT,
  FUNDOS_MAX,
  BUSCAS_MAX,
  RODADAS_MAX,
  cenasPara,
  buscaFonte,
  compacta,
  numerosDaFonte,
  valorNaFonte,
  extraiJson,
  limpaGanchos,
  limpaPost,
  urlWiki,
  MODELOS,
  TEMAS_VIDEO,
  estiloDoTema,
  temaFinal,
  efeitosFinal,
  transicaoFinal,
  completa,
  montaRoteiro,
  corrigeRoteiro,
  aplicaManuais,
  checaPedido
};
