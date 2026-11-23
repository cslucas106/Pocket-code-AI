/* Página inicial (lista de apps), GitHub Pages e menu Site. */
/* Página inicial (lista de apps) */
import { $, b64, esc, estado, gh, logErr, readFile, toast } from './base.js';
import { pergunta } from './dialogos.js';
import { pagesBase } from './entrega-projeto.js';
import { pwaPick } from './pwa-apps.js';
import { sheet } from './sheet.js';
import { desenhaArquivos } from './lista-arquivos.js';
const HOMEMARK = 'pocketcode-home',
  APPIDX = /^[^/.][^/]*\/index\.html$/i;
const newAppDir = paths =>
  paths
    .filter(p => APPIDX.test(p))
    .map(p => p.split('/')[0])
    .find(d => !estado.tree.some(f => f.path.startsWith(d + '/'))) || '';
const pwaBtn = d =>
  d
    ? '<button class="btn gh2" data-a="pwa" data-d="' +
      esc(d) +
      '">📲 Tornar instalável no celular</button>'
    : '';
const homeBtn = d =>
  d ? '<button class="btn gh2" data-a="home">📋 Adicionar à página inicial</button>' : '';
async function genHome(btn, auto, pre) {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (btn) btn.disabled = true;
  try {
    if (!auto) toast('Lendo os apps…', 60000);
    const t = (
      await (
        await gh(`/repos/${estado.repo}/git/trees/${encodeURI(estado.branch)}?recursive=1`)
      ).json()
    ).tree.filter(x => x.type === 'blob');
    const dirs = [
      ...new Set(t.filter(x => APPIDX.test(x.path)).map(x => x.path.split('/')[0]))
    ].sort();
    if (!dirs.length && !auto) {
      $('#toast').style.display = 'none';
      return toast('Nenhum app encontrado (uma pasta com index.html).', 6000);
    }
    const old = t.find(x => x.path === 'index.html');
    const cur = old ? await readFile('index.html') : '';
    if (auto && (!old || !cur.includes(HOMEMARK))) return;
    if (
      !auto &&
      old &&
      !cur.includes(HOMEMARK) &&
      !(await pergunta(
        'Já existe um index.html na raiz que não foi criado pelo PocketCode. Substituir?',
        { sim: 'Substituir', perigo: true }
      ))
    ) {
      $('#toast').style.display = 'none';
      return;
    }
    const items = [];
    for (const d of dirs) {
      let ti = d;
      try {
        const m = (await readFile(d + '/index.html')).match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        if (m && m[1].trim()) ti = m[1].trim().replace(/\s+/g, ' ');
      } catch (e) {
        if (!e || e.st !== 404) logErr('título de ' + d, e);
      }
      items.push({ d, ti });
    }
    const html =
      '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '\n<meta name="generator" content="' +
      HOMEMARK +
      ('">\n<title>Meus apps</title>\n<style>body{margin:0;padding:24px 16px;background:#0d1117;color:#e6edf3;font:16px/1.5 system-ui,sans-serif}main{max-width:560px;margin:0 auto}h1{font-size:22px}a{display:block;margin:10px 0;padding:14px 16px;border:1px solid #30363d;border-radius:12px;background:#161b22;color:#58a6ff;text-decoration:none}small{display:block;color:#8b949e;font-size:12px}</style>' +
        '\n</head>\n<body>\n<main>\n<h1>Meus apps</h1>\n') +
      (items.length
        ? items
            .map(
              i =>
                '<a href="' +
                encodeURI(i.d) +
                '/">' +
                esc(i.ti) +
                '<small>' +
                esc(i.d) +
                '/</small></a>'
            )
            .join('\n')
        : '<p>Nenhum app ainda.</p>') +
      '\n</main>\n</body>\n</html>\n';
    if (auto && cur === html) return;
    if (!auto) toast('Enviando a página inicial…', 60000);
    await gh(`/repos/${estado.repo}/contents/index.html`, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'AI: página inicial com ' + items.length + ' app(s)',
        content: b64(html),
        branch: estado.branch,
        ...(old ? { sha: old.sha } : {})
      })
    });
    if (!estado.tree.some(x => x.path === 'index.html')) {
      estado.tree.push({ path: 'index.html', type: 'blob' });
      desenhaArquivos();
    }
    toast(
      (pre || '') +
        'Página inicial ' +
        (auto ? 'atualizada' : 'pronta') +
        ' com ' +
        items.length +
        ' app(s). O site atualiza em cerca de 1 minuto.',
      8000
    );
  } catch (e) {
    toast(auto ? 'Não consegui atualizar a página inicial: ' + e.message : e.message, 8000);
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function enablePages() {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  try {
    await gh(`/repos/${estado.repo}/pages`, {
      method: 'POST',
      body: JSON.stringify({ source: { branch: estado.branch, path: '/' } })
    });
    toast('GitHub Pages ativado. O site entra no ar em cerca de 1 minuto.', 7000);
  } catch (e) {
    toast(
      /already|enabled/i.test(e.message) ? 'O Pages já está ativo neste repositório.' : e.message,
      8000
    );
  }
}
async function statusPages() {
  try {
    const j = await (await gh(`/repos/${estado.repo}/pages`)).json();
    toast('Pages ativo (' + (j.status || '?') + '): ' + j.html_url, 8000);
  } catch (e) {
    toast(/not found/i.test(e.message) ? 'Pages desativado neste repositório.' : e.message, 8000);
  }
}
function siteSheet() {
  if (!estado.repo) return toast('Escolha um repositório.');
  const b = pagesBase(),
    dirs = [
      ...new Set(estado.tree.filter(f => f.path.includes('/')).map(f => f.path.split('/')[0]))
    ];
  sheet(
    'Site do repositório',
    [
      { t: 'Abrir site (raiz)', s: b, u: b },
      ...dirs.map(d => ({ t: 'Abrir ' + d + '/', s: b + d + '/', u: b + d + '/' })),
      { t: '📋 Gerar página inicial', s: 'index.html na raiz com links dos apps', k: '_home' },
      { t: '📲 Tornar um app instalável…', s: 'ícone e tela cheia no celular', k: '_pwa' },
      { t: 'Ativar GitHub Pages', s: 'publica a branch ' + estado.branch, k: '_on' },
      { t: 'Ver status do Pages', s: '', k: '_st' }
    ],
    i => {
      if (i.u) window.open(i.u, '_blank');
      else if (i.k === '_home') genHome();
      else if (i.k === '_pwa') pwaPick();
      else if (i.k === '_on') enablePages();
      else statusPages();
    }
  );
}

export {
  HOMEMARK,
  APPIDX,
  newAppDir,
  pwaBtn,
  homeBtn,
  genHome,
  enablePages,
  statusPages,
  siteSheet
};
