/* Textos de boas-vindas e desenho do chat na tela (msgHtml, desenhaChat). */
import { $, chatName, esc, estado } from './base.js';
import { contLive } from './continuar-desfazer.js';
import { actBtns, actBz } from './github-actions.js';
import { ateBtns } from './ate-terminar.js';
import { cardImagem } from './imagens.js';
import { markdownParaHtml, pensou, scrollEnd } from './markdown.js';
const WELCOME = [
  'Olá! Sou o **PocketCode AI**, seu agente de código mobile-first.\n\nPara começar:\n- Toque no topo para escolher um **repositório e branch**\n',
  '- Marque arquivos na aba **Arquivos**\n- Peça uma alteração: eu gero o código com botões de **Commit** ou **Pull Request**\n',
  '\nAs chaves de API ficam no Cloudflare. No celular ficam só a senha do app, o histórico do chat e suas preferências.'
].join('');
const WELCOME_FREE = [
  'Olá! Este é o **Chat livre**: aqui você conversa comigo sem GitHub, sem arquivos e sem commits.\n',
  '\nPode perguntar, pedir ideias, textos ou explicações de código. ',
  'Se quiser que eu mexa em um repositório, toque no topo e escolha **↩ Voltar** ou outro repositório.'
].join('');
const FREESYS = [
  'Você é um assistente de IA prestativo. Responda em português do Brasil, de forma clara e objetiva. ',
  'Esta é uma conversa livre: não há repositório do GitHub conectado, você não tem acesso a arquivos e não pode enviar nada ao GitHub. ',
  'Não use blocos ```file:, ```patch: nem ```repo:. ',
  'Quando mostrar código, use blocos de código comuns (com o nome da linguagem) para o usuário copiar. ',
  'Quando o usuário pedir uma página, jogo, animação, visual ou cena 3D, entregue UM único arquivo HTML completo (HTML, CSS e JavaScript juntos) em um bloco ```html, para que o app mostre o botão Ver prévia. ',
  'Use bibliotecas só por CDN com versão fixa. Para three.js, use no <head> <script type="module"> com um importmap: ',
  '{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}} e depois import * as THREE from "three"; ',
  'faça o canvas ocupar a tela inteira. Tudo deve funcionar no celular com toque (botões na tela ou deslizar o dedo), sem depender de teclado.'
].join('');
let ultimaRespostaIa =
  -1; /* índice da última resposta da IA (md usa para saber qual mensagem está sendo continuada) */
/* HTML de uma mensagem do chat; o cont() (app3) usa direto para atualizar só a mensagem que está sendo continuada */
function msgHtml(m, i, lastA) {
  return m.role === 'assistant'
    ? (m.th ? pensou(m.th, false, 'th-' + i) : '') +
        markdownParaHtml(m.content, i) +
        (m.gimg ? cardImagem(m) : '') +
        (m.via
          ? '<div class="hint">↪ Respondido por ' +
            esc(m.via) +
            ' porque o provedor principal falhou.</div>'
          : '') +
        (m.cut && i === lastA
          ? '<div class="hint">A resposta foi cortada antes de terminar.</div><button class="btn ai" data-a="cont"' +
            (estado.busy ? ' disabled' : '') +
            '>▶ Continuar resposta</button>'
          : '')
    : m.role === 'user'
      ? '<p>' +
        esc(m.show || m.content).replace(/\n/g, '<br>') +
        '</p>' +
        (m.img ? '<div class="hint">📎 ' + m.img + ' imagem(ns) enviada(s)</div>' : '')
      : m.role === 'info'
        ? '<div class="hint">' +
          esc(m.content).replace(/\n/g, '<br>') +
          '</div>' +
          actBtns(m) +
          ateBtns(m, i)
        : esc(m.content);
}
function desenhaChat() {
  estado.cards = {};
  estado.blocosCodigo = [];
  const lastA = estado.chat.map(m => m.role).lastIndexOf('assistant');
  ultimaRespostaIa = lastA;
  $('#msgs').innerHTML =
    `<div class="who">PocketCode AI${(estado.free || estado.repo) && estado.listaChats.list.length > 1 ? ' · ' + esc(chatName()) : ''}</div>` +
    `<div class="msg">${markdownParaHtml(estado.free ? WELCOME_FREE : WELCOME, 'w')}</div>` +
    estado.chat
      .map(
        (m, i) =>
          `<div class="msg ${m.role === 'user' ? 'user' : m.role === 'err' ? 'err' : ''}">${msgHtml(m, i, lastA)}</div>`
      )
      .join('') +
    (estado.busy && !contLive && !actBz
      ? estado.live
        ? '<div class="msg" id="live">' + markdownParaHtml(estado.live, 'live') + '</div>'
        : '<div class="typing">pensando…</div>'
      : '');
  scrollEnd();
}

export { WELCOME, WELCOME_FREE, FREESYS, ultimaRespostaIa, msgHtml, desenhaChat };
