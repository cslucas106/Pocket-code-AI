/* Chats guardados no IndexedDB do navegador, sem o limite de ~5 MB do localStorage.
   O resto do app continua lendo e gravando chats na hora (de forma síncrona), como antes: todos os chats ficam numa cópia em memória
   (cacheChats), carregada UMA vez ao abrir o app (carregarChats, que o iniciar.js espera antes de mostrar o chat). Cada gravação atualiza a
   cópia na hora e é salva no IndexedDB logo em seguida, na ordem em que aconteceu.
   Só as mensagens (chaves chat:...) vão para o IndexedDB. A lista de chats de cada repositório (chats:...), as preferências e o resto
   continuam no localStorage, porque são pequenos.
   Migração: ao abrir, os chats que estão no localStorage e ainda não existem no IndexedDB são copiados para lá. Só DEPOIS que a cópia
   termina eles saem do localStorage. Se já existirem no IndexedDB, vale o do IndexedDB (o do localStorage é uma sobra antiga).
   Se o IndexedDB não abrir (alguns modos privados), o app continua usando o localStorage como antes (CHATLS = true).
   Outra aba aberta do app recebe as mudanças pelo BroadcastChannel e redesenha o chat, se for o mesmo e ela não estiver ocupada.
   API: chatLer(chave) → cópia do array ou null; chatGravar(chave, array) → true/false; chatApagar(chave); chatChaves() → lista. */
import {
  $,
  carregar,
  chaveChat,
  estado,
  html,
  juntaHtml,
  logErr,
  salvar,
  toast,
  versaoCurta
} from './base.js';
import { apagaGasto } from './gasto.js';
import { desenhaChat } from './chat-render.js';
import { desenhaListaChats } from './chats-lista.js';
const CHATMAX = 200; /* mensagens guardadas por chat (a IA continua recebendo só as últimas 20, veja historicoParaIa no base.js) */
const CHATDB = 'pocketcode-chats',
  CHATST = 'chats';
const cacheChats = new Map();
let chatDb = null,
  CHATLS = false,
  chatPronto = false,
  chatFalhaT = 0;
const ehChat = k => typeof k === 'string' && k.startsWith('chat:');
/* cópia "limpa" (igual ao que o JSON do localStorage guardava): tira funções e undefined, e quem recebe pode mexer sem afetar a cópia guardada */
const chatNorm = v => (Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : []);
function chatLer(k) {
  const a = cacheChats.get(k);
  return a ? a.slice() : null;
}
const chatChaves = () => [...cacheChats.keys()];
/* avisa (no máximo a cada 20 s) que o navegador recusou gravar; o erro fica em Últimos erros */
function chatFalhou(onde, e) {
  logErr(onde + ' (IndexedDB)', e);
  if (Date.now() - chatFalhaT > 20000) {
    chatFalhaT = Date.now();
    try {
      toast(
        'Não consegui salvar o chat no navegador. Exporte o backup (aba Ajustes) para não perder nada.',
        8000
      );
    } catch {}
  }
}
function chatIdb(op, onde) {
  try {
    const tx = chatDb.transaction(CHATST, 'readwrite');
    let f = 0;
    tx.onerror = tx.onabort = () => {
      if (!f++) chatFalhou(onde, tx.error || Error('transação cancelada'));
    };
    op(tx.objectStore(CHATST));
  } catch (e) {
    chatFalhou(onde, e);
  }
}
/* Antes de os chats carregarem nada é gravado (devolve false): gravar a cópia vazia do início por cima do chat guardado apagaria mensagens. */
function chatGravar(k, v) {
  if (!chatPronto) {
    logErr('salvar chat antes de carregar', k);
    return false;
  }
  const a = chatNorm(v);
  cacheChats.set(k, a);
  chatAbas({ k, v: a });
  if (CHATLS) return salvar(k, a, 1);
  chatIdb(o => o.put(a, k), 'salvar o chat');
  return true;
}
function chatApagar(k) {
  if (!chatPronto) return;
  apagaGasto(k);
  cacheChats.delete(k);
  chatAbas({ k, del: 1 });
  if (CHATLS) {
    try {
      localStorage.removeItem(k);
    } catch {}
    return;
  }
  chatIdb(o => o.delete(k), 'apagar o chat');
}
/* devolve true (e avisa) se os chats ainda estão carregando; quem vai mexer no chat chama isto antes */
function chatEsperando() {
  if (chatPronto) return false;
  toast('Carregando os chats… tente de novo em um instante.');
  return true;
}

/* salva o chat atual (IndexedDB; ou localStorage, se o IndexedDB não abriu). No localStorage cheio, tenta uma versão mais leve e depois uma
   mais curta. Antes de os chats carregarem não grava nada (chatGravar devolve false), para não apagar o chat guardado. */
function saveChat() {
  if (!chatPronto) return false;
  const a = estado.chat.slice(-CHATMAX);
  if (chatGravar(estado.chatKey, a)) return true;
  const n = a.length,
    b = a.map((m, i) =>
      m.role === 'assistant' && i < n - 4 ? { ...m, content: versaoCurta(m.content) } : m
    );
  if (chatGravar(estado.chatKey, b)) {
    toast(
      'Armazenamento quase cheio: guardei os chats com código antigo resumido. Apague chats que não usa mais.',
      8000
    );
    return true;
  }
  if (chatGravar(estado.chatKey, b.slice(-20))) {
    toast('Armazenamento cheio: guardei só as últimas 20 mensagens. Apague chats antigos.', 8000);
    return true;
  }
  toast(
    'Não consegui salvar este chat: o armazenamento do navegador está cheio. Exporte o backup e apague chats antigos.',
    8000
  );
  return false;
}

/* ---------- abrir e migrar ---------- */
const idbReq = r =>
  new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error || Error('falha no IndexedDB'));
  });
const idbFim = tx =>
  /** @type {Promise<void>} */ (
    new Promise((ok, no) => {
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => no(tx.error || Error('transação cancelada'));
    })
  );
function chatAbrirDb() {
  return new Promise((ok, no) => {
    let q;
    try {
      q = indexedDB.open(CHATDB, 1);
    } catch (e) {
      return no(e);
    }
    q.onupgradeneeded = () => {
      const db = q.result;
      if (!db.objectStoreNames.contains(CHATST)) db.createObjectStore(CHATST);
    };
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error || Error('o IndexedDB não abriu'));
    q.onblocked = () => no(Error('o IndexedDB está bloqueado por outra aba'));
    setTimeout(() => no(Error('o IndexedDB demorou demais para abrir')), 8000);
  });
}
const chatsNoLS = () => {
  /** @type {string[]} */
  const o = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && ehChat(k)) o.push(k);
    }
  } catch {}
  return o;
};
async function carregarChats() {
  try {
    if (typeof indexedDB === 'undefined' || !indexedDB)
      throw Error('este navegador não tem IndexedDB');
    const db = await chatAbrirDb();
    let tx = db.transaction(CHATST, 'readonly'),
      st = tx.objectStore(CHATST);
    const [ks, vs] = await Promise.all([
      idbReq(st.getAllKeys()),
      idbReq(st.getAll())
    ]); /* as duas listas vêm na mesma ordem (a das chaves) */
    const tem = new Set(ks),
      lsk = chatsNoLS(),
      novos = [];
    for (const k of lsk)
      if (!tem.has(k)) {
        const v = carregar(k, null);
        if (Array.isArray(v)) novos.push([k, v]);
      }
    if (novos.length) {
      tx = db.transaction(CHATST, 'readwrite');
      st = tx.objectStore(CHATST);
      for (const [k, v] of novos) st.put(v, k);
      await idbFim(tx);
    }
    ks.forEach((k, i) => {
      if (Array.isArray(vs[i])) cacheChats.set(k, vs[i]);
    });
    for (const [k, v] of novos) cacheChats.set(k, v);
    /* só depois que a cópia terminou, e só o que está garantido no IndexedDB (texto estragado, que nem dá para ler, fica onde está) */
    for (const k of lsk)
      if (tem.has(k) || novos.some(n => n[0] === k))
        try {
          localStorage.removeItem(k);
        } catch {}
    chatDb = db;
  } catch (e) {
    logErr('abrir os chats no IndexedDB (usando o localStorage)', e);
    CHATLS = true;
    cacheChats.clear();
    for (const k of chatsNoLS()) {
      const v = carregar(k, null);
      if (Array.isArray(v)) cacheChats.set(k, v);
    }
  }
  chatPronto = true;
}
/* depois de carregar: abre o chat atual (e migra o formato bem antigo, de um chat só, guardado na chave 'chat') */
function chatInicial() {
  let a = chatLer(estado.chatKey);
  if (a === null) {
    const first = estado.chatKey === chaveChat(estado.repo);
    a = first ? carregar('chat', []) : [];
    if (!Array.isArray(a)) a = [];
    chatGravar(estado.chatKey, a);
    if (first) {
      try {
        localStorage.removeItem('chat');
      } catch {}
    }
  }
  estado.chat = a;
}

/* ---------- outras abas ---------- */
const chatBC = (() => {
  try {
    return typeof BroadcastChannel === 'function' ? new BroadcastChannel('pocketcode-chats') : null;
  } catch {
    return null;
  }
})();
function chatAbas(m) {
  if (chatBC)
    try {
      chatBC.postMessage(m);
    } catch (e) {
      logErr('avisar outra aba do app', e);
    }
}
if (chatBC)
  chatBC.onmessage = e => {
    const d = e.data;
    if (!d || !ehChat(d.k) || !chatPronto) return;
    if (d.del) cacheChats.delete(d.k);
    else if (Array.isArray(d.v)) cacheChats.set(d.k, d.v);
    else return;
    /* o chat aberto aqui mudou na outra aba: redesenha, a não ser que esta aba esteja no meio de uma resposta (aí a próxima gravação daqui vale) */
    if (d.k === estado.chatKey && !estado.busy) {
      estado.chat = chatLer(estado.chatKey) || [];
      estado.statusCards = {};
      estado.live = '';
      desenhaChat();
    }
    if ($('#v-chats').classList.contains('on')) desenhaListaChats();
  };

/* ---------- armazenamento persistente ----------
   Por padrão o navegador guarda os dados de um site "se der": com o aparelho quase sem espaço, ele pode apagar sozinho os dados de sites
   (inclusive os chats). Com navigator.storage.persist() aceito, o navegador só apaga se a pessoa mandar (ex.: limpar dados do site).
   Quem decide é o navegador: o Chrome decide sozinho, sem perguntar (costuma aceitar quando o app está instalado na tela inicial ou é
   muito usado); o Firefox pode mostrar uma pergunta. Por isso o pedido automático só acontece quando já há chat com mensagem sua (há o que
   proteger), uma vez por abertura do app; na aba Ajustes há um botão para pedir de novo. Vale também para o localStorage (modo CHATLS).
   CHATPER: 'sim' (protegido) | 'nao' (comum) | 'sem' (o navegador não tem esse recurso) | '' (ainda não conferido). */
let CHATPER = '';
const chatTemMsg = () =>
  [...cacheChats.values()].some(a => Array.isArray(a) && a.some(x => x && x.role === 'user'));
/* pedir=true: pede mesmo sem chat (botão da aba Ajustes). Devolve o novo CHATPER. */
async function chatProteger(pedir) {
  try {
    const s = typeof navigator === 'object' && navigator ? navigator.storage : null;
    if (!s || typeof s.persisted !== 'function' || typeof s.persist !== 'function')
      return (CHATPER = 'sem');
    if (await s.persisted()) return (CHATPER = 'sim');
    if (!pedir && !chatTemMsg()) return (CHATPER = 'nao');
    CHATPER = (await s.persist()) ? 'sim' : 'nao';
  } catch (e) {
    logErr('pedir armazenamento persistente', e);
    CHATPER = 'nao';
  }
  return CHATPER;
}
/* texto para a aba Ajustes (Últimos erros) */
function chatProtHtml() {
  if (CHATPER === 'sim')
    return html` Proteção: <b style="color:var(--brand)">ativa</b> (o navegador não apaga os chats sozinho, nem com o aparelho sem espaço).`;
  if (CHATPER === 'nao')
    return juntaHtml(
      html` Proteção: <b style="color:var(--warning)">comum</b> (com o aparelho quase sem espaço, o navegador pode apagar os chats sozinho; `,
      html`instalar o app na tela inicial costuma liberar a proteção).`,
      html`<div class="aj-bts"><button class="btn gh2" data-a="proteger">Pedir proteção</button></div>`
    );
  if (CHATPER === 'sem') return ' Proteção: este navegador não oferece (faça backups).';
  return '';
}

export {
  CHATMAX,
  CHATDB,
  CHATST,
  cacheChats,
  ehChat,
  chatNorm,
  chatLer,
  chatChaves,
  chatFalhou,
  chatIdb,
  chatGravar,
  chatApagar,
  chatEsperando,
  saveChat,
  idbReq,
  idbFim,
  chatAbrirDb,
  chatsNoLS,
  carregarChats,
  chatInicial,
  chatBC,
  chatAbas,
  chatTemMsg,
  chatProteger,
  chatProtHtml,
  chatDb,
  CHATLS,
  chatPronto,
  chatFalhaT,
  CHATPER
};
