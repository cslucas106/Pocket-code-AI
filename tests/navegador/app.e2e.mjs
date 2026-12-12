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
import zlib from 'node:zlib';
import { crc32 } from '../../js/zip-importacao.js';

/* ZIP de verdade (deflate) para o teste do modo Repositórios */
function zipDeTeste(arquivos) {
  const partes = [],
    central = [];
  let deslocamento = 0;
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = Buffer.from(nome),
      dados = Buffer.from(texto),
      comp = zlib.deflateRawSync(dados),
      crc = crc32(new Uint8Array(dados));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(n.length, 26);
    partes.push(local, n, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(0x800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20);
    cen.writeUInt32LE(dados.length, 24);
    cen.writeUInt16LE(n.length, 28);
    cen.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    cen.writeUInt32LE(deslocamento, 42);
    central.push(cen, n);
    deslocamento += local.length + n.length + comp.length;
  }
  const eocd = Buffer.alloc(22),
    qtd = Object.keys(arquivos).length;
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(qtd, 8);
  eocd.writeUInt16LE(qtd, 10);
  eocd.writeUInt32LE(
    central.reduce((a, b) => a + b.length, 0),
    12
  );
  eocd.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...partes, ...central, eocd]);
}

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
/* revisão (AV-042): cenas compactas expansíveis — abrir para ver foto/som, como a pessoa faria */
/* AV-045: modelo/trilha/legenda/... moram no Acabamento recolhido */
const abreAcabamento = async () => {
  if (!(await pg.locator('.vacab.on').count())) await pg.locator('[data-v=acabamento]').click();
};
const abreCenas = () =>
  pg.evaluate(() =>
    document.querySelectorAll('#vv details').forEach(d => (d.open = true))
  );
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
  await pg
    .locator('#ready-wrap')
    .waitFor({ state: 'hidden' }); /* AV-012: pronto não mostra status */
  /* a tela guiada do primeiro acesso cobre a interface inteira: fecha, como a pessoa faria.
     Sem isso o clique seguinte não chega ao elemento (a guia intercepta o toque) e o teste
     trava no limite de 30 s do Playwright — foi o que derrubou o CI do PR #50. */
  const fecharGuia = pg.locator('#guia-fechar');
  if (
    await fecharGuia.waitFor({ state: 'visible', timeout: 5000 }).then(
      () => true,
      () => false
    )
  ) {
    await fecharGuia.click();
    await pg.locator('#guia').waitFor({ state: 'hidden', timeout: 5000 });
  }
}
/* escolhe o repositório e a branch pelos menus do topo, como a pessoa faria */
async function escolheRepo(repo = 'eu/app', br = 'main') {
  await pg.locator('#repoT').click(); // o nome do repo evita que o toque abra a lista de branches
  await pg
    .locator('#sh-l .it', { hasText: repo.split('/')[1] || repo })
    .first()
    .click();
  /* AV-037: escolher o repositório não abre a folha de branches sozinha */
  await texto('#brT', br);
}
/* pastas de Arquivos vêm fechadas (pedido do Lucas): abre a pasta como a pessoa faria */
async function abrePasta(pasta) {
  const d = pg.locator(`.arq-grupo[data-pasta-grupo="${pasta}"]`);
  if (!(await d.evaluate(el => el.open))) await d.locator('summary').click();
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
  // O app cria o input de arquivo dinamicamente e o mantém fora do DOM.
  // Anexá-lo no teste permite ao Playwright interceptar o seletor nativo sem mudar o app.
  await pg.addInitScript(() => {
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type === 'file' && !this.isConnected) {
        document.body.appendChild(this);
        this.addEventListener('change', () => queueMicrotask(() => this.remove()), {
          once: true
        });
      }
      return click.call(this);
    };
  });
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
  await pg
    .locator('#ready-wrap')
    .waitFor({ state: 'hidden' }); /* AV-012: pronto não mostra status */
  assert.ok(!(await pg.evaluate(() => document.cookie)).includes('pc_session'), 'cookie HttpOnly');
  const ck = (await ctx.cookies()).find(c => c.name === 'pc_session');
  assert.ok(ck && ck.httpOnly && ck.sameSite === 'Strict');
  await pg.reload();
  await pg
    .locator('#ready-wrap')
    .waitFor({ state: 'hidden' }); /* AV-012: pronto não mostra status */
  assert.equal(await pg.locator('#pwd-i').count(), 0, 'com a sessão, não pede a senha de novo');
});

test('bloqueado: senha errada pede de novo; Ajustes tem Entrar e não diz "sem chave"', async () => {
  await pg.goto(srv.url);
  await pg.locator('#pwd-i').fill('errada');
  await pg.locator('#pwd-f button[type=submit]').click();
  await toast('Senha incorreta.');
  /* a janela volta sozinha: uma tentativa errada não prende o app fora */
  await pg.locator('#pwd-i').waitFor();
  /* atrás da janela, os Ajustes já estão desenhados com o caminho de entrada */
  const ajustes = await pg.evaluate(() => document.querySelector('#st')?.textContent || '');
  assert.match(ajustes, /App bloqueado/);
  assert.doesNotMatch(ajustes, /Falta conectar: adicione o segredo GITHUB_TOKEN/);
  assert.equal(
    await pg.evaluate(() => !!document.querySelector('#st button[data-a="pw"]')),
    true,
    'botão Entrar visível nos Ajustes mesmo bloqueado'
  );
  assert.equal(await pg.locator('#pv').textContent(), 'Bloqueado');
  await pg.locator('#pwd-i').fill(SENHA);
  await pg.locator('#pwd-f button[type=submit]').click();
  await pg.locator('#ready-wrap').waitFor({ state: 'hidden' });
});

test('ajustes: telemetria salva com erro não derruba a tela (regressão do r.err)', async () => {
  /* estado exato que quebrava em produção: registro de telemetria com tipo de erro
     ('pedido') fazia telSum ler r.err[...] de um registro que não tem .err */
  await pg.goto(srv.url);
  await pg.evaluate(() => {
    localStorage.setItem(
      'tel',
      JSON.stringify([
        { id: 'a1', ts: 1, k: 'chat', p: 'Gemini', m: 'gemini-3.1-flash-lite', e: 'pedido', t1: 100, tt: 200 },
        { id: 'a2', ts: 2, k: 'chat', p: 'Gemini', m: 'gemini-3.1-flash-lite', e: 'vazia' },
        { id: 'a3', ts: 3, k: 'chat', p: 'Gemini', m: 'gemini-3.1-flash-lite', t1: 90, tt: 180 }
      ])
    );
  });
  await pg.reload();
  await pg.locator('#pwd-i').fill(SENHA);
  await pg.locator('#pwd-f button[type=submit]').click();
  await pg.locator('#ready-wrap').waitFor({ state: 'hidden' });
  await pg.locator('nav [data-tab=set]').click();
  const ajustes = await pg.evaluate(() => document.querySelector('#st')?.textContent || '');
  assert.doesNotMatch(ajustes, /Detalhe do erro/, 'Ajustes não pode cair na tela de recuperação');
  assert.match(ajustes, /Conexão/);
  assert.match(ajustes, /pedido recusado 1/, 'o painel conta o erro do tipo pedido');
  assert.match(ajustes, /resposta vazia 1/);
});

test('menus: escolhe repositório e branch; a aba Arquivos lista e marca arquivos, com o limite do modelo', async () => {
  await entra();
  await escolheRepo();
  assert.equal(await pg.locator('#repoT').textContent(), 'app');
  await pg.locator('nav [data-tab=files]').click();
  await texto('#fl', 'js');
  await abrePasta('js');
  await abrePasta('');
  assert.deepEqual((await pg.locator('#fl .fn').allTextContents()).sort(), [
    'README.md',
    'app.js',
    'index.html'
  ]);
  await pg.locator('#fl input[data-p="js/app.js"]').check();
  await texto('#cx', '1 marcado(s)');
  await pg.locator('#cx summary').click();
  await texto('#cx', /janela de 1 milhão tokens/);
  await pg.locator('#q').fill('read');
  assert.deepEqual(await pg.locator('#fl .fn').allTextContents(), ['README.md']);
});

test('chat: a resposta chega aos poucos, vira card de arquivo, leva o arquivo marcado à IA e continua lá depois de recarregar', async () => {
  await entra();
  await escolheRepo();
  await pg.locator('nav [data-tab=files]').click();
  await abrePasta('js');
  await pg.locator('#fl input[data-p="js/app.js"]').check();
  await pg.locator('nav [data-tab=chat]').click();
  alvo.ia.espera = 120;
  alvo.ia.fila.push(RESP);
  await envia('Crie a página inicial');
  await texto('#msgs', '✍️ Escrevendo index.html'); // ainda chegando
  assert.equal(await pg.locator('button[data-a=commit]').count(), 0, 'o card só aparece no fim');
  await respostaPronta();
  const card = pg.locator('.card', { hasText: 'index.html' }).last();
  for (const b of ['Ver prévia', 'Ver mudanças', 'Fazer Commit na Branch', 'Branch + PR'])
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

test('prévia isolada: transfere um recurso binário e cria o blob dentro do iframe', async () => {
  await entra();
  await pg.evaluate(() => {
    window.__assetTestResult = undefined;
    window.addEventListener('message', ev => {
      if (ev.data && typeof ev.data.assetTestResult === 'boolean')
        window.__assetTestResult = ev.data.assetTestResult;
    });
    const frame = document.createElement('iframe');
    frame.id = 'teste-asset-iframe';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.addEventListener(
      'load',
      () => {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"></svg>';
        const html =
          '<!doctype html><html><head><!--PC_ASSETS--></head><body><img id="local" src="assets/test.svg"><script>addEventListener("load",()=>parent.postMessage({assetTestResult:!!document.querySelector("#local").naturalWidth},"*"));</script></body></html>';
        frame.contentWindow.postMessage(
          {
            pcdoc: html,
            pcassets: [
              { path: 'game/assets/test.svg', blob: new Blob([svg], { type: 'image/svg+xml' }) }
            ],
            pcbase: 'https://pocketcode.invalid/game/'
          },
          '*'
        );
      },
      { once: true }
    );
    frame.src = '/previa-quadro.html';
    document.body.appendChild(frame);
  });
  await pg.waitForFunction(() => typeof window.__assetTestResult === 'boolean');
  assert.equal(await pg.evaluate(() => window.__assetTestResult), true);
});
test('Phaser: Modo Código recebe a mesma seleção de motor e skill do Chat livre', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push('Vou estruturar o jogo com Phaser e separar as cenas e os controles.');
  await envia('Crie um jogo de plataforma para celular');
  await ate(
    async () =>
      alvo.ia.pedidos.length === 1 &&
      !(await pg.locator('#snd').evaluate(b => b.dataset.stop === '1')),
    'resposta com instruções Phaser'
  );
  const sistema = JSON.stringify(alvo.ia.pedidos[0].systemInstruction);
  assert.match(sistema, /Phaser 3\.90\.0/);
  assert.match(sistema, /Modo Código/);
  assert.match(sistema, /recursos estáticos locais/i);
  assert.match(sistema, /não aplique Phaser a páginas/i);
});
test('modo missão: apresenta um plano para aprovação e cancelar não executa alterações', async () => {
  await entra();
  await escolheRepo();
  await pg.locator('#missaob').click();
  await pg.locator('#missaob.on').waitFor();
  const plano = {
    versao: 1,
    objetivo: 'Organizar o painel do aplicativo',
    premissas: ['Preservar os dados existentes'],
    etapas: [
      {
        titulo: 'Inspecionar',
        descricao: 'Ler os módulos envolvidos',
        criterio: 'Dependências identificadas'
      },
      {
        titulo: 'Implementar',
        descricao: 'Fazer a mudança em partes pequenas',
        criterio: 'Testes existentes e novos aprovados'
      }
    ]
  };
  const fence = String.fromCharCode(96).repeat(3);
  alvo.ia.fila.push(
    'Plano preparado.\n' +
      fence +
      'missao\n' +
      JSON.stringify(plano) +
      '\n' +
      fence +
      '\n' +
      fence +
      'file:index.html\n<h1>Não deve ser enviado</h1>\n' +
      fence
  );
  await envia('Organize o painel do aplicativo');
  await pg.locator('[data-a=missao-cancelar]').waitFor({ timeout: 8000 });
  await texto('#msgs', 'Aguardando sua aprovação');
  await texto('#msgs', 'A fase de planejamento não aceita alterações.');
  assert.equal(
    await pg.locator('button[data-a=commit]').count(),
    0,
    'arquivo entregue fora do plano não ganha botão de commit'
  );
  assert.equal(
    await pg.locator('button[data-a=pr]').count(),
    0,
    'arquivo entregue fora do plano não ganha botão de PR'
  );
  assert.match(JSON.stringify(alvo.ia.pedidos[0]), /FASE DE PLANEJAMENTO/);
  assert.doesNotMatch(JSON.stringify(alvo.ia.pedidos[0]), /EXECUÇÃO AUTORIZADA/);
  assert.equal(alvo.ia.pedidos.length, 1, 'a fase de planejamento faz apenas uma chamada');
  await pg.locator('[data-a=missao-cancelar]').click();
  await texto('#msgs', 'Missão cancelada');
  assert.equal(alvo.ia.pedidos.length, 1, 'cancelar não chama a IA para executar');
  assert.equal(alvo.github.pulls.length, 0, 'planejar e cancelar não abrem PR');
  assert.equal(alvo.github.refs.size, 1, 'planejar e cancelar não criam branch nem commit');
});
test('modo missão: aprovação executa o plano em branch própria e abre Pull Request', async () => {
  await entra();
  await escolheRepo();
  await pg.locator('#missaob').click();
  const plano = {
    versao: 1,
    objetivo: 'Atualizar a página inicial',
    premissas: [],
    etapas: [
      {
        titulo: 'Criar atualização',
        descricao: 'Atualizar o título da página inicial',
        criterio: 'O novo título aparece no HTML'
      },
      {
        titulo: 'Conferir entrega',
        descricao: 'Revisar a alteração enviada',
        criterio: 'A branch contém a página atualizada'
      }
    ]
  };
  const fence = String.fromCharCode(96).repeat(3);
  const planoIa = 'Plano preparado.\n' + fence + 'missao\n' + JSON.stringify(plano) + '\n' + fence;
  const primeira =
    fence +
    'tarefas\n[>] Atualizar a página inicial\n[ ] Conferir entrega\n' +
    fence +
    '\n' +
    fence +
    'file:index.html\n<!doctype html>\n<html><body><h1>Missão concluída</h1></body></html>\n' +
    fence;
  const final =
    fence +
    'tarefas\n[x] Atualizar a página inicial\n[x] Conferir entrega\n' +
    fence +
    '\nTudo conferido.\n✅ TAREFA CONCLUÍDA';
  alvo.ia.fila.push(planoIa, primeira, final);
  await envia('Atualize a página inicial');
  await pg.locator('[data-a=missao-aprovar]').waitFor({ timeout: 8000 });
  await pg.locator('[data-a=missao-aprovar]').click();
  await ate(() => alvo.github.pulls.length === 1, 'Pull Request da missão');
  await texto('#msgs', 'Até terminar: a IA concluiu');
  const br = alvo.github.pulls[0].head;
  assert.notEqual(br, 'main', 'a execução usa uma branch separada');
  assert.match(alvo.github.arvoreDe(br)['index.html'], /Missão concluída/);
  assert.match(JSON.stringify(alvo.ia.pedidos[1].systemInstruction), /EXECUÇÃO AUTORIZADA/);
  assert.match(
    JSON.stringify(alvo.ia.pedidos[2].systemInstruction),
    /EXECUÇÃO AUTORIZADA/,
    'o plano continua no contexto das rodadas seguintes'
  );
  assert.equal(alvo.github.pulls[0].state, 'open');
});
test('equipe híbrida: a IA sugere papéis, a pessoa ajusta e os especialistas são chamados separadamente', async () => {
  await entra();
  await escolheRepo();
  await pg.locator('#ta').fill('Corrigir bug e adicionar testes');
  alvo.ia.fila.push(
    JSON.stringify({ agentes: ['arq', 'dev', 'rev', 'test'] }),
    'Análise de arquitetura: preservar os módulos atuais.',
    'Análise de implementação: alterar apenas os pontos necessários.',
    'Resposta principal com a equipe consultada.'
  );
  await pg.locator('#equipeb').click();
  const dlgEquipe = pg.locator('.dlg').last();
  await dlgEquipe.waitFor();
  await dlgEquipe.locator('input[data-m="2"]').uncheck();
  await dlgEquipe.locator('input[data-m="3"]').uncheck();
  await dlgEquipe.locator('button[type=submit]').click();
  await texto('#equipeb', '2');
  await envia('Corrigir bug e adicionar testes');
  await ate(
    async () =>
      alvo.ia.pedidos.length >= 4 &&
      !(await pg.locator('#snd').evaluate(b => b.dataset.stop === '1')),
    'resposta da equipe'
  );
  assert.equal(
    alvo.ia.pedidos.length,
    4,
    'uma sugestão, dois especialistas e a resposta principal'
  );
  assert.match(JSON.stringify(alvo.ia.pedidos[1]), /ESPECIALISTA ARQUITETO/);
  assert.match(JSON.stringify(alvo.ia.pedidos[2]), /ESPECIALISTA DESENVOLVEDOR/);
  assert.match(JSON.stringify(alvo.ia.pedidos[3]), /RELATÓRIOS DA EQUIPE/);
  assert.match(await pg.locator('#msgs').textContent(), /equipe consultada/i);
});

test('chats: 🗑 Limpar todos apaga todos os chats do repositório e deixa um "Chat 1" vazio (cancelar não apaga nada)', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Primeira conversa');
  await respostaPronta();
  await pg.locator('nav [data-tab=chats]').click();
  await pg.locator('[data-a=newchat]').click();
  await janela(/Nome do novo chat/, { campo: 'Segundo' });
  await pg.locator('nav [data-tab=chats]').click();
  assert.equal(await pg.locator('#cl [data-a=openchat]').count(), 2, 'dois chats antes');
  assert.ok(await pg.locator('[data-a=clearchats]').isVisible(), 'o botão aparece na aba Chats');
  assert.ok(
    await pg.evaluate(() => {
      const b = /** @type {HTMLElement} */ (document.querySelector('[data-a=clearchats]'));
      const r = b.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth;
    }),
    'o botão cabe na largura do celular'
  );
  // cancelar: nada some
  await pg.locator('[data-a=clearchats]').click();
  await janela(/Apagar todos os 2 chats/, { cancelar: true });
  assert.equal(await pg.locator('#cl [data-a=openchat]').count(), 2, 'cancelar não apaga');
  // confirmar: sobra um Chat 1 vazio, já aberto
  await pg.locator('[data-a=clearchats]').click();
  await janela(/Apagar todos os 2 chats/);
  await toast('Chats apagados. Criei um Chat 1 vazio.');
  const itens = pg.locator('#cl [data-a=openchat]');
  assert.equal(await itens.count(), 1, 'sobra um chat só');
  assert.match(await itens.first().textContent(), /Chat 1/);
  assert.match(await itens.first().textContent(), /vazio/);
  assert.match(await itens.first().textContent(), /Aberto/);
  await pg.locator('nav [data-tab=chat]').click();
  assert.equal(
    await pg.locator('#msgs', { hasText: 'Primeira conversa' }).count(),
    0,
    'o chat novo está vazio'
  );
  await pg.reload();
  await pg.locator('nav [data-tab=chats]').click();
  assert.equal(
    await pg.locator('#cl [data-a=openchat]').count(),
    1,
    'continua assim depois de recarregar'
  );
});

test('comandos: um chip só (⚡ Comandos); a lista fica em ordem alfabética e favoritar põe o comando na frente', async () => {
  await entra();
  await pg.evaluate(() => {
    localStorage.setItem(
      'pf',
      JSON.stringify({
        ...JSON.parse(localStorage.getItem('pf') || '{}'),
        cmds: [
          { n: 'som', t: 'Troque o som' },
          { n: 'dados', t: 'Mostre os dados' },
          { n: 'erro', t: 'Explique o erro' }
        ]
      })
    );
  });
  await pg.reload();
  await pg
    .locator('#ready-wrap')
    .waitFor({ state: 'hidden' }); /* AV-012: pronto não mostra status */
  assert.equal(
    await pg.locator('#chips .cmd').count(),
    1,
    'só o chip ⚡ Comandos, sem um chip por comando'
  );
  assert.match(await pg.locator('#chips .cmd').textContent(), /Comandos/);
  const nomes = async () =>
    (await pg.locator('#sh-l .it b').allTextContents()).filter(
      t => t.startsWith('/') || t.startsWith('⭐')
    );
  await pg.locator('#cmdsb').click();
  assert.deepEqual(await nomes(), ['/dados', '/erro', '/som'], 'ordem alfabética');
  await pg.locator('#sh-l .it', { hasText: '/som' }).click();
  await janela(/Troque o som/, {}); // 1º botão: Usar
  assert.equal(await pg.locator('#ta').inputValue(), 'Troque o som ');
  await pg.locator('#ta').fill('');
  await pg.locator('#cmdsb').click();
  await pg.locator('#sh-l .it', { hasText: '/som' }).click();
  await pg
    .locator('.dlg')
    .last()
    .getByRole('button', { name: /Favoritar/ })
    .click();
  await pg.locator('#sh-l .it').first().waitFor();
  assert.deepEqual(
    await nomes(),
    ['⭐ /som', '/dados', '/erro'],
    'favorito na frente, o resto em ordem'
  );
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

test('histórico: compara commits e restaura uma versão antiga sem apagar o histórico', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Crie a página');
  await respostaPronta();
  await pg.locator('button[data-a=commit]').last().click();
  await janela(/Mensagem do commit/, { campo: 'Página histórica' });
  await texto('.st', 'Commit feito em');

  const novoSha = alvo.github.refs.get('main'),
    antigoSha = alvo.github.commits.get(novoSha).parents[0];
  const abrirHistorico = async () => {
    await pg.locator('#brT').click(); // branch no topo abre a folha de branches
    await texto('#sh-t', 'Branches de eu/app');
    await pg.locator('#sh-l .it', { hasText: 'Histórico de commits' }).click();
    await texto('#sh-t', 'Histórico de main');
  };

  await abrirHistorico();
  await pg.locator('#sh-l .it', { hasText: 'Primeiro commit' }).click();
  await texto('#sh-t', 'Commit ' + antigoSha.slice(0, 7));
  await pg.locator('#sh-l .it', { hasText: 'Comparar com a versão atual' }).click();
  await pg.locator('#pvw.on').waitFor();
  await pg.frameLocator('#pvf').getByText('Oi').waitFor();
  await pg.frameLocator('#pvf').getByText('Olá mundo').waitFor();
  await pg.locator('#pvx').click();
  await pg.locator('#pvw.on').waitFor({ state: 'detached' });

  await abrirHistorico();
  await pg.locator('#sh-l .it', { hasText: 'Primeiro commit' }).click();
  await texto('#sh-t', 'Commit ' + antigoSha.slice(0, 7));
  await pg.locator('#sh-l .it', { hasText: 'Restaurar esta versão' }).click();
  await janela(/Restaurar a branch main para o estado do commit/);
  await toast('Branch restaurada');
  assert.equal(alvo.github.arvoreDe('main')['index.html'], '<h1>Oi</h1>');
  assert.equal(
    alvo.github.commits.get(alvo.github.refs.get('main')).parents[0],
    novoSha,
    'a restauração cria um novo commit filho e preserva o histórico'
  );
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
  assert.equal(await pg.locator('#pvph.on').count(), 0, 'sem Phaser, sem o aviso');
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

test('inspetor visual: seleciona elemento e aplica estilos temporários na prévia', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Crie a página');
  await respostaPronta();
  await pg.locator('button[data-a=prev]').last().click();
  await pg.frameLocator('#pvf').locator('h1', { hasText: 'Olá mundo' }).waitFor();
  await pg.locator('#pvi').click();
  await pg.frameLocator('#pvf').locator('h1', { hasText: 'Olá mundo' }).click();
  await pg.locator('#pvitag').getByText('<h1>').waitFor();
  await pg.locator('#pvicolor').evaluate(el => {
    el.value = '#ff0000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const corAplicada = await pg
    .frameLocator('#pvf')
    .locator('h1')
    .evaluate(
      el =>
        new Promise(resolve => {
          const inicio = Date.now();
          const verificar = () => {
            if (getComputedStyle(el).color === 'rgb(255, 0, 0)') return resolve(true);
            if (Date.now() - inicio > 2500) return resolve(false);
            setTimeout(verificar, 25);
          };
          verificar();
        })
    );
  assert.equal(corAplicada, true, 'a cor deve mudar na prévia isolada');
  await pg.locator('#pvireset').click();
  await pg.locator('#pvix').click();
  await pg.locator('#pvx').click();
});

test('autoverificação funcional: executa ações declarativas na prévia isolada', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(
    'Pronto.\n```file:index.html\n<!doctype html><html><head><title>Teste</title></head><body>\n<button data-testid="adicionar">Adicionar</button><p data-testid="total">0</p>\n<script>document.querySelector("[data-testid=adicionar]").addEventListener("click",()=>document.querySelector("[data-testid=total]").textContent="1")</script>\n</body></html>\n```\n' +
      '```testes\n' +
      JSON.stringify({
        versao: 1,
        testes: [
          {
            nome: 'Adicionar item',
            passos: [{ acao: 'clicar', seletor: '[data-testid=adicionar]' }],
            verificar: [{ tipo: 'texto', seletor: '[data-testid=total]', igual: '1' }]
          }
        ]
      }) +
      '\n```\nPronto para testar.'
  );
  await envia('Crie um contador simples com botão');
  await respostaPronta();
  await texto('#msgs', '1 teste(s) funcional(is) aprovado(s)', 12000);
});
test('autoverificação Phaser: testa boot, cena, toque, teclado, posição, colisão e corpos na prévia isolada', async () => {
  await entra();
  await escolheRepo();
  const contrato = {
    versao: 1,
    testes: [
      {
        nome: 'Jogo Arena: controles, recurso e colisão',
        passos: [
          { acao: 'toque', x: 0.5, y: 0.5 },
          { acao: 'aguardar', ms: 30 },
          { acao: 'pressionar', seletor: '@jogo', valor: 'ArrowRight' },
          { acao: 'aguardar', ms: 30 }
        ],
        verificar: [
          { tipo: 'phaser' },
          { tipo: 'cena', igual: 'Arena' },
          { tipo: 'recurso', categoria: 'textura', chave: 'player' },
          { tipo: 'dado', chave: 'colisoes', igual: 1 },
          { tipo: 'objetos', nome: 'player', igual: 1 },
          { tipo: 'corpos', igual: 1 },
          { tipo: 'posicao', nome: 'player', eixo: 'x', minimo: 39, maximo: 41 }
        ]
      },
      {
        nome: 'Transição para a cena de vitória',
        passos: [{ acao: 'toque', x: 0.95, y: 0.5 }],
        verificar: [{ tipo: 'cena', igual: 'Victory' }]
      }
    ]
  };
  const jogo =
    '<!doctype html><html><head></head><body><script>' +
    'const canvas=document.createElement("canvas");canvas.width=320;canvas.height=240;document.body.appendChild(canvas);' +
    'const dados=new Map([["colisoes",0]]),player={name:"player",x:0,y:20};' +
    'const cena={sys:{settings:{key:"Arena"}},data:{get:k=>dados.get(k),set:(k,v)=>dados.set(k,v)},children:{list:[player]},physics:{world:{bodies:{entries:[{enable:true}]}}}};' +
    'const game={isBooted:true,canvas,scene:{getScenes:()=>activeScenes},textures:{exists:k=>k==="player"}};const vitoria={sys:{settings:{key:"Victory"}}};let activeScenes=[cena];window.Phaser={GAMES:[game]};' +
    'canvas.addEventListener("pointerdown",ev=>{if(ev.clientX-canvas.getBoundingClientRect().left>canvas.width*0.8){activeScenes=[vitoria];return}player.x=20;dados.set("colisoes",1)});' +
    'window.addEventListener("keydown",e=>{if(e.key==="ArrowRight")player.x=40});' +
    '</script></body></html>';
  alvo.ia.fila.push(
    'Pronto.\n```file:index.html\n' +
      jogo +
      '\n```\n```testes\n' +
      JSON.stringify(contrato) +
      '\n```'
  );
  await envia('Crie um jogo Phaser com movimento e colisão');
  await respostaPronta();
  await texto('#msgs', '2 teste(s) funcional(is) aprovado(s)', 12000);
});
test('jogo Phaser: publica em meus-apps sem gravar no repositório de trabalho', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(
    'Pronto.\n```file:index.html\n<!DOCTYPE html>\n<html><head><title>Jogo Phaser</title></head><body>\n<h1>Jogo</h1>\n<script>\nif (window.Phaser) new Phaser.Game({});\n</script>\n</body></html>\n```\nPode testar.'
  );
  await envia('Crie um jogo em Phaser');
  await respostaPronta();
  await pg.locator('button[data-a=prev]').last().click();
  await pg.frameLocator('#pvf').locator('h1', { hasText: 'Jogo' }).waitFor();
  await texto('#pvph.on', 'Jogo Phaser');
  assert.equal(await pg.locator('#pvphu').getAttribute('href'), 'https://eu.github.io/app/');
  await pg.locator('#pvx').click();
  await pg.locator('button[data-a=commit]').last().click();
  await janela(/Mensagem do commit/, { campo: 'Jogo Phaser' });
  await texto('.st', 'Jogo publicado em meus-apps');
  await texto('.st', 'jogo-phaser');
  assert.ok('jogo-phaser/index.html' in alvo.github.meusApps.arvoreDe('main'));
  assert.deepEqual(Object.keys(alvo.github.arvoreDe('main')).sort(), [
    'README.md',
    'app.js',
    'index.html'
  ]);
  assert.ok(
    alvo.github.pedidos.filter(p => p.caminho.startsWith('repos/eu/app') && p.metodo !== 'GET')
      .length === 0,
    'o repositório de origem não deve receber operações de escrita'
  );
  assert.ok(
    alvo.github.meusApps.pedidos.some(
      p => p.caminho.startsWith('repos/cslucas106/meus-apps/') && p.metodo === 'POST'
    ),
    'a publicação deve gravar no repositório meus-apps'
  );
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
  await pgPc.locator('#ready-wrap').waitFor({ state: 'hidden' });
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
  await pg
    .locator('#ready-wrap')
    .waitFor({ state: 'hidden' }); /* AV-012: pronto não mostra status */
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
  await pg.locator('#sh-l .it.modo-video').click();
  await pg.locator('#vped').fill('Quantos brasileiros existem hoje');
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'Dados (1)');
  await abreCenas();
  assert.deepEqual(buscadas, [URL_POP], 'o proxy buscou só o endereço do plano');
  await texto('#vv .vs.ok', 'conferido na fonte');
  await texto('#vv .vs.mal', '250 milhões · sem dado que confira');
  assert.ok(
    await pg.locator('[data-v=aprovar]').isDisabled(),
    'aprovar travado com número inventado'
  );
  await pg.locator('[data-v=corrigir]').click();
  await texto('#vv', 'Pronto para gerar');
  await abreCenas();
  await texto('#vv .vs.ok', '213 milhões · confere com os dados');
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
  await pg.locator('#sh-l .it.modo-codigo').click();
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
          {
            tipo: 'animacao',
            titulo: 'A Selic subindo',
            dados: ['selic'],
            codigo:
              'const k = mola(5); return h("svg", {viewBox: "0 0 1000 1000", width: L, height: A}, h("rect", {x: 400, y: 900 - 600 * k, width: 200, height: 600 * k, fill: cor.destaque}), h("text", {x: 500, y: 980, fill: cor.texto, fontSize: 80, textAnchor: "middle"}, conta("selic", p)));',
            narracao: 'Veja a Selic subindo.'
          },
          { tipo: 'texto', texto: 'Juros altos.', narracao: 'Juros altos.' }
        ],
        post: {
          texto: 'A Selic está em 15%. Veja o que isso quer dizer.',
          hashtags: ['#Selic', 'juros']
        },
        faltando: []
      }) +
      '\n```'
  );
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-video').click();
  await pg.locator('#vped').fill('A Selic hoje');
  /* gaveta: as seções vêm fechadas; a trilha se escolhe pelo ＋ (cartões) e o volume aparece depois */
  assert.equal(await pg.locator('[data-v=op][data-g=musica]').count(), 0, 'seção fechada');
  await abreAcabamento();
  await pg.locator('[data-v=sec][data-s=trilha]').click();
  await texto('[data-v=sec][data-s=trilha]', 'Sem trilha');
  await pg.locator('[data-v=mais][data-g=musica]').click();
  await pg.locator('.vcard[data-g=musica][data-x=calma]').click();
  await texto('[data-v=sec][data-s=trilha]', 'Calma');
  assert.equal(await pg.locator('.vcard[data-g=musica]').count(), 0, 'escolher fecha o ＋');
  await pg.locator('[data-v=sec][data-s=volume]').click();
  await pg.locator('#vvol').fill('70');
  await texto('[data-v=sec][data-s=volume]', '70%');
  await pg.locator('[data-v=sec][data-s=animacoes]').click();
  await pg.locator('[data-v=op][data-g=animacoes][data-x="1"]').click();
  await pg.locator('[data-v=sec][data-s=storyboard]').click();
  await pg.locator('[data-v=op][data-g=storyboard][data-x="1"]').click();
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'Roteiro (');
  await abreCenas();
  await texto('#vv', 'trilha Calma');
  await texto('#vv details.vanim summary', 'Código da animação');
  await texto('[data-v=aprovar]', 'ver o storyboard');
  await pg.locator('[data-v=aprovar]').click();
  /* 🎞️ storyboard primeiro: uma foto por cena com a narração dela; aprovar dispara o vídeo sem gravar o pedido de novo */
  await texto('#vv h3', 'Storyboard:', 20000);
  assert.equal(await pg.locator('#vv .vsbq img').count(), 4);
  await texto('#vv .vsbq', 'A meta está em 15%.');
  assert.equal(await pg.locator('[data-v=sbOuve]').count(), 3, 'a tela de fontes não tem narração');
  assert.equal(alvo.github.execucoes[0].inputs.modo, 'storyboard');
  const commits = alvo.github.pedidos.filter(
    c => c.metodo === 'POST' && /git\/commits$/.test(c.caminho)
  ).length;
  await pg.locator('[data-v=sbAprova]').click();
  await texto('#vv', 'Abrir no GitHub (Release)', 20000);
  assert.equal(alvo.github.execucoes[1].inputs.modo, undefined, 'o vídeo inteiro');
  assert.equal(alvo.github.execucoes[1].inputs.pedido, alvo.github.execucoes[0].inputs.pedido);
  assert.equal(
    alvo.github.pedidos.filter(c => c.metodo === 'POST' && /git\/commits$/.test(c.caminho)).length,
    commits,
    'nenhum commit novo: o pedido já estava gravado'
  );
  /* um commit só com o pedido, que levou a trilha e a legenda escolhidas */
  const arvore = alvo.github.arvoreDe('main');
  const nome = Object.keys(arvore).find(k =>
    /^videos\/selic-hoje-\d{8}-\d{4}\/pedido\.json$/.test(k)
  );
  assert.ok(nome, 'pedido gravado: ' + Object.keys(arvore).join(', '));
  const pedido = JSON.parse(arvore[nome]);
  assert.equal(pedido.musica, 'calma');
  assert.equal(pedido.musicaVolume, 70);
  assert.equal(pedido.efeitos, false, 'efeitos: desligados por padrão');
  assert.equal(pedido.mostrarFontes, true);
  /* 🧪 cena animação: a IA soube que podia (opção ligada) e o código foi junto no pedido */
  assert.match(JSON.stringify(alvo.ia.pedidos[1].systemInstruction), /CENA ANIMAÇÃO/);
  assert.match(pedido.cenas[2].codigo, /conta\("selic", p\)/);
  assert.equal(pedido.legenda, 'animada');
  const item = nome.split('/')[1];
  assert.equal(alvo.github.execucoes[0].inputs.pedido, item);
  assert.ok(await pg.locator('#vv video.vplay').count());
  /* 📣 kit para postar: capa, texto (com as fontes e as hashtags arrumadas) e os arquivos */
  assert.equal(await pg.locator('#vv .vbx').count(), 6);
  assert.ok(await pg.locator('#vv img.vcapa').count());
  const post = await pg.locator('#vpost').inputValue();
  assert.match(post, /^A Selic está em 15%\./);
  assert.match(post, /Fontes: Banco Central/);
  assert.match(post, /#Selic #juros$/);
  /* outra versão do mesmo vídeo (outra voz): mesma pasta, Release novo (AV-049: dentro de Refazer recolhido) */
  await pg.locator('#vv details.vdet summary', { hasText: 'Refazer ou trocar a voz' }).click();
  await pg.locator('[data-v=trocaVoz]').click();
  await pg.locator('#sh-l .it', { hasText: 'Francisca' }).click();
  await pg.locator('[data-v=apagaRel]').waitFor({ timeout: 20000 });
  await texto('#vv', 'Abrir no GitHub (Release)', 20000);
  assert.equal(alvo.github.releases.length, 2);
  /* o Actions de verdade grava o LEIAME.md com uma linha por versão; aqui escrevemos à mão */
  const pasta = 'videos/' + item;
  const [r1, r2] = alvo.github.releases;
  const linha = r =>
    `- [${r.tag_name}](https://github.com/eu/meus-videos/releases/tag/${r.tag_name}) · voz`;
  await alvo.github.responder(
    'https://api.github.com/repos/eu/meus-videos/contents/' + pasta + '/LEIAME.md',
    {
      method: 'PUT',
      body: JSON.stringify({
        message: 'LEIAME',
        branch: 'main',
        content: Buffer.from('# x\n\n' + linha(r1) + '\n' + linha(r2) + '\n').toString('base64')
      })
    }
  );
  /* 🗑 Excluir a versão aberta (a segunda): a pasta fica, porque a primeira continua */
  await pg.locator('[data-v=apagaRel]').click();
  await pg.getByRole('button', { name: 'Excluir', exact: true }).click();
  await texto('#vv', 'Que vídeo você quer?', 15000);
  assert.equal(alvo.github.releases.length, 1, 'só a versão aberta saiu');
  assert.equal(alvo.github.releases[0].tag_name, r1.tag_name);
  assert.ok(alvo.github.arvoreDe('main')[pasta + '/pedido.json'], 'a pasta continua');
  const leiame = alvo.github.arvoreDe('main')[pasta + '/LEIAME.md'];
  assert.ok(
    leiame.includes(r1.tag_name) && !leiame.includes(r2.tag_name),
    'só a linha apagada saiu do LEIAME'
  );
  /* 🗑 na aba Vídeos: a última versão sai, e com ela o Release, a tag e a pasta (o README continua) */
  await pg.locator('nav button[data-tab=vlist]').click();
  await pg.locator('#vl [data-vdel="0"]').click();
  await pg.getByRole('button', { name: 'Excluir', exact: true }).click();
  await texto('#vl', 'Nenhum vídeo ainda', 15000);
  assert.equal(alvo.github.releases.length, 0, 'Release apagado');
  assert.equal(alvo.github.tags.size, 0, 'tags apagadas');
  assert.deepEqual(Object.keys(alvo.github.arvoreDe('main')), ['README.md'], 'pasta apagada');
  assert.ok(
    alvo.github.pedidos.some(
      x => x.metodo === 'DELETE' && /^repos\/eu\/meus-videos\/releases\/\d+$/.test(x.caminho)
    )
  );
  delete alvo.dados;
});

test('Galeria: salva a imagem no GitHub (imagens/<nome>/) e exclui do aparelho e do GitHub', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  await entra();
  /* uma imagem já guardada no aparelho (como se tivesse sido gerada) */
  await pg.evaluate(
    () =>
      new Promise((ok, no) => {
        const q = indexedDB.open('pocketcode-img', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('img', { keyPath: 'id' });
        q.onsuccess = () => {
          const t = q.result.transaction('img', 'readwrite');
          t.objectStore('img').put({
            id: 'gteste1',
            t: Date.now(),
            p: 'gato astronauta',
            mime: 'image/png',
            data: 'iVBORw0KGgo='
          });
          t.oncomplete = ok;
          t.onerror = no;
        };
      })
  );
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-midia').click();
  await pg.locator('nav button[data-tab=mgal]').click();
  await pg.locator('#mg .mth').first().click();
  await pg.locator('#sh-l .it', { hasText: 'Salvar no GitHub' }).click();
  await pg.locator('#mg .mgok').waitFor({ timeout: 15000 });
  const salvos = Object.keys(alvo.github.arvoreDe('main')).filter(k => k.startsWith('imagens/'));
  assert.equal(salvos.length, 2, salvos.join(', '));
  assert.ok(salvos.some(k => /^imagens\/gato-astronauta-\d{8}-\d{4}\/imagem\.png$/.test(k)));
  assert.match(
    alvo.github.arvoreDe('main')[salvos.find(k => k.endsWith('LEIAME.md'))],
    /gato astronauta/
  );
  await pg.locator('#mg .mth').first().click();
  await pg.locator('#sh-l .it', { hasText: 'Excluir' }).click();
  await pg.getByRole('button', { name: 'Do aparelho e do GitHub' }).click();
  await texto('#mg', 'Galeria vazia', 15000); /* AV-056: vazio total tem um primário só */
  assert.deepEqual(Object.keys(alvo.github.arvoreDe('main')), ['README.md']);
});

test('Mídia > Voz: sem internet no meio da narração o app espera e continua (não dá "Failed to fetch")', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  // Uma resposta em andamento basta; as falhas offline não chegam ao GitHub falso nem consomem esta espera.
  alvo.github.demora = 1;
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-midia').click();
  await pg.locator('[data-m=aba][data-x=voz]').click();
  await pg.locator('#mtexto').fill('[animado] Bom dia, pessoal.');
  await pg.locator('[data-m=narra]').click();
  await texto('#mm', 'Gerando a narração', 15000);
  /* o pedido foi para audios/<nome>/pedido.json, sem o [colchete] */
  const arq = Object.keys(alvo.github.arvoreDe('main')).find(k =>
    /^audios\/bom-dia-pessoal-\d{8}-\d{4}\/pedido\.json$/.test(k)
  );
  assert.ok(arq, Object.keys(alvo.github.arvoreDe('main')).join(', '));
  assert.equal(JSON.parse(alvo.github.arvoreDe('main')[arq]).texto, 'Bom dia, pessoal.');
  const falhaNaConsultaDaExecucao = () =>
    pg.waitForEvent('requestfailed', {
      predicate: req =>
        /\/api\/github\/repos\/[^/]+\/[^/]+\/actions\/runs\/\d+$/.test(new URL(req.url()).pathname),
      timeout: 15000
    });
  const primeiraFalha = falhaNaConsultaDaExecucao();
  await pg.context().setOffline(true);
  await primeiraFalha;
  // O acompanhamento tenta de novo após 6 segundos; espere a segunda falha real, não um tempo arbitrário.
  await falhaNaConsultaDaExecucao();
  assert.equal(
    await pg.locator('#mm .warn.vmal').count(),
    0,
    'sem erro enquanto está sem internet'
  );
  assert.match(
    await pg.locator('#mm').innerText(),
    /Gerando a narração/,
    'a narração continua em andamento durante a queda de conexão'
  );
  await pg.context().setOffline(false);
  await texto('#mm', 'Narração pronta', 40000);
  /* 🗑 na própria tela da narração pronta: some o Release, a tag e a pasta audios/<nome>/ */
  await pg.locator('[data-m=apagaVoz]').click();
  await pg.getByRole('button', { name: 'Excluir', exact: true }).click();
  await pg
    .locator('#mm h3', { hasText: 'Narração pronta' })
    .waitFor({ state: 'detached', timeout: 15000 });
  assert.equal(alvo.github.releases.length, 0);
  assert.deepEqual(Object.keys(alvo.github.arvoreDe('main')), ['README.md']);
  /* Ajustes do Vídeo/Mídia também têm ↻ Atualizar app */
  await pg.locator('nav button[data-tab=vset]').click();
  assert.ok(await pg.locator('#vs [data-a=reload]').isVisible());
});

test('validacao-1390: toast embaixo (AV-005), atalhos com snap, campo sem rolagem, Enviar e narração sem verde vazio', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  await entra();
  /* AV-005: trocar de modo não mostra toast; toast real fica embaixo, acima do menu */
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-midia').click();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-codigo').click();
  assert.equal(await pg.locator('#toast').isVisible(), false, 'sem toast de troca de modo');
  await pg.evaluate(() => {
    const t = document.querySelector('#toast');
    document.querySelector('#toast-t').textContent = 'Aviso de teste';
    t.style.display = 'block';
  });
  const pos = await pg.evaluate(() => {
    const t = document.querySelector('#toast').getBoundingClientRect();
    const n = document.querySelector('nav').getBoundingClientRect();
    const h = document.querySelector('header').getBoundingClientRect();
    return { topo: t.top, base: t.bottom, menu: n.top, cabecalho: h.bottom };
  });
  assert.ok(pos.base <= pos.menu, 'toast acima do menu inferior: ' + JSON.stringify(pos));
  assert.ok(pos.topo > pos.cabecalho, 'toast fora do título: ' + JSON.stringify(pos));
  await pg.evaluate(() => (document.querySelector('#toast').style.display = 'none'));
  /* achado 2: a rolagem dos atalhos nunca para no meio de um botão e o último entra inteiro */
  const snap = await pg.evaluate(async () => {
    const c = document.querySelector('#chips');
    const medePrimeiro = () => {
      const cr = c.getBoundingClientRect();
      const vis = [...c.querySelectorAll('button')]
        .filter(b => b.offsetParent !== null)
        .filter(b => {
          const r = b.getBoundingClientRect();
          return r.right > cr.left + 1 && r.left < cr.right - 1;
        });
      return vis.length ? vis[0].getBoundingClientRect().left - cr.left : null;
    };
    c.scrollLeft = 40;
    await new Promise(r => setTimeout(r, 500));
    const aposRolagem = medePrimeiro();
    c.scrollLeft = c.scrollWidth;
    await new Promise(r => setTimeout(r, 500));
    const cr = c.getBoundingClientRect();
    const btns = [...c.querySelectorAll('button')].filter(b => b.offsetParent !== null);
    const ultimo = btns[btns.length - 1].getBoundingClientRect();
    return { aposRolagem, ultimoDireita: ultimo.right, bordaDireita: cr.right };
  });
  assert.ok(
    Math.abs(snap.aposRolagem - 10) <= 2,
    'rolagem para no início de um botão, nunca no meio: ' + snap.aposRolagem
  );
  assert.ok(
    snap.ultimoDireita <= snap.bordaDireita - 8,
    'último botão entra inteiro no fim da rolagem: ' + JSON.stringify(snap)
  );
  /* achados 3 e 4: campo vazio sem rolagem e Enviar sem verde */
  const campo = await pg.evaluate(() => {
    const t = document.querySelector('#ta');
    const s = document.querySelector('#snd');
    const cs = getComputedStyle(s);
    return {
      vazio: s.classList.contains('vazio'),
      fundo: cs.backgroundColor,
      rolagem: getComputedStyle(t).overflowY,
      altura: t.clientHeight
    };
  });
  assert.equal(campo.vazio, true, 'Enviar nasce vazio');
  assert.equal(campo.fundo, 'rgb(26, 36, 56)', 'Enviar vazio sem verde: ' + campo.fundo);
  assert.equal(campo.rolagem, 'hidden', 'campo sem rolagem enquanto vazio');
  assert.equal(campo.altura, 44, 'campo vazio com uma linha: ' + campo.altura);
  await pg.locator('#ta').fill('oi');
  const cheio = await pg.evaluate(() => {
    const s = document.querySelector('#snd');
    const cs = getComputedStyle(s);
    return { vazio: s.classList.contains('vazio'), fundo: cs.backgroundColor };
  });
  assert.equal(cheio.vazio, false, 'Enviar com texto deixa de ser vazio');
  assert.equal(cheio.fundo, 'rgb(16, 185, 129)', 'Enviar com texto fica verde: ' + cheio.fundo);
  await pg.locator('#ta').fill('');
  assert.equal(
    await pg.locator('#snd').evaluate(b => b.classList.contains('vazio')),
    true,
    'Enviar volta a ser vazio ao limpar o campo'
  );
  assert.equal(
    await pg.locator('#ta').evaluate(t => t.clientHeight),
    44,
    'campo volta a uma linha ao limpar'
  );
  /* achado 4 (Mídia): "Gerar narração" desabilitado sem texto, verde com texto */
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-midia').click();
  await pg.locator('[data-m=aba][data-x=voz]').click();
  const narraVazio = await pg.evaluate(() => {
    const b = document.querySelector('[data-m="narra"]');
    const cs = getComputedStyle(b);
    return { desabilitado: b.disabled, fundo: cs.backgroundColor };
  });
  assert.equal(narraVazio.desabilitado, true, 'Gerar narração desabilitado com o texto vazio');
  assert.equal(
    narraVazio.fundo,
    'rgb(26, 36, 56)',
    'Gerar narração vazio sem verde: ' + narraVazio.fundo
  );
  await pg.locator('#mtexto').fill('Olá, mundo.');
  const narraCheio = await pg.evaluate(() => {
    const b = document.querySelector('[data-m="narra"]');
    const cs = getComputedStyle(b);
    return { desabilitado: b.disabled, fundo: cs.backgroundColor };
  });
  assert.equal(narraCheio.desabilitado, false, 'Gerar narração habilitado com texto');
  assert.equal(
    narraCheio.fundo,
    'rgb(16, 185, 129)',
    'Gerar narração com texto fica verde: ' + narraCheio.fundo
  );
});

test('roteiro livre: tema sem dados oferece o roteiro livre; anos conferidos na Wikipédia, linha do tempo e aviso', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  const WIKI =
    'https://pt.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&formatversion=2&titles=Thelema';
  const lidas = [];
  alvo.dados = async u => {
    lidas.push(u);
    return Response.json({
      query: {
        pages: [
          {
            title: 'Thelema',
            extract:
              'Thelema é uma filosofia criada por Aleister Crowley. Em 1904 ele escreveu O Livro da Lei. Em 1920 fundou a Abadia de Thelema em Cefalù.'
          }
        ]
      }
    });
  };
  const ano = (id, valor) => ({
    id,
    rotulo: 'ano ' + valor,
    valor,
    unidade: 'ano',
    fonte: 'Wikipédia · Thelema',
    url: WIKI,
    data: 'consultado em 2026-11'
  });
  alvo.ia.fila.push(
    /* 1º: plano de buscas, num tema sem estatística */
    '```json\n{"buscas":[],"impossivel":"sem dados: é um tema de filosofia","semDados":true}\n```',
    /* 2º: quais artigos da Wikipédia ler */
    '```json\n{"artigos":["Thelema"]}\n```',
    /* 3º: o roteiro livre */
    '```json\n' +
      JSON.stringify({
        titulo: 'O que é Thelema',
        dados: [ano('a1904', 1904), ano('a1920', 1920)],
        cenas: [
          {
            tipo: 'titulo',
            titulo: 'O que é Thelema?',
            narracao: 'Você já ouviu falar de Thelema?'
          },
          {
            tipo: 'linhaTempo',
            titulo: 'Como começou',
            eventos: [
              { dado: 'a1904', texto: 'Crowley escreve O Livro da Lei' },
              { dado: 'a1920', texto: 'Abadia de Thelema em Cefalù' }
            ],
            narracao: 'Tudo começou em 1904, e em 1920 veio a Abadia.'
          },
          {
            tipo: 'lista',
            titulo: 'Três ideias',
            itens: ['Faz o que tu queres', 'Vontade verdadeira', 'Amor sob vontade'],
            narracao: 'São três ideias centrais.'
          },
          {
            tipo: 'texto',
            texto: 'Uma filosofia do século 20.',
            narracao: 'Uma filosofia do século 20.'
          }
        ],
        post: { texto: 'Thelema nasceu em 1904.', hashtags: ['#Thelema'] }
      }) +
      '\n```'
  );
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-video').click();
  await pg.locator('#vped').fill('O que é Thelema');
  /* sem storyboard (o padrão): o aprovar vai direto para o vídeo inteiro.
     Datas da Wikipédia: a seção Datas só aparece no roteiro livre; a escolha fica guardada ao voltar para "com dados" */
  await pg.locator('[data-v=op][data-g=livre][data-x="1"]').click();
  await abreAcabamento();
  await pg.locator('[data-v=sec][data-s=datas]').click();
  await pg.locator('[data-v=mais][data-g=wiki]').click();
  await pg.locator('.vcard[data-g=wiki][data-x="1"]').click();
  await texto('[data-v=sec][data-s=datas]', 'Wikipédia');
  await pg.locator('[data-v=op][data-g=livre][data-x="0"]').click();
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'Que tal um roteiro livre?', 15000);
  await pg.locator('[data-v=livreAgora]').click();
  await texto('#vv', 'Roteiro livre:', 15000);
  await abreCenas();
  assert.deepEqual(lidas, [WIKI], 'o app leu o artigo da Wikipédia');
  await texto('#vv .vs.ok', 'conferido na Wikipédia');
  await texto('#vv .vev', 'Crowley escreve O Livro da Lei');
  await texto('#vv .vev', 'Faz o que tu queres');
  await texto('#vv', 'Texto para postar');
  assert.ok(await pg.locator('[data-v=aprovar]').isEnabled(), 'roteiro livre conferido');
  /* os anos aparecem sem ponto */
  assert.ok((await pg.locator('#vv .vev').first().innerText()).includes('1904'));
  assert.ok(!(await pg.locator('#vv').innerText()).includes('1.904'));
  await pg.locator('[data-v=aprovar]').click();
  await texto('#vv', 'Abrir no GitHub (Release)', 20000);
  const arq = Object.keys(alvo.github.arvoreDe('main')).find(k =>
    /^videos\/o-que-e-thelema-.*\/pedido\.json$/.test(k)
  );
  const p = JSON.parse(alvo.github.arvoreDe('main')[arq]);
  assert.equal(p.livre, true);
  assert.equal(p.cenas[1].tipo, 'linhaTempo');
  assert.match(
    await pg.locator('#vpost').inputValue(),
    /Texto escrito com IA; só as datas e os números foram conferidos/
  );
  delete alvo.dados;
});

test('Fontes: cadastrar uma fonte nova avisa que falta liberar o domínio no Cloudflare', async () => {
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-video').click();
  await pg.locator('nav button[data-tab=vfontes]').click();
  await pg.locator('[data-vf=nova]').click();
  await pg.locator('#ffN').fill('Prefeitura de Recife · dados abertos');
  await pg.locator('#ffH').fill('https://dados.recife.pe.gov.br/dataset');
  await pg.locator('#ffO').fill('Ônibus, escolas e saúde da cidade');
  await pg.locator('#ffE').fill('https://dados.recife.pe.gov.br/api/3/action/package_list');
  await pg.locator('[data-vf=salva]').click();
  await texto('#vf', 'Falta liberar no Cloudflare');
  await texto('#vf .vs.mal', 'falta liberar o domínio');
  assert.match(await pg.locator('#vf .warn code').last().innerText(), /dados\.recife\.pe\.gov\.br/);
  /* apagar */
  await pg.locator('#vf [data-vf=apaga]').click();
  await pg.getByRole('button', { name: 'Apagar', exact: true }).click();
  await pg.waitForFunction(() => !document.querySelector('#vf [data-vf=apaga]'));
});

test('Chat livre: Phaser é padrão para jogos, mas não é forçado em páginas', async () => {
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-livre').click();
  await texto('#repoT', 'Chat livre');
  alvo.ia.fila.push('Página pronta.', 'Jogo pronto.');
  await envia('Crie uma página de contato');
  await texto('#msgs', 'Página pronta.');
  const sysPagina = JSON.stringify(alvo.ia.pedidos[0].systemInstruction);
  assert.doesNotMatch(sysPagina, /Motor padrão para este jogo/);
  await envia('Crie um jogo de plataforma');
  await texto('#msgs', 'Jogo pronto.');
  const sysJogo = JSON.stringify(alvo.ia.pedidos[1].systemInstruction);
  assert.match(sysJogo, /Motor padrão para este jogo/);
  assert.match(sysJogo, /Phaser 3\.90\.0/);
});

test('📚 minhas skills: fixar no Chat livre manda a skill inteira; skill nova salva no minhas-skills; a IA lê com ```skill', async () => {
  alvo.github = criaGitHub({
    repo: 'minhas-skills',
    arquivos: {
      'README.md': '# skills',
      'jogos/threejs-3d.md':
        '---\nnome: threejs-3d\ndescricao: Cenas 3D no celular\n---\nUse sempre o importmap do three.'
    }
  });
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-livre').click();
  await texto('#repoT', 'Chat livre');
  await pg.locator('#skb').click();
  await texto('#sh-t', 'Fixar skill neste chat');
  await pg.locator('#sh-l .it', { hasText: 'Jogos' }).click();
  await pg.locator('#sh-l .it', { hasText: 'threejs-3d' }).click();
  await texto('#chips .skp', 'threejs-3d ✕');
  /* a IA entrega uma skill nova: o card salva direto no repositório central */
  alvo.ia.fila.push(
    'Pronto:\n```skill-nova:jogos/plataforma.md\n---\nnome: plataforma\ndescricao: Jogos de plataforma\n---\n1. Gravidade de verdade.\n```'
  );
  await envia('Crie uma skill de jogos de plataforma');
  await pg.locator('button[data-a=skillsalva]').waitFor({ timeout: 8000 });
  const sys = JSON.stringify(alvo.ia.pedidos[0].systemInstruction);
  assert.match(
    sys,
    /SKILLS FIXADAS[\s\S]*Use sempre o importmap do three\./,
    'a skill fixada foi inteira'
  );
  assert.match(sys, /skill-nova:area\//, 'a IA sabe criar skills');
  await pg.locator('button[data-a=skillsalva]').click();
  await texto('#msgs .st', 'Skill salva');
  assert.match(
    alvo.github.arvoreDe('main')['jogos/plataforma.md'],
    /^---\nnome: plataforma[\s\S]*Gravidade de verdade\.\n$/
  );
  /* sem fixar: a IA vê a lista e pede para ler (bloco skill); o app busca e continua sozinho */
  await pg.locator('#chips .skp').click();
  assert.equal(await pg.locator('#chips .skp').count(), 0);
  alvo.ia.fila.push(
    'Vou ler a skill.\n```skill\njogos/plataforma.md\n```',
    'Feito, com gravidade.'
  );
  await envia('Faça um jogo de plataforma');
  /* o app pergunta quais skills enviar (vem tudo marcado) */
  await janela(/A IA quer ler/);
  await texto('#msgs', 'Feito, com gravidade.');
  const ped = alvo.ia.pedidos.at(-1);
  assert.match(
    JSON.stringify(ped.contents),
    /### skill:jogos\/plataforma\.md[\s\S]*Gravidade de verdade/
  );
  assert.match(
    JSON.stringify(ped.systemInstruction),
    /jogos\/plataforma\.md \(plataforma\): Jogos de plataforma/
  );
  await texto('#msgs', '📚 App enviou à IA');
});

test('📷 fotos da cena: Brave principal com Safe Search, fallback, troca de fonte (NASA) e a foto escolhida vai baixada junto com o pedido', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  const foto = (n, w = 1600) => ({
    pageid: n,
    index: n,
    title: 'File:Coffee ' + n + '.jpg',
    imageinfo: [
      {
        thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Coffee_${n}.jpg/1280px-Coffee_${n}.jpg`,
        url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/Coffee_${n}.jpg`,
        descriptionurl: `https://commons.wikimedia.org/wiki/File:Coffee_${n}.jpg`,
        width: w,
        height: 1200,
        mime: 'image/jpeg',
        extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'Ana ' + n } }
      }
    ]
  });
  const buscas = [],
    buscasBrave = [];
  alvo.dados = async u => {
    if (/api\.search\.brave\.com\/res\/v1\/images\/search/.test(u)) {
      const q = new URL(u).searchParams;
      buscasBrave.push([q.get('q'), q.get('safesearch')]);
      if (!/coffee beans/.test(q.get('q'))) return Response.json({ results: [] });
      return Response.json({
        results: [1, 2].map(n => ({
          title: 'Coffee beans ' + n,
          url: 'https://exemplo' + n + '.com/cafe',
          source: 'exemplo' + n + '.com',
          thumbnail: { src: 'https://imgs.search.brave.com/t' + n, width: 500, height: 375 },
          properties: {
            url: 'https://cdn.exemplo.com/cafe-' + n + '.jpg',
            width: 1600,
            height: 1200
          }
        }))
      });
    }
    if (/commons\.wikimedia\.org\/w\/api\.php/.test(u)) {
      const q = new URL(u).searchParams.get('gsrsearch');
      buscas.push(q);
      return Response.json({ query: { pages: /coffee beans/.test(q) ? [foto(1), foto(2)] : [] } });
    }
    if (/images-api\.nasa\.gov\/search/.test(u))
      return Response.json({
        collection: {
          items: [
            {
              data: [{ nasa_id: 'ISS-1', title: 'Coffee in space', center: 'JSC' }],
              links: [
                {
                  href: 'https://images-assets.nasa.gov/image/ISS-1/ISS-1~thumb.jpg',
                  render: 'image'
                }
              ]
            }
          ]
        }
      });
    if (
      /^https:\/\/(upload\.wikimedia\.org|images-assets\.nasa\.gov|imgs\.search\.brave\.com|cdn\.exemplo\.com)\//.test(
        u
      )
    )
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 1, 2]), {
        headers: { 'Content-Type': 'image/jpeg' }
      });
    return new Response('', { status: 404 });
  };
  alvo.ia.fila.push(
    '```json\n' +
      JSON.stringify({
        titulo: 'Café',
        dados: [],
        cenas: [
          {
            tipo: 'titulo',
            titulo: 'Café',
            narracao: 'Você sabe de onde vem o café?',
            foto: 'coffe beens'
          },
          { tipo: 'texto', texto: 'Ele nasceu na Etiópia.', narracao: 'Ele nasceu na Etiópia.' }
        ],
        post: { texto: 'Café!', hashtags: ['#cafe'] }
      }) +
      '\n```'
  );
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-video').click();
  await pg.locator('[data-v=op][data-g=livre][data-x="1"]').click();
  await pg.locator('#vped').fill('Curiosidades do café');
  await abreAcabamento();
  await pg.locator('[data-v=sec][data-s=imagens]').click();
  await pg.locator('[data-v=mais][data-g=imagens]').click();
  await pg.locator('.vcard[data-g=imagens][data-x=fotos]').click();
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'Roteiro (', 15000);
  await abreCenas();
  await texto('#vv', 'Sem foto para "coffe beens"', 15000);
  /* a busca abre no Brave (principal) com o termo da IA (errado); sem resultado, cai para o fallback e avisa */
  await pg.locator('[data-v=fotoAbre]').first().click();
  await texto('.vbusca', 'Safe Search: ligado');
  await texto('.vbusca', 'mostrando NASA (fallback)');
  /* corrigir o termo e desligar o Safe Search: busca de novo no Brave, já sem o filtro */
  await pg.locator('#vfq').fill('coffee beans');
  await pg.locator('[data-v=fotoSafe]').click();
  await texto('.vbusca', 'Safe Search: desligado');
  await texto('.vbusca', 'Resultados do Brave');
  assert.equal(await pg.locator('.vgf').count(), 2);
  await pg.locator('.vgf').nth(1).click();
  await texto('.vfoto', 'exemplo2.com');
  assert.equal(
    (await pg.locator('.vfoto').first().innerText()).includes('Confira a licença'),
    false,
    'crédito sem a frase de licença'
  );
  assert.equal(await pg.locator('.vbusca').count(), 0, 'escolher fecha a busca');
  /* trocar pela NASA (reabrir volta para o Brave, com o Safe Search desligado guardado) */
  await pg.locator('[data-v=fotoAbre]').first().click();
  await texto('.vbusca', 'Resultados do Brave');
  await texto('.vbusca', 'Safe Search: desligado');
  assert.equal(await pg.locator('.vgf.on').count(), 1, 'a foto atual aparece marcada');
  /* folha embaixo da tela, menor que a tela; arrastar a alça para baixo fecha */
  const folha = await pg.locator('.vbusca-foto').boundingBox(),
    tela = pg.viewportSize();
  assert.ok(folha && tela && folha.height < tela.height * 0.65, 'folha menor que a tela');
  assert.ok(folha.y + folha.height > tela.height - 24, 'folha ancorada embaixo');
  const alca = await pg.locator('.vbusca-alca').boundingBox();
  await pg.mouse.move(alca.x + alca.width / 2, alca.y + alca.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(alca.x + alca.width / 2, alca.y + 140, { steps: 8 });
  await pg.mouse.up();
  assert.equal(await pg.locator('.vbusca').count(), 0, 'arrastar para baixo fecha a busca');
  await pg.locator('[data-v=fotoAbre]').first().click();
  await texto('.vbusca', 'Resultados do Brave');
  await pg.locator('[data-v=fotoFonte][data-x=nasa]').click();
  await texto('.vbusca', 'Resultados do NASA');
  await pg.locator('.vgf').first().click();
  await texto('.vfoto', 'NASA / JSC');
  await texto('.vfoto', 'Domínio público (NASA)');
  /* Commons só entra no fallback: busca automática do roteiro e a busca ao abrir (termo da IA) */
  assert.deepEqual(buscas, ['coffe beens filetype:bitmap', 'coffe beens filetype:bitmap']);
  /* Brave: automático e ao abrir com Safe Search ligado; depois de desligar, as buscas vão com off */
  assert.deepEqual(buscasBrave, [
    ['coffe beens', 'strict'],
    ['coffe beens', 'strict'],
    ['coffee beans', 'off'],
    ['coffee beans', 'off'],
    ['coffee beans', 'off'] /* reabrir depois de arrastar a folha para fechar */
  ]);
  await pg.locator('[data-v=aprovar]').click();
  await texto('#vv', 'Abrir no GitHub (Release)', 20000);
  const arvore = alvo.github.arvoreDe('main');
  const nome = Object.keys(arvore).find(k => /^videos\/cafe-.*\/pedido\.json$/.test(k));
  const pasta = nome.replace(/\/pedido\.json$/, '');
  const pedido = JSON.parse(arvore[nome]);
  assert.equal(pedido.cenas[0].imagem, 'foto-1.jpg');
  assert.equal(pedido.cenas[0].foto.fonte, 'NASA');
  assert.equal(
    pedido.cenas[0].foto.url,
    'https://images-assets.nasa.gov/image/ISS-1/ISS-1~large.jpg'
  );
  assert.ok(pasta + '/fundos/foto-1.jpg' in arvore, 'a foto foi gravada junto com o pedido');
});

test('🔊 sons de ambiente: a IA marca a cena, o app acha no Freesound, dá para trocar e o som vai baixado com o pedido', async () => {
  alvo.github = criaGitHub({ repo: 'meus-videos', arquivos: { 'README.md': '# vídeos' } });
  const som = (id, nome) => ({
    id,
    name: nome,
    username: 'joao',
    license: 'http://creativecommons.org/publicdomain/zero/1.0/',
    duration: 12.4,
    url: `https://freesound.org/people/joao/sounds/${id}/`,
    previews: { 'preview-hq-mp3': `https://cdn.freesound.org/previews/1/${id}_9-hq.mp3` }
  });
  const buscas = [];
  alvo.dados = async u => {
    if (/freesound\.org\/apiv2\/search/.test(u)) {
      const q = new URL(u).searchParams.get('query');
      buscas.push(q);
      return Response.json({
        results: /rain/.test(q) ? [som(1, 'Rain on roof')] : [som(2, 'Ocean waves')]
      });
    }
    if (/^https:\/\/cdn\.freesound\.org\//.test(u))
      return new Response(new Uint8Array([0x49, 0x44, 0x33, 3, 0]), {
        headers: { 'Content-Type': 'audio/mpeg' }
      });
    return new Response('', { status: 404 });
  };
  alvo.ia.fila.push(
    '```json\n' +
      JSON.stringify({
        titulo: 'Chuva',
        dados: [],
        cenas: [
          { tipo: 'titulo', titulo: 'Chuva', narracao: 'Você gosta de chuva?', som: 'heavy rain' },
          { tipo: 'texto', texto: 'O mar acalma.', narracao: 'O mar acalma.' }
        ]
      }) +
      '\n```'
  );
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-video').click();
  await pg.locator('[data-v=op][data-g=livre][data-x="1"]').click();
  await pg.locator('#vped').fill('Sons da chuva');
  await abreAcabamento();
  await pg.locator('[data-v=sec][data-s=sons]').click();
  await pg.locator('[data-v=mais][data-g=sons]').click();
  await pg.locator('.vcard[data-g=sons][data-x=ia]').click();
  await texto('[data-v=sec][data-s=sons]', 'IA escolhe');
  await pg.locator('#vsvol').fill('70');
  await texto('[data-v=sec][data-s=sons]', '70%');
  await pg.locator('[data-v=montar]').click();
  await texto('#vv', 'som em 1 cena(s)', 15000);
  await abreCenas();
  await texto('#vv .vsom', 'Rain on roof', 15000);
  assert.match(JSON.stringify(alvo.ia.pedidos[0].systemInstruction), /SOM DE AMBIENTE/);
  /* a cena 2 não tinha som: dá para pôr um */
  await pg.locator('[data-v=somAbre]').nth(1).click();
  await pg.locator('#vsq').fill('ocean waves');
  await pg.locator('#vsq').press('Enter');
  await texto('.vbusca', 'Resultados do Freesound');
  await pg.locator('[data-v=somEscolhe]').first().click();
  await texto('#vv', 'Ocean waves');
  assert.deepEqual(buscas, ['heavy rain', 'ocean waves']);
  await texto('#vv', 'som em 2 cena(s)');
  await pg.locator('[data-v=aprovar]').click();
  await texto('#vv', 'Abrir no GitHub (Release)', 20000);
  const arvore = alvo.github.arvoreDe('main');
  const nome = Object.keys(arvore).find(k => /^videos\/chuva-.*\/pedido\.json$/.test(k));
  const pasta = nome.replace(/\/pedido\.json$/, '');
  const pedido = JSON.parse(arvore[nome]);
  assert.deepEqual(
    pedido.cenas.map(c => [c.somArquivo, c.som && c.som.titulo]),
    [
      ['som-1.mp3', 'Rain on roof'],
      ['som-2.mp3', 'Ocean waves']
    ]
  );
  assert.ok(pasta + '/sons/som-1.mp3' in arvore && pasta + '/sons/som-2.mp3' in arvore);
  assert.equal(pedido.sonsVolume, 70);
});

test('📚 skills: criar pasta nova e adicionar uma skill escrita à mão (vai para o minhas-skills)', async () => {
  alvo.github = criaGitHub({
    repo: 'minhas-skills',
    arquivos: {
      'README.md': '# skills',
      'jogos/threejs-3d.md': '---\nnome: threejs-3d\ndescricao: 3D\n---\nx'
    }
  });
  /* janelas em sequência (uma abre quando a outra fecha): espera cada uma pelo texto dela */
  const dlg = async (re, valor) => {
    const d = pg.locator('.dlg', { has: pg.locator('.dlg-t', { hasText: re }) });
    await d.waitFor({ timeout: 8000 });
    await d.locator('.dlg-i').fill(valor);
    await d.locator('button[type=submit]').click();
    await d.waitFor({ state: 'detached' });
  };
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-livre').click();
  await texto('#repoT', 'Chat livre');
  await pg.locator('#skb').click();
  await pg.locator('#sh-l .it', { hasText: 'Criar pasta' }).click();
  await dlg(/Nome da pasta nova/, 'Música Ambiente');
  await dlg(/Nome da skill/, 'Trilha Calma!');
  await pg.locator('.dlg button', { hasText: 'Eu escrevo agora' }).click();
  await dlg(/Descrição em uma linha/, 'Para trilhas tranquilas');
  await dlg(/Instruções da skill/, '1. Use 70 bpm.\n2. Acordes longos.');
  await texto('#sh-t', 'musica-ambiente');
  assert.equal(
    alvo.github.arvoreDe('main')['musica-ambiente/trilha-calma.md'],
    '---\nnome: trilha-calma\ndescricao: Para trilhas tranquilas\n---\n\n1. Use 70 bpm.\n2. Acordes longos.\n'
  );
  await texto('#sh-l', 'trilha-calma');
  /* ➕ Adicionar skill aqui, numa pasta que já existe, pedindo à IA: o pedido vai para a caixa de mensagem */
  await pg.locator('#sh-l .it', { hasText: 'Adicionar skill aqui' }).click();
  await dlg(/Nome da skill/, 'piano');
  await pg.locator('.dlg button', { hasText: 'A IA escreve' }).click();
  assert.match(
    await pg.locator('#ta').inputValue(),
    /^Crie uma skill na pasta musica-ambiente chamada piano que ensine a: $/
  );
});

test('arquivos: editor manual salva por commit, renomear move o arquivo e apagar respeita o cancelamento', async () => {
  await entra();
  await escolheRepo();
  await pg.locator('nav [data-tab=files]').click();

  // Editar manualmente não precisa chamar a IA e grava o conteúdo na branch.
  await abrePasta('');
  await pg.locator('[data-a=fmenu][data-p="README.md"]').click();
  await pg.locator('#sh-l .it', { hasText: 'Editar na mão' }).click();
  await pg.locator('#edw.on').waitFor();
  await pg.locator('#edta').fill('# Editado pelo editor manual\n\nConteúdo preservado.');
  await pg.locator('#edsv').click();
  await janela(/Mensagem do commit/, { campo: 'Editar README manualmente' });
  await texto('#s-ed', 'Commit feito em');
  assert.match(alvo.github.arvoreDe('main')['README.md'], /Editado pelo editor manual/);
  // O editor permanece aberto após salvar; feche-o antes de continuar a jornada.
  await pg.locator('#edx').click();
  await pg.locator('#edw.on').waitFor({ state: 'hidden' });

  // Renomear/mover é um commit de árvore: o arquivo antigo some e o novo mantém o conteúdo.
  await abrePasta('js');
  await pg.locator('[data-a=fmenu][data-p="js/app.js"]').click();
  await pg.locator('#sh-l .it', { hasText: 'Renomear / mover' }).click();
  await janela(/Novo nome ou caminho/, { campo: 'src/app.js' });
  await toast('Renomeado para src/app.js');
  assert.equal(alvo.github.arvoreDe('main')['js/app.js'], undefined);
  assert.equal(alvo.github.arvoreDe('main')['src/app.js'], 'let pontos = 0;');

  // Cancelar a confirmação não altera o repositório; confirmar cria a exclusão recuperável no Git.
  await abrePasta('src');
  await pg.locator('[data-a=fmenu][data-p="src/app.js"]').click();
  await pg.locator('#sh-l .it', { hasText: 'Apagar este arquivo' }).click();
  await janela(/Apagar src\/app.js da branch main/, { cancelar: true });
  assert.equal(alvo.github.arvoreDe('main')['src/app.js'], 'let pontos = 0;');
  await pg.locator('[data-a=fmenu][data-p="src/app.js"]').click();
  await pg.locator('#sh-l .it', { hasText: 'Apagar este arquivo' }).click();
  await janela(/Apagar src\/app.js da branch main/);
  await toast('Apagado: src/app.js');
  assert.equal(alvo.github.arvoreDe('main')['src/app.js'], undefined);
});

test('backup: exporta os chats, limpa o aparelho e importa o arquivo com as conversas recuperadas', async () => {
  await entra();
  await escolheRepo();
  alvo.ia.fila.push(RESP);
  await envia('Conversa que precisa de backup');
  await respostaPronta();

  await pg.locator('nav [data-tab=set]').click();
  await pg.locator('details[data-g="dados"] > summary').click();
  const downloadPromise = pg.waitForEvent('download');
  await pg.locator('[data-a=bkexp]').click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^pocketcode-backup-.*\.json$/);
  const stream = await download.createReadStream();
  const partes = [];
  for await (const parte of stream) partes.push(parte);
  const backup = JSON.parse(Buffer.concat(partes).toString('utf8'));
  assert.equal(backup.app, 'pocketcode-chats');
  // O backup reúne chats de todos os repositórios; não presumir que só existe o chat atual.
  const nChats = Object.keys(backup.data).filter(k => k.startsWith('chat:')).length;
  assert.ok(nChats >= 1, 'o backup contém ao menos um chat');
  assert.ok(Object.keys(backup.data).some(k => k.startsWith('chat:eu/app')));
  assert.ok(JSON.stringify(backup.data).includes('Conversa que precisa de backup'));

  // Limpa as conversas pelo próprio app antes de testar a restauração.
  await pg.locator('nav [data-tab=chats]').click();
  await pg.locator('[data-a=clearchats]').click();
  await janela(/Apagar o chat/);
  await toast('Chats apagados');

  await pg.locator('nav [data-tab=set]').click();
  // A seção pode continuar aberta ao voltar para Ajustes; não clique no summary às cegas,
  // pois o segundo clique fecha o details e deixa o botão Importar invisível.
  const dados = pg.locator('details[data-g="dados"]');
  if (!(await dados.evaluate(el => el.open))) await dados.locator('summary').click();
  await pg.locator('[data-a=bkimp]').click();
  // O seletor é criado fora do DOM pelo app; o beforeEach o anexa para permitir setInputFiles.
  const seletor = pg.locator('input[type=file]').last();
  await seletor.waitFor({ state: 'attached' });
  await seletor.setInputFiles({
    name: 'pocketcode-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await janela(new RegExp('Importar ' + nChats + ' chat'));
  await toast(nChats + ' chat(s) importado(s).');

  await pg.locator('nav [data-tab=chats]').click();
  await pg.locator('#cl [data-a=openchat]', { hasText: 'Conversa que precisa de backup' }).click();
  await texto('#msgs', 'Conversa que precisa de backup');
  await texto('#msgs', 'Pronto, criei a página.');
});

test('modo Repositórios: lista com protegidos sem excluir, cria do ZIP e apaga só o não protegido', async () => {
  alvo.github = criaGitHub({
    dono: 'cslucas106',
    repo: 'Pocket-code-AI',
    arquivos: { 'README.md': '# PocketCode' },
    outros: ['cslucas106/meus-videos', 'cslucas106/projeto-velho']
  });
  await pg.setViewportSize({ width: 390, height: 844 });
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-repositorios').click();
  await texto('#rp', 'meus-videos');
  await texto('#rp', 'Protegido');
  const protegido = pg.locator('.rp-item', { hasText: 'meus-videos' });
  assert.equal(await protegido.locator('[data-rp=excluir]').count(), 0, 'protegido sem Excluir');
  assert.ok(await protegido.locator('[data-rp=protegido]').isVisible());
  const velho = pg.locator('.rp-item', { hasText: 'projeto-velho' });
  assert.ok(await velho.locator('[data-rp=excluir]').isVisible(), 'não protegido pode excluir');
  assert.ok(
    await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'sem overflow horizontal em 390px'
  );
  await protegido.locator('[data-rp=protegido]').click();
  await toast('é protegido e não pode ser excluído pelo app');
  /* criar o repositório inteiro a partir do ZIP */
  await pg.locator('[data-rp=zip]').click();
  const seletor = pg.locator('input[type=file]').last();
  await seletor.waitFor({ state: 'attached' });
  await seletor.setInputFiles({
    name: 'meu-projeto.zip',
    mimeType: 'application/zip',
    buffer: zipDeTeste({
      'meu-projeto/index.html': '<h1>Meu projeto</h1>',
      'meu-projeto/js/app.js': 'console.log(1);',
      'meu-projeto/.env': 'SEGREDO=nao-sobe',
      'meu-projeto/node_modules/lib/index.js': 'module.exports = 1;'
    })
  });
  await texto('#rp', '2 arquivo(s)');
  assert.equal(await pg.locator('#rp-nome').inputValue(), 'meu-projeto');
  await texto('#rp', 'arquivo sensível');
  await pg.locator('[data-rp=confirmar-zip]').click();
  await toast('Repositório criado do ZIP: cslucas106/meu-projeto');
  await texto('#repoT', 'meu-projeto');
  const criado = alvo.github.extras.get('cslucas106/meu-projeto');
  assert.ok(criado, 'repositório criado no GitHub falso');
  const arvore = criado.arvoreDe('main');
  assert.equal(arvore['index.html'], '<h1>Meu projeto</h1>');
  assert.equal(arvore['js/app.js'], 'console.log(1);');
  assert.ok(!('.env' in arvore), '.env ficou fora');
  assert.ok(!Object.keys(arvore).some(k => k.includes('node_modules')), 'node_modules ficou fora');
  /* regressão do 409 "Git Repository is empty.": nasce com auto_init e o README automático
     não sobra na tree final (o ZIP não tinha README); o commit de importação tem o inicial como pai */
  assert.ok(!('README.md' in arvore), 'README automático do auto_init não sobrou');
  const headCriado = criado.commits.get(criado.refs.get('main'));
  assert.equal(headCriado.parents.length, 1, 'commit de importação tem o commit inicial como pai');
  /* voltar e apagar o não protegido, com o nome completo digitado */
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-repositorios').click();
  await texto('#rp', 'projeto-velho');
  await pg.locator('.rp-item', { hasText: 'projeto-velho' }).locator('[data-rp=excluir]').click();
  await janela(/Apagar o repositório cslucas106\/projeto-velho/, {
    campo: 'cslucas106/projeto-velho'
  });
  await toast('Repositório apagado: cslucas106/projeto-velho');
  assert.ok(alvo.github.apagados.has('cslucas106/projeto-velho'));
  await pg.waitForFunction(
    () => !document.querySelector('#rp').textContent.includes('projeto-velho')
  );
});

test('modo Repositórios: ZIP para repositório vazio já existente (caso muse-design) e recusa não vazio', async () => {
  /* muse-design já existe e está vazio (criado pela importação que parou no 409);
     projeto-cheio já existe com conteúdo e nunca pode ser sobrescrito */
  alvo.github = criaGitHub({
    dono: 'cslucas106',
    repo: 'Pocket-code-AI',
    arquivos: { 'README.md': '# PocketCode' },
    outros: ['cslucas106/projeto-cheio'],
    vazios: ['cslucas106/muse-design']
  });
  await pg.setViewportSize({ width: 390, height: 844 });
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-repositorios').click();
  await texto('#rp', 'cslucas106/muse-design');
  const importa = async (nomeZip, nomeDigitado) => {
    await pg.locator('[data-rp=zip]').click();
    const seletor = pg.locator('input[type=file]').last();
    await seletor.waitFor({ state: 'attached' });
    await seletor.setInputFiles({
      name: nomeZip,
      mimeType: 'application/zip',
      buffer: zipDeTeste({
        'skills/frontend/SKILL.md': '# Frontend',
        'README.md': '# Skills de design',
        'design/DESIGN.md': '# Atmospheric Glass'
      })
    });
    await texto('#rp', '3 arquivo(s)');
    if (nomeDigitado) await pg.locator('#rp-nome').fill(nomeDigitado);
    await pg.locator('[data-rp=confirmar-zip]').click();
  };
  /* nome de repositório existente NÃO vazio: recusa e volta para a prévia, sem enviar nada */
  await importa('projeto-cheio.zip');
  await texto('#rp', 'não está vazio');
  await pg.locator('[data-rp=cancelar-zip]').click();
  await texto('#rp', 'cslucas106/muse-design');
  /* nome inválido de verdade: erro visível na prévia, sem falhar em silêncio */
  await importa('muse-design.zip', 'nome!');
  await texto('#rp', 'Nome inválido');
  assert.ok(
    await pg.locator('#rp .warn[role=alert]').isVisible(),
    'erro de nome visível na prévia'
  );
  await pg.locator('[data-rp=cancelar-zip]').click();
  await texto('#rp', 'cslucas106/muse-design');
  /* nome com espaço, como ele digitou ("muse design"): normaliza para muse-design,
     oferece usar o vazio existente e conclui a importação nele */
  await importa('muse-skills-design-20261122.zip', 'muse design');
  await janela(/Já existe um repositório vazio chamado cslucas106\/muse-design/);
  await toast('Projeto importado do ZIP para cslucas106/muse-design');
  await texto('#repoT', 'muse-design');
  const reaproveitado = alvo.github.extras.get('cslucas106/muse-design');
  const arvore = reaproveitado.arvoreDe('main');
  assert.equal(arvore['skills/frontend/SKILL.md'], '# Frontend');
  assert.equal(arvore['design/DESIGN.md'], '# Atmospheric Glass');
  assert.equal(arvore['README.md'], '# Skills de design', 'vale o README do ZIP, não o temporário');
  assert.equal(Object.keys(arvore).length, 3, 'nada além do ZIP na tree final');
});

test('modo Repositórios: botão Importar ZIP aqui num repositório vazio da lista', async () => {
  alvo.github = criaGitHub({
    dono: 'cslucas106',
    repo: 'Pocket-code-AI',
    arquivos: { 'README.md': '# PocketCode' },
    outros: ['cslucas106/meus-videos', 'cslucas106/projeto-cheio'],
    vazios: ['cslucas106/muse-design']
  });
  await pg.setViewportSize({ width: 390, height: 844 });
  await entra();
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it.modo-repositorios').click();
  await texto('#rp', 'cslucas106/muse-design');
  const cartao = nome => pg.locator('.rp-item', { hasText: nome });
  assert.ok(
    await cartao('cslucas106/muse-design').locator('[data-rp=importar-aqui]').isVisible(),
    'vazio não protegido tem Importar ZIP aqui'
  );
  assert.equal(
    await cartao('cslucas106/projeto-cheio').locator('[data-rp=importar-aqui]').count(),
    0,
    'não vazio não tem Importar ZIP aqui'
  );
  assert.equal(
    await cartao('cslucas106/meus-videos').locator('[data-rp=importar-aqui]').count(),
    0,
    'protegido não tem Importar ZIP aqui'
  );
  await cartao('cslucas106/muse-design').locator('[data-rp=importar-aqui]').click();
  const seletor = pg.locator('input[type=file]').last();
  await seletor.waitFor({ state: 'attached' });
  await seletor.setInputFiles({
    name: 'muse-skills-design-20261122.zip',
    mimeType: 'application/zip',
    buffer: zipDeTeste({
      'skills/frontend/SKILL.md': '# Frontend',
      'README.md': '# Skills de design'
    })
  });
  await texto('#rp', 'Importar ZIP para cslucas106/muse-design');
  assert.equal(await pg.locator('#rp-nome').inputValue(), 'muse-design', 'nome fixo no destino');
  assert.ok(await pg.locator('#rp-nome').isDisabled(), 'nome do destino não é editável');
  await pg.locator('[data-rp=confirmar-zip]').click();
  /* sem diálogo de reaproveitamento: ele já escolheu o destino na lista */
  await toast('Projeto importado do ZIP para cslucas106/muse-design');
  await texto('#repoT', 'muse-design');
  const arvore = alvo.github.extras.get('cslucas106/muse-design').arvoreDe('main');
  assert.equal(arvore['skills/frontend/SKILL.md'], '# Frontend');
  assert.equal(arvore['README.md'], '# Skills de design');
  assert.equal(Object.keys(arvore).length, 2, 'nada além do ZIP na tree final');
});
