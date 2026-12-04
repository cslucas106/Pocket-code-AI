/* Publicação de jogos: o repositório do app nunca recebe os arquivos de jogos gerados. */
import { estado, gh } from './base.js';
import { pastaSugeridaProjeto } from './motores-jogos.js';

const REPO_JOGOS = 'cslucas106/meus-apps';
const MAX_ASSETS = 40;
const MAX_TOTAL = 12 * 1024 * 1024;
const json = async (path, options) => (await gh(path, options)).json();
const post = (repo, path, body) =>
  json('/repos/' + repo + path, { method: 'POST', body: JSON.stringify(body) });

/**
 * Publica um projeto de jogo numa pasta exclusiva de meus-apps.
 * Copia também os arquivos binários que já existirem na pasta do jogo no repositório de origem.
 * Nunca grava no repositório de origem.
 */
async function publicaJogo(files, message, mode = 'commit') {
  if (!estado.repo || !estado.branch) throw Error('Escolha primeiro o repositório de origem do projeto.');
  if (!Array.isArray(files) || !files.length) throw Error('O projeto não tem arquivos para publicar.');
  if (estado.treeCut) throw Error('A lista de arquivos da origem está incompleta. Atualize os arquivos do repositório e tente novamente para não deixar imagens ou sons de fora.');

  const origem = estado.repo;
  const pathsGerados = new Map(files.map(f => [String(f.path), String(f.code || '')]));
  const sugerida = pastaSugeridaProjeto(files);
  const partes = [...pathsGerados.keys()].map(p => p.split('/'));
  const dirs = partes.map(p => p.slice(0, -1));
  const comum = dirs.reduce((a, b) => {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return a.slice(0, i);
  }, dirs[0] || []);
  const raiz = comum.length ? comum.join('/') + '/' : '';
  const raizProjeto = raiz && !/^(src|public|assets|js|css|dist|build)\/$/i.test(raiz) ? raiz : '';

  const repoInfo = await json('/repos/' + REPO_JOGOS);
  const baseBranch = repoInfo.default_branch || 'main';
  const baseRef = await json('/repos/' + REPO_JOGOS + '/git/ref/heads/' + encodeURI(baseBranch));
  const baseCommit = await json('/repos/' + REPO_JOGOS + '/git/commits/' + baseRef.object.sha);
  const destinoTree = await json('/repos/' + REPO_JOGOS + '/git/trees/' + baseCommit.tree.sha + '?recursive=1');
  if (destinoTree.truncated) throw Error('O repositório meus-apps é grande demais para conferir uma pasta livre com segurança. Nenhum arquivo foi publicado.');

  const ocupados = new Set((destinoTree.tree || []).map(f => f.path));
  let pasta = sugerida, n = 2;
  while (ocupados.has(pasta) || [...ocupados].some(p => p.startsWith(pasta + '/'))) pasta = sugerida + '-' + n++;
  const entradas = [];
  const gerados = new Set(pathsGerados.keys());
  for (const [path, code] of pathsGerados) {
    const relativo = raizProjeto && path.startsWith(raizProjeto) ? path.slice(raizProjeto.length) : path;
    if (!relativo || relativo.split('/').some(p => !p || p === '.' || p === '..')) throw Error('O projeto contém um caminho de arquivo inválido: ' + path);
    const blob = await post(REPO_JOGOS, '/git/blobs', { content: code, encoding: 'utf-8' });
    entradas.push({ path: pasta + '/' + relativo, mode: '100644', type: 'blob', sha: blob.sha });
  }

  const assets = raizProjeto
    ? (estado.tree || []).filter(f => f.type === 'blob' && f.path.startsWith(raizProjeto) && !gerados.has(f.path))
    : [];
  if (assets.length > MAX_ASSETS) throw Error('O jogo tem mais de ' + MAX_ASSETS + ' arquivos de recursos na origem. Organize os recursos ou reduza a quantidade antes de publicar.');
  const tamanho = assets.reduce((s, f) => s + (Number(f.size) || 0), 0);
  if (tamanho > MAX_TOTAL) throw Error('Os recursos existentes do jogo ultrapassam 12 MB. Nenhum arquivo foi publicado; reduza o tamanho dos recursos e tente novamente.');

  for (const asset of assets) {
    if (!asset.sha) throw Error('Não consegui identificar o conteúdo de ' + asset.path + '. Nenhum commit foi criado.');
    const bruto = await json('/repos/' + origem + '/git/blobs/' + asset.sha);
    if (!bruto.content || bruto.encoding !== 'base64') throw Error('Não consegui copiar o recurso ' + asset.path + '. Nenhum commit foi criado.');
    const blob = await post(REPO_JOGOS, '/git/blobs', { content: bruto.content.replace(/\s/g, ''), encoding: 'base64' });
    const relativo = asset.path.slice(raizProjeto.length);
    entradas.push({ path: pasta + '/' + relativo, mode: asset.mode === '100755' ? '100755' : '100644', type: 'blob', sha: blob.sha });
  }

  const novaTree = await post(REPO_JOGOS, '/git/trees', { base_tree: baseCommit.tree.sha, tree: entradas });
  const commit = await post(REPO_JOGOS, '/git/commits', {
    message: message || 'PocketCode AI: publicar jogo ' + pasta,
    tree: novaTree.sha,
    parents: [baseRef.object.sha]
  });
  if (mode === 'pr') {
    const branch = 'pocketcode/' + pasta + '-' + Date.now().toString(36);
    await post(REPO_JOGOS, '/git/refs', { ref: 'refs/heads/' + branch, sha: commit.sha });
    const pr = await post(REPO_JOGOS, '/pulls', {
      title: message || 'PocketCode AI: publicar jogo ' + pasta,
      head: branch,
      base: baseBranch,
      body: 'Jogo gerado pelo PocketCode AI. Os arquivos foram enviados para uma pasta exclusiva em meus-apps; o repositório do aplicativo não foi alterado.'
    });
    return { repo: REPO_JOGOS, branch, pasta, pr: pr.number, url: pr.html_url, arquivos: entradas.length };
  }

  await gh('/repos/' + REPO_JOGOS + '/git/refs/heads/' + encodeURI(baseBranch), {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha })
  });
  const url = 'https://github.com/' + REPO_JOGOS + '/tree/' + baseBranch + '/' + pasta;
  return { repo: REPO_JOGOS, branch: baseBranch, pasta, commit: commit.sha, url, arquivos: entradas.length };
}

export { REPO_JOGOS, publicaJogo };
