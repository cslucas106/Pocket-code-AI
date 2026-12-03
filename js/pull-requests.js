/* Pull Requests: previewPR, mergePR, closePR, prMenu, openPRs. */
import { $, salvar, estado, gh, ghAll, loadTree, logErr, prefs, toast } from './base.js';
import { avisoTxt } from './avisos-sensiveis.js';
import { pergunta } from './dialogos.js';
import { actStartPR } from './github-actions.js';
import { closeSh, sheet } from './sheet.js';
import { refsDe, showPreview } from './previa.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
async function previewPR(p) {
  try {
    toast('Carregando prévia…', 60000);
    const fl = await ghAll(`/repos/${estado.repo}/pulls/${p.number}/files`, 3000),
      files = [],
      vistos = new Set(),
      ref = p.head.sha || p.head.ref;
    const le = async path => {
      if (vistos.has(path) || files.length >= 40) return;
      vistos.add(path);
      const r = await gh(
        `/repos/${estado.repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`,
        { headers: { Accept: 'application/vnd.github.raw+json' } }
      );
      if (!r.ok) throw new Error('Não consegui ler ' + path + ' na versão do Pull Request.');
      files.push({ path, code: await r.text() });
    };
    for (const f of fl.filter(x => x.status !== 'removed' && /\.(html?|css|js)$/i.test(x.filename)))
      await le(f.filename);
    // A prévia precisa da versão do PR, não da branch que está selecionada no PocketCode.
    const html = files.find(x => /(^|\/)index\.html?$/i.test(x.path)) || files.find(x => /\.html?$/i.test(x.path));
    if (html) {
      const fila = refsDe(html.code, html.path);
      for (let i = 0; i < fila.length && files.length < 40; i++) {
        const path = fila[i];
        if (vistos.has(path)) continue;
        await le(path);
      }
    }
    $('#toast').style.display = 'none';
    showPreview(files, p);
  } catch (e) {
    toast(e.message, 8000);
  }
}
async function mergePR(n, done, btn) {
  if (!estado.repo) return;
  if (btn) btn.disabled = true;
  try {
    toast('Verificando PR #' + n + '…', 60000);
    const pr = await (await gh(`/repos/${estado.repo}/pulls/${n}`)).json();
    $('#toast').style.display = 'none';
    let av = '';
    try {
      const fl = await ghAll(`/repos/${estado.repo}/pulls/${n}/files`, 3000);
      av = avisoTxt(fl.map(f => f.filename));
    } catch (e) {
      logErr('arquivos do PR #' + n, e);
      av = '⚠️ Não consegui conferir quais arquivos este PR altera. Veja em 🔍 antes de aceitar.';
    }
    if (
      !(await pergunta(
        (av ? av + '\n\n' : '') +
          'Aceitar o PR #' +
          n +
          ' "' +
          pr.title +
          '" e apagar a branch ' +
          pr.head.ref +
          '? As mudanças entram em ' +
          pr.base.ref +
          '.',
        { sim: 'Aceitar (merge)' }
      ))
    )
      return;
    toast('Fazendo merge…', 60000);
    await gh(`/repos/${estado.repo}/pulls/${n}/merge`, {
      method: 'PUT',
      body: JSON.stringify({ merge_method: 'squash' })
    });
    if (pr.head.repo && pr.head.repo.full_name === estado.repo) {
      try {
        await gh(`/repos/${estado.repo}/git/refs/heads/${encodeURI(pr.head.ref)}`, {
          method: 'DELETE'
        });
      } catch (e) {
        logErr('apagar branch ' + pr.head.ref, e);
      }
    }
    if (estado.branch === pr.head.ref) {
      estado.branch = pr.base.ref;
      salvar('branch', estado.branch);
      desenhaCabecalho();
    }
    loadTree();
    toast('PR #' + n + ' aceito e branch apagada. O site atualiza em cerca de 1 minuto.', 7000);
    if (done) done();
  } catch (e) {
    toast(
      /not mergeable|405/i.test(e.message)
        ? 'Não deu para fazer o merge: há conflito ou o GitHub ainda está verificando. Tente de novo em instantes.'
        : e.message,
      9000
    );
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function closePR(p) {
  if (
    !(await pergunta('Fechar o PR #' + p.number + ' sem aceitar? A branch continua existindo.', {
      sim: 'Fechar PR',
      perigo: true
    }))
  )
    return;
  try {
    await gh(`/repos/${estado.repo}/pulls/${p.number}`, {
      method: 'PATCH',
      body: JSON.stringify({ state: 'closed' })
    });
    toast('PR #' + p.number + ' fechado.');
    return true;
  } catch (e) {
    toast(e.message);
  }
}
function prMenu(p) {
  sheet(
    'PR #' + p.number + ' · ' + p.head.ref,
    [
      { t: '👁 Ver prévia', s: 'abre o app desta branch aqui, sem publicar', k: 'v' },
      { t: '✅ Aceitar (merge) e apagar branch', s: 'as mudanças entram em ' + p.base.ref, k: 'm' },
      ...(prefs.act === false
        ? []
        : [
            {
              t: '▶ Rodar verificação (Actions)',
              s:
                'testes ou conferência de sintaxe na branch ' +
                p.head.ref +
                ' (gasta minutos do GitHub)',
              k: 'x'
            }
          ]),
      { t: '↗ Abrir no GitHub', s: p.html_url, k: 'o' },
      { t: '✖ Fechar sem aceitar', s: 'a branch continua existindo', k: 'c' }
    ],
    i => {
      if (i.k === 'v') previewPR(p);
      else if (i.k === 'm') mergePR(p.number);
      else if (i.k === 'x') actStartPR(p);
      else if (i.k === 'o') window.open(p.html_url, '_blank');
      else closePR(p);
    }
  );
}
async function openPRs() {
  sheet('Pull requests', [{ t: 'Carregando…', nop: 1 }], () => {});
  try {
    const a = await ghAll(`/repos/${estado.repo}/pulls?state=open`, 300);
    if (!a.length) {
      closeSh();
      return toast('Nenhum Pull Request aberto.');
    }
    sheet(
      'PRs abertos em ' + estado.repo,
      a.map(p => ({ t: '#' + p.number + ' ' + p.title, s: p.head.ref + ' → ' + p.base.ref, p })),
      i => prMenu(i.p),
      true
    );
  } catch (e) {
    closeSh();
    toast(e.message);
  }
}

export { previewPR, mergePR, closePR, prMenu, openPRs };
