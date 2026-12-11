/* ⚖️ Juiz de fotos: UMA chamada extra de IA de texto por vídeo (mesmo provedor/modelo do roteiro,
   mesma chave do usuário, nenhum provedor novo e nenhuma visão — a IA continua sem ver a imagem).
   Depois das buscas, as melhores candidatas de cada cena (título, site, fonte, dimensões e nota do
   ranking de metadados) vão junto da narração para o modelo julgar contexto: brasão/mapa/logo não é
   foto da cidade, lugar homônimo não serve, stock genérico perde para a foto do lugar certo.
   Se a chamada falhar, demorar ou voltar inválida, vale a escolha do ranking (video-fotos-fallback.js).
   A chamada só acontece quando há dúvida real: alguma cena com 2+ candidatas e (nota da 1ª abaixo de
   0,85, ou empate técnico com a 2ª, ou penalidade na 1ª). Vídeo com vencedora óbvia em toda cena não gasta. */
import { pontuaFoto, penalidadeFoto, siteDaFoto } from './video-fotos-fallback.js';

const CANDIDATAS_IA = 6, // por cena, as melhores do ranking
  NOTA_OBVIA = 0.85,
  EMPATE = 0.15,
  TEMPO_MAX_MS = 60000;

/** Cenas que vale julgar: [{ i, cena, candidatas: [{ foto, score, penalidade }] }] */
function cenasParaJulgar(cenas, opcoesPorCena, contexto = {}) {
  const lista = [];
  (cenas || []).forEach((cena, i) => {
    const fotos = (opcoesPorCena && opcoesPorCena[i]) || [];
    if (!cena || fotos.length < 2) return;
    const consultas = [
      { termo: String(cena.fotoBusca || ''), idioma: 'en' },
      { termo: String(cena.fotoBuscaPt || ''), idioma: 'pt' }
    ].filter(c => c.termo.trim());
    const candidatas = fotos.slice(0, CANDIDATAS_IA).map(foto => ({
      foto,
      score: pontuaFoto(foto, consultas, contexto),
      penalidade: penalidadeFoto(foto, consultas, contexto)
    }));
    const [a, b] = candidatas;
    const duvida =
      a.score < NOTA_OBVIA || a.score - (b ? b.score : 0) < EMPATE || a.penalidade >= 0.1;
    if (duvida) lista.push({ i, cena, candidatas });
  });
  return lista;
}

const SYS_JUIZ = [
  'Você escolhe a foto de fundo de cada cena de um vídeo curto. Você NÃO vê as imagens: julga só pelos metadados (título, site, fonte, dimensões e nota automática).',
  'Para cada cena, escolha o índice da candidata que melhor mostra o que a narração fala.',
  "Regras: foto de verdade do lugar/assunto certo ganha de stock genérico; brasão, logo, mapa, ilustração, vetor, screenshot e banner NÃO são foto da cena (salvo se a narração pede exatamente isso); cuidado com lugar homônimo (mesmo nome, outra cidade/estado/país); site de stock com marca d'água (magnific, freepik, shutterstock, dreamstime, alamy, 123rf, depositphotos, istockphoto...) perde para foto equivalente de outra fonte; evite repetir o mesmo site em cenas diferentes quando houver alternativa parecida; a nota automática é só uma dica, o título pode mentir.",
  'Responda SÓ com um bloco ```json no formato {"escolhas":{"<número da cena>":<índice da candidata>}}, com uma escolha para cada cena enviada. Nada além do JSON.'
].join('\n');

function pedidoJuiz(lista) {
  const partes = lista.map(({ i, cena, candidatas }) => {
    const linhas = candidatas.map(({ foto, score }, k) => {
      const dims = foto.largura && foto.altura ? `, ${foto.largura}x${foto.altura}` : '';
      return `  ${k}: título "${String(foto.titulo || '(sem título)').slice(0, 140)}", site ${siteDaFoto(foto) || foto.autor || '?'}, fonte ${foto.fonte || '?'}${dims}, nota ${score.toFixed(2)}`;
    });
    return [
      `Cena ${i} — narração: "${String(cena.narracao || cena.titulo || '').slice(0, 220)}"`,
      `  termo buscado: "${cena.fotoBusca || ''}" / "${cena.fotoBuscaPt || ''}"`,
      ...linhas
    ].join('\n');
  });
  return 'Cenas e candidatas:\n\n' + partes.join('\n\n');
}

/** Lê a resposta do juiz: { cena: índice } só com índices válidos; qualquer problema devolve {}. */
function escolhasDaResposta(txt, lista) {
  try {
    const t = String(txt || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
    const m = /```(?:json)?\s*\n([\s\S]*?)```/i.exec(t);
    const bruto = m ? m[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
    const j = JSON.parse(bruto);
    const escolhas = j && typeof j === 'object' ? j.escolhas : null;
    if (!escolhas || typeof escolhas !== 'object') return {};
    const validas = {};
    for (const { i, candidatas } of lista) {
      const k = escolhas[String(i)] ?? escolhas[i];
      if (Number.isInteger(k) && k >= 0 && k < candidatas.length) validas[i] = k;
    }
    return validas;
  } catch {
    return {};
  }
}

/**
 * Julga as candidatas com uma chamada de IA de texto. pedeIaFn(msgs, sys, modelo, meta) é o pedeIa
 * do app (injetado para testar sem rede). Devolve { cena: fotoEscolhida } — vazio quando não há
 * dúvida, quando a chamada falha/demora ou quando a resposta não presta (vale o ranking).
 * opcoes: { formato, tempoMaxMs, aviso }
 */
async function julgaFotos(cenas, opcoesPorCena, pedeIaFn, opcoes = {}) {
  const lista = cenasParaJulgar(cenas, opcoesPorCena, { formato: opcoes.formato });
  if (!lista.length || typeof pedeIaFn !== 'function') return {};
  if (opcoes.aviso) opcoes.aviso('A IA está conferindo as fotos escolhidas…');
  const tempoMax = opcoes.tempoMaxMs || TEMPO_MAX_MS;
  let timer;
  try {
    const txt = await Promise.race([
      pedeIaFn([{ role: 'user', content: pedidoJuiz(lista) }], SYS_JUIZ, undefined, { k: 'video' }),
      new Promise((_, rejeita) => {
        timer = setTimeout(() => rejeita(Error('juiz de fotos demorou demais')), tempoMax);
      })
    ]);
    const escolhas = escolhasDaResposta(txt, lista);
    const resultado = {};
    for (const { i, candidatas } of lista)
      if (i in escolhas) resultado[i] = candidatas[escolhas[i]].foto;
    return resultado;
  } catch {
    return {}; // sem juiz, vale a escolha do ranking — a montagem nunca quebra por causa disso
  } finally {
    clearTimeout(timer);
  }
}

export { cenasParaJulgar, escolhasDaResposta, julgaFotos, SYS_JUIZ };
