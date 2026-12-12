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
import { ateToggle, rAte } from './ate-terminar.js';
import { missaoToggle, rMissao } from './missao.js';
import { equipeToggle, rEquipe } from './equipe-agentes.js';
import { desenhaComandos } from './comandos.js';
import { desenhaFixas } from './skills-tela.js';
import { sheet } from './sheet.js';
import { TAMS, tamAtual } from './tamanhos.js';
import { NIVEIS_PENSAMENTO, nomePensamento, pensamentoAtual } from './pensamento.js';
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
  /* AV-003: provedor discreto, sem caixa alta nem "COM CHAVE" gastando a linha do modelo.
     Bloqueado sem sessão não é "sem chave": as chaves continuam no Cloudflare, falta entrar. */
  $('#pv').textContent = temChave
    ? (PROV[prefs.prov] || { n: 'IA' }).n
    : servidor.locked
      ? 'Bloqueado'
      : 'Sem chave';
  $('#pv-ok').textContent = '';
  /* AV-059: a pílula mostra a versão do modelo sem repetir o provedor da linha de cima
     ("gemini-3.1-flash-lite" cortava justamente a versão); nome completo no título/aria. */
  const modeloCompleto = model(),
    provNome = (PROV[prefs.prov] || { n: 'IA' }).n;
  $('#pm').textContent = modeloCompleto.replace(new RegExp('^' + prefs.prov + '[-/]', 'i'), '');
  $('#pill').title = provNome + ' · ' + modeloCompleto;
  $('#repoBtn').title = estado.free
    ? 'Chat livre, sem GitHub'
    : (estado.repo || 'Nenhum repositório') + (estado.branch ? ' · ' + estado.branch : '');
  /* AV-011: o selo do contexto muda com o contexto (código × conversa) */
  const selo = document.querySelector('#repoBtn .ic');
  if (selo) selo.innerHTML = estado.free ? ic('chat') : '&lt;&gt;';
  $('#pill').setAttribute(
    'aria-label',
    'Trocar a IA e o modelo. Agora: ' +
      (PROV[prefs.prov] || { n: 'IA' }).n +
      ', ' +
      model() +
      (temChave ? '' : servidor.locked ? ' (entre com a senha do app)' : ' (sem chave)')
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
  /* AV-012: contexto é botão com ícone e contagem; status só quando há algo a dizer */
  $('#cn').innerHTML = estado.free
    ? ''
    : html`${ic('pasta')} ${n ? n + (n === 1 ? ' arquivo' : ' arquivos') + ' no contexto' : 'Sem arquivos no contexto'}`;
  $('#cn').style.display = estado.free ? 'none' : '';
  const problema =
    servidor.ok === false
      ? 'Proxy offline'
      : servidor.locked
        ? 'Entre com a senha do app'
        : servidor.ai[prefs.prov] && (estado.free || servidor.github)
          ? ''
          : 'Configure em Ajustes';
  $('#ready').textContent = problema;
  $('#ready-wrap').hidden = !problema;
  $('#ready-dot').className = 'dot' + (servidor.ok === false ? ' no' : ' av');
  $('#agente-bar').hidden = estado.free;
  /* no Chat livre não há arquivos, atalhos de código nem plano */
  /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll('nav button[data-tab="files"]')
  ).forEach(b => (b.style.display = estado.free ? 'none' : ''));
  desenhaFixas();
  /* no Chat livre os atalhos de código e o Até terminar não valem: ficam Pensamento, Tamanho, os comandos seus e as skills */
  $('#chips')
    .querySelectorAll('button')
    .forEach(x => {
      x.style.display =
        estado.free &&
        x.id !== 'pensb' &&
        x.id !== 'tamb' &&
        x.id !== 'skb' &&
        !x.classList.contains('cmd') &&
        !x.classList.contains('skp')
          ? 'none'
          : '';
    });
  $('#ta').placeholder = estado.free ? 'Converse com a IA…' : 'Peça uma alteração…';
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
        ? 'Missão e Equipe de agentes precisam de um repositório e uma branch do GitHub.'
        : !servidor.github
          ? 'Equipe de agentes precisa do GitHub conectado (veja Ajustes).'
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
/* AV-004: Até terminar/Missão/Equipe moram na barra #agente-bar (index.html), fora
   da fileira de atalhos de texto — aqui só Tamanho, skills/comandos e textos. */
$('#chips').innerHTML = juntaHtml(
  html`<button id="pensb" data-a="pens"></button>`,
  html`<button id="tamb" data-a="tam"></button>`,
  CHIPS.map((c, i) => html`<button data-c="${i}">${c.split('|')[0]}</button>`)
);
/* AV-004: explicação curta de cada jeito de trabalhar, com o ativo marcado */
$('#agente-info').onclick = () => {
  const semRepo = !estado.repo || !estado.branch;
  sheet(
    'Como o agente trabalha',
    [
      {
        t: 'Até terminar',
        s: 'A IA trabalha em rodadas, faz commit sozinha numa branch de trabalho e abre um Pull Request no fim.',
        ic: ic('atualizar'),
        sel: !!prefs.ate,
        k: 'ate'
      },
      {
        t: 'Missão',
        s: 'A IA prepara um plano primeiro e só executa depois que você aprova.',
        ic: ic('alvo'),
        sel: !!prefs.missao,
        k: 'missao'
      },
      {
        t: 'Equipe de agentes',
        s: 'Especialistas que você escolhe analisam o pedido separadamente antes da resposta.',
        ic: ic('equipe'),
        sel: !!(prefs.equipeAgentes && prefs.equipeAgentes.length),
        k: 'equipe'
      },
      ...(semRepo ? [{ t: 'Precisa de repositório e branch do GitHub para ligar.', nop: 1 }] : [])
    ],
    it => {
      if (it.k === 'ate') ateToggle();
      else if (it.k === 'missao') missaoToggle();
      else if (it.k === 'equipe') equipeToggle();
    }
  );
};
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
    Object.entries(TAMS).map(([k, x]) => ({ t: x.n, s: x.s, sel: k === at, k })),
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
function desenhaBotaoPensamento() {
  const z = $('#pensb');
  if (!z) return;
  const nivel = pensamentoAtual(prefs);
  z.innerHTML = html`${ic('raio')} Pensamento: ${nomePensamento(nivel)}`;
  z.setAttribute(
    'aria-label',
    'Pensamento das IAs: ' + nomePensamento(nivel) + '. Toque para trocar'
  );
}
/* botão Pensamento: quanto a IA pensa antes de responder (pensamento.js). Vale para os próximos
   pedidos de conversa; teste de modelo e resumo automático ficam no automático. */
function escolherPensamento() {
  const at = pensamentoAtual(prefs);
  sheet(
    'Pensamento das IAs',
    Object.entries(NIVEIS_PENSAMENTO).map(([k, x]) => ({ t: x.n, s: x.s, sel: k === at, k })),
    it => {
      prefs.pensamento = it.k;
      salvar('pf', prefs);
      desenhaBotaoPensamento();
      ganchos.desenhaAjustes();
      toast(
        'Pensamento: ' +
          nomePensamento(it.k) +
          '. Vale para os próximos pedidos' +
          (it.k === 'auto' ? ' (o provedor decide).' : '.'),
        6000
      );
    }
  );
}
desenhaBotaoTamanho();
desenhaBotaoPensamento();
rAte();
rMissao();
rEquipe();
desenhaComandos();

export {
  desenhaCabecalho,
  abreAba,
  desenhaBotaoTamanho,
  escolherTamanho,
  desenhaBotaoPensamento,
  escolherPensamento
};
/* a base chama desenhaCabecalho por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.desenhaCabecalho = desenhaCabecalho;
