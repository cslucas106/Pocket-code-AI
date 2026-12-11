/* ⚖️ Juiz de sons de ambiente: UMA chamada extra de IA de texto por vídeo (mesmo provedor/modelo
   do roteiro, mesma chave do usuário, nenhum provedor novo e nenhuma escuta — a IA continua sem
   ouvir o som). Depois das buscas, as melhores candidatas de cada cena (título, tags, duração,
   licença, autor e nota do ranking de metadados) vão junto da narração para o modelo julgar
   contexto: voz falando não é ambiente, música não é chuva, efeito de um instante não sustenta
   a cena. Se a chamada falhar, demorar ou voltar inválida, vale a escolha do ranking
   (video-sons-ranking.js). A chamada só acontece quando há dúvida real: alguma cena com 2+
   candidatas e (nota da 1ª abaixo de 0,85, ou empate técnico com a 2ª, ou penalidade na 1ª).
   Vídeo com vencedora óbvia em toda cena não gasta. */
import { MAX_SONS, somValido } from './video-regras.js';
import { duracaoEstimadaCena, rankearSonsComNota } from './video-sons-ranking.js';
import { escolhasDaResposta } from './video-fotos-juiz.js';

const CANDIDATAS_IA = 6, // por cena, as melhores do ranking
  NOTA_OBVIA = 0.85,
  EMPATE = 0.15,
  TEMPO_MAX_MS = 60000,
  NOTA_MINIMA = 0.2; // abaixo disso o som não entra sozinho: cena sem ambiente é melhor que som errado

/** Cenas que vale julgar: [{ i, cena, termo, candidatas: [{ som, score, penalidade }] }] */
function cenasParaJulgarSons(cenas, classificadasPorCena) {
  const lista = [];
  (cenas || []).forEach((cena, i) => {
    const classificadas = (classificadasPorCena && classificadasPorCena[i]) || [];
    if (!cena || classificadas.length < 2) return;
    const candidatas = classificadas.slice(0, CANDIDATAS_IA);
    const [a, b] = candidatas;
    const duvida =
      a.score < NOTA_OBVIA || a.score - (b ? b.score : 0) < EMPATE || a.penalidade >= 0.1;
    if (duvida) lista.push({ i, cena, termo: String(cena.somBusca || ''), candidatas });
  });
  return lista;
}

const SYS_JUIZ_SONS = [
  'Você escolhe o som de ambiente de cada cena de um vídeo curto. Você NÃO ouve os sons: julga só pelos metadados (título, tags, duração, licença, autor e nota automática).',
  'Para cada cena, escolha o índice da candidata que melhor soa como o ambiente do que a narração fala, tocando baixinho por baixo da voz durante a cena inteira.',
  'Regras: ambiente real e contínuo (chuva, mar, multidão, rua) ganha de efeito pontual de um instante (slam, beep, notification, click); voz falando, narração, conversa e música/canção/melodia NÃO são ambiente (salvo se a narração pede exatamente isso); duração maior ou loopável (8 s ou mais) prefere a som curto demais; evite repetir o mesmo autor em cenas diferentes quando houver alternativa parecida; a nota automática é só uma dica, o título pode mentir.',
  'Responda SÓ com um bloco ```json no formato {"escolhas":{"<número da cena>":<índice da candidata>}}, com uma escolha para cada cena enviada. Nada além do JSON.'
].join('\n');

function pedidoJuizSons(lista) {
  const partes = lista.map(({ i, cena, termo, candidatas }) => {
    const linhas = candidatas.map(({ som, score }, k) => {
      const tags = (som.tags || []).slice(0, 8).join(', ');
      return `  ${k}: título "${String(som.titulo || '(sem título)').slice(0, 120)}"${tags ? `, tags ${tags}` : ''}, ${som.duracao || '?'} s, ${som.licenca || '?'}, autor ${som.autor || '?'}, nota ${score.toFixed(2)}`;
    });
    return [
      `Cena ${i} — narração: "${String(cena.narracao || cena.titulo || '').slice(0, 220)}"`,
      `  termo buscado: "${termo}"`,
      ...linhas
    ].join('\n');
  });
  return 'Cenas e candidatas:\n\n' + partes.join('\n\n');
}

/**
 * Julga as candidatas com uma chamada de IA de texto. pedeIaFn(msgs, sys, modelo, meta) é o
 * pedeIa do app (injetado para testar sem rede). Devolve { cena: somEscolhido } — vazio quando
 * não há dúvida, quando a chamada falha/demora ou quando a resposta não presta (vale o ranking).
 * opcoes: { tempoMaxMs, aviso }
 */
async function julgaSons(cenas, classificadasPorCena, pedeIaFn, opcoes = {}) {
  const lista = cenasParaJulgarSons(cenas, classificadasPorCena);
  if (!lista.length || typeof pedeIaFn !== 'function') return {};
  if (opcoes.aviso) opcoes.aviso('A IA está conferindo os sons de ambiente…');
  const tempoMax = opcoes.tempoMaxMs || TEMPO_MAX_MS;
  let timer;
  try {
    const txt = await Promise.race([
      pedeIaFn([{ role: 'user', content: pedidoJuizSons(lista) }], SYS_JUIZ_SONS, undefined, {
        k: 'video'
      }),
      new Promise((_, rejeita) => {
        timer = setTimeout(() => rejeita(Error('juiz de sons demorou demais')), tempoMax);
      })
    ]);
    const escolhas = escolhasDaResposta(txt, lista);
    const resultado = {};
    for (const { i, candidatas } of lista)
      if (i in escolhas) resultado[i] = candidatas[escolhas[i]].som;
    return resultado;
  } catch {
    return {}; // sem juiz, vale a escolha do ranking — a montagem nunca quebra por causa disso
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Põe som de ambiente nas cenas com "somBusca" (até MAX_SONS): buscaFn(termo) devolve a lista
 * de sons da fonte; cada cena é classificada pelo ranking (sem repetir som/autor de outra cena)
 * e a melhor entra em cena.som, se passar da nota mínima. Depois, se houver dúvida real em
 * alguma cena, uma única chamada de IA de texto por vídeo julga as melhores candidatas contra
 * a narração; se ela falhar, vale o ranking. pedeIaFn pode ser null (sem juiz).
 */
async function poeSonsComJuiz(
  /** @type {any} */ pedido,
  /** @type {(termo:string)=>Promise<any[]>} */ buscarFn,
  /** @type {any} */ pedeIaFn,
  /** @type {(t:string)=>void} */ aviso = () => {}
) {
  const cenas = [...(pedido.cenas || [])];
  const alvo = cenas
    .map((c, i) => [c, i])
    .filter(([c]) => c && typeof c.somBusca === 'string' && c.somBusca.trim() && !somValido(c.som))
    .slice(0, MAX_SONS);
  /* sons/autores já escolhidos (inclusive os que a cena já tinha): não repetir no mesmo vídeo */
  const usadas = new Set(cenas.filter(c => c && somValido(c.som)).map(c => c.som.url));
  const autoresUsados = new Set(
    cenas
      .filter(c => c && somValido(c.som) && c.som.autor)
      .map(c => String(c.som.autor).toLowerCase())
  );
  const classificadasPorCena = {};
  for (const [k, [c, i]] of alvo.entries()) {
    aviso(`Procurando sons (${k + 1} de ${alvo.length}): ${c.somBusca}`);
    const sons = await buscarFn(c.somBusca);
    const classificadas = rankearSonsComNota(Array.isArray(sons) ? sons : [], c.somBusca, {
      duracaoCena: duracaoEstimadaCena(c),
      usadas,
      autoresUsados
    });
    classificadasPorCena[i] = classificadas;
    const { som, ...resto } = c;
    const melhor = classificadas[0];
    cenas[i] = melhor && melhor.score >= NOTA_MINIMA ? { ...resto, som: melhor.som } : resto;
    if (cenas[i].som) {
      usadas.add(cenas[i].som.url);
      if (cenas[i].som.autor) autoresUsados.add(String(cenas[i].som.autor).toLowerCase());
    }
  }
  /* Juiz de IA de texto (1 chamada por vídeo, só com dúvida real): pode trocar o som da cena.
     Nunca repete som de outra cena nem põe som abaixo da nota mínima: nesses casos fica o ranking. */
  const julgados = await julgaSons(cenas, classificadasPorCena, pedeIaFn, { aviso });
  const finais = new Set();
  for (const [i, c] of cenas.entries()) {
    const escolhido = julgados[i];
    const candidata = (classificadasPorCena[i] || []).find(x => escolhido && x.som === escolhido);
    if (
      escolhido &&
      somValido(escolhido) &&
      candidata &&
      candidata.score >= NOTA_MINIMA &&
      !finais.has(escolhido.url)
    )
      cenas[i] = { ...c, som: escolhido };
    if (cenas[i] && somValido(cenas[i].som)) finais.add(cenas[i].som.url);
  }
  return { ...pedido, cenas };
}

export { cenasParaJulgarSons, julgaSons, poeSonsComJuiz, SYS_JUIZ_SONS, NOTA_MINIMA };
