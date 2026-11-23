/* Modo Vídeo, parte da IA: planeja as buscas, busca os dados nas fontes liberadas (/api/dados), escreve o roteiro e confere.
   A regra de ouro: todo número do vídeo vem de uma resposta de fonte que o app buscou de verdade.
   - checaPedido confere duas coisas: as regras do pedido (video-regras.js, as mesmas do GitHub Actions)
     e se cada valor da tabela aparece mesmo na resposta da fonte indicada (valorNaFonte). */
import { cabecalhosApp, offMsg, servidor } from './base.js';
import { pedeIa, tiraThink } from './chamada-ia.js';
import { fontesTxt } from './video-fontes.js';
import { MAX_CENAS, validaPedido } from './video-regras.js';

const BUSCAS_MAX = 6, // por rodada
  RODADAS_MAX = 3, // rodadas de busca no total (plano + até 2 pedidos de "mais_buscas")
  FONTE_GUARDA = 120000, // caracteres guardados de cada resposta (para conferir os valores)
  FONTE_IA = 12000, // caracteres de cada resposta que vão para a IA
  LISTA_IA = 40; // listas maiores que isso são resumidas para a IA (começo + fim)

/* cenas curtas (2 a 4 s de fala cada) dão ritmo de vídeo, e não de slide */
const DURACOES = { 30: 10, 60: 16, 90: 22 };
const cenasPara = dur => Math.min(MAX_CENAS, DURACOES[dur] || 16);
const FUNDOS_MAX = 6;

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
    'Se nenhuma fonte liberada serve para o pedido, devolva {"buscas":[],"impossivel":"motivo em uma frase"}.'
  ].join('\n');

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
    'Resposta: SÓ um bloco ```json com {"titulo","dados":[…],"cenas":[…],"ganchos":[…],"faltando":[…]}.',
    'Tipos de cena:',
    '- {"tipo":"titulo","titulo","subtitulo"}: abertura, de preferência uma pergunta-gancho.',
    '- {"tipo":"numero","dado":"id","titulo"(opcional)}: um número forte.',
    '- {"tipo":"comparacao","titulo","dados":[2 ids]}: antes x depois, A x B.',
    '- {"tipo":"ranking","titulo","dados":[3 a 10 ids]}: quem é maior.',
    '- {"tipo":"barras","titulo","dados":[2 a 8 ids]}: poucos valores lado a lado.',
    '- {"tipo":"linha","titulo","dados":[2 a 12 ids em ordem do tempo]}: evolução; cada dado com "x" = rótulo do eixo, ex. "2019".',
    '- {"tipo":"mapa","titulo","dados":[ids]}: estados do Brasil; cada dado com "uf" = sigla, ex. "CE".',
    '- {"tipo":"icones","dado":"id","titulo"}: uma porcentagem de 0 a 100 (dado com unidade "%"), mostrada em 100 bonequinhos.',
    '- {"tipo":"texto","texto"}: frase de impacto ou conclusão.',
    'Em "dados" e "dado" das cenas vão SÓ os ids da tabela, como texto: "dados":["pop2010","pop2022"]. Nunca objetos.',
    '',
    'DIREÇÃO (pense como quem edita vídeo curto, não slide):',
    '- Uma ideia por cena: "narracao" com UMA frase curta (2 a 4 segundos falando, até 200 letras). Frase longa vira 2 ou 3 cenas.',
    '- Nunca duas cenas seguidas do mesmo tipo. Comece com gancho e termine com conclusão curta.',
    '- A voz não tem emoção: não escreva indicações de tom entre colchetes ([animado], [sussurrando]) nem emojis na narração.',
    '- "ganchos": 3 aberturas diferentes para a cena 1, cada {"titulo","subtitulo","narracao"}: uma pergunta, um número surpreendente da tabela e um desafio ou curiosidade. Mesmas regras dos números. A cena 1 usa o primeiro gancho.',
    '- Escreva o número na narração da MESMA cena que mostra esse número: a animação começa quando a voz fala o número.',
    '- "transicao" em cada cena: "corte" (impacto), "zoom" (revelar número), "deslizar" (próximo assunto) ou "subir" (conclusão). Varie.',
    o.fundos
      ? `- "fundo" (opcional, até ${FUNDOS_MAX} cenas, de preferência titulo e texto): descrição EM INGLÊS de uma imagem de fundo, ex. "aerial view of Fortaleza beach at sunset, cinematic, no text". Sem pessoas reais, marcas, bandeiras nem texto na imagem.`
      : '- Não use "fundo" (sem imagens de fundo neste vídeo).',
    `- Faça ${cenasPara(o.duracao)} cenas (vídeo de uns ${o.duracao || 60} segundos). A primeira é titulo; a última, texto.`,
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
    return { impossivel: String(plano.impossivel), respostas, faltando: [] };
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

/* O que o usuário escolheu na tela vale mais que o que a IA pôs */
const completa = (j, o) => ({
  versao: 1,
  titulo: String(j.titulo || o.pedido).slice(0, 120),
  formato: o.formato,
  voz: o.voz,
  velocidade: o.velocidade || '+0%',
  musica: o.musica || 'animada',
  legenda: o.legenda !== false,
  dados: Array.isArray(j.dados) ? j.dados : [],
  cenas: (Array.isArray(j.cenas) ? j.cenas : []).map(
    (/** @type {any} */ c, /** @type {number} */ i, /** @type {any[]} */ l) => {
      if (!c || typeof c !== 'object') return c;
      const { imagem, ...resto } = c; // o nome do arquivo de imagem é o app que põe, na hora de gerar
      // a IA às vezes manda o dado inteiro em vez do id: fica só o id (senão aparecia "[object Object]")
      if (Array.isArray(resto.dados)) resto.dados = resto.dados.map(soId);
      if (resto.dado != null) resto.dado = soId(resto.dado);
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
          content: pedidoTxt(o) + '\n\nRESPOSTAS DAS FONTES:\n\n' + respostasTxt(respostas)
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
      SYS_ROTEIRO(o, 0),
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
  for (const d of (p && p.dados) || []) {
    if (!d || !d.id || d.calculo != null || d.manual) continue;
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
  completa,
  montaRoteiro,
  corrigeRoteiro,
  aplicaManuais,
  checaPedido
};
