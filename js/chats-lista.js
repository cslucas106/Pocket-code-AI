/* Aba Chats: vários chats por repositório (desenhaListaChats, useChat, newChat, chatMenu). */
/* Chats (vários por repositório) */
import {
  $,
  salvar,
  indiceChats,
  chaveChat,
  donoDosChats,
  esc,
  estado,
  chaveIndiceChats,
  toast
} from './base.js';
import { chatApagar, chatEsperando, chatGravar, chatLer } from './armazem-chats.js';
import { abreAba } from './cabecalho-abas.js';
import { desenhaChat } from './chat-render.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { resumirChat } from './resumo-chat.js';
import { sheet } from './sheet.js';
function desenhaListaChats() {
  const el = $('#cl');
  $('#cr').textContent = estado.free
    ? 'Chat livre'
    : estado.repo
      ? estado.repo.split('/')[1] || estado.repo
      : '';
  if (!estado.free && !estado.repo) {
    el.innerHTML = '<div class="em">Escolha um repositório no topo para ver os chats.</div>';
    return;
  }
  estado.listaChats = indiceChats(donoDosChats());
  el.innerHTML = estado.listaChats.list
    .map(c => {
      const m = (chatLer(chaveChat(donoDosChats(), c.id)) || []).filter(
          x => x.role !== 'err' && x.role !== 'info'
        ),
        u = m.filter(x => x.role === 'user' && !x.auto).pop(),
        pv = u
          ? String(u.show || u.content)
              .replace(/\s+/g, ' ')
              .slice(0, 60)
          : 'vazio';
      return (
        `<div class="fi"><button class="fn" data-a="openchat" data-id="${esc(c.id)}"><b>${esc(c.name)}</b>` +
        `${c.id === estado.listaChats.cur ? ' <small style="color:var(--g2)">· aberto</small>' : ''}<br>` +
        `<small>${esc(pv)} · ${m.length} msg</small></button><button class="mn" data-a="chatmenu" data-id="${esc(c.id)}" aria-label="Opções do chat ${esc(c.name)}">` +
        `⋯</button></div>`
      );
    })
    .join('');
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
function chatMenu(id) {
  if (chatEsperando()) return;
  estado.listaChats = indiceChats(donoDosChats());
  const c = estado.listaChats.list.find(x => x.id === id);
  if (!c) return;
  sheet(
    c.name,
    [
      { t: '✏️ Renomear', s: 'muda o nome deste chat', k: 'ren' },
      { t: '🗑 Apagar este chat', s: 'apaga só as mensagens dele', k: 'del' },
      {
        t: '📝 Resumir no PROJETO.md',
        s: 'a IA propõe a atualização; você revisa por Pull Request',
        k: 'sum'
      }
    ],
    async i => {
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
          return toast('Precisa existir pelo menos um chat. Use Limpar para esvaziar este.', 6000);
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

export { desenhaListaChats, useChat, newChat, chatMenu };
