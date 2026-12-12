// Modo Repositórios: parser ZIP próprio, plano de importação, repositórios protegidos e as
// proteções do proxy para apagar repositório. Nenhum repositório real é tocado: o GitHub é mockado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  crc32,
  extraiEntrada,
  leZip,
  nomeRepoValido,
  normalizaNomeRepo,
  planoImportacao,
  segredoProvavel,
  sugereNomeRepo
} from '../js/zip-importacao.js';
import { REPOS_PROTEGIDOS, repoProtegido } from '../js/repos-protegidos.js';
import {
  REPOS_PROTEGIDOS_PROXY,
  ghPermitido,
  repoApagado,
  rotaGitHub
} from '../functions/_proxy/github.js';

/* monta um ZIP de verdade (store ou deflate) para os testes: [{nome, dados, metodo?, modo?, flags?}] */
function montaZip(arquivos) {
  const partes = [],
    central = [];
  let deslocamento = 0;
  for (const a of arquivos) {
    const nome = Buffer.from(a.nome, 'utf8'),
      dados = Buffer.isBuffer(a.dados) ? a.dados : Buffer.from(a.dados || '', 'utf8'),
      metodo = a.metodo ?? 8,
      comprimido = metodo === 8 ? zlib.deflateRawSync(dados) : dados,
      crc = crc32(new Uint8Array(dados)),
      flags = a.flags ?? 0x800;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(metodo, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nome.length, 26);
    partes.push(local, nome, comprimido);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(flags, 8);
    cen.writeUInt16LE(metodo, 10);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comprimido.length, 20);
    cen.writeUInt32LE(dados.length, 24);
    cen.writeUInt16LE(nome.length, 28);
    cen.writeUInt32LE(((a.modo ?? 0o100644) << 16) >>> 0, 38);
    cen.writeUInt32LE(deslocamento, 42);
    central.push(cen, nome);
    deslocamento += local.length + nome.length + comprimido.length;
  }
  const tamCentral = central.reduce((n, b) => n + b.length, 0),
    eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(arquivos.length, 8);
  eocd.writeUInt16LE(arquivos.length, 10);
  eocd.writeUInt32LE(tamCentral, 12);
  eocd.writeUInt32LE(deslocamento, 16);
  const buf = Buffer.concat([...partes, ...central, eocd]);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}
const entradaFalsa = (nome, tamanho, comprimido) => ({
  nome,
  metodo: 8,
  flags: 0x800,
  crc: 0,
  tamanho,
  tamanhoComprimido: comprimido ?? tamanho,
  deslocamento: 0,
  modo: 0o100644,
  pasta: nome.endsWith('/'),
  link: false
});

test('zip: lê store e deflate, nomes UTF-8 e extrai conferindo CRC', async () => {
  const buffer = montaZip([
    { nome: 'projeto/index.html', dados: '<h1>Olá, São Paulo</h1>', metodo: 8 },
    { nome: 'projeto/logo.bin', dados: Buffer.from([0, 1, 2, 250, 251, 252]), metodo: 0 },
    { nome: 'projeto/pasta/', dados: '' }
  ]);
  const entradas = leZip(buffer);
  assert.equal(entradas.length, 3);
  assert.equal(entradas[0].nome, 'projeto/index.html');
  assert.equal(entradas[2].pasta, true);
  const html = await extraiEntrada(buffer, entradas[0]);
  assert.equal(new TextDecoder().decode(html), '<h1>Olá, São Paulo</h1>');
  const bin = await extraiEntrada(buffer, entradas[1]);
  assert.deepEqual([...bin], [0, 1, 2, 250, 251, 252]);
});

test('zip: arquivo que não é ZIP e ZIP truncado dão erro claro', () => {
  assert.throws(() => leZip(new ArrayBuffer(10)), /não parece um ZIP/);
  const buffer = montaZip([{ nome: 'a.txt', dados: 'oi' }]);
  assert.throws(() => leZip(buffer.slice(0, buffer.byteLength - 30)), /não parece um ZIP|truncado/);
});

test('plano: remove a pasta raiz única e exclui .git, __MACOSX, .DS_Store e node_modules', () => {
  const entradas = leZip(
    montaZip([
      { nome: 'meu-app/index.html', dados: 'x' },
      { nome: 'meu-app/js/app.js', dados: 'y' },
      { nome: 'meu-app/.git/config', dados: 'z' },
      { nome: 'meu-app/__MACOSX/._index.html', dados: 'z' },
      { nome: 'meu-app/.DS_Store', dados: 'z' },
      { nome: 'meu-app/node_modules/lib/index.js', dados: 'z' }
    ])
  );
  const plano = planoImportacao(entradas);
  assert.equal(plano.raiz, 'meu-app');
  assert.deepEqual(
    plano.arquivos.map(x => x.caminho),
    ['index.html', 'js/app.js']
  );
  assert.equal(plano.excluidos.length, 4);
  const comNode = planoImportacao(entradas, { incluirNodeModules: true });
  assert.ok(comNode.arquivos.some(x => x.caminho === 'node_modules/lib/index.js'));
  const semRemover = planoImportacao(entradas, { removerRaiz: false });
  assert.ok(semRemover.arquivos.some(x => x.caminho === 'meu-app/index.html'));
});

test('plano: sensíveis ficam fora por padrão (.env.example entra) e entram só com opção explícita', () => {
  const entradas = leZip(
    montaZip([
      { nome: 'app/index.html', dados: 'x' },
      { nome: 'app/.env', dados: 'SEGREDO=1' },
      { nome: 'app/.env.example', dados: 'SEGREDO=' },
      { nome: 'app/chave.pem', dados: 'x' },
      { nome: 'app/id_rsa', dados: 'x' },
      { nome: 'app/id_rsa.pub', dados: 'x' }
    ])
  );
  const plano = planoImportacao(entradas);
  assert.deepEqual(plano.arquivos.map(x => x.caminho).sort(), [
    '.env.example',
    'id_rsa.pub',
    'index.html'
  ]);
  assert.ok(plano.avisos.some(a => /sensível/.test(a)));
  const incluindo = planoImportacao(entradas, { incluirSensiveis: true });
  assert.ok(incluindo.arquivos.some(x => x.caminho === '.env'));
  assert.ok(incluindo.avisos.some(a => /incluir arquivos sensíveis/.test(a)));
  assert.equal(segredoProvavel('.env.production'), true);
  assert.equal(segredoProvavel('.env.template'), false);
  assert.equal(segredoProvavel('src/index.js'), false);
});

test('plano: traversal, caminho absoluto e duplicado abortam sem criar nada', () => {
  assert.throws(
    () => planoImportacao([entradaFalsa('../fora.txt', 1), entradaFalsa('ok.txt', 1)]),
    /Caminho perigoso/
  );
  assert.throws(() => planoImportacao([entradaFalsa('/etc/passwd', 1)]), /Caminho perigoso/);
  assert.throws(
    () => planoImportacao([entradaFalsa('app/index.html', 1), entradaFalsa('app/./index.html', 1)]),
    /mesmo caminho/
  );
});

test('plano: método não suportado, criptografado, link simbólico e executável', () => {
  assert.throws(() => planoImportacao([{ ...entradaFalsa('a.txt', 1), metodo: 12 }]), /bzip2/);
  assert.throws(
    () => planoImportacao([{ ...entradaFalsa('a.txt', 1), flags: 0x801 }]),
    /criptografado/
  );
  const plano = planoImportacao([
    entradaFalsa('index.html', 1),
    { ...entradaFalsa('atalho', 5), link: true, modo: 0o120777 },
    { ...entradaFalsa('rodar.sh', 1), modo: 0o100755 }
  ]);
  assert.deepEqual(
    plano.arquivos.map(x => x.caminho),
    ['index.html', 'rodar.sh']
  );
  assert.equal(plano.arquivos[1].executavel, true);
  assert.ok(plano.avisos.some(a => /Link simbólico pulado/.test(a)));
});

test('plano: limites de arquivos, arquivo individual e zip-bomba', () => {
  const muitos = Array.from({ length: 2001 }, (_, i) => entradaFalsa('f' + i + '.txt', 1));
  assert.throws(() => planoImportacao(muitos), /acima do limite de 2\.000/);
  assert.throws(
    () => planoImportacao([entradaFalsa('grande.bin', 51 * 1024 * 1024)]),
    /acima do limite de 50 MB/
  );
  /* 200 MB descompactados a partir de 1 MB comprimido: razão 200× = zip-bomba */
  const bomba = Array.from({ length: 5 }, (_, i) =>
    entradaFalsa('b' + i + '.bin', 40 * 1024 * 1024, 200 * 1024)
  );
  assert.throws(() => planoImportacao(bomba), /zip-bomba/);
});

test('nome do repositório: sugestão a partir do ZIP e validação', () => {
  assert.equal(sugereNomeRepo('Meu Projeto (1).zip'), 'Meu-Projeto-1');
  assert.equal(sugereNomeRepo('ação-social.zip'), 'acao-social');
  assert.equal(sugereNomeRepo('.zip'), 'meu-projeto');
  assert.equal(nomeRepoValido('meu-projeto_2.0'), true);
  assert.equal(nomeRepoValido('com espaço'), false);
  /* espaços digitados viram hífen antes de validar (caso "muse design" da prévia) */
  assert.equal(normalizaNomeRepo('muse design'), 'muse-design');
  assert.equal(normalizaNomeRepo('muse   design'), 'muse-design');
  assert.equal(normalizaNomeRepo('  muse design  '), 'muse-design');
  assert.equal(normalizaNomeRepo('a b c'), 'a-b-c');
  assert.equal(normalizaNomeRepo('muse-design'), 'muse-design');
  assert.equal(normalizaNomeRepo(''), '');
  assert.equal(nomeRepoValido(normalizaNomeRepo('muse design')), true);
  assert.equal(nomeRepoValido('..'), false);
  assert.equal(nomeRepoValido('termina.git'), false);
  assert.equal(nomeRepoValido(''), false);
});

test('protegidos: os 6 repositórios atuais, por nome e por id; lista do cliente igual à do proxy', () => {
  assert.deepEqual(REPOS_PROTEGIDOS, REPOS_PROTEGIDOS_PROXY);
  for (const nome of [
    'web-amigos-app',
    'meus-cinematic',
    'Pocket-code-AI',
    'minhas-skills',
    'meus-apps',
    'meus-videos'
  ])
    assert.ok(repoProtegido('cslucas106/' + nome), nome + ' protegido');
  assert.ok(repoProtegido('cslucas106/renomeado', 1466763573), 'id continua protegendo');
  assert.equal(repoProtegido('cslucas106/projeto-novo-do-zip'), null);
  assert.equal(repoProtegido('outra-pessoa/meus-videos'), null);
});

/* chama o rotaGitHub com o fetch global mockado; devolve status, corpo e as chamadas feitas */
async function apagarViaProxy(caminho, corpo, loginDoToken) {
  const chamadas = [],
    fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    chamadas.push((o.method || 'GET') + ' ' + url);
    if (String(url).endsWith('/user'))
      return Response.json({ login: loginDoToken || 'cslucas106' });
    return new Response(null, { status: 204 });
  };
  try {
    const url = new URL('https://app.exemplo/api/github/' + caminho),
      req = new Request(url, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: corpo === undefined ? undefined : JSON.stringify(corpo)
      }),
      r = await rotaGitHub(req, { GITHUB_TOKEN: 'token-de-teste' }, url);
    return { status: r.status, texto: await r.text(), chamadas };
  } finally {
    globalThis.fetch = fetchOriginal;
  }
}

test('proxy: protegido é recusado mesmo com confirmação correta, sem repassar ao GitHub', async () => {
  for (const r of REPOS_PROTEGIDOS) {
    const res = await apagarViaProxy('repos/' + r.nome, { confirmacao: r.nome });
    assert.equal(res.status, 403, r.nome);
    assert.match(res.texto, /protegido/);
    assert.deepEqual(res.chamadas, [], 'nada vai ao GitHub para ' + r.nome);
  }
  /* maiúsculas diferentes não furam o bloqueio */
  const res = await apagarViaProxy('repos/CSLUCAS106/MEUS-VIDEOS', {
    confirmacao: 'CSLUCAS106/MEUS-VIDEOS'
  });
  assert.equal(res.status, 403);
  assert.deepEqual(res.chamadas, []);
});

test('proxy: sem confirmação ou com confirmação errada, não apaga', async () => {
  const sem = await apagarViaProxy('repos/cslucas106/projeto-novo', {});
  assert.equal(sem.status, 403);
  assert.match(sem.texto, /confirmação precisa ser exatamente/);
  assert.deepEqual(sem.chamadas, []);
  const errada = await apagarViaProxy('repos/cslucas106/projeto-novo', {
    confirmacao: 'cslucas106/outro'
  });
  assert.equal(errada.status, 403);
  assert.deepEqual(errada.chamadas, []);
});

test('proxy: dono diferente do usuário do token não apaga', async () => {
  const res = await apagarViaProxy(
    'repos/outra-pessoa/projeto',
    { confirmacao: 'outra-pessoa/projeto' },
    'cslucas106'
  );
  assert.equal(res.status, 403);
  assert.match(res.texto, /não é do usuário do token/);
  assert.ok(!res.chamadas.some(c => c.startsWith('DELETE')), 'DELETE não é repassado');
});

test('proxy: não protegido com confirmação correta e dono certo passa', async () => {
  const res = await apagarViaProxy('repos/cslucas106/projeto-novo-do-zip', {
    confirmacao: 'cslucas106/projeto-novo-do-zip'
  });
  assert.equal(res.status, 204);
  assert.ok(
    res.chamadas.includes('DELETE https://api.github.com/repos/cslucas106/projeto-novo-do-zip')
  );
  /* outras exclusões continuam fora da lista de rotas */
  assert.equal(ghPermitido('DELETE', 'repos/cslucas106/projeto-novo-do-zip'), true);
  assert.equal(ghPermitido('DELETE', 'repos/cslucas106/projeto/issues/1'), false);
  assert.equal(ghPermitido('PATCH', 'repos/cslucas106/projeto'), false);
  assert.deepEqual(repoApagado('repos/a/b'), { dono: 'a', nome: 'b', completo: 'a/b' });
  assert.equal(repoApagado('repos/a/b/branches'), null);
});

test('aba Repositórios: modo, view, nav e protegido sem botão de excluir', () => {
  const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    modos = fs.readFileSync(new URL('../js/modos.js', import.meta.url), 'utf8'),
    tela = fs.readFileSync(new URL('../js/repositorios.js', import.meta.url), 'utf8'),
    css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  assert.match(index, /id="v-repositorios"/);
  assert.match(index, /data-tab="repositorios" data-m="repositorios"/);
  assert.match(index, /js\/repositorios\.js/);
  assert.match(modos, /repositorios: \{/);
  assert.match(modos, /desenhaRepositorios/);
  assert.match(css, /body\[data-modo=repositorios\] nav button\[data-m~=repositorios\]/);
  /* protegido ganha selo e botão de explicação; o Excluir só aparece no ramo não protegido */
  assert.match(tela, /Protegido/);
  assert.match(tela, /data-rp="protegido"/);
  assert.match(tela, /data-rp="excluir"/);
  assert.match(tela, /Criar a partir de ZIP/);
  assert.match(tela, /Abrir no Código/);
});

/* chama o proxy com um GitHub mockado genérico, para provar que apagar CONTEÚDO dentro de um
   repositório protegido continua funcionando exatamente como antes da lista de protegidos */
async function viaProxy(metodo, caminho, corpo) {
  const chamadas = [],
    fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    const m = (o.method || 'GET').toUpperCase(),
      u = String(url);
    chamadas.push(m + ' ' + u);
    if (/\/releases\/\d+$/.test(u) && m === 'GET')
      return Response.json({
        tag_name: u.includes('meus-cinematic') ? 'cinematic-abc123' : 'video-abc123'
      });
    if (/\/repos\/[^/]+\/[^/]+$/.test(u) && m === 'GET')
      return Response.json({ default_branch: 'main' });
    if (m === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({ sha: 'abc123' }, { status: 201 });
  };
  try {
    const url = new URL('https://app.exemplo/api/github/' + caminho),
      req = new Request(url, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: corpo === undefined ? undefined : JSON.stringify(corpo)
      }),
      r = await rotaGitHub(req, { GITHUB_TOKEN: 'token-de-teste' }, url);
    return { status: r.status, texto: await r.text(), chamadas };
  } finally {
    globalThis.fetch = fetchOriginal;
  }
}

test('protegidos: apagar pasta/arquivo dentro deles continua permitido (meus-apps, meus-videos, Mídia)', async () => {
  /* apagar pasta no app é commit com sha null na tree (arquivos.js): POST trees + POST commits + PATCH ref */
  for (const repo of [
    'cslucas106/meus-apps',
    'cslucas106/meus-videos',
    'cslucas106/minhas-skills'
  ]) {
    const tree = await viaProxy('POST', 'repos/' + repo + '/git/trees', {
      base_tree: 'abc',
      tree: [{ path: 'meu-jogo/index.html', mode: '100644', type: 'blob', sha: null }]
    });
    assert.equal(tree.status, 201, repo + ' tree de exclusão de pasta');
    const commit = await viaProxy('POST', 'repos/' + repo + '/git/commits', {
      message: 'AI: apagar a pasta meu-jogo/',
      tree: 'abc123',
      parents: ['def']
    });
    assert.equal(commit.status, 201, repo + ' commit da exclusão');
    const ref = await viaProxy('PATCH', 'repos/' + repo + '/git/refs/heads/main', {
      sha: 'abc123'
    });
    assert.equal(ref.status, 201, repo + ' atualizar a branch depois de apagar conteúdo');
    for (const res of [tree, commit, ref]) assert.doesNotMatch(res.texto, /protegido/);
  }
});

test('protegidos: apagar branch não principal, release e tag de vídeo/cinematic continua permitido', async () => {
  const branch = await viaProxy(
    'DELETE',
    'repos/cslucas106/meus-videos/git/refs/heads/feature-antiga'
  );
  assert.equal(branch.status, 204, 'branch não principal de protegido apaga como antes');
  const release = await viaProxy('DELETE', 'repos/cslucas106/meus-videos/releases/123');
  assert.equal(release.status, 204, 'release de vídeo do meus-videos apaga como antes');
  const tag = await viaProxy('DELETE', 'repos/cslucas106/meus-videos/git/refs/tags/video-abc123');
  assert.equal(tag.status, 204, 'tag de vídeo do meus-videos apaga como antes');
  const cinRelease = await viaProxy('DELETE', 'repos/cslucas106/meus-cinematic/releases/9');
  assert.equal(cinRelease.status, 204, 'release cinematic apaga como antes');
  const cinTag = await viaProxy(
    'DELETE',
    'repos/cslucas106/meus-cinematic/git/refs/tags/cinematic-abc123'
  );
  assert.equal(cinTag.status, 204, 'tag cinematic apaga como antes');
  /* a branch principal continua protegida pela regra antiga, não pela lista nova */
  const principal = await viaProxy('DELETE', 'repos/cslucas106/meus-videos/git/refs/heads/main');
  assert.equal(principal.status, 403);
  assert.doesNotMatch(principal.texto, /repositório .* é protegido/);
});

test('protegidos: só o DELETE exato do repositório inteiro é interceptado pela lista', async () => {
  for (const r of REPOS_PROTEGIDOS) {
    const inteiro = await viaProxy('DELETE', 'repos/' + r.nome, { confirmacao: r.nome });
    assert.equal(inteiro.status, 403, r.nome + ' inteiro recusado');
    assert.deepEqual(inteiro.chamadas, [], r.nome + ': nada vai ao GitHub');
    /* qualquer caminho depois do nome não é assunto da lista de protegidos */
    assert.equal(repoApagado('repos/' + r.nome + '/git/trees'), null);
    assert.equal(ghPermitido('POST', 'repos/' + r.nome + '/git/trees'), true);
    assert.equal(ghPermitido('GET', 'repos/' + r.nome + '/contents/videos/pasta'), true);
  }
});

/* Regressão do bug de 2026-12-12 (muse-design): repositório vazio recusa a API de dados do Git
   com 409 "Git Repository is empty."; o GitHub falso precisa emular isso, senão o e2e passa
   com um fluxo que quebra no GitHub de verdade. */
test('GitHub falso: vazio recusa blobs/trees/commits/refs com 409; auto_init e Contents inicializam', async () => {
  const { criaGitHub } = await import('./navegador/github-falso.mjs');
  const gh = criaGitHub({
    dono: 'cslucas106',
    repo: 'Pocket-code-AI',
    vazios: ['cslucas106/muse-design']
  });
  const chama = (metodo, caminho, corpo) =>
    gh.responder('https://api.github.com/' + caminho, {
      method: metodo,
      body: corpo ? JSON.stringify(corpo) : undefined
    });
  for (const rota of ['git/blobs', 'git/trees', 'git/commits', 'git/refs']) {
    const r = await chama('POST', 'repos/cslucas106/muse-design/' + rota, {});
    assert.equal(r.status, 409, rota + ' num vazio é 409');
    assert.match((await r.json()).message, /Git Repository is empty/);
  }
  /* Contents PUT inicializa; depois os blobs passam */
  const init = await chama('PUT', 'repos/cslucas106/muse-design/contents/README.md', {
    message: 'init',
    content: Buffer.from('# muse-design').toString('base64'),
    branch: 'main'
  });
  assert.equal(init.status, 201);
  const blob = await chama('POST', 'repos/cslucas106/muse-design/git/blobs', {
    content: Buffer.from('oi').toString('base64'),
    encoding: 'base64'
  });
  assert.equal(blob.status, 201);
  /* repo novo com auto_init já nasce inicializado; sem auto_init, nasce vazio e recusa blob */
  await chama('POST', 'user/repos', { name: 'novo-com-init', auto_init: true });
  assert.equal(
    (
      await chama('POST', 'repos/cslucas106/novo-com-init/git/blobs', {
        content: 'eA==',
        encoding: 'base64'
      })
    ).status,
    201
  );
  await chama('POST', 'user/repos', { name: 'novo-vazio', auto_init: false });
  assert.equal(
    (
      await chama('POST', 'repos/cslucas106/novo-vazio/git/blobs', {
        content: 'eA==',
        encoding: 'base64'
      })
    ).status,
    409
  );
  /* e o app não pode voltar a criar o repo da importação sem auto_init */
  const fonte = fs.readFileSync(new URL('../js/repositorios.js', import.meta.url), 'utf8');
  assert.match(fonte, /auto_init: true/);
  assert.doesNotMatch(fonte, /auto_init: false/);
});
