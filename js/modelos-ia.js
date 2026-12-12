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
/* Pedido do Lucas (2026-12-12): botão curto ao lado do nome, só de trocar de
   repositório — abre a escolha direto, sem passar pelas opções/branches. */
$('#trocaRepoBtn').onclick = () => openRepos();
$('#pill').onclick = () =>
  sheet(
    'Provedor e modelo de IA',
    [
      ...Object.entries(PROV).map(([k, p]) => ({
        t: p.n,
        s: servidor.ai[k]
          ? prefs.models[k] || p.m
          : servidor.locked
            ? 'entre com a senha do app'
            : 'sem chave no Cloudflare',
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
/* quantos modelos o menu mostra de começo (fora o que está em uso); o resto fica em "Ver mais" */
const POUCOS = 3;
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
/* Quanto de cota um modelo costuma gastar: é uma ESTIMATIVA pelo nome (nenhum provedor informa isso). Número maior = gasta mais.
   1) tamanho em bilhões de parâmetros: "a3b" (só os ativos, nos MoE), "17b-16e" ou "70b";
   2) sem tamanho, palavras do nome: nano/lite/mini/small/flash = leve · pro/large/max/opus/ultra = pesado · senão médio;
   3) modelos que "pensam" (r1, qwq, gpt-oss, thinking…) gastam mais tokens por resposta: x1,5. */
function pesoCota(m) {
  const n = String(m).toLowerCase().split('/').pop() || '';
  let x;
  const ativos = /(?:^|[-_.])a(\d+(?:\.\d+)?)b(?![a-z0-9])/.exec(n),
    moe = /(\d+(?:\.\d+)?)b-\d+e(?![a-z0-9])/.exec(n),
    tam = /(?:^|[-_.])(\d+(?:\.\d+)?)b(?![a-z0-9])/.exec(n);
  if (ativos) x = +ativos[1];
  else if (moe) x = +moe[1];
  else if (tam) x = +tam[1];
  else if (/nano|tiny|micro|lite|instant/.test(n)) x = 2;
  else if (/mini|small|flash|haiku|(^|[-_.])air([-_.]|$)|turbo|fast/.test(n)) x = 8;
  else if (/pro|large|max|opus|ultra|sonnet|plus/.test(n)) x = 100;
  else x = 30;
  if (/(^|[-_.])(r1|qwq|o1|o3|o4)([-_.]|$)|reason|think|gpt-oss/.test(n)) x *= 1.5;
  return x;
}
/** 'leve' | 'média' | 'alta': a faixa da estimativa de cota (até 10 · até 40 · mais) */
const classeCota = m => {
  const x = pesoCota(m);
  return x <= 10 ? 'leve' : x <= 40 ? 'média' : 'alta';
};
/* como ordenar o menu: 'menos' (gasta menos cota primeiro, o padrão), 'mais' (gasta mais primeiro) ou 'rapido' (tempo do último teste) */
const ORDENS = {
  menos: ['💰 Menos cota primeiro', 'toque para trocar: mais cota primeiro, mais rápido'],
  mais: ['💰 Mais cota primeiro', 'toque para trocar: mais rápido, menos cota primeiro'],
  rapido: ['⚡ Mais rápido primeiro', 'toque para trocar: menos cota primeiro, mais cota primeiro']
};
const ordemAtual = () => (ORDENS[prefs.ordemModelos] ? prefs.ordemModelos : 'menos');
const proximaOrdem = () => ({ menos: 'mais', mais: 'rapido', rapido: 'menos' })[ordemAtual()];
/* favoritos: prefs.fav[provedor] = [modelo, ...]. O favorito fica fixo no topo do menu mesmo sem vir na lista
   do provedor (/models) — é o caso do glm-4.5-flash da Z.AI, que funciona mas não aparece na lista dela. */
const ehFavorito = (k, m) => ((prefs.fav || {})[k] || []).includes(m);
const comFavoritos = (k, list) => [...new Set([...((prefs.fav || {})[k] || []), ...(list || [])])];
/* separa a lista: vis (aparece) e esc (escondidos), já ordenados.
   Ordem dos grupos: em uso · favoritos (⭐) · testados (✅) · livres · desconhecidos · não responderam · pagos ou sem cota.
   Dentro de cada um dos 3 primeiros grupos vale a ordem escolhida (padrão: o que gasta menos cota primeiro; empate: o mais rápido no teste). */
function separa(k, list, inf, atual) {
  list = comFavoritos(k, list);
  const okl = (prefs.ok || {})[k] || [];
  const peso = m =>
    m === atual
      ? 0
      : ehFavorito(k, m)
        ? 0.5
        : semCota(k, m) || custo(k, m, inf) === 'pago'
          ? 5
          : falhou(k, m)
            ? 4
            : okl.includes(m)
              ? 1
              : custo(k, m, inf) === 'livre'
                ? 2
                : 3;
  const modo = ordemAtual(),
    t = m => tempo(k, m) || 9e9,
    cota = (a, b) => (modo === 'mais' ? pesoCota(b) - pesoCota(a) : pesoCota(a) - pesoCota(b));
  const ord = a =>
    a
      .map((m, n) => [m, n])
      .sort((x, y) => {
        const d = peso(x[0]) - peso(y[0]);
        if (d || peso(x[0]) === 0 || peso(x[0]) > 3) return d || x[1] - y[1];
        return (modo === 'rapido' ? t(x[0]) - t(y[0]) : 0) || cota(x[0], y[0]) || t(x[0]) - t(y[0]) || x[1] - y[1];
      })
      .map(x => x[0]);
  return {
    vis: ord(
      list.filter(m => !motivoEscondido(k, m, inf, list) || m === atual || ehFavorito(k, m))
    ),
    esc: ord(list.filter(m => motivoEscondido(k, m, inf, list) && m !== atual && !ehFavorito(k, m)))
  };
}
/* etiquetas coloridas de um modelo no menu */
function etiquetas(k, m, inf, atual) {
  const tg = [],
    c = custo(k, m, inf),
    okl = (prefs.ok || {})[k] || [];
  if (m === atual) tg.push(['em uso', 'uso']);
  if (ehFavorito(k, m)) tg.push(['⭐ favorito', 'ok']);
  if (zero(k, m)) tg.push(['sem plano grátis', 'ruim']);
  else if (semCota(k, m)) tg.push(['sem cota no último teste', 'ruim']);
  else if (falhou(k, m)) tg.push(['não respondeu: ' + (TELERR[falhou(k, m)] || falhou(k, m)), '']);
  else if (okl.includes(m)) {
    tg.push(['✅ testado', 'ok']);
    if (rapidos(k).includes(m)) tg.push(['⚡ rápido · ' + segTxt(tempo(k, m)), 'ok']);
    else if (tempo(k, m)) tg.push(['respondeu em ' + segTxt(tempo(k, m)), '']);
  }
  if (m !== atual && !zero(k, m) && !semCota(k, m) && !falhou(k, m)) {
    const cl = classeCota(m);
    tg.push(['cota ' + cl + ' (estimada)', cl === 'leve' ? 'ok' : cl === 'alta' ? 'ruim' : '']);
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
/* marca/desmarca o modelo como favorito do provedor (guarda em prefs.fav) e devolve o novo estado */
const alternaFav = (k, m) => {
  const fav = !ehFavorito(k, m);
  if (fav) marca(k, m, 'fav');
  else tira(k, m, 'fav');
  salvar('pf', prefs);
  return fav;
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
/* AV-063: progresso do "Testar todos" dentro da folha (sem toast cobrindo a tela por
   minutos) e relatório persistente do último teste, com o erro de cada modelo. */
let testandoTodos = false;
const resumoTeste = rel =>
  rel.ok.length + ' responderam · ' + (rel.total - rel.ok.length) + ' falharam';
function folhaProgressoTeste(feitos, total, atual, ok, falharam) {
  const sh = $('#sh');
  if (!sh || !sh.classList.contains('on') || !$('#sh-t').textContent.startsWith('Testando modelos'))
    return false;
  const item = $('#sh-l .it');
  if (!item) return false;
  const b = item.querySelector('b'),
    sm = item.querySelector('small');
  if (b) b.textContent = feitos + ' de ' + total + ' testados';
  if (sm)
    sm.textContent =
      (atual ? 'agora: ' + atual + ' · ' : '') + ok + ' responderam · ' + falharam + ' falharam';
  let barra = item.querySelector('.teste-barra');
  if (!barra) {
    barra = document.createElement('span');
    barra.className = 'teste-barra';
    barra.setAttribute('role', 'progressbar');
    barra.setAttribute('aria-label', 'Progresso do teste');
    barra.append(document.createElement('i'));
    item.append(barra);
  }
  barra.setAttribute('aria-valuenow', String(total ? Math.round((feitos / total) * 100) : 0));
  barra.firstChild.style.width = (total ? Math.round((feitos / total) * 100) : 0) + '%';
  return true;
}
function relatorioTeste(k) {
  const rel = (prefs.testeTodos || {})[k];
  if (!rel) return toast('Ainda não houve um “Testar todos” neste provedor.');
  const grupo = (titulo, lista) =>
    lista.length ? [{ grupo: titulo + ' (' + lista.length + ')' }, ...lista] : [];
  const items = [
    {
      t: resumoTeste(rel),
      s:
        'teste de ' +
        new Date(rel.quando).toLocaleString('pt-BR') +
        ' · os que responderam aparecem primeiro na lista, do mais rápido ao mais lento',
      nop: 1
    },
    ...grupo('✅ Responderam', rel.ok.map(m => ({ t: m, nop: 1 }))),
    ...grupo(
      '⚠️ Sem cota agora',
      (rel.cota || []).map(m => ({ t: m, s: 'a cota grátis acabou por enquanto', nop: 1 }))
    ),
    ...grupo(
      '🚫 Sem plano grátis',
      (rel.semGratis || []).map(m => ({ t: m, s: 'escondido da lista', nop: 1 }))
    ),
    ...grupo(
      '✕ Falharam',
      Object.entries(rel.falha || {}).map(([m, f]) => ({
        t: m,
        s: (TELERR[f.tipo] || f.tipo) + (f.msg ? ' — ' + f.msg : ''),
        nop: 1
      }))
    )
  ];
  sheet('Último teste · ' + PROV[k].n, items, () => {});
}
async function testAll() {
  if (testandoTodos) return toast('O teste já está rodando; o resultado fica em “Último teste”.');
  const k = prefs.prov;
  let list, inf;
  try {
    ({ list, inf } = await listaModelos(k));
  } catch (e) {
    return toast(e.message);
  }
  list = paraTestar(k, list, inf);
  testandoTodos = true;
  sheet(
    'Testando modelos de ' + PROV[k].n,
    [
      { t: '0 de ' + list.length + ' testados', s: 'começando…', nop: 1 },
      {
        t: 'Pode fechar esta folha',
        s: 'o teste continua, avisa no fim e o resultado fica guardado em “Último teste” na lista de modelos',
        nop: 1
      }
    ],
    () => {}
  );
  const good = [],
    cota = [],
    semGratis = [],
    /** @type {Record<string, string>} */
    falha = {},
    /** @type {Record<string, {tipo: string, msg: string}>} */
    falhaDetalhe = {};
  for (let i = 0; i < list.length; i++) {
    folhaProgressoTeste(i, list.length, list[i], good.length, i - good.length);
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
      else if (t !== 'parado') {
        falha[list[i]] = t;
        falhaDetalhe[list[i]] = { tipo: t, msg: String((e && e.message) || e).slice(0, 160) };
      }
    }
    folhaProgressoTeste(i + 1, list.length, '', good.length, i + 1 - good.length);
    await new Promise(r => setTimeout(r, 800));
  }
  testandoTodos = false;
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
  prefs.testeTodos = prefs.testeTodos || {};
  prefs.testeTodos[k] = {
    quando: Date.now(),
    total: list.length,
    ok: good,
    cota,
    semGratis,
    falha: falhaDetalhe
  };
  salvar('pf', prefs);
  desenhaCabecalho();
  desenhaAjustes();
  const folhaAberta =
    $('#sh').classList.contains('on') && $('#sh-t').textContent.startsWith('Testando modelos');
  if (folhaAberta) relatorioTeste(k);
  else
    toast(
      '✅ Teste pronto: ' +
        resumoTeste(prefs.testeTodos[k]) +
        '. O detalhe fica em “Último teste” na lista de modelos.',
      8000
    );
}
async function pickModel(todos, expandido) {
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
      t: 'Como ler os nomes',
      s: 'a cota é uma estimativa pelo nome/tamanho · flash, mini, lite, nano, small, instant = rápido e leve · pro, large, max, opus = mais inteligente e mais lento · número maior = mais novo · ✅ = respondeu no seu teste · ⭐ = favorito, fixo no topo',
      nop: 1
    },
    {
      t: (ehFavorito(k, atual) ? '⭐ Desfavoritar ' : '☆ Favoritar ') + atual,
      s: 'fica fixo no topo da lista, mesmo sem vir na lista do provedor',
      k: '_fav'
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
    ...((prefs.testeTodos || {})[k]
      ? [
          {
            t: '🧾 Último teste: ' + resumoTeste(prefs.testeTodos[k]),
            s:
              new Date(prefs.testeTodos[k].quando).toLocaleString('pt-BR') +
              ' · toque para ver quem respondeu e o erro de quem falhou',
            k: '_relatorio'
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
    ...(usar.length > POUCOS
      ? [{ t: ORDENS[ordemAtual()][0], s: ORDENS[ordemAtual()][1], k: '_ord' }]
      : []),
    /* mostra o modelo em uso + os 3 melhores da ordem; o resto aparece em "Ver mais" (ou ao digitar no filtro) */
    ...usar.flatMap((m, i) => {
      const tg = etiquetas(k, m, inf, atual),
        mo = motivoEscondido(k, m, inf, list);
      if (todos && (mo === 'antigo' || mo === 'versão com data')) tg.push([mo, '']);
      const pos = i - (usar[0] === atual ? 1 : 0),
        mais = !expandido && m !== atual && pos >= POUCOS;
      const it = { t: m, tg, nop: naoConversa(m, inf), mais };
      return !expandido && pos === POUCOS - 1 && usar.length - i - 1 > 0
        ? [it, { t: 'Ver mais (+' + (usar.length - i - 1) + ')', s: 'o resto da lista, na mesma ordem', k: '_mais' }]
        : [it];
    }),
    ...(!todos && esc.length
      ? [
          {
            t: 'Mostrar todos (+' + esc.length + ')',
            s: 'antigos, versões com data, sem plano grátis e os que não servem para o chat (voz, imagem, embeddings…)',
            k: '_todos',
            mais: !expandido && usar.length > POUCOS
          }
        ]
      : [])
  ];
  sheet(
    'Modelos de ' + PROV[k].n + ' · ou digite o nome e Enter',
    items,
    m => {
      if (m.k === '_all') return testAll();
      if (m.k === '_relatorio') return relatorioTeste(k);
      if (m.k === '_fav') {
        alternaFav(k, atual);
        return pickModel(todos, expandido);
      }
      if (m.k === '_ord') {
        prefs.ordemModelos = proximaOrdem();
        salvar('pf', prefs);
        return pickModel(todos, expandido);
      }
      if (m.k === '_mais') return pickModel(todos, true);
      if (m.k === '_todos') return pickModel(true, true);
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
  ehFavorito,
  alternaFav,
  comFavoritos,
  pesoCota,
  proximaOrdem,
  ordemAtual,
  classeCota,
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
