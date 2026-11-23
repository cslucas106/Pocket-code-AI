/* Aba Ajustes: resumo (conexão, GitHub, IA ativa), grupos que abrem (IAs e modelos, Como o agente trabalha, Dados e backup, Avançado),
   painel de teste das IAs e botão Atualizar app. */
import { sessoesHtml } from './senha.js';
import {
  $,
  ERRS,
  PROV,
  servidor,
  TELMAX,
  esc,
  estado,
  ganchos,
  offMsg,
  prefs,
  telSum,
  tokExp,
  versaoTxt
} from './base.js';
import { cacheChats, CHATLS, CHATPER, chatPronto, chatProtHtml } from './armazem-chats.js';
import { TAMS, tamAtual } from './tamanhos.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { pergunta } from './dialogos.js';
import { AUTENTICACOES_IA, FORMATOS_IA, hostDe, hostLib } from './ias-personalizadas.js';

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
/* Painel de teste das IAs (Etapa 1): resumo por modelo a partir de estado.telemetria. Tudo passa por esc(). */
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
      const k = localStorage.key(i);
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
  const li = ERRS.slice()
    .reverse()
    .map(
      e =>
        `<div class="hint" style="margin:6px 0"><b>${esc(hh(e.t))}</b> · ${esc(e.w)}<br><code>${esc(e.m)}</code></div>`
    )
    .join('');
  return (
    `<div class="hint">Falhas que o app não mostra na tela (ex.: não conseguiu apagar uma branch). ` +
    `Espaço usado no localStorage (preferências${CHATLS ? ' e chats' : ''}): <b style="color:${pc >= 80 ? 'var(--r)' : 'inherit'}">` +
    `${kb} KB de ~5.000 KB (${pc}%)</b>${pc >= 80 ? '. Perto do limite: exporte o backup e apague chats antigos.' : '.'}</div>` +
    `${li || '<div class="hint">Nenhum erro registrado.</div>'}${ERRS.length ? '<button class="btn gh2" data-a="errclr" style="width:100%;margin:10px 0 0">Limpar lista</button>' : ''}`
  );
}
function telHtml() {
  const real = estado.telemetria.filter(x => x.k !== 'teste').length,
    tst = estado.telemetria.length - real,
    sm = telSum(estado.telemetria);
  const cards = sm
    .map(x => {
      const er = Object.entries(x.err)
        .map(([t, n]) => esc(TELERR[t] || t) + ' ' + n)
        .join(', ');
      const ex = [];
      if (x.cut) ex.push('cortadas ' + x.cut);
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
      return (
        `<div class="hint" style="margin-top:10px"><b>${esc(x.p)}</b> · <code>${esc(x.m)}</code>` +
        `<br>${x.n} resposta(s) · sucesso <b>${x.rate}%</b> · 1º texto ${telSeg(x.m1)} · total ${telSeg(x.mt)} <small>` +
        `(medianas)</small>${er ? '<br>erros: ' + er : ''}${ex.length ? '<br>' + ex.join(' · ') : ''}</div>`
      );
    })
    .join('');
  return (
    `<div class="hint">Cada resposta do chat é registrada <b>só neste aparelho</b> (provedor, modelo, tempos, tipo de erro, se foi cortada, se o patch bateu e o resultado da autoverificação; ` +
    `nunca o texto do chat nem as chaves). Ficam os últimos ${TELMAX} registros e nada vai para o backup nem para fora. ` +
    `Sucesso = respondeu sem erro e sem cortar. Respostas paradas por você e testes de modelo não entram nas contas${tst ? ' (' + tst + ' teste(s) guardado(s))' : ''}.</div>` +
    `${cards || '<div class="hint" style="margin-top:10px">Ainda não há respostas registradas. Use o chat e volte aqui.</div>'}<button class="btn gh2" data-a="telexp" style="width:100%;margin:10px 0 0"${estado.telemetria.length ? '' : ' disabled'}>` +
    `⬇️ Exportar registros (.json)</button><button class="btn gh2" data-a="telclr" style="width:100%;margin:10px 0 0"${estado.telemetria.length ? '' : ' disabled'}>` +
    `🗑 Limpar registros</button>`
  );
}
/* Peças da aba Ajustes.
   Grupos e linhas que abrem são <details>; quais estão abertos fica em ABERTOS, porque desenhaAjustes redesenha a aba inteira muitas vezes
   (troca de provedor, token, chats…) e sem isso tudo fecharia a cada toque. */
const ABERTOS = new Set();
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
const abre = g => (ABERTOS.has(g) ? ' open' : '');
const CHEV =
  '<svg class="aj-chev" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
/* grupo: ícone, título, resumo de uma linha e o conteúdo */
const grupo = (g, ic, t, res, miolo) =>
  `<details class="aj-g" data-g="${g}"${abre(g)}><summary><span class="aj-ic" aria-hidden="true">` +
  `${ic}</span><span class="aj-tt"><b>${t}</b><small>${res}</small></span>${CHEV}</summary>` +
  `<div class="aj-in">${miolo}</div></details>`;
/* linha que abre por dentro de um grupo (Teste das IAs, Últimos erros, Como configurar) */
const sub = (g, t, res, miolo) =>
  `<details class="aj-sub" data-g="${g}"${abre(g)}><summary><span class="aj-tt"><b>` +
  `${t}</b>${res ? '<small>' + res + '</small>' : ''}</span>${CHEV}</summary><div class="aj-sin">` +
  `${miolo}</div></details>`;
/* interruptor: on = ligado; a = ação já tratada em cliques.js (só inverte a preferência) */
const chave = (a, on, t, dica) =>
  `<div class="aj-row"><span class="aj-tt"><b>${t}</b><small>${dica}</small></span>` +
  `<button class="aj-sw" role="switch" aria-checked="${on}" aria-label="${t}" data-a="${a}">` +
  `</button></div>`;
const ponto = ok =>
  `<span class="dot${ok === true ? ' ok' : ok === 'av' ? ' av' : ok === false ? ' no' : ''}" aria-hidden="true"></span>`;
const lig = on => (on ? 'ligada' : 'desligada');

/* card de um provedor: ativo (borda roxa), com chave (Usar) ou sem chave (tracejado, como ligar).
   Nome e modelo ocupam a linha toda (modelo numa linha só, com … e o nome completo no title); os botões ficam numa linha própria embaixo,
   para um modelo de nome enorme (ex.: nvidia/nemotron-3-ultra-550b-a55b) não ser espremido letra por letra. */
function provCard(k, p) {
  const tem = !!servidor.ai[k],
    ativo = k === prefs.prov,
    mod = esc(prefs.models[k] || p.m),
    x = p.c ? 'data-x' : 'data-a';
  const acoes = [];
  if (tem) acoes.push(`<button class="aj-lk" ${x}="models" data-p="${k}">Modelos</button>`);
  if (tem && !ativo)
    acoes.push(`<button class="aj-lk aj-pri" ${x}="use" data-p="${k}">Usar</button>`);
  if (!tem && !p.c)
    acoes.push(`<a class="aj-lk" href="${p.u}" target="_blank" rel="noopener">Como ligar</a>`);
  if (p.c)
    acoes.push(`<button class="aj-lk aj-ruim" data-x="delai" data-p="${k}">Remover</button>`);
  const extra = [];
  if (!tem)
    extra.push(
      p.c
        ? 'Falta o segredo <code>' + esc(p.e) + '</code> no Cloudflare.'
        : 'Chave grátis; salve como <code>' + esc(p.e) + '</code> no Cloudflare.'
    );
  if (p.c) {
    extra.push(
      'Formato ' +
        esc((FORMATOS_IA[p.f] || FORMATOS_IA.openai).n) +
        ' · ' +
        esc(
          (
            AUTENTICACOES_IA[p.a || (FORMATOS_IA[p.f] || FORMATOS_IA.openai).a] ||
            AUTENTICACOES_IA.bearer
          ).t
        )
    );
    if (!hostLib(p.url))
      extra.push(
        '<span style="color:var(--r)">Domínio ' +
          esc(hostDe(p.url)) +
          ' não liberado: crie a variável CUSTOM_HOSTS no Cloudflare com esse domínio.</span>'
      );
  }
  return (
    `<div class="aj-prov${ativo ? ' ativo' : ''}${tem ? '' : ' sem'}"><div class="aj-pl">` +
    `${ponto(tem || null)}<span class="aj-tt"><b>${esc(p.n)}${ativo ? ' <em>ativo</em>' : ''}</b>` +
    `<code class="aj-mod" title="${mod}">${mod}</code></span></div>${extra.length ? '<div class="hint">' + extra.join(' ') + '</div>' : ''}<div class="aj-acts">` +
    `${acoes.join('')}</div></div>`
  );
}

function desenhaAjustes() {
  const off = servidor.ok === false || servidor.locked,
    ia = PROV[prefs.prov],
    iaOk = !!servidor.ai[prefs.prov];
  const segr =
    servidor.session && servidor.segredoSessao && servidor.segredoSessao !== 'ok'
      ? servidor.segredoSessao === 'curto'
        ? 'O SESSION_SECRET tem menos de 32 caracteres e foi ignorado. Use um texto aleatório maior.'
        : 'Recomendado: crie o segredo SESSION_SECRET (texto aleatório com 32 ou mais caracteres) no Cloudflare e faça novo deploy.'
      : '';
  const conTxt = off
    ? esc(offMsg())
    : servidor.protected
      ? 'Protegida por senha' + (servidor.session ? ' · sessão ativa' : '')
      : 'Sem senha: defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy';
  const conOk = off ? false : servidor.protected && !segr ? true : 'av';
  const resumo =
    `<div class="aj-card">
<div class="aj-row">${ponto(conOk)}<span class="aj-tt"><b>` +
    `Conexão</b><small>${conTxt}</small></span>${!servidor.session && !off ? '<button class="aj-lk aj-pri" data-a="pw">Entrar</button>' : ''}</div>` +
    `${segr ? '<div class="hint" style="color:#f0b429">' + segr + '</div>' : ''}
<div class="aj-row">` +
    `${ponto(!!servidor.github)}<span class="aj-tt"><b>GitHub</b><small>${servidor.github ? 'Token <code>GITHUB_TOKEN</code> configurado' : 'Falta o segredo <code>GITHUB_TOKEN</code> no Cloudflare'}</small>` +
    `</span>${servidor.github ? '<button class="aj-lk" data-a="testgh">Testar</button>' : ''}</div>` +
    `${tokExp()}
<div class="aj-row">${ponto(iaOk)}<span class="aj-tt"><b>IA ativa</b>` +
    `<small>${ia ? esc(ia.n) + (iaOk ? '' : ' · sem chave') : 'nenhuma'}</small>${ia ? '<code class="aj-mod" title="' + esc(prefs.models[prefs.prov] || ia.m) + '">' + esc(prefs.models[prefs.prov] || ia.m) + '</code>' : ''}</span>` +
    `</div></div>`;

  const lista = Object.entries(PROV),
    comChave = lista.filter(([k]) => servidor.ai[k]).length;
  const outros = Object.keys(PROV)
    .filter(k => servidor.ai[k] && k !== prefs.prov)
    .map(k => PROV[k].n)
    .join(', ');
  const gIas = grupo(
    'ias',
    '🤖',
    'IAs e modelos',
    `${comChave} de ${lista.length} com chave · troca automática ${lig(prefs.auto !== false)}`,
    lista.map(([k, p]) => provCard(k, p)).join('') +
      chave(
        'auto',
        prefs.auto !== false,
        'Troca automática de provedor',
        'Cota acabou ou modelo lotado: tenta ' +
          esc(outros || 'outro provedor (nenhum outro com chave agora)') +
          '. Mensagem com imagem não troca.'
      ) +
      (`<div class="aj-bts"><button class="btn gh2" data-x="addai">➕ Adicionar outra IA</button>` +
        `${iaOk ? `<button class="btn gh2" ${ia && ia.c ? 'data-x' : 'data-a'}="models" data-p="${prefs.prov}">✅ Testar modelos</button>` : ''}</div>` +
        (`<div class="hint">Outra IA: formatos OpenAI (DeepSeek, xAI, Mistral, Ollama…), Anthropic, Gemini e Cohere. ` +
          `A chave fica como segredo no Cloudflare, nunca neste app.</div>`))
  );

  const tam = TAMS[tamAtual()].n;
  const gAg = grupo(
    'agente',
    '⚙️',
    'Como o agente trabalha',
    `Leitura ${lig(prefs.ler !== false)} · autoverificação ${lig(prefs.chk !== false)} · ${esc(tam)}`,
    chave(
      'lerauto',
      prefs.ler !== false,
      'Leitura automática de arquivos',
      'A IA pede os arquivos que precisa ler (até 3 rodadas; cada uma gasta cota). Desligada, só vê os marcados.'
    ) +
      chave(
        'chkauto',
        prefs.chk !== false,
        'Autoverificação da prévia',
        'Roda o app escondido e pede correção se der erro ao abrir (até 2; cada uma gasta cota).'
      ) +
      chave(
        'resauto',
        prefs.res !== false,
        'Resumo automático de conversa longa',
        'A IA só vê as últimas 20 mensagens. Passou disso, o app resume o começo e manda junto (1 resposta a mais a cada ~3 mensagens).'
      ) +
      (`<button class="aj-row aj-ir" data-a="tam"><span class="aj-tt"><b>Tamanho dos apps</b>` +
        `<small>${esc(tam)} · ${esc(TAMS[tamAtual()].s)}</small></span>${CHEV}</button>`)
  );

  const nch = chatPronto ? cacheChats.size : '…',
    prot =
      CHATPER === 'sim'
        ? 'ativa'
        : CHATPER === 'nao'
          ? 'comum'
          : CHATPER === 'sem'
            ? 'não há'
            : '…';
  const gDados = grupo(
    'dados',
    '💾',
    'Dados e backup',
    `${nch} chat(s) · proteção ${prot}`,
    `<div class="aj-stats"><div><b>${nch}</b><small>Chats no aparelho</small></div><div>` +
      `<b style="color:${CHATPER === 'sim' ? 'var(--g2)' : CHATPER === 'nao' ? '#f0b429' : 'inherit'}">` +
      `${prot}</b><small>Proteção</small></div></div>` +
      (`<div class="hint">Os chats ficam <b>só neste aparelho</b> (${!chatPronto ? 'carregando…' : CHATLS ? '<b style="color:#f0b429">no localStorage, porque o IndexedDB não abriu neste navegador (modo privado?): limite de ~5 MB</b>' : 'no IndexedDB do navegador, sem o limite de 5 MB'}). ` +
        `Limpar os dados do navegador apaga tudo: faça backup.${chatPronto ? chatProtHtml() : ''}</div>`) +
      (`<div class="aj-bts"><button class="btn gh" data-a="bkexp">⬇️ Exportar backup</button>` +
        `<button class="btn gh2" data-a="bkimp">⬆️ Importar</button></div><div class="hint">` +
        `O arquivo .json vai para Downloads. Não inclui senha nem chaves.</div>`)
  );

  const gAv = grupo(
    'avancado',
    '🛠',
    'Avançado',
    'GitHub Actions, teste das IAs, erros' + (ERRS.length ? ' (' + ERRS.length + ')' : ''),
    chave(
      'actauto',
      prefs.act !== false,
      'Verificação por GitHub Actions',
      'Aparece no card do Pull Request quando a IA sugerir. Exige permissões Actions e Workflows no token.'
    ) +
      (prefs.act !== false
        ? chave(
            'actfixauto',
            prefs.actfix === true,
            'Correção automática pela IA',
            'Se a verificação falhar, manda o erro à IA sozinho (até 2 por branch; gasta cota).'
          ) + '<button class="btn gh2" data-a="wfmake">📄 Criar workflow modelo</button>'
        : '') +
      sub(
        'tel',
        '📊 Teste das IAs',
        estado.telemetria.length ? estado.telemetria.length + ' registro(s)' : 'sem registros',
        telHtml()
      ) +
      sub('erros', 'Últimos erros', ERRS.length ? ERRS.length + ' erro(s)' : 'nenhum', errsHtml()) +
      sub(
        'como',
        'Como configurar',
        '',
        `<div class="hint">Cloudflare → Workers e Pages → seu projeto → Configurações → Variáveis e segredos. Adicione as chaves como <b>` +
          (`Secret</b> e faça um novo deploy. Defina também <code>APP_PASSWORD</code> com uma senha longa: ` +
            `é ela que protege o app. O workflow de verificação fica em <code>`) +
          `.github/workflows/pocketcode.yml</code>; repositório público não gasta minutos, o privado tem cota mensal grátis.</div>`
      ) +
      (servidor.session
        ? sub(
            'sessoes',
            '🔐 Aparelhos conectados',
            servidor.sessoes ? 'ver e encerrar' : 'precisa do KV LOCK',
            sessoesHtml(!!servidor.sessoes)
          ) + '<button class="btn aj-sair" data-a="logout">Sair deste aparelho</button>'
        : '')
  );

  $('#st').innerHTML =
    `<div class="aj-top"><h2>Ajustes <small class="aj-ver" title="Versão do app (o que mudou: CHANGELOG.md)">${versaoTxt()}</small></h2><button class="aj-lk" data-a="reload" aria-label="Atualizar o app (carrega a versão nova; ` +
    `os chats continuam)">` +
    `↻ Atualizar app</button></div>` +
    resumo +
    gIas +
    gAg +
    gDados +
    gAv;
  desenhaCabecalho();
}

export { appReload, telSeg, TELERR, errsHtml, telHtml, desenhaAjustes };
/* a base chama desenhaAjustes por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.desenhaAjustes = desenhaAjustes;
