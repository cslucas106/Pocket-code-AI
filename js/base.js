/* Base do app (MÓDULO): utilidades ($, carregar, salvar, esc, toast, logErr), provedores de IA, chaves dos chats, painel de teste das IAs,
   chamadas ao GitHub pelo proxy (gh, readFile...) e o ESTADO compartilhado do app (repo, branch, chat, busy...). */
/* ESTADO compartilhado do app: o que vários arquivos leem E trocam. Ler e trocar sempre por aqui (estado.repo, estado.chat=[]...).
   repo/branch: repositório e branch ativos | free: Chat livre | listaChats: lista de chats do repositório | chatKey/chat: chat aberto e suas mensagens
   ctx: arquivos marcados no contexto | tree: arquivos da branch | cards/blocosCodigo/statusCards: cards, blocos de código e status dos cards desenhados
   busy: a IA (ou o app) está trabalhando | stopReq: o usuário tocou em ⏹ | live: texto da resposta chegando | telemetria: painel de teste das IAs
   askedPw: já pediu a senha | imgs: imagens anexadas à próxima mensagem
   pvErrs/pvLog/pvFiles/pvPR: erros, console, arquivos e PR da prévia aberta. Os valores iniciais são postos no arquivo de cada assunto, ao carregar. */
/* Versão do app (mostrada em Ajustes; o que mudou em cada uma está no CHANGELOG.md). Ao publicar uma mudança que a pessoa vá notar,
   suba a versão e escreva no CHANGELOG. COMMIT é trocado pelo GitHub Actions no deploy (os 7 primeiros caracteres do commit). */
const VERSAO = '1.41.3',
  COMMIT = '__COMMIT__';
/** "v1.0.0 · a1b2c3d" (sem o commit quando o app não veio do deploy) */
const versaoTxt = () => 'v' + VERSAO + (/^[0-9a-f]{7}$/.test(COMMIT) ? ' · ' + COMMIT : '');
/** @type {Estado} (a forma completa está em tipos/app.d.ts) */
const estado = /** @type {Estado} */ ({});
/* GANCHOS: funções da tela que a base precisa chamar. A base não pode importar da tela (a tela usa a base ao carregar: seria um ciclo),
   então cada tela se pendura aqui ao carregar (ganchos.desenhaAjustes no painel-apis.js etc.). Antes disso, não fazem nada. */
const ganchos = {
  desenhaCabecalho() {},
  desenhaArquivos() {},
  desenhaListaChats() {},
  desenhaAjustes() {},
  async loginFlow() {
    return false;
  },
  ctxSync() {},
  /** modos.js: o cabeçalho no Vídeo e na Mídia */
  cabecalhoModo() {},
  /** modos.js: desenha as abas do Vídeo e da Mídia quando abrem */
  abaAberta(/** @type {string} */ n) {},
  /** modos.js: troca o modo (ex.: escolher um repositório estando no Chat livre volta ao modo Código) */
  trocaModo(/** @type {string} */ n) {}
};
/** primeiro elemento da página que bate com o seletor CSS (sem achar: null) */
const $ = (/** @type {string} */ s) => /** @type {any} */ (document.querySelector(s));
/**
 * lê do localStorage (JSON); se não existe ou não dá para ler, devolve o padrão d
 * @template T
 * @param {string} k chave
 * @param {T} [d] padrão
 * @returns {any} o valor guardado (de qualquer forma) ou d
 */
const carregar = (k, d) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null');
    return v ?? d;
  } catch {
    return d;
  }
};
let svWarn = 0;
/* grava no navegador; devolve false se não coube (armazenamento cheio). q=1 não avisa na tela */
/** @param {string} k chave @param {any} v valor (vira JSON) @param {number|boolean} [q] 1 = não avisa na tela @returns {boolean} */
const salvar = (k, v, q) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    if (!q && Date.now() - svWarn > 20000) {
      svWarn = Date.now();
      try {
        toast(
          'Não consegui salvar no navegador (armazenamento cheio). Apague chats antigos.',
          8000
        );
      } catch {}
    }
    return false;
  }
};
/* Erros que não aparecem na tela: guarda os últimos ERRMAX (aba Ajustes → Últimos erros). onde = texto curto; aviso = texto de toast (opcional) */
const ERRMAX = 20;
let ERRS = carregar('errs', []);
/* entrada torta de versão antiga (ex.: null na lista) quebrava o desenho dos Ajustes inteiros */
ERRS = (Array.isArray(ERRS) ? ERRS : []).filter(e => e && typeof e === 'object');
/** @param {string} onde @param {any} e erro ou texto @param {string} [aviso] texto de toast */
function logErr(onde, e, aviso) {
  try {
    ERRS.push({
      t: Date.now(),
      w: String(onde).slice(0, 60),
      m: String((e && e.message) || e || 'erro').slice(0, 200)
    });
    if (ERRS.length > ERRMAX) ERRS.splice(0, ERRS.length - ERRMAX);
    salvar('errs', ERRS, 1);
    if (aviso) toast(aviso, 6000);
  } catch {}
}
/** escapa texto para entrar no HTML (& < > " ') @param {any} s @returns {string} */
const esc = s =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
/* ---------- HTML seguro: html`...` e bruto() ----------
   Todo HTML do app é montado com a tag html`...`. Cada ${valor} entra ESCAPADO (texto puro), então texto da IA, do GitHub ou de um
   erro nunca vira HTML, mesmo que alguém esqueça de tratar. Entram sem escapar só:
   - o resultado de outro html`...` (dá para aninhar: html`<div>${cond ? html`<b>x</b>` : ''}</div>`);
   - listas: ${itens.map(i => html`<li>${i}</li>`)} (cada item segue as mesmas regras; não use .join(''));
   - juntaHtml(a, b, c): junta pedaços (no lugar de a + b + c, que viraria texto comum);
   - bruto(texto): HTML que o próprio app montou por outro caminho e já é seguro (ex.: Markdown já escapado). Use pouco e comente o porquê.
   null e undefined viram nada (true/false viram o texto, como num template comum: bom para aria-checked="${on}"). O resultado é um objeto HtmlSeguro, que funciona como texto (innerHTML, +, .includes...).
   Atenção: somar com + ou usar .join('') devolve texto comum, que outro html`...` escaparia de novo (aparece o código na tela):
   use juntaHtml(...) ou a lista direto. Só o innerHTML final pode receber texto somado.
   Para o TypeScript, html e bruto devolvem string (o objeto se comporta como uma). */
class HtmlSeguro extends String {}
/** @param {any} v @returns {string} */
const parteHtml = v =>
  v == null
    ? ''
    : v instanceof HtmlSeguro
      ? String(v)
      : Array.isArray(v)
        ? v.map(parteHtml).join('')
        : esc(v);
/** monta HTML escapando cada ${valor} (veja acima) @type {(partes: TemplateStringsArray, ...valores: any[]) => string} */
const html = (partes, ...valores) => {
  let s = partes[0];
  for (let i = 0; i < valores.length; i++) s += parteHtml(valores[i]) + partes[i + 1];
  return /** @type {any} */ (new HtmlSeguro(s));
};
/** junta pedaços de HTML (cada um segue as regras do html`...`), no lugar de somar com + @type {(...partes: any[]) => string} */
const juntaHtml = (...partes) =>
  /** @type {any} */ (new HtmlSeguro(partes.map(parteHtml).join('')));
/** marca como HTML já seguro (sem escapar) um texto que o app montou; use pouco @type {(s: any) => string} */
const bruto = s => /** @type {any} */ (new HtmlSeguro(s == null ? '' : String(s)));
/** provedores de IA do menu: os embutidos e, com c:1, os personalizados (mergeCustom) @type {Record<string, Provedor>} */
const PROV = {
  gemini: {
    n: 'Gemini',
    m: 'gemini-2.5-flash',
    u: 'https://aistudio.google.com/apikey',
    e: 'GEMINI_API_KEY'
  },
  groq: {
    n: 'Groq',
    m: 'llama-3.3-70b-versatile',
    u: 'https://console.groq.com/keys',
    e: 'GROQ_API_KEY'
  },
  openrouter: {
    n: 'OpenRouter',
    m: 'meta-llama/llama-3.3-70b-instruct:free',
    u: 'https://openrouter.ai/keys',
    e: 'OPENROUTER_API_KEY'
  }
};
const CHIPS = [
  '🐛 Revisar bugs|Revise os arquivos em contexto e liste bugs e riscos, com correções.',
  '🧹 Organizar o código|Organize o código do arquivo em contexto (nomes mais claros, partes repetidas juntas, funções menores) sem mudar o que ele faz, e explique as mudanças de forma simples.',
  '🚀 Adicionar uma função|Adicione esta nova função ao app: ',
  '📖 Explicar código|Explique como o código em contexto funciona, de forma resumida.'
];
/** preferências do aparelho (localStorage 'pf') */
let prefs = /** @type {Prefs} */ (carregar('pf', { prov: '', models: {} })),
  /** o que o servidor tem configurado (/api/config) */
  servidor = /** @type {Servidor} */ ({ github: false, protected: false, ai: {}, ok: null });
/* Estado salvo de versão antiga (ou backup importado) pode vir com campo faltando ou de outro
   tipo; sem arrumar aqui, um campo torto quebrava telas inteiras (Ajustes em branco/recuperação).
   Normaliza uma vez ao abrir: o resto do app pode confiar nos tipos. */
const ehObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
if (!ehObj(prefs)) prefs = /** @type {Prefs} */ ({ prov: '', models: {} });
if (typeof prefs.prov !== 'string') prefs.prov = '';
if (!ehObj(prefs.models)) prefs.models = {};
for (const k of Object.keys(prefs.models))
  if (typeof prefs.models[k] !== 'string') delete prefs.models[k];
prefs.custom = (Array.isArray(prefs.custom) ? prefs.custom : []).filter(
  c => ehObj(c) && typeof c.id === 'string' && c.id
);
for (const campo of ['ok', 'cota', 'zero']) {
  if (!ehObj(prefs[campo])) prefs[campo] = {};
  for (const k of Object.keys(prefs[campo]))
    prefs[campo][k] = (Array.isArray(prefs[campo][k]) ? prefs[campo][k] : []).filter(
      m => typeof m === 'string'
    );
}
for (const campo of ['falha', 'ctx', 'ctxT']) if (!ehObj(prefs[campo])) prefs[campo] = {};
if (!Array.isArray(prefs.cmds)) prefs.cmds = [];
/* IAs personalizadas: o app guarda nome, endereço, modelo, formato (f) e autenticação (a) em prefs.custom; a chave fica no Cloudflare como segredo CUSTOM_..._KEY.
   Cada uma entra em PROV com a chave 'c_<id>' e c:1, então o resto do app trata como qualquer provedor. */
function mergeCustom() {
  for (const k of Object.keys(PROV)) if (PROV[k].c) delete PROV[k];
  for (const c of prefs.custom || [])
    PROV['c_' + c.id] = {
      n: c.n,
      m: c.m,
      u: '',
      e: c.e,
      c: 1,
      url: c.u,
      f: c.f || 'openai',
      a: c.a || ''
    };
  if (prefs.prov && !PROV[prefs.prov]) {
    prefs.prov = 'gemini';
    salvar('pf', prefs);
  }
}
const syncCustom = () => {
  mergeCustom();
  for (const k in PROV)
    if (PROV[k].c)
      // Sem autenticação: configurada sem segredo (o /api/config só lista CUSTOM_*_KEY).
      servidor.ai[k] = PROV[k].a === 'none' || (servidor.custom || []).includes(PROV[k].e);
};
/* o que o proxy precisa saber sobre o provedor (corpo do /api/chat e consulta do /api/models) */
/** @param {string} k provedor @returns {object} o que o /api/chat precisa saber do provedor */
const corpoProvedor = k => {
  const p = PROV[k];
  return p && p.c
    ? { provider: 'custom', custom: { u: p.url, k: p.e, f: p.f || 'openai', a: p.a || '' } }
    : { provider: k };
};
/** @param {string} k provedor @returns {string} consulta (query string) do /api/models */
const consultaProvedor = k => {
  const p = PROV[k];
  return p && p.c
    ? 'provider=custom&u=' +
        encodeURIComponent(p.url || '') +
        '&k=' +
        encodeURIComponent(p.e) +
        '&f=' +
        encodeURIComponent(p.f || 'openai') +
        '&a=' +
        encodeURIComponent(p.a || '')
    : 'provider=' + encodeURIComponent(k);
};
mergeCustom();
/* preferências de funções que saíram do app (planejar, plano em tarefas, fila de modelos, teste junto, oferta de resumo): apaga do aparelho */
if (['plan', 'task', 'fila', 'perfis', 'teste', 'resumo'].some(k => k in prefs)) {
  for (const k of ['plan', 'task', 'fila', 'perfis', 'teste', 'resumo']) delete prefs[k];
  salvar('pf', prefs);
}
/** chave do chat no armazenamento @param {string} r dono (repositório ou '_livre') @param {string} [id] @returns {string} */
const chaveChat = (r, id) => 'chat:' + (r || '') + (id && id !== 'c1' ? '#' + id : '');
/** @param {string} r dono @returns {string} */
const chaveIndiceChats = r => 'chats:' + (r || '');
/** lista de chats do dono (cria a padrão se não existe) @param {string} r @returns {ListaChats} */
const indiceChats = r => {
  let x = carregar(chaveIndiceChats(r), null);
  if (!x || !Array.isArray(x.list) || !x.list.length) {
    x = { list: [{ id: 'c1', name: 'Chat 1' }], cur: 'c1' };
    salvar(chaveIndiceChats(r), x);
  }
  if (!x.list.some(c => c.id === x.cur)) {
    x.cur = x.list[0].id;
    salvar(chaveIndiceChats(r), x);
  }
  return x;
};
/* Chat livre: conversa com a IA sem repositório. Usa o espaço de chats '_livre' (chat:_livre, chats:_livre) em vez do repositório. */
const FREE = '_livre';
estado.free = carregar('free', false) === true;
const exitFree = () => {
  if (estado.free) {
    estado.free = false;
    salvar('free', false);
  }
};
estado.listaChats = indiceChats(estado.free ? FREE : carregar('repo', ''));
/* chat começa vazio: as mensagens são carregadas do IndexedDB (armazem-chats.js) e postas aqui por chatInicial(), chamado pelo iniciar.js */
estado.repo = carregar('repo', '');
if (typeof estado.repo !== 'string') estado.repo = '';
estado.branch = carregar('branch', '');
if (typeof estado.branch !== 'string') estado.branch = '';
estado.ctx = carregar('ctx', []);
if (!Array.isArray(estado.ctx)) estado.ctx = [];
estado.ctx = estado.ctx.filter(p => typeof p === 'string');
estado.chat = [];
/** @returns {string} '_livre' (Chat livre) ou o repositório */
const donoDosChats = () =>
  estado.free ? FREE : estado.repo; /* dono dos chats: '_livre' ou o repositório */
estado.chatKey = chaveChat(donoDosChats(), estado.listaChats.cur);
const chatName = () =>
  (estado.listaChats.list.find(c => c.id === estado.listaChats.cur) || {}).name || '';
estado.tree = [];
estado.treeCut = false;
estado.cards = {};
estado.blocosCodigo = [];
estado.statusCards = {};
estado.busy = false;
/* Blocos de código cercados (```) de uma resposta, lidos linha a linha (mais tolerante que um regex com os erros das IAs).
   Abre numa linha que começa com ```. Fecha numa linha que é só ```. Dentro de um bloco:
   - uma linha ```file:…/```patch:…/```ler… (abertura de entrega) fecha o bloco anterior que a IA esqueceu de fechar e abre o novo;
   - num arquivo .md, uma linha ```bash (palavra) abre um bloco INTERNO (exemplo de código do README), fechado por uma linha ```;
   - fora disso, ``` seguido de texto na mesma linha fecha o bloco (o resto da linha volta a ser texto).
   Devolve [{info, code, a, b, ok}]: a = início da linha de abertura, b = fim do bloco no texto, ok = fechado (false = a resposta acabou dentro dele). */
const ENTREGA = /^(file|patch|repo|skill-nova):|^(ler|buscar|projeto|tarefas|missao|skill)\s*$/i;
/** blocos de código cercados (```) de um texto @param {string} t */
function blocos(t) {
  t = String(t || '');
  const out = [];
  let pos = 0,
    /** @type {any} bloco aberto: {info, a, ls} (ao fechar ganha b, ok e code) */
    cur = null,
    prof = 0;
  const fim = (b, ok) => {
    cur.b = b;
    cur.ok = ok;
    cur.code = cur.ls.join('\n');
    delete cur.ls;
    out.push(cur);
    cur = null;
  };
  for (const l of t.split('\n')) {
    const ini = pos,
      nl = pos + l.length;
    pos = nl + 1;
    const f = /^([ \t]{0,3})```(.*)$/.exec(l);
    if (!cur) {
      if (f) {
        cur = { info: f[2].trim(), a: ini, ls: [] };
        prof = 0;
      }
      continue;
    }
    if (!f) {
      cur.ls.push(l);
      continue;
    }
    const inf = f[2].trim();
    if (!inf) {
      if (prof) {
        prof--;
        cur.ls.push(l);
      } else fim(Math.min(nl + 1, t.length), true);
      continue;
    }
    if (!prof && ENTREGA.test(inf)) {
      fim(ini, true);
      cur = { info: inf, a: ini, ls: [] };
      continue;
    }
    if (/\.(md|markdown)$|^(md|markdown)$/i.test(cur.info) && /^[\w+#.-]+$/.test(inf)) {
      prof++;
      cur.ls.push(l);
      continue;
    }
    if (prof) {
      cur.ls.push(l);
      continue;
    }
    const c = ini + f[1].length + 3;
    fim(c, true);
    if (inf.startsWith('```')) {
      cur = { info: inf.slice(3).trim(), a: c, ls: [] };
      prof = 0;
    } /* ``````file:x: fechou e já abriu outro na mesma linha */
  }
  if (cur) fim(t.length, false);
  return out;
}
/* versão curta de uma resposta antiga: blocos de código com mais de 8 linhas viram uma linha de aviso (economiza limite da IA e espaço salvo) */
/** @param {string} t @returns {string} */
const versaoCurta = t => {
  t = String(t);
  let o = '',
    p = 0;
  for (const k of blocos(t)) {
    const n = k.code.split('\n').length;
    if (n <= 8) continue;
    const f = k.info.match(/^(file|patch|repo):\s*(.+)$/i);
    o +=
      t.slice(p, k.a) +
      '[trecho de código antigo omitido pelo app: ' +
      (f ? f[1].toLowerCase() + ' ' + f[2].trim() + ', ' : '') +
      n +
      ' linhas]' +
      (t[k.b - 1] === '\n' ? '\n' : '');
    p = k.b;
  }
  return o + t.slice(p);
};
/* histórico enviado à IA: últimas 20 mensagens; só a última resposta da IA vai inteira (as antigas ficam resumidas) */
/** histórico que vai para a IA: as últimas mensagens, sem avisos do app @returns {Mensagem[]} */
const historicoParaIa = () => {
  const a = estado.chat.filter(m => m.role !== 'err' && m.role !== 'info').slice(-20),
    li = a.map(m => m.role).lastIndexOf('assistant');
  return a.map((m, i) => ({
    role: m.role,
    content: m.role === 'assistant' && i !== li ? versaoCurta(m.content) : m.content
  }));
};
/* Etapa 1: painel de teste das IAs (telemetria local). Guarda no aparelho (chave 'tel', fora do backup) os últimos TELMAX registros de resposta:
   k=tipo (chat, ler, corr, cont, teste), p=provedor, m=modelo, t1=ms até o 1º texto (só streaming), tt=ms total, e=tipo do erro, c=1 se cortada,
   pa=patch ('ok'|'falhou'), ver=autoverificação ('ok'|'erro'|'nao'), cor=correções feitas, pn=nível de pensamento da tentativa,
   mt=teto final de tokens do proxy, pc=caracteres de raciocínio, fr=motivo do fim, pi=1 se o provedor ignorou o parâmetro de pensamento.
   Nunca guarda texto do chat, código nem chaves. */
const TELMAX = 300;
estado.telemetria = carregar('tel', []);
if (!Array.isArray(estado.telemetria)) estado.telemetria = [];
estado.telemetria = estado.telemetria
  .filter(x => x && typeof x === 'object' && typeof x.id === 'string')
  .slice(-TELMAX);
function telSave() {
  try {
    localStorage.setItem('tel', JSON.stringify(estado.telemetria));
  } catch {
    try {
      estado.telemetria.splice(0, Math.ceil(estado.telemetria.length / 2));
      localStorage.setItem('tel', JSON.stringify(estado.telemetria));
    } catch {}
  } /* cheio: descarta a metade mais antiga; nunca atrapalha o chat */
}
function telAdd(r) {
  r.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  r.ts = Date.now();
  estado.telemetria.push(r);
  while (estado.telemetria.length > TELMAX) {
    const i = estado.telemetria.findIndex(x => x.k === 'teste');
    estado.telemetria.splice(i < 0 ? 0 : i, 1);
  } /* sobrando, sai primeiro o registro de teste mais antigo */
  telSave();
  return r.id;
}
function telMark(id, o) {
  const r = id && estado.telemetria.find(x => x.id === id);
  if (!r) return;
  Object.assign(r, o);
  telSave();
}
/** tipo do erro para o painel de teste: cota, servidor, tempo, vazia, chave, pedido, parado, outro @param {any} e @returns {string} */
function telErr(e) {
  if (e && e.stopped) return 'parado';
  if (e && e.vazia) return 'vazia';
  const m = String((e && e.message) || ''),
    s = e && e.status;
  if (/demorou|parou de chegar/i.test(m)) return 'tempo';
  if (/terminou sem escrever/i.test(m)) return 'vazia';
  if (s === 429 || /quota|rate.?limit|exhaust/i.test(m)) return 'cota';
  if (s === 401 || s === 403) return 'chave';
  if (s >= 500) return 'servidor';
  if (s >= 400) return 'pedido';
  return 'outro';
}
const telMed = a => {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y),
    n = b.length;
  return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2;
};
/* resumo por provedor+modelo. Registros de teste e respostas paradas por você ficam fora das contas. */
function telSum(list) {
  const g = {};
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || typeof r !== 'object' || r.k === 'teste' || r.e === 'parado') continue;
    const key = r.p + '\n' + r.m,
      x =
        g[key] ||
        (g[key] = {
          p: r.p,
          m: r.m,
          n: 0,
          ok: 0,
          err: {},
          cut: 0,
          t1: [],
          tt: [],
          paOk: 0,
          paN: 0,
          pi: 0,
          vOk: 0,
          vN: 0,
          cor: 0
        });
    x.n++;
    if (r.pi) x.pi++;
    /* o contador de erros é do grupo (x.err); o registro (r) só tem o tipo em r.e */
    if (r.e) x.err[r.e] = (x.err[r.e] || 0) + 1;
    else {
      if (r.c) x.cut++;
      else x.ok++;
      if (typeof r.t1 === 'number') x.t1.push(r.t1);
      if (typeof r.tt === 'number') x.tt.push(r.tt);
    }
    if (r.pa) {
      x.paN++;
      if (r.pa === 'ok') x.paOk++;
    }
    if (r.ver === 'ok' || r.ver === 'erro') {
      x.vN++;
      if (r.ver === 'ok') x.vOk++;
      x.cor += +r.cor || 0;
    }
  }
  return Object.values(g)
    .map(x => ({
      ...x,
      rate: x.n ? Math.round((100 * x.ok) / x.n) : 0,
      m1: telMed(x.t1),
      mt: telMed(x.tt)
    }))
    .sort((a, b) => b.n - a.n);
}
/** modelo em uso no provedor atual @returns {string} */
const model = () => {
  const m = (prefs.models || {})[prefs.prov] || (PROV[prefs.prov] || {}).m || '';
  return typeof m === 'string' ? m : '';
};
/* Limite de contexto por modelo. prefs.ctx[provedor][modelo] = janela do modelo em tokens, como o provedor informa no /api/models
   (Gemini inputTokenLimit, OpenRouter context_length, Groq context_window...; guardada por listaModelos em modelos-ia.js).
   ctxLim() = caracteres por arquivo enviados à IA: ~35% da janela, a ~3,5 caracteres por token (sobra espaço para o histórico,
   o prompt e a resposta), entre CTXMIN e CTXMAX. Sem a janela conhecida: 120.000 no Gemini embutido e 40.000 nos demais.
   Groq embutido: no máximo 40.000, porque a conta grátis limita os tokens por minuto e recusa um pedido maior que isso. */
const CTXMIN = 12000,
  CTXMAX = 240000,
  CTXPAD = 40000;
const ctxTok = (k = prefs.prov, m = model()) => +((prefs.ctx || {})[k] || {})[m] || 0;
/** @returns {number} caracteres por arquivo enviados à IA */
function ctxLim() {
  const t = ctxTok();
  let c = t ? Math.round(t * 3.5 * 0.35) : prefs.prov === 'gemini' ? 120000 : CTXPAD;
  c = Math.max(CTXMIN, Math.min(CTXMAX, c));
  return prefs.prov === 'groq' ? Math.min(c, CTXPAD) : c;
}
/* limites derivados: lista de caminhos da leitura automática e resultado do bloco buscar (mesmos valores de antes com 40.000 e 120.000) */
/** @returns {number} */
const ctxLista = () => {
  const c = ctxLim();
  return Math.round(c >= 120000 ? c / 6 : c / 10);
};
/** @returns {number} */
const ctxBusca = () => {
  const c = ctxLim();
  return Math.round(c >= 120000 ? c / 2 : c * 0.375);
};
/* "1,2 mil", "1 milhão" etc., para os avisos */
/** @param {number} n @returns {string} */
const milTxt = n =>
  n >= 1e6
    ? (Math.round(n / 1e5) / 10).toLocaleString('pt-BR') + (n < 2e6 ? ' milhão' : ' milhões')
    : n >= 1000
      ? (Math.round(n / 100) / 10).toLocaleString('pt-BR') + ' mil'
      : String(n);
/* aviso rápido no topo (#toast): some sozinho depois de ms, ou no ✕ (#toast-x) */
/** aviso rápido no topo, abaixo do cabeçalho @param {string} m @param {number} [ms] @param {string} [tipo] 'ok' | 'erro' | 'aviso' @param {{rotulo:string,fn:()=>void}|null} [acao] ação opcional (Desfazer) */
function toast(m, ms = 3200, tipo = '', acao = null) {
  const t = $('#toast');
  $('#toast-t').textContent = m;
  /* AV-034: ação opcional no aviso (ex.: Desfazer ao limpar a conversa) */
  const ba = $('#toast-acao');
  if (ba) {
    ba.hidden = !acao;
    ba.textContent = acao ? acao.rotulo : '';
    ba.onclick = acao
      ? () => {
          clearTimeout(toast.t);
          t.style.display = 'none';
          acao.fn();
        }
      : null;
  }
  t.className = tipo === 'ok' ? 'ok' : tipo === 'erro' ? 'erro' : tipo === 'aviso' ? 'aviso' : '';
  /* AV-005: embaixo, acima do menu inferior — nunca sobre o título nem sobre o campo
     com erro. A altura do menu vem dele mesmo (safe-area incluída). */
  const nav = document.querySelector('nav');
  t.style.top = '';
  t.style.bottom =
    (nav && nav.getBoundingClientRect ? Math.round(nav.getBoundingClientRect().height) + 12 : 76) +
    'px';
  if (t.dataset) t.dataset.longo = ms >= 15000 ? '1' : '';
  t.style.display = 'block';
  /* AV-030: entrada deslizando de baixo; reinicia a animação a cada aviso novo */
  if (t.classList) {
    t.classList.remove('mostra');
    void t.offsetWidth;
    t.classList.add('mostra');
  }
  toast.mostradoEm = Date.now();
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.style.display = 'none'), ms);
}
/** timer do aviso (some sozinho) */
toast.t = /** @type {any} */ (0);
toast.mostradoEm = 0;
document.addEventListener('click', e => {
  const t = /** @type {HTMLElement} */ (e.target);
  const toastEl = $('#toast');
  if (!toastEl || toastEl.style.display === 'none') return;
  /* AV-005: tocar em qualquer lugar fecha o aviso curto; aviso longo é progresso
     (enviando/lendo/apagando) e só fecha no ✕, para não sumir o indicador. */
  if (t && t.closest && t.closest('#toast-acao')) return; /* o botão de ação cuida de si */
  const noX = t && t.closest && t.closest('#toast-x');
  /* o clique que disparou o aviso não pode fechá-lo no mesmo toque */
  if (!noX && Date.now() - (toast.mostradoEm || 0) < 350) return;
  if (noX || !(toastEl.dataset && toastEl.dataset.longo)) {
    clearTimeout(toast.t);
    toastEl.style.display = 'none';
  }
});

/* PWA: manifest.webmanifest, ícones PNG e sw.js são arquivos reais na raiz (index.html liga o manifesto) */
if ('serviceWorker' in navigator)
  addEventListener('load', () =>
    navigator.serviceWorker.register('sw.js').catch(e => logErr('service worker', e))
  );

/* A senha do app não fica mais no aparelho: o login (senha.js) cria um cookie protegido no servidor. X-Requested-With prova ao proxy que o pedido veio do app. */
estado.askedPw = 0;
const cabecalhosApp = () => ({ 'X-Requested-With': 'PocketCode' });
let tokenExpiraEm = carregar('texp', '');
function tokTime() {
  const m = String(tokenExpiraEm).match(
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ?(UTC|[+-]\d{4})?/
  );
  if (!m) return NaN;
  const z = m[3];
  return Date.parse(
    m[1] + 'T' + m[2] + (!z || z === 'UTC' ? 'Z' : z.slice(0, 3) + ':' + z.slice(3))
  );
}
function tokExp() {
  if (!tokenExpiraEm) return '';
  const t = tokTime();
  if (isNaN(t)) return html`<div class="hint">Validade do token: ${tokenExpiraEm}</div>`;
  const d = Math.ceil((t - Date.now()) / 864e5),
    c = d <= 14 ? 'var(--danger)' : d <= 30 ? 'var(--warning)' : 'var(--brand)';
  return html`<div class="hint" style="color:${c}">Token expira em ${new Date(t).toLocaleDateString('pt-BR')}${d >= 0 ? ' (' + d + ' dia' + (d === 1 ? '' : 's') + ')' : ' (já expirou)'}</div>`;
}
/* Proxy (as chaves ficam no Cloudflare) */
/**
 * chama a API do GitHub pelo proxy (/api/github + path). Erro HTTP vira exceção com st = código.
 * @param {string} path ex.: /repos/dono/nome/branches
 * @param {RequestInit} [o]
 * @returns {Promise<Response>}
 */
async function gh(path, o = {}) {
  if (servidor.ok === false || servidor.locked) throw Error(offMsg());
  if (!servidor.github) throw Error('Configure GITHUB_TOKEN no Cloudflare (aba Ajustes).');
  const r = await fetch('/api/github' + path, {
    ...o,
    headers: {
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      ...cabecalhosApp(),
      ...(o.headers || {})
    }
  });
  const ex = r.headers.get('X-Token-Expiry');
  if (ex) {
    if (ex !== tokenExpiraEm) {
      tokenExpiraEm = ex;
      salvar('texp', ex);
      ganchos.desenhaAjustes();
    }
    const t = tokTime();
    if (t && t - Date.now() < 14 * 864e5 && !gh.w) {
      gh.w = 1;
      toast('O token do GitHub expira em breve. Veja a aba Ajustes.', 8000);
    }
  }
  if (!r.ok) {
    let m = r.status;
    try {
      const j = await r.json();
      m = j.message || j.error || m;
    } catch {}
    const er = Error('GitHub: ' + m + dicaGitHub(r.status, String(m)));
    er.st = r.status;
    throw er;
  }
  return r;
}
/** Explica em português os erros do GitHub que mais aparecem (a mensagem dele vem em inglês). Vazio = sem dica. */
function dicaGitHub(/** @type {number} */ st, /** @type {string} */ m) {
  if (st === 401)
    return ' (o token do GitHub está errado, foi apagado ou venceu: gere outro e troque o segredo GITHUB_TOKEN no Cloudflare, depois faça Retry deployment)';
  if ((st === 403 || st === 429) && /rate limit/i.test(m))
    return ' (limite de pedidos do GitHub por hora: espere alguns minutos e tente de novo)';
  if (st === 403 && /not accessible|permission/i.test(m))
    return ' (o token não tem permissão para isso neste repositório: confira, no GitHub, se o token enxerga o repositório e tem as permissões do README)';
  return '';
}
/** 1 = já avisou que o token do GitHub vence logo (avisa uma vez por abertura) */
gh.w = 0;
/* sha do arquivo na branch (para atualizar em vez de criar). Arquivo novo (404) = undefined; qualquer outro erro é lançado, em vez de esconder */
/** @param {string} path @param {string} ref branch @returns {Promise<string|undefined>} */
async function ghSha(path, ref) {
  try {
    return (
      await (
        await gh(`/repos/${estado.repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`)
      ).json()
    ).sha;
  } catch (e) {
    if (e && e.st === 404) return undefined;
    throw e;
  }
}
const offMsg = () =>
  servidor.locked
    ? servidor.setup
      ? 'Defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy.'
      : 'App bloqueado: toque em Entrar (aba Ajustes, linha Conexão) e digite a senha do app.'
    : servidor.err == 429
      ? 'Muitas senhas erradas seguidas: este aparelho foi bloqueado por um tempo (15 minutos na 1ª vez, mais se continuar). Espere e tente de novo.'
      : 'Proxy /api não respondeu (código ' +
        (servidor.err || '?') +
        '). Confira a pasta functions/ e o deploy.';
async function buscaCfg() {
  try {
    const r = await fetch('/api/config', { headers: cabecalhosApp() });
    if (!r.ok) {
      servidor.err = r.status;
      throw 0;
    }
    servidor = { ai: {}, ...(await r.json()), ok: true };
    if (!ehObj(servidor.ai)) servidor.ai = {};
    servidor.custom = (Array.isArray(servidor.custom) ? servidor.custom : []).filter(
      k => typeof k === 'string'
    );
    servidor.hosts = (Array.isArray(servidor.hosts) ? servidor.hosts : []).filter(
      h => typeof h === 'string'
    );
  } catch {
    servidor.ok = false;
  }
  syncCustom();
}
async function loadCfg(depoisDoLogin) {
  await buscaCfg();
  if (servidor.locked && depoisDoLogin) {
    /* Senha aceita mas a configuração ainda veio bloqueada: a sessão recém-criada pode levar
       alguns segundos para valer em todo o Cloudflare (KV). Confere de novo por ~15 s antes de
       desistir — antes, o cartão fechava e nada mudava na tela, sem mensagem nenhuma. */
    for (let i = 0; i < 6 && servidor.locked; i++) {
      await new Promise(f => setTimeout(f, 2500));
      await buscaCfg();
    }
    if (servidor.locked) {
      estado.askedPw = 0;
      toast(
        'A senha foi aceita, mas a sessão ainda não valeu neste aparelho. Toque em Entrar de novo; se continuar, feche e reabra o app.',
        9000
      );
    }
  }
  if (servidor.locked && !servidor.setup && !estado.askedPw) {
    estado.askedPw = 1;
    if (await ganchos.loginFlow()) return loadCfg(true);
  }
  if (!servidor.ok || !prefs.prov || !servidor.ai[prefs.prov]) {
    const f = Object.keys(PROV).find(k => servidor.ai[k]);
    prefs.prov = f || prefs.prov || 'gemini';
    salvar('pf', prefs);
  }
  ganchos.desenhaCabecalho();
  ganchos.desenhaAjustes();
  if (servidor.ok && !servidor.locked && ganchos.guiaSePreciso) ganchos.guiaSePreciso();
  if (servidor.ok) ganchos.ctxSync();
  if (servidor.ok && servidor.github && estado.repo && !estado.free) loadTree();
}
async function loadTree() {
  estado.tree = [];
  estado.treeCut = false;
  ganchos.desenhaArquivos();
  if (!estado.repo || !estado.branch) return;
  /* repositório muito grande (mais de 100 mil itens ou 7 MB de lista): o GitHub devolve a lista incompleta (truncated). O app usa o que veio,
    avisa, e a leitura automática completa sob demanda (pasta pela API de conteúdo; arquivo fora da lista é lido direto) */
  try {
    const j = await (
      await gh(`/repos/${estado.repo}/git/trees/${encodeURI(estado.branch)}?recursive=1`)
    ).json();
    estado.tree = j.tree.filter(x => x.type === 'blob');
    estado.treeCut = !!j.truncated;
    if (estado.treeCut)
      toast(
        'Repositório muito grande: o GitHub mandou a lista de arquivos incompleta (' +
          estado.tree.length +
          ' arquivos). A IA ainda pode ler pastas e arquivos fora dela.',
        9000
      );
  } catch (e) {
    toast(e.message);
  }
  ganchos.desenhaArquivos();
}
/* Lista paginada do GitHub (repositórios, branches, PRs, arquivos de PR): pede página por página, 100 por vez, até vir uma página
   incompleta ou juntar max itens. O proxy não repassa o cabeçalho Link, então a última página é a que vem com menos de 100. */
const PAGMAX = 100;
/** @param {string} path @param {number} [max] @returns {Promise<any[]>} */
async function ghAll(path, max = 1000) {
  const sep = path.includes('?') ? '&' : '?',
    out = [];
  for (let pg = 1; out.length < max; pg++) {
    const a = await (await gh(path + sep + 'per_page=' + PAGMAX + '&page=' + pg)).json();
    if (!Array.isArray(a)) break;
    out.push(...a);
    if (a.length < PAGMAX) break;
  }
  return out.slice(0, max);
}
/** texto de um arquivo da branch ativa @param {string} p caminho @returns {Promise<string>} */
const readFile = async p =>
  (
    await gh(
      `/repos/${estado.repo}/contents/${encodeURI(p)}?ref=${encodeURIComponent(estado.branch)}`,
      { headers: { Accept: 'application/vnd.github.raw+json' } }
    )
  ).text();
const b64 = s => btoa(unescape(encodeURIComponent(s)));
/* Memória do projeto: PROJETO.md na raiz da branch ativa (opcional). Devolve o texto, ou null se não existir (o app segue normal). */
/** @returns {Promise<string|null>} conteúdo do PROJETO.md, ou null */
async function loadProjeto() {
  if (estado.free || !estado.repo || !estado.branch) return null;
  if (estado.tree.length && !estado.tree.some(f => f.path === 'PROJETO.md')) return null;
  try {
    const c = await readFile('PROJETO.md');
    return c.trim() ? c : null;
  } catch {
    return null;
  }
}

export {
  VERSAO,
  versaoTxt,
  dicaGitHub,
  ENTREGA,
  blocos,
  estado,
  ganchos,
  $,
  carregar,
  salvar,
  ERRMAX,
  logErr,
  esc,
  html,
  juntaHtml,
  bruto,
  PROV,
  CHIPS,
  mergeCustom,
  syncCustom,
  corpoProvedor,
  consultaProvedor,
  chaveChat,
  chaveIndiceChats,
  indiceChats,
  FREE,
  exitFree,
  donoDosChats,
  chatName,
  versaoCurta,
  historicoParaIa,
  TELMAX,
  telSave,
  telAdd,
  telMark,
  telErr,
  telMed,
  telSum,
  model,
  ctxTok,
  ctxLim,
  ctxLista,
  ctxBusca,
  milTxt,
  CTXPAD,
  toast,
  cabecalhosApp,
  tokTime,
  tokExp,
  gh,
  ghSha,
  offMsg,
  loadCfg,
  loadTree,
  ghAll,
  PAGMAX,
  readFile,
  b64,
  loadProjeto,
  svWarn,
  ERRS,
  prefs,
  servidor,
  tokenExpiraEm
};
