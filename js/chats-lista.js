/* Aba Chats: vários chats por repositório (desenhaListaChats, useChat, newChat, chatMenu). */
/* Chats (vários por repositório) */
import {
  $,
  chaveChat,
  chaveIndiceChats,
  donoDosChats,
  estado,
  html,
  indiceChats,
  juntaHtml,
  ganchos,
  salvar,
  toast
} from './base.js';
import { gastoCurto, gastoDe, gastoTxt } from './gasto.js';
import { chatApagar, chatEsperando, chatGravar, chatLer } from './armazem-chats.js';
import { abreAba } from './cabecalho-abas.js';
import { desenhaChat } from './chat-render.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { resumirChat } from './resumo-chat.js';
import { sheet } from './sheet.js';
/* texto comparável: minúsculo e sem acento (busca "funcao" acha "função") */
const semAcento = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
/**
 * 🔍 busca nas mensagens: devolve o trecho da 1ª mensagem que tem o texto (≈90 caracteres em volta) e quantas mensagens têm
 * @param {{role: string, content?: string, show?: string}[]} msgs @param {string} q
 * @returns {{n: number, antes: string, achou: string, depois: string} | null}
 */
function buscaNoChat(msgs, q) {
  const alvo = semAcento(q.trim());
  if (!alvo) return null;
  let n = 0,
    trecho = null;
  for (const m of msgs) {
    if (m.role === 'err' || m.role === 'info') continue;
    const t = String(m.show || m.content || '').replace(/\s+/g, ' '),
      i = semAcento(t).indexOf(alvo);
    if (i < 0) continue;
    n++;
    if (!trecho) {
      const ini = Math.max(0, i - 40),
        fim = Math.min(t.length, i + alvo.length + 50);
      trecho = {
        antes: (ini ? '…' : '') + t.slice(ini, i),
        achou: t.slice(i, i + alvo.length),
        depois: t.slice(i + alvo.length, fim) + (fim < t.length ? '…' : '')
      };
    }
  }
  return trecho ? { n, ...trecho } : null;
}
/** fixados primeiro (na ordem em que foram fixados), depois os demais na ordem da lista
 * @param {{id: string, name: string, pin?: number}[]} list @returns {{id: string, name: string, pin?: number}[]} */
function ordenaChats(list) {
  const fix = [],
    sol = [];
  for (const c of list || []) (c.pin ? fix : sol).push(c);
  fix.sort((a, b) => (a.pin || 0) - (b.pin || 0));
  return [...fix, ...sol];
}
function desenhaListaChats() {
  const el = $('#cl'),
    q = /** @type {HTMLInputElement} */ ($('#cq')).value || '';
  $('#cr').textContent = estado.free
    ? 'Chat livre'
    : estado.repo
      ? estado.repo.split('/')[1] || estado.repo
      : '';
  /* AV-037: sem repositório, Novo chat desabilitado com o motivo visível */
  const semRepo = !estado.free && !estado.repo,
    nb = $('#newchat-b'),
    motivo = $('#chats-motivo');
  if (nb) nb.disabled = semRepo;
  if (motivo)
    motivo.textContent = semRepo ? 'Escolha um repositório no topo para criar chats aqui.' : '';
  if (!estado.free && !estado.repo) {
    el.innerHTML = html`<div class="em"><b>Sem repositório</b>Escolha um repositório no topo para ver os chats.</div>`;
    return;
  }
  estado.listaChats = indiceChats(donoDosChats());
  if (!estado.listaChats.list.length) {
    el.innerHTML = html`<div class="em"><b>Nenhum chat ainda</b>Crie o primeiro para conversar com a IA.<button class="btn gh" data-a="newchat">+ Novo chat</button></div>`;
    return;
  }
  if (q.trim()) {
    const achados = ordenaChats(estado.listaChats.list).flatMap(c => {
      const r = buscaNoChat(chatLer(chaveChat(donoDosChats(), c.id)) || [], q);
      if (r) return [{ c, r }];
      return semAcento(c.name).includes(semAcento(q.trim()))
        ? [{ c, r: { n: 0, antes: 'Nome do chat', achou: '', depois: '' } }]
        : [];
    });
    el.innerHTML = achados.length
      ? html`${achados.map(
          ({ c, r }) =>
            html`<div class="fi chat-item"><button class="fn" data-a="openchat" data-id="${c.id}"><b>${c.name}</b> <small>${r.n ? '· ' + r.n + ' mensagem(ns)' : ''}</small><br><small>${r.antes}<mark>${r.achou}</mark>${r.depois}</small></button></div>`
        )}`
      : html`<div class="em"><b>Sem resultados</b>Nenhum chat ou mensagem com “${q.trim()}” por aqui.</div>`;
    return;
  }
  el.innerHTML = juntaHtml(
    html`${ordenaChats(estado.listaChats.list).map(c => {
      const m = (chatLer(chaveChat(donoDosChats(), c.id)) || []).filter(
          x => x.role !== 'err' && x.role !== 'info'
        ),
        u = m.filter(x => x.role === 'user' && !x.auto).pop(),
        pv = u
          ? String(u.show || u.content)
              .replace(/\s+/g, ' ')
              .slice(0, 60)
          : 'vazio',
        gasto = gastoCurto(gastoDe(chaveChat(donoDosChats(), c.id)));
      return juntaHtml(
        html`<div class="fi chat-item"><button class="fn" data-a="openchat" data-id="${c.id}"><b>${c.name}</b>`,
        html`${c.pin ? html` <span class="selo">Fixado</span>` : ''}${c.id === estado.listaChats.cur ? html` <span class="selo uso">Aberto</span>` : ''}<br>`,
        html`<small>${pv} · ${m.length} msg${gasto ? ' · ' + gasto : ''}</small></button><button class="mn" data-a="chatmenu" data-id="${c.id}" aria-label="Opções do chat ${c.name}">`,
        html`⋯</button></div>`
      );
    })}`,
    estado.listaChats.list.length === 1
      ? html`<p class="hint chats-um">Só este chat por aqui. Toque em + Novo chat para começar outro.</p>`
      : '',
    (() => {
      /* AV-037: sem nada para apagar, o destrutivo fica desabilitado com o motivo */
      const nada = estado.listaChats.list.every(
        c => !(chatLer(chaveChat(donoDosChats(), c.id)) || []).length
      );
      return html`<div class="chats-fim"><button class="btn perigo-outline" data-a="clearchats" aria-label="Apagar todos os chats e deixar um Chat 1 vazio"${nada ? html` disabled` : ''}>Apagar todos os chats</button>${nada ? html`<div class="btn-motivo">Nada para apagar: os chats estão vazios.</div>` : ''}</div>`;
    })()
  );
}
function useChat(id) {
  if (chatEsperando()) return;
  if (estado.busy) return toast('Espere a IA terminar antes de trocar de chat.');
  estado.listaChats = indiceChats(donoDosChats());
  if (!estado.listaChats.list.some(c => c.id === id)) return;
  estado.listaChats.cur = id;
  salvar(chaveIndiceChats(donoDosChats()), estado.listaChats);
  estado.chatKey = chaveChat(donoDosChats(), id);
  estado.chat = chatLer(estado.chatKey) || [];
  estado.statusCards = {};
  estado.live = '';
  desenhaChat();
  abreAba('chat');
}
async function newChat() {
  if (chatEsperando()) return;
  if (!estado.free && !estado.repo) return toast('Escolha um repositório antes.');
  if (estado.busy) return toast('Espere a IA terminar antes de criar outro chat.');
  estado.listaChats = indiceChats(donoDosChats());
  const nm = (
    (await pedeTexto('Nome do novo chat:', 'Chat ' + (estado.listaChats.list.length + 1), {
      sim: 'Criar'
    })) || ''
  ).trim();
  if (!nm) return;
  const id = 'c' + Date.now().toString(36);
  estado.listaChats.list.push({ id, name: nm });
  estado.listaChats.cur = id;
  salvar(chaveIndiceChats(donoDosChats()), estado.listaChats);
  chatGravar(chaveChat(donoDosChats(), id), []);
  estado.chatKey = chaveChat(donoDosChats(), id);
  estado.chat = [];
  estado.statusCards = {};
  estado.live = '';
  desenhaChat();
  abreAba('chat');
}
/** 🗑 Limpar todos: apaga todos os chats daqui (repositório ou Chat livre) e deixa só um "Chat 1" vazio, já aberto. */
async function limpaTodosChats() {
  if (chatEsperando()) return;
  if (!estado.free && !estado.repo) return toast('Escolha um repositório antes.');
  if (estado.busy) return toast('Espere a IA terminar antes de apagar os chats.');
  estado.listaChats = indiceChats(donoDosChats());
  const n = estado.listaChats.list.length;
  if (
    !(await pergunta(
      `Apagar ${n === 1 ? 'o chat' : 'todos os ' + n + ' chats'} daqui? As mensagens serão perdidas e fica um "Chat 1" vazio.`,
      { sim: 'Apagar tudo', perigo: true }
    ))
  )
    return;
  if (estado.busy) return toast('A IA começou a responder; espere terminar.');
  const dono = donoDosChats();
  for (const c of estado.listaChats.list) {
    const k = chaveChat(dono, c.id);
    chatApagar(k);
    try {
      localStorage.removeItem('sum:' + k);
      localStorage.removeItem('res:' + k);
    } catch {}
  }
  const id = 'c' + Date.now().toString(36);
  estado.listaChats = { list: [{ id, name: 'Chat 1' }], cur: id };
  salvar(chaveIndiceChats(dono), estado.listaChats);
  chatGravar(chaveChat(dono, id), []);
  estado.chatKey = chaveChat(dono, id);
  estado.chat = [];
  estado.statusCards = {};
  estado.live = '';
  desenhaListaChats();
  desenhaChat();
  toast('Chats apagados. Criei um Chat 1 vazio.', 4000);
}
function chatMenu(id) {
  if (chatEsperando()) return;
  estado.listaChats = indiceChats(donoDosChats());
  const c = estado.listaChats.list.find(x => x.id === id);
  if (!c) return;
  sheet(
    c.name,
    [
      { grupo: 'Este chat' },
      {
        t: c.pin ? 'Desafixar' : 'Fixar no topo',
        s: c.pin ? 'volta para a ordem normal da lista' : 'fica sempre no topo da lista',
        k: 'pin'
      },
      { t: 'Renomear', s: 'muda o nome deste chat', k: 'ren' },
      { t: 'Apagar este chat', s: 'apaga só as mensagens dele', k: 'del', perigo: true },
      { grupo: 'Projeto' },
      {
        t: '' + (gastoCurto(gastoDe(chaveChat(donoDosChats(), id))) || 'Gasto: nada ainda'),
        s: gastoTxt(gastoDe(chaveChat(donoDosChats(), id))),
        nop: 1
      },
      {
        t: 'Resumir no PROJETO.md',
        s: 'a IA propõe a atualização; você revisa por Pull Request',
        k: 'sum'
      }
    ],
    async i => {
      if (i.k === 'pin') {
        if (c.pin) delete c.pin;
        else c.pin = Date.now();
        salvar(chaveIndiceChats(donoDosChats()), estado.listaChats);
        desenhaListaChats();
        return;
      }
      if (i.k === 'sum') {
        if (id !== estado.listaChats.cur) {
          useChat(id);
          if (estado.listaChats.cur !== id) return;
        }
        resumirChat();
        return;
      }
      if (i.k === 'ren') {
        const nm = (
          (await pedeTexto('Novo nome do chat:', c.name, { sim: 'Renomear' })) || ''
        ).trim();
        if (!nm) return;
        c.name = nm;
        salvar(chaveIndiceChats(donoDosChats()), estado.listaChats);
        desenhaListaChats();
        desenhaChat();
      } else {
        if (estado.listaChats.list.length < 2)
          return toast(
            'Precisa existir pelo menos um chat. Use Limpar conversa para esvaziar este.',
            6000
          );
        if (estado.busy && id === estado.listaChats.cur)
          return toast('Espere a IA terminar antes de apagar este chat.');
        if (
          !(await pergunta('Apagar o chat "' + c.name + '"? As mensagens dele serão perdidas.', {
            sim: 'Apagar chat',
            perigo: true
          }))
        )
          return;
        chatApagar(chaveChat(donoDosChats(), id));
        try {
          localStorage.removeItem('sum:' + chaveChat(donoDosChats(), id));
          localStorage.removeItem('res:' + chaveChat(donoDosChats(), id));
        } catch {}
        estado.listaChats.list = estado.listaChats.list.filter(x => x.id !== id);
        if (estado.listaChats.cur === id) {
          estado.listaChats.cur = estado.listaChats.list[0].id;
          estado.chatKey = chaveChat(donoDosChats(), estado.listaChats.cur);
          estado.chat = chatLer(estado.chatKey) || [];
          estado.statusCards = {};
          estado.live = '';
        }
        salvar(chaveIndiceChats(donoDosChats()), estado.listaChats);
        desenhaListaChats();
        desenhaChat();
      }
    }
  );
}

$('#cq').oninput = () => desenhaListaChats();

export { buscaNoChat, ordenaChats, desenhaListaChats, useChat, newChat, limpaTodosChats, chatMenu };
ganchos.desenhaListaChats = desenhaListaChats;
