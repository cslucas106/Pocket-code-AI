/* Textos de boas-vindas e desenho do chat na tela (msgHtml, desenhaChat). */
import { $, chatName, estado, html, juntaHtml } from './base.js';
import { ic } from './icones.js';
import { contLive } from './continuar-desfazer.js';
import { actBtns, actBz } from './github-actions.js';
import { ateBtns } from './ate-terminar.js';
import { cardImagem } from './imagens.js';
import { markdownParaHtml, pensou, scrollEnd } from './markdown.js';
import { desenhaFixas } from './skills-tela.js';
const WELCOME =
  'Olá! Sou o **PocketCode AI**. Escolha um **repositório** no topo, marque arquivos na aba **Arquivos** e peça a mudança: eu gero o código com botões de **Commit** ou **Pull Request**.';
/* AV-035: com repositório já escolhido, a boas-vindas não manda escolher de novo */
const welcomeAtual = () =>
  estado.repo
    ? 'Olá! Sou o **PocketCode AI**, no repositório **' +
      (estado.repo.split('/')[1] || estado.repo) +
      '**' +
      (estado.branch ? ' (branch **' + estado.branch + '**)' : '') +
      '. Marque arquivos na aba **Arquivos** e peça a mudança: eu gero o código com botões de **Commit** ou **Pull Request**.'
    : WELCOME;
const WELCOME_FREE =
  'Olá! Este é o **Chat livre**: converse comigo sem GitHub. Para mexer num repositório, escolha um no topo.';
const FREESYS = [
  'Você é um assistente de IA prestativo. Responda em português do Brasil, de forma clara e objetiva. ',
  'Esta é uma conversa livre: não há repositório do GitHub conectado, você não tem acesso a arquivos e não pode enviar nada ao GitHub. ',
  'Não use blocos ```file:, ```patch: nem ```repo:. ',
  'Quando mostrar código, use blocos de código comuns (com o nome da linguagem) para o usuário copiar. ',
  'Quando o usuário pedir uma página, jogo, animação, visual ou cena 3D, entregue UM único arquivo HTML completo (HTML, CSS e JavaScript juntos) em um bloco ```html, para que o app mostre o botão Ver prévia. ',
  'Para pedidos que sejam jogos, use Phaser 3 como motor padrão quando nenhum outro motor for especificado. Respeite tecnologias alternativas explicitamente pedidas quando houver suporte; se não houver adaptador, explique a limitação sem trocar silenciosamente. Não aplique Phaser a páginas ou experiências que não sejam jogos. ',
  'Use bibliotecas só por CDN com versão fixa. Para three.js, use no <head> <script type="module"> com um importmap: ',
  '{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}} e depois import * as THREE from "three"; ',
  'faça o canvas ocupar a tela inteira. Tudo deve funcionar no celular com toque (botões na tela ou deslizar o dedo), sem depender de teclado.'
].join('');
let ultimaRespostaIa =
  -1; /* índice da última resposta da IA (md usa para saber qual mensagem está sendo continuada) */
/* HTML de uma mensagem do chat; o cont() (app3) usa direto para atualizar só a mensagem que está sendo continuada */
/* texto puro com as quebras de linha virando <br> */
const comQuebras = t =>
  String(t)
    .split('\n')
    .map((linha, n) => (n ? html`<br>${linha}` : linha));
/* 📋 Copiar em toda mensagem da IA e minha; ✏️ Editar e reenviar só nas que eu escrevi (não nas que o app mandou sozinho) */
const editavel = m => m.role === 'user' && !m.auto && (!m.show || /^\//.test(m.show));
/* Resposta da IA que é quase só um bloco de código: o Copiar do próprio bloco basta (não mostra dois botões de copiar) */
const soCodigo = m =>
  m.role === 'assistant' &&
  /```/.test(String(m.content || '')) &&
  String(m.content || '')
    .replace(/```[\s\S]*?(```|$)/g, '')
    .trim().length < 300;
const barraMsg = (m, i) =>
  html`<div class="mbar">${
    soCodigo(m)
      ? ''
      : html`<button class="mbt" data-a="msgcopy" data-i="${i}" aria-label="Copiar a mensagem">${ic('copiar')} Copiar</button>`
  }${
    editavel(m)
      ? html`<button class="mbt" data-a="msgedit" data-i="${i}"${estado.busy ? html` disabled` : ''}>${ic('editar')} Editar e reenviar</button>`
      : ''
  }</div>`;
function msgHtml(m, i, lastA) {
  if (m.role === 'assistant')
    return juntaHtml(
      m.th ? pensou(m.th, false, 'th-' + i) : '',
      markdownParaHtml(m.content, i),
      m.gimg ? cardImagem(m) : '',
      m.via
        ? html`<div class="hint">↪ Respondido por ${m.via} porque o provedor principal falhou.</div>`
        : '',
      m.cut && i === lastA
        ? html`<div class="hint">A resposta foi cortada antes de terminar.</div><button class="btn ai" data-a="cont"${estado.busy ? html` disabled` : ''}>▶ Continuar resposta</button>${estado.busy ? html`<div class="btn-motivo">A IA está respondendo. Aguarde para continuar.</div>` : ''}`
        : '',
      barraMsg(m, i)
    );
  if (m.role === 'user')
    return juntaHtml(
      html`<p>${comQuebras(m.show || m.content)}</p>`,
      m.img ? html`<div class="hint">📎 ${m.img} imagem(ns) enviada(s)</div>` : '',
      barraMsg(m, i)
    );
  if (m.role === 'info')
    return juntaHtml(
      html`<div class="hint">${comQuebras(m.content)}</div>`,
      actBtns(m),
      ateBtns(m, i)
    );
  return html`${m.content}`;
}
function desenhaChat() {
  desenhaFixas(); /* 📚 skills fixadas: cada chat tem as suas (só mexe na tela quando muda) */
  estado.cards = {};
  estado.blocosCodigo = [];
  const lastA = estado.chat.map(m => m.role).lastIndexOf('assistant');
  ultimaRespostaIa = lastA;
  $('#msgs').innerHTML = juntaHtml(
    html`<div class="who">PocketCode AI${(estado.free || estado.repo) && estado.listaChats.list.length > 1 ? ' · ' + chatName() : ''}</div>`,
    html`<div class="msg">${markdownParaHtml(estado.free ? WELCOME_FREE : welcomeAtual(), 'w')}</div>`,
    estado.chat.length
      ? ''
      : html`<div class="em em-conversa"><b>${estado.free ? 'Comece a conversa' : estado.repo ? 'Peça a primeira mudança' : 'Escolha um repositório no topo'}</b>${estado.free ? 'Escreva abaixo ou toque num atalho.' : estado.repo ? 'Marque arquivos em Arquivos se quiser dar contexto, ou só descreva o que quer.' : 'Depois é só descrever a mudança que você quer.'}</div>`,
    estado.chat.map(
      (m, i) =>
        html`<div class="msg ${m.role === 'user' ? 'user' : m.role === 'err' ? 'err' : ''}">${msgHtml(m, i, lastA)}</div>`
    ),
    estado.busy && !contLive && !actBz
      ? estado.live
        ? html`<div class="msg" id="live">${markdownParaHtml(estado.live, 'live')}</div>`
        : html`<div class="typing">pensando…</div>`
      : ''
  );
  scrollEnd();
}

export { WELCOME, WELCOME_FREE, FREESYS, ultimaRespostaIa, editavel, msgHtml, desenhaChat };
