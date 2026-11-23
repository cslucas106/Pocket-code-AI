/* Continuar resposta cortada (cont) e desfazer commit (undoCommit, undoLast). */
/* Continuar resposta cortada e desfazer commit */
import { $, blocos, estado, gh, historicoParaIa, loadTree, toast } from './base.js';
import { saveChat } from './armazem-chats.js';
import { pedeIa, lastCut } from './chamada-ia.js';
import { pergunta } from './dialogos.js';
import { buildSys } from './prompts.js';
import { msgHtml, desenhaChat } from './chat-render.js';
import { scrollEnd } from './markdown.js';
const openFence = t => {
  const k = blocos(t);
  return k.length > 0 && !k[k.length - 1].ok;
};
let contLive = false;
/* tira a linha ```html que a IA às vezes repete ao continuar um bloco ainda aberto (acc = texto novo recebido até agora) */
const contFix = (base, acc) => {
  if (!openFence(base)) return acc;
  if (/^\s*`{1,3}[a-z0-9_+-]*$/i.test(acc)) return '';
  return acc.replace(/^\s*```[a-z0-9_+-]+[^\n]*\n/i, '');
};
async function cont() {
  const li = estado.chat.map(m => m.role).lastIndexOf('assistant'),
    last = estado.chat[li];
  if (estado.busy || !last || !last.cut) return;
  const base = last.content;
  let tm = 0,
    timer;
  estado.busy = true;
  $('#snd').disabled = true;
  desenhaChat();
  /* o texto novo vai aparecendo na própria resposta, em tempo real (atualiza só essa mensagem, não o chat inteiro) */
  const paint = () => {
    const ty = document.querySelector('#msgs .typing');
    if (ty) ty.remove();
    const m = $('#msgs'),
      el = m.querySelectorAll('.msg')[li + 1];
    if (!el) return desenhaChat();
    const near = m.scrollHeight - m.scrollTop - m.clientHeight < 120;
    el.innerHTML = msgHtml(last, li, li);
    if (near) scrollEnd();
  };
  const onT = acc => {
    last.content = base + contFix(base, acc);
    contLive = true;
    clearTimeout(timer);
    const n = Date.now();
    if (n - tm >= 120) {
      tm = n;
      paint();
    } else
      timer = setTimeout(() => {
        tm = Date.now();
        paint();
      }, 120);
  };
  try {
    const sys = await buildSys(false);
    const hist = historicoParaIa();
    hist.push({
      role: 'user',
      content: [
        'Sua resposta anterior foi cortada. ',
        'Continue exatamente do ponto onde parou, sem repetir nada do que já escreveu e sem abrir um novo bloco de código se você estava dentro de um. ',
        'Escreva só o que falta e feche o bloco com ``` quando o arquivo terminar.'
      ].join('')
    });
    const meta = { k: 'cont' };
    const t = await pedeIa(hist, sys, undefined, meta, onT);
    last.content = base + contFix(base, t);
    if (lastCut || openFence(last.content)) last.cut = 1;
    else delete last.cut;
  } catch (e) {
    if (last.content !== base) last.cut = 1;
    estado.chat.push({ role: 'err', content: e.message });
  }
  clearTimeout(timer);
  contLive = false;
  estado.busy = false;
  $('#snd').disabled = false;
  saveChat();
  desenhaChat();
}
async function undoCommit(sha, br, done, btn) {
  if (!estado.repo) return;
  if (btn) btn.disabled = true;
  try {
    const ref = await (await gh(`/repos/${estado.repo}/git/ref/heads/${encodeURI(br)}`)).json();
    if (ref.object.sha !== sha)
      return toast(
        'Já existem commits mais novos na branch ' + br + '. Desfaça pelo GitHub.',
        8000
      );
    const c = await (await gh(`/repos/${estado.repo}/git/commits/${sha}`)).json();
    if (!c.parents || c.parents.length !== 1)
      return toast('Esse commit não pode ser desfeito automaticamente.', 8000);
    const title = String(c.message || '').split('\n')[0];
    if (
      !(await pergunta(
        'Desfazer o commit "' +
          title +
          '" na branch ' +
          br +
          '? Cria um novo commit que volta ao estado anterior, sem apagar o histórico.',
        { sim: 'Desfazer', perigo: true }
      ))
    )
      return;
    toast('Desfazendo…', 60000);
    const p = await (await gh(`/repos/${estado.repo}/git/commits/${c.parents[0].sha}`)).json();
    const cm = await (
      await gh(`/repos/${estado.repo}/git/commits`, {
        method: 'POST',
        body: JSON.stringify({ message: 'Desfazer: ' + title, tree: p.tree.sha, parents: [sha] })
      })
    ).json();
    await gh(`/repos/${estado.repo}/git/refs/heads/${encodeURI(br)}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: cm.sha })
    });
    toast('Commit desfeito. O site atualiza em cerca de 1 minuto.', 7000);
    loadTree();
    if (done) done();
  } catch (e) {
    toast(e.message, 8000);
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function undoLast() {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  try {
    const ref = await (
      await gh(`/repos/${estado.repo}/git/ref/heads/${encodeURI(estado.branch)}`)
    ).json();
    undoCommit(ref.object.sha, estado.branch);
  } catch (e) {
    toast(e.message);
  }
}

export { openFence, contLive, contFix, cont, undoCommit, undoLast };
