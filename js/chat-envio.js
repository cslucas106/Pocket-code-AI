/* Resposta ao vivo, envio de mensagens (send), troca de chat e botão ⏹ (setStop, stopAi). */
import {
  $,
  chatName,
  chaveChat,
  chaveIndiceChats,
  donoDosChats,
  estado,
  ganchos,
  historicoParaIa,
  html,
  indiceChats,
  prefs,
  juntaHtml,
  salvar,
  toast
} from './base.js';
import { ic } from './icones.js';
import { apagaGasto } from './gasto.js';
import { anunciaLeitorTela } from './acessibilidade.js';
import { desenhaAnexos } from './anexos.js';
import { chatEsperando, chatGravar, chatLer, saveChat } from './armazem-chats.js';
import { checkLoop } from './autoverificacao.js';
import {
  pedeIa,
  aiAbort,
  ultimoSinalRaciocinio,
  inicioTentativa,
  pensamentoIa
} from './chamada-ia.js';
import { desenhaChat } from './chat-render.js';
import { pergunta } from './dialogos.js';
import { ATETXT, ateLoop, ateOn } from './ate-terminar.js';
import { missaoOn, rMissao } from './missao.js';
import { MISSAO_PLAN_TXT, missaoExecTxt, parseMissao } from './missao-plano.js';
import { executaEquipe } from './equipe-agentes.js';
import { expande } from './comandos.js';
import { resApagar, resumoAuto } from './resumo-auto.js';
import { mensagemIa, lerLoop, packAuto } from './leitura-auto.js';
import { markdownParaHtml, pensou, scrollEnd } from './markdown.js';
import { hiddenRun } from './previa.js';
import { buildSys, cutFiles, cutWarn } from './prompts.js';
estado.live = '';
let liveT = 0;
function paintLive() {
  if (!estado.busy || (!estado.live && !pensamentoIa)) return;
  let e = document.getElementById('live');
  if (!e) {
    const ty = document.querySelector('#msgs .typing');
    if (ty) ty.remove();
    e = document.createElement('div');
    e.className = 'msg';
    e.id = 'live';
    $('#msgs').appendChild(e);
  }
  const m = $('#msgs'),
    near = m.scrollHeight - m.scrollTop - m.clientHeight < 120;
  e.innerHTML = juntaHtml(
    pensamentoIa
      ? pensou(
          pensamentoIa,
          !estado.live,
          'live-th',
          inicioTentativa ? Math.max(0, Math.round((Date.now() - inicioTentativa) / 1000)) : null
        )
      : '',
    markdownParaHtml(estado.live, 'live')
  );
  e.querySelectorAll('details[open]>pre,details[open]>.pens-t').forEach(p => {
    p.scrollTop = p.scrollHeight;
  });
  if (near) scrollEnd();
}
function onLive(t) {
  estado.live = t;
  clearTimeout(onLive.t);
  const n = Date.now();
  if (n - liveT >= 120) {
    liveT = n;
    paintLive();
  } else
    onLive.t = setTimeout(() => {
      liveT = Date.now();
      paintLive();
    }, 120);
}
/** timer do redesenho (no máximo a cada 120 ms) */
onLive.t = /** @type {any} */ (0);
/* "pensando…" mostra os segundos da tentativa atual (inicioTentativa, no app4) e avisa quando o proxy diz que a IA está raciocinando (ultimoSinalRaciocinio) */
setInterval(() => {
  const e = document.querySelector('#msgs .typing');
  if (!e || !estado.busy || !inicioTentativa) return;
  e.textContent =
    'pensando… ' +
    Math.max(0, Math.round((Date.now() - inicioTentativa) / 1000)) +
    's' +
    (Date.now() - ultimoSinalRaciocinio < 8000 ? ' · a IA está raciocinando' : '');
}, 1000);
async function send(v0, show, extra) {
  const fromTa = typeof v0 !== 'string',
    v1 = (fromTa ? $('#ta').value : v0).trim();
  if (!v1 || estado.busy || chatEsperando()) return;
  /* ⚡ comando seu digitado (/nome): vai o texto do comando; na tela fica o que você digitou */
  const cx = fromTa ? expande(v1) : null,
    v = cx || v1;
  if (cx && !show) show = v1;
  const im = fromTa ? estado.imgs : [];
  if (fromTa) {
    estado.imgs = [];
    $('#ta').value = '';
  }
  desenhaAnexos();
  grow();
  estado.chat.push({
    role: 'user',
    content: v,
    ...(show ? { show } : {}),
    ...(extra || {}),
    ...(im.length ? { img: im.length } : {})
  });
  if (
    fromTa &&
    (estado.free || estado.repo) &&
    estado.chat.filter(m => m.role === 'user').length === 1 &&
    /^Chat \d+$/.test(chatName())
  ) {
    const c = estado.listaChats.list.find(x => x.id === estado.listaChats.cur),
      t = v.replace(/\s+/g, ' ').trim();
    if (c && t) {
      c.name = t.length > 30 ? t.slice(0, 30).trim() + '…' : t;
      salvar(chaveIndiceChats(donoDosChats()), estado.listaChats);
    }
  }
  estado.busy = true;
  estado.stopReq = false;
  setStop(true);
  desenhaChat();
  try {
    if (!(extra && extra.auto)) await resumoAuto();
    const missaoExec = extra && extra.missaoExec,
      missaoPlanejar = missaoOn() && !(extra && extra.auto) && !missaoExec,
      ate = !!missaoExec || (ateOn() && !(extra && extra.auto) && !missaoPlanejar),
      i0 =
        estado.chat.length - 1; /* modos autônomos só entram em mensagens escritas pelo usuário */
    let sys =
      (await buildSys(v)) +
      (missaoPlanejar ? MISSAO_PLAN_TXT : '') +
      (ate ? ATETXT : '') +
      (missaoExec ? missaoExecTxt(missaoExec) : '');
    if (cutFiles.length) {
      estado.chat.push({ role: 'err', content: cutWarn() });
      desenhaChat();
    }
    const hist = historicoParaIa();
    if (im.length) hist[hist.length - 1].images = im.map(({ mime, data }) => ({ mime, data }));
    if (
      !(extra && extra.auto) &&
      !estado.free &&
      prefs.equipeAgentes &&
      prefs.equipeAgentes.length
    ) {
      const apoio = await executaEquipe(v, sys, hist, t => toast(t, 60000));
      if (apoio) sys += apoio;
    }
    const meta = { k: 'chat' };
    const txt = await pedeIa(hist, sys, undefined, meta, onLive);
    const am = mensagemIa(txt, meta);
    if (ate) am.ate = 1;
    if (missaoPlanejar) {
      am.missaoPlano = true;
      am.missaoRepo = estado.repo;
      am.missaoBranch = estado.branch;
    }
    estado.chat.push(am);
    estado.live = '';
    await lerLoop(txt, sys);
    if (missaoPlanejar) {
      /* Também marca respostas adicionais geradas por lerLoop: nenhuma pode liberar cards executáveis. */
      for (let i = i0; i < estado.chat.length; i++)
        if (estado.chat[i].role === 'assistant') {
          estado.chat[i].missaoPlano = true;
          estado.chat[i].missaoRepo = estado.repo;
          estado.chat[i].missaoBranch = estado.branch;
        }
    } else if (ate) await ateLoop(v, i0, missaoExec);
    else await checkLoop(sys);
  } catch (e) {
    if (estado.live) estado.chat.push({ role: 'assistant', content: estado.live, cut: 1 });
    estado.chat.push({ role: 'err', content: e.message });
    if (im.length) {
      estado.imgs = im;
      desenhaAnexos();
    }
  }
  estado.busy = false;
  estado.live = '';
  clearTimeout(onLive.t);
  setStop(false);
  estado.stopReq = false;
  packAuto();
  saveChat();
  desenhaChat();
}
async function executaMissao(i) {
  if (estado.busy || chatEsperando()) return;
  const m = estado.chat[+i],
    plano = m && parseMissao(m.content);
  if (!m || !plano || m.missaoStatus) {
    toast('Este plano não está mais disponível para aprovação.');
    return;
  }
  if (m.missaoRepo !== estado.repo || m.missaoBranch !== estado.branch) {
    toast(
      'Este plano pertence a ' +
        m.missaoRepo +
        ' · ' +
        m.missaoBranch +
        '. Selecione o mesmo repositório e branch para aprovar.'
    );
    return;
  }
  m.missaoStatus = 'aprovada';
  saveChat();
  prefs.missao = false;
  salvar('pf', prefs);
  rMissao();
  desenhaChat();
  const etapas = plano.etapas
    .map((e, n) => n + 1 + '. ' + e.titulo + ': ' + e.descricao + ' — Conferência: ' + e.criterio)
    .join('\n');
  const pedido =
    'Objetivo original: ' + plano.objetivo + '\n\nPlano aprovado pelo usuário:\n' + etapas;
  await send(pedido, '🎯 Iniciar missão: ' + plano.objetivo, { missaoExec: plano });
}
$('#snd').onclick = () => ($('#snd').dataset.stop ? stopAi() : send());
function grow() {
  const t = $('#ta');
  /* vazio, volta a uma linha: o placeholder longo quebra em 2 linhas e inflava o
     scrollHeight, então o campo ficava com 68 px (e com barra de rolagem) sem texto */
  if (!t.value) t.style.height = 'auto';
  else {
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 140) + 'px';
  }
  /* sem rolagem enquanto o texto cabe: a barra aparecia até com o campo vazio, porque a
     altura medida inclui o padding e o arredondamento deixava 1 px de sobra */
  t.style.overflowY = t.scrollHeight > 140 ? 'auto' : 'hidden';
  pintaEnviar();
}
/* Enviar só fica verde quando há texto (v0/Replit/Perplexity): vazio, usa a superfície
   desabilitada com a seta em --muted. O botão continua clicável e send() ignora o vazio. */
function pintaEnviar() {
  const b = $('#snd');
  if (!b || b.dataset.stop) return;
  b.classList.toggle('vazio', !$('#ta').value.trim());
}
$('#ta').oninput = grow;
$('#clr').onclick = () => {
  if (chatEsperando() || estado.busy) return;
  if (!estado.chat.length) return toast('A conversa já está vazia.');
  /* AV-034: limpar sem confirmação, com Desfazer no aviso por alguns segundos.
     Resumo e gasto só somem quando o prazo do desfazer passa sem uso. */
  const antes = estado.chat,
    chave = estado.chatKey;
  estado.chat = [];
  estado.statusCards = {};
  chatGravar(chave, estado.chat);
  desenhaChat();
  let desfez = false;
  toast('Conversa limpa.', 8000, '', {
    rotulo: 'Desfazer',
    fn: () => {
      desfez = true;
      if (estado.chatKey !== chave) return;
      estado.chat = antes;
      chatGravar(chave, estado.chat);
      desenhaChat();
      toast('Conversa restaurada.');
    }
  });
  setTimeout(() => {
    if (!desfez && estado.chatKey === chave && !estado.chat.length) {
      resApagar(chave);
      apagaGasto(chave);
    }
  }, 8500);
};
/* ao trocar de repositório, carrega a conversa daquele projeto */
function swChat() {
  estado.listaChats = indiceChats(donoDosChats());
  const k = chaveChat(donoDosChats(), estado.listaChats.cur);
  if (k !== estado.chatKey) {
    estado.chatKey = k;
    estado.chat = chatLer(estado.chatKey) || [];
    estado.statusCards = {};
    estado.live = '';
  }
  /* AV-035: redesenha mesmo com a mesma chave (repositório/branch podem ter mudado)
     e atualiza a aba Chats se ela estiver aberta — nada de "Sem repositório" velho. */
  desenhaChat();
  const vc = document.querySelector('#v-chats');
  if (vc && vc.classList.contains('on')) ganchos.desenhaListaChats();
}
/* botão de enviar vira ⏹ (parar) enquanto o chat trabalha; o motivo fica visível abaixo do
   compositor (padrão .btn-motivo): enquanto a IA responde não dá para enviar outra mensagem */
let botaoEnviarOriginal = null;
function setStop(on) {
  anunciaLeitorTela(on ? 'A IA está respondendo.' : 'Resposta concluída.');
  const b = $('#snd');
  const motivo = $('#snd-motivo');
  if (motivo) motivo.textContent = on ? 'A IA está respondendo. Toque em ⏹ para parar.' : '';
  if (botaoEnviarOriginal === null)
    botaoEnviarOriginal = [b.innerHTML, b.getAttribute('aria-label')];
  b.disabled = false;
  b.innerHTML = on ? '⏹' : botaoEnviarOriginal[0];
  if (on) {
    b.setAttribute('aria-label', 'Parar');
    b.dataset.stop = '1';
    b.classList.remove('vazio'); /* ⏹ fica verde mesmo com o campo vazio */
  } else {
    if (botaoEnviarOriginal[1] === null) b.removeAttribute('aria-label');
    else b.setAttribute('aria-label', botaoEnviarOriginal[1]);
    delete b.dataset.stop;
    pintaEnviar();
  }
}
/* texto que o 📋 Copiar leva: o da IA em Markdown (sem o raciocínio <think>), o meu como eu escrevi */
function textoDaMensagem(m) {
  if (!m) return '';
  if (m.role === 'assistant')
    return String(m.content || '')
      .replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, '')
      .trim();
  return String(m.show || m.content || '');
}
async function copiaMensagem(i, b) {
  const t = textoDaMensagem(estado.chat[+i]);
  if (!t) return;
  try {
    await navigator.clipboard.writeText(t);
    b.innerHTML = html`${ic('check')} Copiado`;
    setTimeout(() => (b.innerHTML = html`${ic('copiar')} Copiar`), 1500);
  } catch {
    toast('Não foi possível copiar');
  }
}
/* ✏️ Editar e reenviar: a mensagem e tudo o que veio depois saem do chat e o texto volta para o campo, para mudar e tocar em enviar */
async function editaMensagem(i) {
  i = +i;
  const m = estado.chat[i];
  if (!m || m.role !== 'user') return;
  if (estado.busy) return toast('Espere a resposta terminar (ou toque em ⏹).');
  if (chatEsperando()) return;
  const depois = estado.chat.length - i - 1;
  if (
    !(await pergunta(
      depois
        ? 'Editar esta mensagem? Ela e tudo o que veio depois saem do chat (' +
            depois +
            ' mensagem' +
            (depois === 1 ? '' : 's') +
            '), e o texto volta para o campo para você mudar e reenviar.' +
            (estado.free ? '' : ' Commits já feitos continuam no GitHub.')
        : 'Editar esta mensagem? Ela sai do chat e o texto volta para o campo para você mudar e reenviar.',
      { sim: 'Editar' }
    ))
  )
    return;
  estado.chat = estado.chat.slice(0, i);
  saveChat();
  desenhaChat();
  const ta = /** @type {HTMLTextAreaElement} */ ($('#ta'));
  ta.value = textoDaMensagem(m);
  grow();
  ta.focus();
  if (m.img) toast('As imagens anexadas não voltam: anexe de novo se precisar.', 6000);
}
function stopAi() {
  if (!estado.busy) return;
  estado.stopReq = true;
  if (aiAbort) aiAbort.abort();
  if (hiddenRun.stop) hiddenRun.stop();
  toast('Parando…');
}

export {
  liveT,
  paintLive,
  onLive,
  send,
  executaMissao,
  grow,
  swChat,
  botaoEnviarOriginal,
  setStop,
  stopAi,
  textoDaMensagem,
  copiaMensagem,
  editaMensagem
};
