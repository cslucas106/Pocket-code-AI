/* Escolha e teste de provedor/modelo de IA (pickModel, testModel, testAll). */
import {
  $,
  cabecalhosApp,
  PROV,
  servidor,
  salvar,
  ctxTok,
  ganchos,
  milTxt,
  model,
  prefs,
  consultaProvedor,
  telErr,
  toast
} from './base.js';
import { openBranches } from './branches.js';
import { pedeIa } from './chamada-ia.js';
import { openRepos } from './repos-menu.js';
import { sheet } from './sheet.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { TELERR, desenhaAjustes } from './painel-apis.js';
$('#repoBtn').onclick = e => {
  e.target.closest('em') ? openBranches() : openRepos();
};
$('#pill').onclick = () =>
  sheet(
    'Provedor e modelo de IA',
    [
      ...Object.entries(PROV).map(([k, p]) => ({
        t: p.n,
        s: servidor.ai[k] ? prefs.models[k] || p.m : 'sem chave no Cloudflare',
        k,
        nop: !servidor.ai[k],
        tg: k === prefs.prov ? [['em uso', 'uso']] : []
      })),
      {
        t: 'Trocar o modelo de ' + ((PROV[prefs.prov] || {}).n || 'IA'),
        s: 'lista, etiquetas livre/pago e teste',
        k: '_m'
      }
    ],
    i => {
      if (i.k === '_m') {
        pickModel();
      } else {
        prefs.prov = i.k;
        salvar('pf', prefs);
        ctxSync();
      }
      desenhaCabecalho();
      desenhaAjustes();
    }
  );
/* ---- Menu de modelos ----
   Modelos que não servem para conversar (voz, imagem, vídeo, embeddings, moderação…) ficam escondidos atrás de "Mostrar todos".
   Ordem: em uso, testados (✅, prefs.ok), livres, os demais, pagos; por último os que falharam no último teste por outro motivo
   (prefs.falha: "não respondeu: servidor/tempo esgotado/…") e os que ficaram sem cota (prefs.cota).
   Livre/pago: OpenRouter informa o preço (info.g do /api/models: 1 livre, 0 pago; o sufixo :free também vale); Groq é todo livre
   com limite por minuto/dia; Gemini não informa, então "Testar todos" marca em prefs.cota os que falharem por cota e em prefs.zero os
   que responderem "limit: 0" (o modelo não tem plano grátis nesta conta: fica escondido). Também ficam atrás de "Mostrar todos" as
   gerações antigas (ANTIGO) e as versões com data quando a mesma família sem data está na lista (repetidoComData). */
const INUTIL =
  /tts|embed|robotic|(^|[\/\-_.:])(image|live|audio|veo|imagen|aqa|whisper|guard|moderation|rerank|transcribe|realtime|search)([\/\-_.:\d]|$)/i;
const naoConversa = (m, inf) => !!(inf[m] && inf[m].c === 0);
const ehInutil = (m, inf) => INUTIL.test(m) || naoConversa(m, inf);
/* gerações antigas (Gemini 1.x, LearnLM, PaLM) também ficam atrás de "Mostrar todos" */
const ANTIGO = /(^|\/)(gemini-1\.|gemini-pro(-vision)?$|learnlm|text-bison|chat-bison)/i;
/* versão congelada ou de teste com data/número (ex.: gemini-2.5-flash-001, -exp-0827, -preview-05-20, -2024-08-06) */
const DATADO = /-(\d{3}|exp-\d{4}|(preview-)?\d{2}-\d{2}|\d{4}-\d{2}-\d{2}|\d{4})$/i;
/** a mesma família sem a data existe na lista: a versão datada fica escondida */
const repetidoComData = (m, list) => {
  const base = m.replace(DATADO, '').replace(/-preview$/i, '');
  return base !== m && list.includes(base);
};
/* "limit: 0" no erro de cota = o modelo não tem plano grátis nesta conta (não é cota que acabou) */
const semPlanoGratis = msg => /limit:\s*0\b/i.test(String(msg || ''));
const zero = (k, m) => ((prefs.zero || {})[k] || []).includes(m);
/* por que o modelo fica escondido (vazio = aparece) */
const motivoEscondido = (k, m, inf, list) =>
  ehInutil(m, inf)
    ? 'não conversa'
    : zero(k, m)
      ? 'sem plano grátis'
      : ANTIGO.test(m)
        ? 'antigo'
        : repetidoComData(m, list)
          ? 'versão com data'
          : '';
/* 'livre' | 'pago' | 'limite' (livre com limite) | '' (não se sabe) */
function custo(k, m, inf) {
  const x = inf[m] || {};
  if (x.g === 1 || /:free$/.test(m)) return 'livre';
  if (x.g === 0) return 'pago';
  if (k === 'groq') return 'limite';
  return '';
}
const semCota = (k, m) => ((prefs.cota || {})[k] || []).includes(m);
/* motivo da falha no último teste que não foi cota (telErr: servidor, tempo, vazia, chave, pedido, outro) ou '' */
const falhou = (k, m) => ((prefs.falha || {})[k] || {})[m] || '';
/* tempo da resposta no último teste (ms) e os ⚡ mais rápidos (até 3 entre os que responderam, só com 4 ou mais testados) */
const tempo = (k, m) => ((prefs.ms || {})[k] || {})[m] || 0;
const segTxt = ms => (ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s';
function rapidos(k) {
  const okl = (prefs.ok || {})[k] || [],
    t = okl.filter(m => tempo(k, m)).sort((a, b) => tempo(k, a) - tempo(k, b));
  return t.length >= 4 ? t.slice(0, 3) : [];
}
const anotaTempo = (k, m, ms) => {
  prefs.ms = prefs.ms || {};
  (prefs.ms[k] = prefs.ms[k] || {})[m] = Math.round(ms);
};
/* separa a lista: vis (aparece) e esc (escondidos), já ordenados (entre os que responderam, o mais rápido primeiro) */
function separa(k, list, inf, atual) {
  const okl = (prefs.ok || {})[k] || [];
  const peso = m =>
    m === atual
      ? 0
      : semCota(k, m)
        ? 6
        : falhou(k, m)
          ? 5
          : okl.includes(m)
            ? 1
            : custo(k, m, inf) === 'livre'
              ? 2
              : custo(k, m, inf) === 'pago'
                ? 4
                : 3;
  const ord = a =>
    a
      .map((m, n) => [m, n])
      .sort(
        (x, y) =>
          peso(x[0]) - peso(y[0]) ||
          (peso(x[0]) === 1 ? (tempo(k, x[0]) || 9e9) - (tempo(k, y[0]) || 9e9) : 0) ||
          x[1] - y[1]
      )
      .map(x => x[0]);
  return {
    vis: ord(list.filter(m => !motivoEscondido(k, m, inf, list) || m === atual)),
    esc: ord(list.filter(m => motivoEscondido(k, m, inf, list) && m !== atual))
  };
}
/* etiquetas coloridas de um modelo no menu */
function etiquetas(k, m, inf, atual) {
  const tg = [],
    c = custo(k, m, inf),
    okl = (prefs.ok || {})[k] || [];
  if (m === atual) tg.push(['em uso', 'uso']);
  if (zero(k, m)) tg.push(['sem plano grátis', 'ruim']);
  else if (semCota(k, m)) tg.push(['sem cota no último teste', 'ruim']);
  else if (falhou(k, m)) tg.push(['não respondeu: ' + (TELERR[falhou(k, m)] || falhou(k, m)), '']);
  else if (okl.includes(m)) {
    tg.push(['✅ testado', 'ok']);
    if (rapidos(k).includes(m)) tg.push(['⚡ rápido · ' + segTxt(tempo(k, m)), 'ok']);
    else if (tempo(k, m)) tg.push(['respondeu em ' + segTxt(tempo(k, m)), '']);
  }
  if (c === 'livre') tg.push(['livre', 'ok']);
  else if (c === 'pago') tg.push(['pago', 'ruim']);
  else if (c === 'limite') tg.push(['livre com limite', 'ok']);
  if (naoConversa(m, inf)) tg.push(['não conversa', 'ruim']);
  if (inf[m] && inf[m].ctx) tg.push(['janela ' + milTxt(inf[m].ctx) + ' tokens', '']);
  return tg;
}
const marca = (k, m, lista) => {
  prefs[lista] = prefs[lista] || {};
  prefs[lista][k] = [...new Set([...(prefs[lista][k] || []), m])];
};
const tira = (k, m, lista) => {
  if (prefs[lista] && prefs[lista][k]) prefs[lista][k] = prefs[lista][k].filter(x => x !== m);
};
/* guarda (ou apaga, com t='') o motivo de falha de um modelo em prefs.falha[provedor][modelo] */
const anota = (k, m, t) => {
  prefs.falha = prefs.falha || {};
  const o = (prefs.falha[k] = prefs.falha[k] || {});
  if (t) o[m] = t;
  else delete o[m];
};
async function testModel() {
  const k = prefs.prov,
    m = model();
  toast('Testando ' + m + '…', 60000);
  try {
    const t0 = performance.now();
    const t = await pedeIa(
      [{ role: 'user', content: 'Responda apenas: ok' }],
      'Responda de forma curta.'
    );
    anotaTempo(k, m, performance.now() - t0);
    marca(k, m, 'ok');
    tira(k, m, 'cota');
    tira(k, m, 'zero');
    anota(k, m, '');
    salvar('pf', prefs);
    toast('✅ ' + m + ' respondeu: ' + String(t).slice(0, 30), 5000);
  } catch (e) {
    const t = telErr(e);
    tira(k, m, 'ok');
    if (t === 'cota') {
      marca(k, m, semPlanoGratis(e.message) ? 'zero' : 'cota');
      anota(k, m, '');
    } else if (t !== 'parado') {
      tira(k, m, 'cota');
      anota(k, m, t);
    }
    salvar('pf', prefs);
    toast('❌ ' + String(e.message).slice(0, 200), 9000);
  }
}
/* lista de modelos do provedor (guardada por alguns minutos, para "Mostrar todos" e o teste não buscarem de novo) */
const MODC = {};
async function listaModelos(k) {
  const c = MODC[k];
  if (c && Date.now() - c.t < 5 * 60e3) return c;
  const r = await fetch('/api/models?' + consultaProvedor(k), { headers: cabecalhosApp() });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || r.status);
  guardaCtx(k, j.info || {});
  return (MODC[k] = { t: Date.now(), list: j.models || [], inf: j.info || {} });
}
/* Janela de contexto de cada modelo (info.ctx do /api/models, em tokens) fica em prefs.ctx[provedor], para o ctxLim() de base.js.
   prefs.ctxT[provedor] = quando a lista foi buscada (para o ctxSync não buscar de novo a toda hora). */
function guardaCtx(k, inf) {
  /** @type {Record<string, number>} */
  const o = {};
  for (const m in inf) if (inf[m] && inf[m].ctx > 0) o[m] = inf[m].ctx;
  prefs.ctx = prefs.ctx || {};
  prefs.ctxT = prefs.ctxT || {};
  prefs.ctx[k] = o;
  prefs.ctxT[k] = Date.now();
  salvar('pf', prefs);
}
/* ao abrir o app ou trocar de provedor: se a janela do modelo em uso não é conhecida, busca a lista uma vez por dia (em segundo plano) */
function ctxSync() {
  const k = prefs.prov;
  if (!k || !servidor.ai[k] || ctxTok(k, model())) return;
  if (Date.now() - ((prefs.ctxT || {})[k] || 0) < 864e5) return;
  listaModelos(k)
    .then(() => ganchos.desenhaArquivos())
    .catch(() => {});
}
ganchos.ctxSync = ctxSync;
/* quais modelos o "Testar todos" testa: os visíveis; onde o provedor diz o preço, só os livres (pago com chave grátis só falharia) */
function paraTestar(k, list, inf) {
  const v = separa(k, list, inf, '').vis;
  return v.some(m => custo(k, m, inf) === 'pago') ? v.filter(m => custo(k, m, inf) === 'livre') : v;
}
async function testAll() {
  const k = prefs.prov;
  let list, inf;
  try {
    ({ list, inf } = await listaModelos(k));
  } catch (e) {
    return toast(e.message);
  }
  list = paraTestar(k, list, inf);
  const good = [],
    cota = [],
    semGratis = [],
    /** @type {Record<string, string>} */
    falha = {};
  for (let i = 0; i < list.length; i++) {
    toast('Testando ' + (i + 1) + '/' + list.length + ': ' + list[i], 60000);
    try {
      const t0 = performance.now();
      await pedeIa(
        [{ role: 'user', content: 'Responda apenas: ok' }],
        'Responda de forma curta.',
        list[i]
      );
      anotaTempo(k, list[i], performance.now() - t0);
      good.push(list[i]);
    } catch (e) {
      const t = telErr(e);
      if (t === 'cota') (semPlanoGratis(e.message) ? semGratis : cota).push(list[i]);
      else if (t !== 'parado') falha[list[i]] = t;
    }
    await new Promise(r => setTimeout(r, 800));
  }
  prefs.ok = prefs.ok || {};
  prefs.ok[k] = good;
  prefs.cota = prefs.cota || {};
  prefs.cota[k] = cota;
  prefs.zero = prefs.zero || {};
  prefs.zero[k] = [
    ...new Set([...(prefs.zero[k] || []).filter(m => !good.includes(m)), ...semGratis])
  ];
  prefs.falha = prefs.falha || {};
  prefs.falha[k] = falha;
  salvar('pf', prefs);
  desenhaCabecalho();
  desenhaAjustes();
  toast(
    '✅ ' +
      good.length +
      ' de ' +
      list.length +
      ' modelos responderam' +
      (cota.length ? ' · ' + cota.length + ' sem cota' : '') +
      (semGratis.length ? ' · ' + semGratis.length + ' sem plano grátis (escondidos)' : '') +
      (Object.keys(falha).length ? ' · ' + Object.keys(falha).length + ' com outro erro' : '') +
      '. Os que responderam aparecem primeiro, do mais rápido ao mais lento (⚡ = os 3 mais rápidos).',
    8000
  );
}
async function pickModel(todos) {
  const k = prefs.prov,
    atual = model();
  let list = [],
    inf = {},
    erro = '';
  if (!MODC[k]) sheet('Modelos de ' + PROV[k].n, [{ t: 'Carregando…', nop: 1 }], () => {});
  try {
    ({ list, inf } = await listaModelos(k));
  } catch (e) {
    erro = e.message;
  }
  const { vis, esc } = separa(k, list, inf, atual),
    usar = todos ? [...vis, ...esc] : vis;
  const n = paraTestar(k, list, inf).length;
  const items = [
    {
      t: '💡 Como ler os nomes',
      s: 'flash, mini, lite, nano, small, instant = rápido e leve · pro, large, max, opus = mais inteligente e mais lento · número maior = mais novo · ✅ = respondeu no seu teste',
      nop: 1
    },
    ...(erro
      ? [
          {
            t: 'Não consegui carregar a lista',
            s: erro + ' · ainda dá para digitar o nome e Enter',
            nop: 1
          }
        ]
      : []),
    ...(n
      ? [
          {
            t: '✅ Testar todos (' + n + ')',
            s:
              'usa 1 resposta da cota por modelo e marca os que respondem' +
              (n < vis.length ? ' (só os livres)' : ''),
            k: '_all'
          }
        ]
      : []),
    ...usar.map(m => {
      const tg = etiquetas(k, m, inf, atual),
        mo = motivoEscondido(k, m, inf, list);
      if (todos && (mo === 'antigo' || mo === 'versão com data')) tg.push([mo, '']);
      return { t: m, tg, nop: naoConversa(m, inf) };
    }),
    ...(!todos && esc.length
      ? [
          {
            t: 'Mostrar todos (+' + esc.length + ')',
            s: 'antigos, versões com data, sem plano grátis e os que não servem para o chat (voz, imagem, embeddings…)',
            k: '_todos'
          }
        ]
      : [])
  ];
  sheet(
    'Modelos de ' + PROV[k].n + ' · ou digite o nome e Enter',
    items,
    m => {
      if (m.k === '_all') return testAll();
      if (m.k === '_todos') return pickModel(true);
      prefs.models[k] = m.t;
      salvar('pf', prefs);
      desenhaCabecalho();
      desenhaAjustes();
      testModel();
    },
    'free'
  );
}

export {
  INUTIL,
  ANTIGO,
  repetidoComData,
  semPlanoGratis,
  motivoEscondido,
  naoConversa,
  ehInutil,
  custo,
  semCota,
  falhou,
  anota,
  separa,
  etiquetas,
  rapidos,
  listaModelos,
  guardaCtx,
  ctxSync,
  paraTestar,
  MODC,
  testModel,
  testAll,
  pickModel
};
