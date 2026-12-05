/* Cabeçalho (desenhaCabecalho), abas (abreAba), atalhos e botão 📐 Tamanho (desenhaBotaoTamanho). */
import {
  $,
  CHIPS,
  estado,
  ganchos,
  html,
  juntaHtml,
  model,
  prefs,
  PROV,
  salvar,
  servidor,
  toast
} from './base.js';
import { ic } from './icones.js';
import { rAte } from './ate-terminar.js';
import { rMissao } from './missao.js';
import { rEquipe } from './equipe-agentes.js';
import { desenhaComandos } from './comandos.js';
import { desenhaFixas } from './skills-tela.js';
import { sheet } from './sheet.js';
import { TAMS, tamAtual } from './tamanhos.js';
import { ctxInfo } from './aviso-contexto.js';
import { openBranches } from './branches.js';
import { grow } from './chat-envio.js';
import { desenhaListaChats } from './chats-lista.js';
import { scrollEnd } from './markdown.js';
import { desenhaAjustes } from './painel-apis.js';
function desenhaCabecalho() {
  $('#repoT').textContent = estado.free
    ? 'Chat livre'
    : estado.repo
      ? estado.repo.split('/')[1] || estado.repo
      : 'Escolher Repo';
  $('#brT').textContent = estado.free ? 'sem GitHub' : '⎇ ' + (estado.branch || 'sem branch');
  /* bolinha com texto ao lado (não só a cor): sem chave, a linha do provedor vira o aviso;
     com chave, o "COM CHAVE" some em tela estreita para o nome do modelo não sumir (CSS #pv-ok). */
  const temChave = !!servidor.ai[prefs.prov];
  $('#pv').textContent = temChave ? (PROV[prefs.prov] || { n: 'IA' }).n.toUpperCase() : 'SEM CHAVE';
  $('#pv-ok').textContent = temChave ? ' · COM CHAVE' : '';
  $('#pm').textContent = model();
  $('#pill').setAttribute(
    'aria-label',
    'Trocar a IA e o modelo. Agora: ' +
      (PROV[prefs.prov] || { n: 'IA' }).n +
      ', ' +
      model() +
      (temChave ? '' : ' (sem chave)')
  );
  $('#repoBtn').setAttribute(
    'aria-label',
    estado.free
      ? 'Trocar de repositório. Agora: Chat livre, sem GitHub'
      : 'Trocar de repositório ou branch. Agora: ' +
          (estado.repo || 'nenhum repositório') +
          ', ' +
          (estado.branch ? 'branch ' + estado.branch : 'sem branch')
  );
  $('#pdot').className = 'dot' + (temChave ? ' ok' : '');
  const n = estado.ctx.length;
  $('#cn').textContent = estado.free ? '' : '• ' + n + ' arq. no contexto';
  $('#ready').textContent =
    servidor.ok === false
      ? 'Proxy offline'
      : estado.free
        ? servidor.ai[prefs.prov]
          ? 'Chat livre pronto'
          : 'Configure em Ajustes'
        : servidor.ai[prefs.prov] && servidor.github
          ? 'Agente pronto'
          : 'Configure em Ajustes';
  /* no Chat livre não há arquivos, atalhos de código nem plano */
  /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll('nav button[data-tab="files"]')
  ).forEach(b => (b.style.display = estado.free ? 'none' : ''));
  desenhaFixas();
  /* no Chat livre os atalhos de código e o Até terminar não valem: ficam o Tamanho, os comandos seus e as skills */
  $('#chips')
    .querySelectorAll('button')
    .forEach(x => {
      x.style.display =
        estado.free &&
        x.id !== 'tamb' &&
        x.id !== 'skb' &&
        !x.classList.contains('cmd') &&
        !x.classList.contains('skp')
          ? 'none'
          : '';
    });
  $('#ta').placeholder = estado.free
    ? 'Converse com a IA…'
    : 'Peça uma alteração, novo arquivo ou revisão';
  ctxInfo();
  rMissao();
  rEquipe();
  /* Missão e Equipe desabilitados mostram o motivo visível abaixo dos atalhos (padrão .btn-motivo):
     no chip só cabe o nome, e o motivo estava só no nome acessível. No Chat livre os chips somem,
     e o motivo some junto (vazio some com .btn-motivo:empty). */
  const cm = $('#chips-motivo');
  if (cm)
    cm.textContent = estado.free
      ? ''
      : !estado.repo || !estado.branch
        ? '🎯 Missão e 🤝 Equipe de agentes precisam de um repositório e uma branch do GitHub.'
        : !servidor.github
          ? '🤝 Equipe de agentes precisa do GitHub conectado (veja Ajustes).'
          : '';
  ganchos.cabecalhoModo();
}
$('#brT').onclick = e => {
  e.stopPropagation();
  openBranches();
};
$('#cn').onclick = () => abreAba('files');

/* Abas */
function abreAba(n) {
  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('nav button')).forEach(
    x => {
      const on = x.dataset.tab === n;
      x.classList.toggle('on', on);
      if (on) x.setAttribute('aria-current', 'page');
      else x.removeAttribute('aria-current');
    }
  );
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + n));
  if (n === 'chat') scrollEnd();
  if (n === 'chats') desenhaListaChats();
  if (n === 'set') desenhaAjustes(); /* atualiza o painel de teste das IAs */
  ganchos.abaAberta(n); /* abas do Vídeo e da Mídia (modos.js) */
}
/** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('nav button')).forEach(
  b => (b.onclick = () => abreAba(b.dataset.tab))
);
$('#chips').innerHTML = juntaHtml(
  html`<button id="tamb" data-a="tam"></button><button id="ateb" data-a="ate" aria-pressed="false"></button><button id="missaob" data-a="missao" aria-pressed="false"></button><button id="equipeb" data-a="equipe" aria-pressed="false"></button>`,
  CHIPS.map((c, i) => html`<button data-c="${i}">${c.split('|')[0]}</button>`)
);
$('#chips').onclick = e => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  $('#ta').value = CHIPS[b.dataset.c].split('|')[1];
  grow();
  $('#ta').focus();
};
function desenhaBotaoTamanho() {
  const z = $('#tamb');
  z.innerHTML = html`${ic('expandir')} Tamanho: ${TAMS[tamAtual()].n}`;
  z.setAttribute('aria-label', 'Tamanho dos apps: ' + TAMS[tamAtual()].n + '. Toque para trocar');
}
/* botão 📐: escolhe o tamanho dos apps que a IA cria (tamanhos.js). Vale para os próximos pedidos. */
function escolherTamanho() {
  const at = tamAtual();
  sheet(
    'Tamanho dos apps que a IA cria',
    Object.entries(TAMS).map(([k, x]) => ({ t: (k === at ? '✓ ' : '') + x.n, s: x.s, k })),
    it => {
      prefs.tam = it.k;
      salvar('pf', prefs);
      desenhaBotaoTamanho();
      ganchos.desenhaAjustes();
      toast(
        'Tamanho dos apps: ' +
          TAMS[it.k].n +
          '. Vale para os próximos pedidos' +
          (it.k === 'livre' ? ' (a IA decide).' : '.'),
        6000
      );
    }
  );
}
desenhaBotaoTamanho();
rAte();
rMissao();
rEquipe();
desenhaComandos();

export { desenhaCabecalho, abreAba, desenhaBotaoTamanho, escolherTamanho };
/* a base chama desenhaCabecalho por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.desenhaCabecalho = desenhaCabecalho;
