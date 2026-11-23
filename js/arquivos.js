/* Arquivos do repositório: renomear e apagar. */
/* Arquivos: renomear e apagar */
import { salvar, estado, gh, toast } from './base.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { APPIDX, genHome } from './pagina-inicial.js';
import { sheet } from './sheet.js';
import { editFile } from './editor-manual.js';
import { desenhaArquivos } from './lista-arquivos.js';
async function commitTree(entries, msg) {
  const ref = await (
    await gh(`/repos/${estado.repo}/git/ref/heads/${encodeURI(estado.branch)}`)
  ).json();
  const base = await (await gh(`/repos/${estado.repo}/git/commits/${ref.object.sha}`)).json();
  const tr = await (
    await gh(`/repos/${estado.repo}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({ base_tree: base.tree.sha, tree: entries })
    })
  ).json();
  const cm = await (
    await gh(`/repos/${estado.repo}/git/commits`, {
      method: 'POST',
      body: JSON.stringify({ message: msg, tree: tr.sha, parents: [ref.object.sha] })
    })
  ).json();
  await gh(`/repos/${estado.repo}/git/refs/heads/${encodeURI(estado.branch)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: cm.sha })
  });
}
function fileMenu(p) {
  const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '',
    inDir = dir ? estado.tree.filter(x => x.path.startsWith(dir + '/')).map(x => x.path) : [];
  sheet(
    p,
    [
      { t: '✏️ Renomear / mover', s: 'muda o nome ou a pasta', k: 'ren' },
      {
        t: '📝 Editar na mão',
        s: 'sem usar a IA, cria um commit na branch ' + estado.branch,
        k: 'edit'
      },
      { t: '🗑 Apagar este arquivo', s: 'cria um commit na branch ' + estado.branch, k: 'del' },
      ...(dir
        ? [
            {
              t: '🗑 Apagar a pasta ' + dir + '/',
              s: inDir.length + ' arquivo(s), inclui subpastas',
              k: 'deld'
            }
          ]
        : [])
    ],
    i => {
      if (i.k === 'ren') renameFile(p);
      else if (i.k === 'edit') editFile(p);
      else if (i.k === 'del') removeFiles([p], p);
      else removeFiles(inDir, 'a pasta ' + dir + '/');
    }
  );
}
async function renameFile(p) {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  const np = (
    (await pedeTexto('Novo nome ou caminho (use / para mudar de pasta):', p, {
      sim: 'Renomear'
    })) || ''
  )
    .trim()
    .replace(/^\/+/, '');
  if (!np || np === p) return;
  if (estado.tree.some(x => x.path === np)) return toast('Já existe um arquivo com esse nome.');
  try {
    toast('Renomeando…', 60000);
    const f = estado.tree.find(x => x.path === p) || /** @type {ArquivoArvore} */ ({});
    const sha =
      f.sha ||
      (
        await (
          await gh(
            `/repos/${estado.repo}/contents/${encodeURI(p)}?ref=${encodeURIComponent(estado.branch)}`
          )
        ).json()
      ).sha;
    const mode = f.mode || '100644';
    await commitTree(
      [
        { path: np, mode, type: 'blob', sha },
        { path: p, mode, type: 'blob', sha: null }
      ],
      'AI: renomear ' + p + ' para ' + np
    );
    estado.tree = estado.tree.filter(x => x.path !== p);
    estado.tree.push({ path: np, type: 'blob', sha, mode, size: f.size });
    estado.tree.sort((a, b) => a.path.localeCompare(b.path));
    estado.ctx = estado.ctx.map(x => (x === p ? np : x));
    salvar('ctx', estado.ctx);
    desenhaArquivos();
    toast('Renomeado para ' + np);
    if (APPIDX.test(p) || APPIDX.test(np)) await genHome(null, true, 'Renomeado para ' + np + '. ');
  } catch (e) {
    toast(e.message, 8000);
  }
}
async function removeFiles(paths, what) {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (!paths.length) return;
  if (
    !(await pergunta(
      'Apagar ' +
        what +
        ' da branch ' +
        estado.branch +
        '? Isso cria um commit, e dá para recuperar pelo histórico do GitHub.',
      { sim: 'Apagar', perigo: true }
    ))
  )
    return;
  try {
    toast('Apagando…', 60000);
    await commitTree(
      paths.map(x => ({ path: x, mode: '100644', type: 'blob', sha: null })),
      'AI: apagar ' + what
    );
    estado.tree = estado.tree.filter(x => !paths.includes(x.path));
    estado.ctx = estado.ctx.filter(x => !paths.includes(x));
    salvar('ctx', estado.ctx);
    desenhaArquivos();
    toast('Apagado: ' + what);
    if (paths.some(x => APPIDX.test(x))) await genHome(null, true, 'Apagado: ' + what + '. ');
  } catch (e) {
    toast(e.message, 8000);
  }
}

export { commitTree, fileMenu, renameFile, removeFiles };
