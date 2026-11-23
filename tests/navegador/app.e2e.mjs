/* Testes no navegador (Chrome de verdade, tela de celular): o app inteiro, de ponta a ponta.
   O /api é o proxy de verdade; só o GitHub e o Gemini atrás dele são de mentira (servidor.mjs, github-falso.mjs).
   Rodar: node --test tests/navegador/app.e2e.mjs
   Precisa do Playwright: PLAYWRIGHT_MODULE = caminho do index.mjs do pacote playwright (se não estiver instalado no projeto)
   e, se quiser usar um Chrome já instalado, CHROME_PATH (senão usa o Chromium do Playwright).
   Cada teste começa do zero (aparelho novo, sem chats nem preferências) e termina conferindo que não houve erro de JavaScript. */
import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { criaGitHub } from './github-falso.mjs';
import { iniciaServidor, iaFalsa, SENHA } from './servidor.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const alvo = { github: null, ia: null };
let srv, nav, ctx, pg, erros;
const ARQ = { 'index.html': '<h1>Oi</h1>', 'js/app.js': 'let pontos = 0;', 'README.md': '# App' };
const RESP =
  'Pronto, criei a página.\n```file:index.html\n<!DOCTYPE html>\n<html><body>\n<h1>Olá mundo</h1>\n</body></html>\n```\nPode testar.';

/* espera uma condição do lado do teste (estado do GitHub falso, pedidos à IA...) */
async function ate(f, msg, ms = 8000) {
  const fim = Date.now() + ms;
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() > fim) throw new Error('Esperei demais: ' + msg);
    await new Promise(r => setTimeout(r, 50));
  }
}
const texto = (sel, t, ms) =>
  pg
    .locator(sel, { hasText: t })
    .first()
    .waitFor({ timeout: ms || 8000 });
const toast = t => pg.locator('#toast-t', { hasText: t }).waitFor({ timeout: 8000 });
/* janela própria do app (pergunta/pedeTexto): espera aparecer, confere o texto e toca no botão principal (ou cancela) */
async function janela(t, { cancelar = false, campo } = {}) {
  const d = pg.locator('.dlg').last();
  await d.waitFor({ timeout: 8000 });
  if (t) assert.match(await d.locator('.dlg-t').textContent(), t);
  if (campo != null) await d.locator('.dlg-i').fill(campo);
  await d.locator(cancelar ? '.dlg-c' : 'button[type=submit]').click();
  await d.waitFor({ state: 'detached' });
}
async function entra() {
  await pg.goto(srv.url);
  await pg.locator('#pwd-i').fill(SENHA);
  await pg.locator('#pwd-f button[type=submit]').click();
  await texto('#ready', 'Agente pronto');
}
/* escolhe o repositório e a branch pelos menus do topo, como a pessoa faria */
async function escolheRepo(repo = 'eu/app', br = 'main') {
  await pg.locator('#repoBtn').click();
  await pg.locator('#sh-l .it', { hasText: repo }).click();
  await texto('#sh-t', 'Branches de ' + repo);
  await pg.locator('#sh-l .it b', { hasText: new RegExp('^' + br + '$') }).click();
  await texto('#brT', br);
}
async function envia(msg) {
  await pg.locator('#ta').fill(msg);
  await pg.locator('#snd').click();
}
/* a resposta terminou: o card do arquivo tem os botões e a autoverificação acabou (antes disso o app está ocupado) */
async function respostaPronta() {
  await pg.locator('button[data-a=commit]').last().waitFor({ timeout: 8000 });
  await texto('#msgs', /Autoverificação: a prévia/);
}

before(async () => {
  alvo.github = criaGitHub();
  alvo.ia = iaFalsa();
  srv = await iniciaServidor(alvo);
  nav = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}
  );
});
after(async () => {
  await nav?.close();
  await srv?.fecha();
});
beforeEach(async () => {
  alvo.github = criaGitHub({ arquivos: { ...ARQ }, outros: ['eu/outro'] });
  alvo.ia = iaFalsa();
  ctx = await nav.newContext({
    viewport: { width: 412, height: 860 },
    isMobile: true,
    hasTouch: true,
    locale: 'pt-BR'
  });
  pg = await ctx.newPage();
  erros = [];
  pg.on('pageerror', e => erros.push('erro de JavaScript: ' + e.message));
  /* "Failed to load resource" = resposta de erro esperada no teste (senha errada, 404...); o resto é erro de verdade */
  pg.on('console', m => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
      erros.push('console: ' + m.text());
  });
});
afterEach(async () => {
  await ctx.close();
  assert.deepEqual(erros, [], 'nenhum erro de JavaScript na página');
});

test('login: senha errada avisa; a certa entra e a sessão fica num cookie que o JavaScript não lê', async () => {
  await pg.goto(srv.url);
  await pg.locator('#pwd-i').fill('errada');
  await pg.locator('#pwd-f button[type=submit]').click();
  await toast('Senha incorreta.');
  await pg.reload();
  await pg.locator('#pwd-i').fill(SENHA);
  await pg.locator('#pwd-f button[type=submit]').click();
  await texto('#ready', 'Agente pronto');
  assert.ok(!(await pg.evaluate(() => document.cookie)).includes('pc_session'), 'cookie HttpOnly');
  const ck = (await ctx.cookies()).find(c => c.name === 'pc_session');
  assert.ok(ck && ck.httpOnly && ck.sameSite === 'Strict');
  await pg.reload();
  await texto('#ready', 'Agente pronto');
  assert.equal(await pg.locator('#pwd-i').count(), 0, 'com a sessão, não pede a senha de novo');
});

test('menus: escolhe repositório e branch; a aba Arquivos lista e marca arquivos, com o limite do modelo', async () => {
  await entra();
  await escolheRepo();
  assert.equal(await pg.locator('#repoT').textContent(), 'app');
  await pg.locator('nav [data-tab=files]').click();
  await texto('#fl', 'js/app.js');
  assert.deepEqual((await pg.locator('#fl .fn').allTextContents()).sort(), [
    'README.md',
    'index.html',
    'js/app.js'
  ]);
  await pg.locator('#fl input[data-p="js/app.js"]').check();
  await texto('#cx', '1 arquivo(s) marcado(s)');
  await texto('#cx', /janela de 1 milhão tokens/);
  await pg.locator('#q').fill('read');
  assert.deepEqual(await pg.locator('#fl .fn').allTextContents(), ['README.md']);
});

test('chat: a resposta chega aos poucos, vira card de arquivo, leva o arquivo marcado à IA e continua lá depois de recarregar', async () => {
  await entra();
  await escolheRepo();
  await pg.locator('nav [data-tab=files]').click();
  await pg.locator('#fl input[data-p="js/app.js"]').check();
  await pg.locator('nav [data-tab=chat]').click();
  alvo.ia.espera = 120;
  alvo.ia.fila.push(RESP);
  await envia('Crie a página inicial');
  await texto('#msgs', '✍️ Escrevendo index.html'); // ainda chegando
  assert.equal(await pg.locator('button[data-a=commit]').count(), 0, 'o card só aparece no fim');
  await respostaPronta();
  const card = pg.locator('.card', { hasText: 'index.html' }).last();
  for (const b of ['👁 Ver prévia', '🔍 Ver mudanças', 'Fazer Commit na Branch', '🔀 Branch + PR'])
    await card.getByRole('button', { name: b }).waitFor();
  const p = alvo.ia.pedidos[0];
  assert.match(
    JSON.stringify(p.systemInstruction),
    /js\/app\.js[\s\S]*let pontos = 0;/,
    'o arquivo marcado foi junto'
  );
  assert.equal(p.contents.at(-1).parts[0].text, 'Crie a página inicial');
  await pg.reload();
  await texto('#msgs', 'Crie a página inicial');
  await pg
    .locator('.card', { hasText: 'index.html' })
    .getByRole('button', { name: 'Fazer Commit na Branch' })
    .waitFor();
});

test('commit na branch e desfazer: o GitHub muda e volta', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Crie a página');
  await respostaPronta();
  await pg.locator('button[data-a=commit]').last().click();
  await janela(/Mensagem do commit/, { campo: 'Página nova' });
  await texto('.st', 'Commit feito em');
  assert.match(alvo.github.arvoreDe('main')['index.html'], /Olá mundo/);
  const c = alvo.github.commits.get(alvo.github.refs.get('main'));
  assert.equal(c.message, 'Página nova');
  await pg.locator('button[data-a=undo]').last().click();
  await janela(/Desfazer o commit "Página nova"/);
  await texto('.st', 'Commit desfeito.');
  assert.equal(alvo.github.arvoreDe('main')['index.html'], '<h1>Oi</h1>');
});

test('PR: cria a branch e o PR, e o merge leva a mudança para a main e apaga a branch', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Crie a página');
  await respostaPronta();
  await pg.locator('button[data-a=pr]').last().click();
  await janela(/Mensagem do commit/);
  await texto('.st', 'PR criado:');
  const pr = alvo.github.pulls[0];
  assert.match(pr.head, /^ai\/index\.html-/);
  assert.equal(alvo.github.arvoreDe('main')['index.html'], '<h1>Oi</h1>', 'a main ainda não mudou');
  await pg.locator('button[data-a=mergepr]').last().click();
  await janela(/Aceitar o PR #1/);
  await ate(() => alvo.github.refs.size === 1, 'a branch do PR ser apagada');
  assert.match(alvo.github.arvoreDe('main')['index.html'], /Olá mundo/);
  assert.equal(pr.state, 'closed');
});

test('prévia: abre o app gerado num quadro isolado (sandbox, sem acesso ao PocketCode) e fecha', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Crie a página');
  await respostaPronta();
  await pg.locator('button[data-a=prev]').last().click();
  await pg.locator('#pvw.on').waitFor();
  await pg.frameLocator('#pvf').locator('h1', { hasText: 'Olá mundo' }).waitFor();
  const sb = await pg.locator('#pvf').getAttribute('sandbox');
  assert.ok(sb && !/allow-same-origin/.test(sb), 'sandbox sem allow-same-origin: ' + sb);
  const quadro = pg.frames().find(f => f.url().includes('previa-quadro.html'));
  assert.equal(
    await quadro.evaluate(() => {
      try {
        return String(parent.document.title);
      } catch {
        return 'bloqueado';
      }
    }),
    'bloqueado'
  );
  await pg.locator('#pvx').click();
  await pg.locator('#pvw.on').waitFor({ state: 'detached' });
});

test('arquivo sensível: o card avisa e o commit direto pede confirmação (cancelar não envia nada)', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(
    'Criei o workflow.\n```file:.github/workflows/deploy.yml\nname: x\non: push\n```'
  );
  await envia('Crie um workflow');
  await pg.locator('button[data-a=commit]').last().waitFor();
  await texto('.card', 'Arquivo sensível');
  const antes = alvo.github.pedidos.length;
  await pg.locator('button[data-a=commit]').last().click();
  await janela(/Fazer o commit direto na branch mesmo assim\?/, { cancelar: true });
  await pg.waitForTimeout(300);
  assert.equal(
    alvo.github.pedidos.filter((p, i) => i >= antes && p.metodo !== 'GET').length,
    0,
    'nada foi gravado no GitHub'
  );
  assert.ok(!('.github/workflows/deploy.yml' in alvo.github.arvoreDe('main')));
});

test('erro da IA: a mensagem do provedor aparece no chat e o app volta a aceitar mensagens', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push({ erro: 'Cota esgotada para este modelo.', status: 429 });
  await envia('Oi');
  await texto('#msgs', 'Cota esgotada para este modelo.');
  alvo.ia.fila.push('Agora foi.');
  await envia('De novo');
  await texto('#msgs', 'Agora foi.');
});

test('aparelhos conectados: pelo celular, encerra o computador, que volta a pedir a senha', async () => {
  // o "computador": outro navegador (contexto) que entra com a senha
  const pc = await nav.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
  });
  const pgPc = await pc.newPage();
  await pgPc.goto(srv.url);
  await pgPc.locator('#pwd-i').fill(SENHA);
  await pgPc.locator('#pwd-f button[type=submit]').click();
  await pgPc.locator('#ready', { hasText: 'Agente pronto' }).waitFor();
  // o celular
  await entra();
  await pg.locator('nav [data-tab=set]').click();
  await pg.locator('details[data-g="avancado"] > summary').click();
  await pg.locator('details[data-g="sessoes"] > summary').click();
  const linhaPc = pg
    .locator('details[data-g="sessoes"] .aj-row', { hasText: 'Windows · Chrome' })
    .first();
  await linhaPc.waitFor();
  await texto('details[data-g="sessoes"]', 'este aparelho');
  await linhaPc.getByRole('button', { name: 'Encerrar' }).click();
  await janela(/Encerrar a sessão de Windows · Chrome/);
  await toast('Sessão encerrada.');
  await pgPc.reload();
  await pgPc.locator('#pwd-i').waitFor();
  await pc.close();
  // o celular continua conectado
  await pg.reload();
  await texto('#ready', 'Agente pronto');
});

test('modo Vídeo: busca os dados, a conferência barra número inventado e libera depois da correção', async () => {
  const URL_POP =
    'https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-1/variaveis/9324?localidades=N1[all]';
  const buscadas = [];
  alvo.dados = async u => {
    buscadas.push(u);
    return Response.json([
      {
        id: '9324',
        variavel: 'População residente estimada',
        resultados: [{ series: [{ serie: { 2025: '213421037' } }] }]
      }
    ]);
  };
  const dado = {
    id: 'pop',
    rotulo: 'População estimada do Brasil',
    valor: 213421037,
    unidade: 'habitantes',
    fonte: 'IBGE · Estimativas de população',
    url: URL_POP,
    data: '2025'
  };
  const roteiro = narr =>
    '```json\n' +
    JSON.stringify({
      titulo: 'Quantos somos',
      dados: [dado],
      cenas: [
        { tipo: 'titulo', titulo: 'Quantos somos', narracao: 'Quantos brasileiros existem?' },
        { tipo: 'numero', dado: 'pop', narracao: narr },
        { tipo: 'texto', texto: 'Somos muitos.', narracao: 'Somos muitos.' }
      ],
      faltando: []
    }) +
    '\n```';
  alvo.ia.fila.push(
    '```json\n' + JSON.stringify({ buscas: [{ url: URL_POP, para: 'população' }] }) + '\n```',
    roteiro('Somos 250 milhões de pessoas.'),
    roteiro('Somos 213 milhões de pessoas.')
  );
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it', { hasText: 'Vídeo' }).click();
  await pg.locator('#vped').fill('Quantos brasileiros existem hoje');
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'Dados (1)');
  assert.deepEqual(buscadas, [URL_POP], 'o proxy buscou só o endereço do plano');
  await texto('#vv .vs.ok', 'conferido na fonte');
  await texto('#vv .vs.mal', '250 milhões · fora da tabela');
  assert.ok(
    await pg.locator('[data-v=aprovar]').isDisabled(),
    'aprovar travado com número inventado'
  );
  await pg.locator('[data-v=corrigir]').click();
  await texto('#vv .vs.ok', '213 milhões · na tabela');
  assert.ok(
    await pg.locator('[data-v=aprovar]').isEnabled(),
    'aprovar liberado depois da correção'
  );
  /* o pedido de correção levou os problemas encontrados para a IA */
  assert.match(JSON.stringify(alvo.ia.pedidos.at(-1)), /250 milhões/);
  /* dado que a IA não achou: a pessoa informa, com fonte, e a IA ajusta o roteiro */
  alvo.ia.fila.push(roteiro('Somos 213 milhões de pessoas.'));
  await pg.locator('[data-v=manual][data-i="-1"]').click();
  await pg.locator('#mfR').fill('População do Recife');
  await pg.locator('#mfV').fill('1.488.920');
  await pg.locator('#mfF').fill('Prefeitura do Recife');
  await pg.locator('#mfD').fill('2025');
  await pg.locator('[data-v=manualOk]').click();
  await texto('#vv .vs.conta', 'informado por você');
  await texto('#vv', 'Dados (2)');
  assert.match(JSON.stringify(alvo.ia.pedidos.at(-1)), /Prefeitura do Recife/);
  assert.ok(
    await pg.locator('[data-v=aprovar]').isEnabled(),
    'o dado informado não trava a aprovação'
  );
  /* o menu de baixo é o do Vídeo, e voltar ao Código traz o menu do agente */
  assert.ok(await pg.locator('nav button[data-tab=vfontes]').isVisible());
  assert.ok(!(await pg.locator('nav button[data-tab=files]').isVisible()));
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it', { hasText: 'Código' }).click();
  assert.ok(await pg.locator('nav button[data-tab=files]').isVisible());
  delete alvo.dados;
});

test('modo Vídeo: aprovar grava o pedido num commit, dispara o Actions e mostra os arquivos do Release', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  const URL_BC = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json';
  alvo.dados = async () => Response.json([{ data: '01/11/2026', valor: '15.00' }]);
  const selic = {
    id: 'selic',
    rotulo: 'Meta da Selic',
    valor: 15,
    unidade: '%',
    fonte: 'Banco Central',
    url: URL_BC,
    data: '2026-11'
  };
  alvo.ia.fila.push(
    '```json\n' + JSON.stringify({ buscas: [{ url: URL_BC }] }) + '\n```',
    '```json\n' +
      JSON.stringify({
        titulo: 'Selic hoje',
        dados: [selic],
        cenas: [
          {
            tipo: 'titulo',
            titulo: 'Selic hoje',
            narracao: 'Quanto está a Selic?',
            transicao: 'corte'
          },
          { tipo: 'numero', dado: 'selic', narracao: 'A meta está em 15%.', transicao: 'zoom' },
          { tipo: 'texto', texto: 'Juros altos.', narracao: 'Juros altos.' }
        ],
        faltando: []
      }) +
      '\n```'
  );
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it', { hasText: 'Vídeo' }).click();
  await pg.locator('#vped').fill('A Selic hoje');
  await pg.locator('[data-v=op][data-g=musica][data-x=calma]').click();
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'trilha Calma');
  await pg.locator('[data-v=aprovar]').click();
  await texto('#vv', 'Abrir o Release no GitHub', 20000);
  /* um commit só com o pedido, que levou a trilha e a legenda escolhidas */
  const arvore = alvo.github.arvoreDe('main');
  const nome = Object.keys(arvore).find(k => /^pedidos\/selic-hoje-\d{8}-\d{4}\.json$/.test(k));
  assert.ok(nome, 'pedido gravado: ' + Object.keys(arvore).join(', '));
  const pedido = JSON.parse(arvore[nome]);
  assert.equal(pedido.musica, 'calma');
  assert.equal(pedido.legenda, true);
  assert.equal(alvo.github.execucoes[0].inputs.pedido, nome.slice(8, -5));
  assert.ok(await pg.locator('#vv video.vplay').count());
  assert.equal(await pg.locator('#vv .vbx').count(), 4);
  delete alvo.dados;
});
