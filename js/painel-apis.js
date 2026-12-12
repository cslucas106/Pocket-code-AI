/* Aba Ajustes: resumo (conexão, GitHub, IA ativa), grupos que abrem (IAs e modelos, Como o agente trabalha, Dados e backup, Avançado),
   painel de teste das IAs e botão Atualizar app. */
import { sessoesHtml } from './senha.js';
import { usoHtml } from './uso-cf.js';
import {
  $,
  ERRS,
  estado,
  ganchos,
  html,
  juntaHtml,
  logErr,
  offMsg,
  prefs,
  PROV,
  servidor,
  TELMAX,
  telSum,
  tokExp,
  versaoTxt
} from './base.js';
import { ic } from './icones.js';
import { cacheChats, CHATLS, CHATPER, chatPronto, chatProtHtml } from './armazem-chats.js';
import { geradorTxt } from './imagens.js';
import { skillsDaArvore } from './skills.js';
import { TAMS, tamAtual } from './tamanhos.js';
import { NIVEIS_PENSAMENTO, nomePensamento, pensamentoAtual } from './pensamento.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { pergunta } from './dialogos.js';
import { AUTENTICACOES_IA, FORMATOS_IA, hostDe, hostLib } from './ias-personalizadas.js';
import { candidatosReserva } from './central-ia.js';
import { gerenciarConectores } from './conectores-ui.js';

async function appReload() {
  if (
    estado.busy &&
    !(await pergunta('A IA ainda está respondendo. Atualizar agora corta a resposta. Continuar?', {
      sim: 'Atualizar mesmo assim',
      perigo: true
    }))
  )
    return;
  location.reload();
}
document.addEventListener('click', e => {
  if (/** @type {HTMLElement} */ (e.target).closest('[data-a="reload"]')) appReload();
});
/* Painel de teste das IAs (Etapa 1): resumo por modelo a partir de estado.telemetria. Tudo passa por html`` (escapado). */
const telSeg = ms => (ms == null ? '–' : (ms / 1000).toFixed(1).replace('.', ',') + ' s');
const TELERR = {
  cota: 'cota',
  tempo: 'tempo esgotado',
  vazia: 'resposta vazia',
  chave: 'chave/permissão',
  servidor: 'servidor',
  pedido: 'pedido recusado',
  outro: 'outro'
};
/* Últimos erros escondidos (logErr, base.js) e espaço usado no localStorage. Devolve só o miolo (o título fica no grupo Avançado). */
function lsKb() {
  let kb = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      kb += (k.length + (localStorage.getItem(k) || '').length) * 2;
    }
  } catch {}
  return Math.round(kb / 1024);
}
function errsHtml() {
  const kb = lsKb(),
    pc = Math.min(100, Math.round((kb / 5120) * 100));
  const hh = t =>
    new Date(t).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  const li = ERRS.filter(e => e && typeof e === 'object')
    .slice()
    .reverse()
    .map(
      e =>
        html`<div class="hint" style="margin:6px 0"><b>${hh(e.t)}</b> · ${e.w || ''}<br><code>${e.m || ''}</code></div>`
    );
  return juntaHtml(
    html`<div class="hint">Falhas que o app não mostra na tela (ex.: não conseguiu apagar uma branch). `,
    html`Espaço usado no localStorage (preferências${CHATLS ? ' e chats' : ''}): <b style="color:${pc >= 80 ? 'var(--danger)' : 'inherit'}">`,
    html`${kb} KB de ~5.000 KB (${pc}%)</b>${pc >= 80 ? '. Perto do limite: exporte o backup e apague chats antigos.' : '.'}</div>`,
    li.length ? li : html`<div class="hint">Nenhum erro registrado.</div>`,
    ERRS.length
      ? html`<button class="btn gh2" data-a="errclr" style="width:100%;margin:10px 0 0">Limpar lista</button>`
      : ''
  );
}
function telHtml() {
  const real = estado.telemetria.filter(x => x.k !== 'teste').length,
    tst = estado.telemetria.length - real,
    sm = telSum(estado.telemetria);
  const cards = sm.map(x => {
    const er = Object.entries(x.err)
      .map(([t, n]) => (TELERR[t] || t) + ' ' + n)
      .join(', ');
    const ex = [];
    if (x.cut) ex.push('cortadas ' + x.cut);
    if (x.pi) ex.push('pensamento ignorado pelo provedor ' + x.pi + 'x');
    if (x.paN) ex.push('patch bateu ' + x.paOk + '/' + x.paN);
    if (x.vN)
      ex.push(
        'verificação passou ' +
          x.vOk +
          '/' +
          x.vN +
          ' (' +
          (x.cor / x.vN).toFixed(1).replace('.', ',') +
          ' correção/entrega)'
      );
    return juntaHtml(
      html`<div class="hint" style="margin-top:10px"><b>${x.p}</b> · <code>${x.m}</code>`,
      html`<br>${x.n} resposta(s) · sucesso <b>${x.rate}%</b> · 1º texto ${telSeg(x.m1)} · total ${telSeg(x.mt)} <small>`,
      html`(medianas)</small>${er ? html`<br>erros: ${er}` : ''}${ex.length ? html`<br>${ex.join(' · ')}` : ''}</div>`
    );
  });
  const ultimas = estado.telemetria
    .filter(x => x.k !== 'teste')
    .slice(-8)
    .reverse()
    .map(x => {
      const partes = [
        'pensamento ' + nomePensamento(x.pn || 'auto'),
        x.mt ? 'teto ' + Number(x.mt).toLocaleString('pt-BR') + ' tokens' : '',
        x.pc ? Math.round(x.pc / 100) / 10 + ' mil caracteres pensando' : '',
        x.fr ? 'fim: ' + x.fr : '',
        x.pi ? 'parâmetro de pensamento ignorado' : '',
        x.e ? 'erro: ' + (TELERR[x.e] || x.e) : x.c ? 'cortada' : 'ok'
      ].filter(Boolean);
      return html`<div class="hint" style="margin:6px 0"><b>${x.p}</b> · <code>${x.m}</code><br>${partes.join(' · ')}</div>`;
    });
  const semReg = estado.telemetria.length ? '' : html` disabled`;
  return juntaHtml(
    html`<div class="hint">Cada resposta do chat é registrada <b>só neste aparelho</b> (provedor, modelo, tempos, tipo de erro, se foi cortada, se o patch bateu e o resultado da autoverificação; `,
    html`nunca o texto do chat nem as chaves). Ficam os últimos ${TELMAX} registros e nada vai para o backup nem para fora. `,
    html`Sucesso = respondeu sem erro e sem cortar. Respostas paradas por você e testes de modelo não entram nas contas${tst ? ' (' + tst + ' teste(s) guardado(s))' : ''}.</div>`,
    cards.length
      ? cards
      : html`<div class="hint" style="margin-top:10px">Ainda não há respostas registradas. Use o chat e volte aqui.</div>`,
    ultimas.length
      ? juntaHtml(
          html`<div class="hint" style="margin-top:12px"><b>Últimas respostas</b> (pensamento, teto e motivo do fim de cada tentativa)</div>`,
          ultimas
        )
      : '',
    html`<button class="btn gh2" data-a="telexp" style="width:100%;margin:10px 0 0"${semReg}>⬇️ Exportar registros (.json)</button>`,
    html`<button class="btn gh2" data-a="telclr" style="width:100%;margin:10px 0 0"${semReg}>${ic('lixo')} Limpar registros</button>`,
    semReg ? html`<div class="btn-motivo">Sem registros para exportar ou limpar ainda.</div>` : ''
  );
}
/* Peças da aba Ajustes.
   Grupos e linhas que abrem são <details>; quais estão abertos fica em ABERTOS, porque desenhaAjustes redesenha a aba inteira muitas vezes
   (troca de provedor, token, chats…) e sem isso tudo fecharia a cada toque. */
const ABERTOS = new Set();
let buscaAjustes = '';
$('#st').addEventListener(
  'toggle',
  e => {
    const g = e.target.dataset && e.target.dataset.g;
    if (!g) return;
    if (e.target.open) ABERTOS.add(g);
    else ABERTOS.delete(g);
  },
  true
);
const abre = g => (ABERTOS.has(g) ? html` open` : '');
const CHEV = html`<svg class="aj-chev" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>`;
/* grupo: ícone, título, resumo de uma linha e o conteúdo */
const grupo = (g, ic, t, res, miolo) =>
  juntaHtml(
    html`<details class="aj-g" data-g="${g}"${abre(g)}><summary><span class="aj-ic" aria-hidden="true">`,
    html`${ic}</span><span class="aj-tt"><b>${t}</b><small>${res}</small></span>${CHEV}</summary>`,
    html`<div class="aj-in">${miolo}</div></details>`
  );
/* linha que abre por dentro de um grupo (Teste das IAs, Últimos erros, Como configurar) */
const sub = (g, t, res, miolo) =>
  juntaHtml(
    html`<details class="aj-sub" data-g="${g}"${abre(g)}><summary><span class="aj-tt"><b>`,
    html`${t}</b>${res ? html`<small>${res}</small>` : ''}</span>${CHEV}</summary><div class="aj-sin">`,
    html`${miolo}</div></details>`
  );
/* interruptor: on = ligado; a = ação já tratada em cliques.js (só inverte a preferência) */
const chave = (a, on, t, dica) =>
  juntaHtml(
    html`<div class="aj-row"><span class="aj-tt"><b>${t}</b><small>${dica}</small></span>`,
    html`<button class="aj-sw" role="switch" aria-checked="${on}" aria-label="${t}" data-a="${a}">`,
    html`</button></div>`
  );
const ponto = ok =>
  html`<span class="dot${ok === true ? ' ok' : ok === 'av' ? ' av' : ok === false ? ' no' : ''}" aria-hidden="true"></span>`;
const lig = on => (on ? 'ligada' : 'desligada');

/* card de um provedor: ativo (borda roxa), com chave (Usar) ou sem chave (tracejado, como ligar).
   Nome e modelo ocupam a linha toda (modelo numa linha só, com … e o nome completo no title); os botões ficam numa linha própria embaixo,
   para um modelo de nome enorme (ex.: nvidia/nemotron-3-ultra-550b-a55b) não ser espremido letra por letra. */
function provCard(k, p) {
  const bloqueado = !!servidor.locked,
    tem = !!servidor.ai[k],
    ativo = k === prefs.prov,
    mod = prefs.models[k] || p.m;
  const acoes = [];
  /* data-a (cliques.js) ou data-x (IAs personalizadas, ias-personalizadas.js): o nome do atributo é fixo, nunca vem de fora */
  const acao = valor => (p.c ? html` data-x="${valor}"` : html` data-a="${valor}"`);
  if (tem) acoes.push(html`<button class="aj-lk"${acao('models')} data-p="${k}">Modelos</button>`);
  if (tem && !ativo)
    acoes.push(html`<button class="aj-lk aj-pri"${acao('use')} data-p="${k}">Usar</button>`);
  if (!tem && !p.c && !bloqueado)
    acoes.push(html`<a class="aj-lk" href="${p.u}" target="_blank" rel="noopener">Como ligar</a>`);
  if (p.c)
    acoes.push(html`<button class="aj-lk aj-ruim" data-x="delai" data-p="${k}">Remover</button>`);
  const extra = [];
  if (bloqueado && !tem)
    extra.push(html`Entre com a senha do app para ver e usar as chaves já configuradas.`);
  else if (!tem)
    extra.push(
      p.c
        ? html`Falta o segredo <code>${p.e}</code> no Cloudflare.`
        : html`Chave grátis; salve como <code>${p.e}</code> no Cloudflare.`
    );
  if (p.c) {
    const fmt = FORMATOS_IA[p.f] || FORMATOS_IA.openai;
    extra.push(
      html`Formato ${fmt.n} · ${(AUTENTICACOES_IA[p.a || fmt.a] || AUTENTICACOES_IA.bearer).t}`
    );
    if (!hostLib(p.url))
      extra.push(
        html`<span style="color:var(--danger)">Domínio ${hostDe(p.url)} não liberado: crie a variável CUSTOM_HOSTS no Cloudflare com esse domínio.</span>`
      );
  }
  return juntaHtml(
    html`<div class="aj-prov${ativo ? ' ativo' : ''}${tem ? '' : ' sem'}"><div class="aj-pl">`,
    html`${ponto(tem || null)}<span class="aj-tt"><b>${p.n}${ativo ? html` <em>ativo</em>` : ''}</b>`,
    html`<code class="aj-mod" title="${mod}">${mod}</code></span></div>`,
    extra.length
      ? html`<div class="hint">${extra.map((e, n) => html`${n ? ' ' : ''}${e}`)}</div>`
      : '',
    html`<div class="aj-acts">${acoes}</div></div>`
  );
}

function desenhaAjustes() {
  try {
    desenhaAjustesMiolo();
  } catch (e) {
    /* Ajustes nunca pode ficar em branco: se algo salvo no aparelho quebrar o desenho,
       mostra o caminho de volta (entrar com a senha / atualizar) em vez de tela vazia. */
    logErr('desenhar Ajustes', e);
    $('#st').innerHTML = juntaHtml(
      html`<div class="aj-top"><h2>Ajustes <small class="aj-ver">${versaoTxt()}</small></h2></div>`,
      html`<div class="aj-card"><div class="aj-row"><span class="aj-tt"><b>Conexão</b><small>${servidor.locked ? 'Entre com a senha do app para voltar a usar as chaves já configuradas.' : 'Algo salvo neste aparelho atrapalhou esta tela. Atualizar o app costuma resolver; seus chats continuam.'}</small></span>`,
      html`<button class="aj-lk aj-pri" data-a="pw">Entrar</button></div>`,
      html`<div class="hint">Detalhe do erro: <code>${String((e && e.message) || e || 'erro').slice(0, 200)}</code></div>`,
      html`<button class="aj-row aj-ir" data-a="reload"><span class="aj-tt"><b>Atualizar app</b><small>carrega a versão nova; os chats continuam</small></span>${CHEV}</button></div>`
    );
  }
}
function desenhaAjustesMiolo() {
  const off = servidor.ok === false || servidor.locked,
    ia = PROV[prefs.prov],
    iaOk = !!servidor.ai[prefs.prov];
  const segr = [
    servidor.senhaCurta
      ? 'A APP_PASSWORD tem menos de 16 caracteres: troque por uma frase longa no Cloudflare e faça novo deploy (senha curta é o que deixa adivinhar).'
      : '',
    servidor.session && servidor.segredoSessao && servidor.segredoSessao !== 'ok'
      ? servidor.segredoSessao === 'curto'
        ? 'O SESSION_SECRET tem menos de 32 caracteres e foi ignorado. Use um texto aleatório maior.'
        : 'Recomendado: crie o segredo SESSION_SECRET (texto aleatório com 32 ou mais caracteres) no Cloudflare e faça novo deploy.'
      : ''
  ]
    .filter(Boolean)
    .join(' ');
  const conTxt = off
    ? offMsg()
    : servidor.protected
      ? 'Protegida por senha' + (servidor.session ? ' · sessão ativa' : ' · sem sessão')
      : 'Sem senha: defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy';
  const conOk = off ? false : servidor.protected && !segr ? true : 'av';
  const modAtivo = ia ? prefs.models[prefs.prov] || ia.m : '';
  const resumo = juntaHtml(
    html`<div class="aj-card">
<div class="aj-row">${ponto(conOk)}<span class="aj-tt"><b>`,
    html`Conexão</b><small>${conTxt}</small></span>${!servidor.session && servidor.ok !== false ? html`<button class="aj-lk aj-pri" data-a="pw">Entrar</button>` : ''}</div>`,
    html`${segr ? html`<div class="hint" style="color:var(--warning)">${segr}</div>` : ''}
<div class="aj-row">`,
    html`${ponto(!!servidor.github)}<span class="aj-tt"><b>GitHub</b><small>${servidor.github ? 'Conectado' : servidor.locked ? 'Entre com a senha do app para ver a conexão' : 'Falta conectar: adicione o segredo GITHUB_TOKEN no Cloudflare'}</small>`,
    html`</span>${servidor.github ? html`<button class="aj-lk" data-a="testgh">Testar</button>` : ''}</div>`,
    html`${tokExp()}
<div class="aj-row">${ponto(iaOk)}<span class="aj-tt"><b>IA ativa</b>`,
    html`<small>${ia ? ia.n + (iaOk ? (ia.c && ia.a === 'none' ? ' · sem autenticação' : ' · com chave') : servidor.locked ? ' · entre com a senha do app' : ' · sem chave') : 'nenhuma'}</small>${ia ? html`<code class="aj-mod" title="${modAtivo}">${modAtivo}</code>` : ''}</span>`,
    html`</div></div>`
  );

  const lista = Object.entries(PROV),
    prontas = lista.filter(([k]) => servidor.ai[k]).length;
  const outros = Object.keys(PROV)
    .filter(k => servidor.ai[k] && k !== prefs.prov)
    .map(k => PROV[k].n)
    .join(', ');
  const gIas = grupo(
    'ias',
    ic('raio'),
    'IAs e modelos',
    servidor.locked
      ? 'entre com a senha do app para ver as chaves'
      : `${prontas} de ${lista.length} prontas · central ${lig(prefs.auto !== false)}`,
    juntaHtml(
      lista.map(([k, p]) => provCard(k, p)),
      chave(
        'auto',
        prefs.auto !== false,
        'Central inteligente de reservas',
        'Modo híbrido: mantém a IA escolhida como principal e ordena alternativas por sucesso, velocidade, testes e contexto. Tenta as reservas enquanto ainda não chegou texto; mensagens com imagem não trocam.'
      ),
      (() => {
        const sugestao = candidatosReserva({
          provedores: PROV,
          disponiveis: servidor.ai,
          atual: prefs.prov,
          prefs,
          telemetria: estado.telemetria
        })[0];
        return sugestao
          ? html`<div class="hint">Reserva recomendada: <b>${sugestao.nome}</b> · <code>${sugestao.modelo}</code>. Base: ${sugestao.base}${sugestao.n ? ' · ' + sugestao.sucesso + '% de sucesso em ' + sugestao.n + ' resposta(s)' : ''}${sugestao.primeiroTexto != null ? ' · primeiro texto em ' + telSeg(sugestao.primeiroTexto) : ''}.</div>`
          : html`<div class="hint">Ainda não há outra IA com chave e modelo disponível para servir de reserva.</div>`;
      })(),
      html`<div class="aj-bts"><button class="btn gh2" data-x="addai">${ic('mais')} Adicionar outra IA</button>`,
      iaOk
        ? ia && ia.c
          ? html`<button class="btn gh2" data-x="models" data-p="${prefs.prov}">${ic('check')} Testar modelos</button>`
          : html`<button class="btn gh2" data-a="models" data-p="${prefs.prov}">${ic('check')} Testar modelos</button>`
        : '',
      html`</div>`,
      html`<div class="hint">Outra IA: formatos OpenAI (DeepSeek, xAI, Mistral, Ollama…), Anthropic, Gemini e Cohere. `,
      html`A chave fica como segredo no Cloudflare, nunca neste app.</div>`
    )
  );

  const tam = TAMS[tamAtual()].n;
  const gAg = grupo(
    'agente',
    ic('ajustes'),
    'Como o agente trabalha',
    `Leitura ${lig(prefs.ler !== false)} · autoverificação ${lig(prefs.chk !== false)} · ${tam}`,
    juntaHtml(
      chave(
        'lerauto',
        prefs.ler !== false,
        'Leitura automática de arquivos',
        'A IA pede os arquivos que precisa ler (até 3 rodadas; cada uma gasta cota). Desligada, só vê os marcados.'
      ),
      chave(
        'skauto',
        !!prefs.skAuto,
        'Enviar skills sem perguntar',
        'Quando a IA pede para ler uma skill, o app pergunta quais enviar. Ligado, envia todas direto.'
      ),
      chave(
        'chkauto',
        prefs.chk !== false,
        'Autoverificação da prévia',
        'Roda o app escondido e pede correção se der erro ao abrir (até 2; cada uma gasta cota).'
      ),
      chave(
        'resauto',
        prefs.res !== false,
        'Resumo automático de conversa longa',
        'A IA só vê as últimas 20 mensagens. Passou disso, o app resume o começo e manda junto (1 resposta a mais a cada ~3 mensagens).'
      ),
      html`<button class="aj-row aj-ir" data-a="tam"><span class="aj-tt"><b>Tamanho dos apps</b>`,
      html`<small>${tam} · ${TAMS[tamAtual()].s}</small></span>${CHEV}</button>`,
      html`<button class="aj-row aj-ir" data-a="pens"><span class="aj-tt"><b>${ic('raio')} Pensamento das IAs</b>`,
      html`<small>${nomePensamento(pensamentoAtual(prefs))} · ${NIVEIS_PENSAMENTO[pensamentoAtual(prefs)].s}</small></span>${CHEV}</button>`,
      html`<button class="aj-row aj-ir" data-a="skills"><span class="aj-tt"><b>${ic('livro')} Gerenciar skills</b>`,
      html`<small>${estado.free || !estado.repo ? 'minhas skills (valem em todos os modos)' : skillsDaArvore().length + ' neste repositório + minhas skills · a IA lê quando o pedido tem a ver'}</small></span>${CHEV}</button>`,
      html`<button class="aj-row aj-ir" data-a="imgger"><span class="aj-tt"><b>Gerador de imagens</b>`,
      html`<small>${geradorTxt()}</small></span>${CHEV}</button>`
    )
  );

  const porDono = new Map();
  if (chatPronto)
    for (const k of cacheChats.keys()) {
      const dono = k.replace(/^chat:/, '').split('#')[0];
      porDono.set(dono, (porDono.get(dono) || 0) + 1);
    }
  const detalheChats = [...porDono.entries()]
    .map(([dono, n]) => (dono === '_livre' ? 'Chat livre' : dono.split('/')[1] || dono) + ': ' + n)
    .join(' · ');
  const nch = chatPronto ? cacheChats.size : '…',
    nchTxt = nch === '…' ? '…' : nch === 1 ? '1 chat' : nch + ' chats',
    prot =
      CHATPER === 'sim'
        ? 'ativa'
        : CHATPER === 'nao'
          ? 'padrão'
          : CHATPER === 'sem'
            ? 'não há'
            : '…';
  const gDados = grupo(
    'dados',
    ic('salvar'),
    'Dados e backup',
    `${nchTxt} · proteção: ${prot}`,
    juntaHtml(
      html`<div class="aj-stats"><div><b>${nch}</b><small>Chats no aparelho</small></div><div>`,
      html`<b style="color:${CHATPER === 'sim' ? 'var(--brand)' : CHATPER === 'nao' ? 'var(--warning)' : 'inherit'}">`,
      html`${prot}</b><small>Proteção</small></div></div>`,
      detalheChats ? html`<div class="hint">Chats por lugar: ${detalheChats}.</div>` : '',
      html`<div class="hint">Os chats ficam <b>só neste aparelho</b> (${!chatPronto ? 'carregando…' : CHATLS ? html`<b style="color:var(--warning)">no localStorage, porque o IndexedDB não abriu neste navegador (modo privado?): limite de ~5 MB</b>` : 'no IndexedDB do navegador, sem o limite de 5 MB'}). `,
      html`Limpar os dados do navegador apaga tudo: faça backup.${chatPronto ? chatProtHtml() : ''}</div>`,
      html`<div class="aj-bts"><button class="btn gh" data-a="bkexp">⬇️ Exportar backup</button>`,
      html`<button class="btn gh2" data-a="bkimp">⬆️ Importar</button></div><div class="hint">`,
      html`O arquivo .json vai para Downloads. Não inclui senha nem chaves.</div>`
    )
  );

  const gCon = grupo(
    'conectores',
    ic('nuvem'),
    'Central de APIs',
    servidor.conectores
      ? 'Ligada' +
          (servidor.limiteAtomico ? ' · limite de uso exato' : ' · limite de uso aproximado')
      : 'Falta ligar (segredo KV CONNECTORS no Cloudflare)',
    juntaHtml(
      html`<div class="hint">Aprove conectores por projeto, escolha operações e decida se o uso será privado ou público. Projetos publicados usam um token de visitante por projeto, gerado na aprovação. Nesta versão, Open-Meteo é a primeira integração disponível; conectores com segredos e escrita continuam bloqueados no gateway público.</div>`,
      html`<button class="btn gh2" data-a="conectores" style="width:100%">Gerenciar aprovações</button>`
    )
  );

  const gAv = grupo(
    'avancado',
    ic('ferramenta'),
    'Avançado',
    'GitHub Actions, teste das IAs, erros' + (ERRS.length ? ' (' + ERRS.length + ')' : ''),
    juntaHtml(
      chave(
        'actauto',
        prefs.act !== false,
        'Verificação por GitHub Actions',
        'Aparece no card do Pull Request quando a IA sugerir. Exige permissões Actions e Workflows no token.'
      ),
      prefs.act !== false
        ? juntaHtml(
            chave(
              'actfixauto',
              prefs.actfix === true,
              'Correção automática pela IA',
              'Se a verificação falhar, manda o erro à IA sozinho (até 2 por branch; gasta cota).'
            ),
            html`<button class="btn gh2" data-a="wfmake">${ic('arquivo')} Criar workflow modelo</button>`
          )
        : '',
      sub(
        'tel',
        'Teste das IAs',
        estado.telemetria.length ? estado.telemetria.length + ' registro(s)' : 'sem registros',
        telHtml()
      ),
      sub('erros', 'Últimos erros', ERRS.length ? ERRS.length + ' erro(s)' : 'nenhum', errsHtml()),
      sub(
        'como',
        'Como configurar',
        '',
        juntaHtml(
          html`<div class="hint">Cloudflare → Workers e Pages → seu projeto → Configurações → Variáveis e segredos. Adicione as chaves como <b>`,
          html`Secret</b> e faça um novo deploy. Defina também <code>APP_PASSWORD</code> com uma senha longa: `,
          html`é ela que protege o app. O workflow de verificação fica em <code>`,
          html`.github/workflows/pocketcode.yml</code>; repositório público não gasta minutos, o privado tem cota mensal grátis.</div>`
        )
      ),
      sub(
        'usocf',
        'Uso da Cloudflare (neurons hoje)',
        servidor.uso ? 'ver' : 'precisa de 2 segredos',
        usoHtml(!!servidor.uso)
      ),
      servidor.session
        ? juntaHtml(
            sub(
              'sessoes',
              'Aparelhos conectados',
              servidor.sessoes ? 'ver e encerrar' : 'precisa do KV LOCK',
              sessoesHtml(!!servidor.sessoes)
            ),
            html`<button class="btn aj-sair" data-a="logout">Sair deste aparelho</button>`
          )
        : ''
    )
  );

  /* AV-019: guia e atualizar saem do topo e viram itens no fim da lista */
  $('#st').innerHTML = juntaHtml(
    html`<div class="aj-top"><h2>Ajustes <small class="aj-ver" title="Versão do app (o que mudou: CHANGELOG.md)">${versaoTxt()}</small></h2></div>`,
    html`<div class="aj-busca"><input type="search" id="aj-q" aria-label="Buscar nos Ajustes" placeholder="Buscar nos Ajustes…" value="${buscaAjustes}"></div>`,
    resumo,
    gIas,
    gCon,
    gAg,
    gDados,
    gAv,
    html`<div class="aj-card aj-fim"><button class="aj-row aj-ir" data-a="guia"><span class="aj-tt"><b>Ver guia de início</b><small>os 6 modos explicados</small></span>${CHEV}</button>`,
    html`<button class="aj-row aj-ir" data-a="reload"><span class="aj-tt"><b>Atualizar app</b><small>carrega a versão nova; os chats continuam</small></span>${CHEV}</button></div>`,
    html`<p class="hint aj-sem" hidden>Nenhum ajuste com esse nome.</p>`
  );
  const campoBusca = /** @type {HTMLInputElement} */ ($('#aj-q'));
  const aplicaBusca = () => {
    buscaAjustes = campoBusca.value;
    const q = buscaAjustes
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    let algum = false;
    document.querySelectorAll('#st .aj-card, #st .aj-g').forEach(el => {
      const txt = (el.textContent || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const casa = !q || txt.includes(q);
      /** @type {HTMLElement} */ (el).hidden = !casa;
      if (casa) algum = true;
      if (q && casa && el.tagName === 'DETAILS') /** @type {HTMLDetailsElement} */ (el).open = true;
    });
    const sem = document.querySelector('#st .aj-sem');
    if (sem) /** @type {HTMLElement} */ (sem).hidden = algum;
  };
  campoBusca.oninput = aplicaBusca;
  if (buscaAjustes) aplicaBusca();
  desenhaCabecalho();
}

export { appReload, telSeg, TELERR, errsHtml, telHtml, desenhaAjustes };
/* a base chama desenhaAjustes por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.desenhaAjustes = desenhaAjustes;
