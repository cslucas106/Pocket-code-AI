/* Commit e Pull Request dos arquivos entregues pela IA: mostraStatusCard, commitDoCard. */
/* Commit / PR */
import { b64, estado, gh, ghSha, html, juntaHtml, toast } from './base.js';
import { avisoTxt } from './avisos-sensiveis.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { siteLink } from './entrega-projeto.js';
import { actBtn } from './github-actions.js';
import { homeBtn, newAppDir, pwaBtn } from './pagina-inicial.js';
import { desenhaArquivos } from './lista-arquivos.js';
/* status de um card (texto comum entra escapado; HTML só se vier de html``) */
function mostraStatusCard(k, h) {
  h = html`${h}`;
  estado.statusCards[k] = h;
  const e = document.getElementById('s-' + k);
  if (e) e.innerHTML = h;
}
/**
 * commit (ou PR) do arquivo de um card
 * @param {string} k chave do card (estado.cards)
 * @param {'commit'|'pr'|string} mode
 * @param {string} [auto] mensagem automática (sem perguntar)
 */
async function commitDoCard(k, mode, auto) {
  const c = estado.cards[k];
  if (!c) return;
  if (estado.busy && k !== 'ed') return toast('Espere a IA terminar a resposta atual.');
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (mode !== 'pr' && !auto && k !== 'ed') {
    const av = avisoTxt([c.path]);
    if (
      av &&
      !(await pergunta(av + '\n\nFazer o commit direto na branch mesmo assim?', {
        sim: 'Fazer o commit',
        perigo: true
      }))
    )
      return;
  }
  const msg =
    auto ||
    (await pedeTexto('Mensagem do commit:', c.msg || 'AI: atualizar ' + c.path, {
      sim: mode === 'pr' ? 'Criar PR' : 'Fazer commit'
    }));
  if (msg === null) return;
  const btns = /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll(`[data-k="${k}"]`)
  );
  btns.forEach(b => (b.disabled = true));
  try {
    let target = estado.branch;
    if (mode === 'pr') {
      mostraStatusCard(k, 'Criando branch…');
      const ref = await (
        await gh(`/repos/${estado.repo}/git/ref/heads/${encodeURI(estado.branch)}`)
      ).json();
      target =
        'ai/' +
        c.path
          .split('/')
          .pop()
          .replace(/[^\w.-]/g, '-') +
        '-' +
        Date.now().toString(36);
      await gh(`/repos/${estado.repo}/git/refs`, {
        method: 'POST',
        body: JSON.stringify({ ref: 'refs/heads/' + target, sha: ref.object.sha })
      });
    }
    mostraStatusCard(k, 'Enviando commit…');
    const sha = await ghSha(c.path, target);
    const put = await (
      await gh(`/repos/${estado.repo}/contents/${encodeURI(c.path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: msg,
          content: b64(c.code),
          branch: target,
          ...(sha ? { sha } : {})
        })
      })
    ).json();
    const nd = newAppDir([c.path]);
    if (!estado.tree.some(f => f.path === c.path)) {
      estado.tree.push({ path: c.path, type: 'blob' });
      desenhaArquivos();
    }
    if (mode === 'pr') {
      const pr = await (
        await gh(`/repos/${estado.repo}/pulls`, {
          method: 'POST',
          body: JSON.stringify({
            title: msg,
            head: target,
            base: estado.branch,
            body: 'Gerado pelo PocketCode AI.'
          })
        })
      ).json();
      mostraStatusCard(
        k,
        juntaHtml(
          html`<span style="color:var(--g2)">PR criado:</span> <a href="${pr.html_url}" target="_blank" rel="noopener">`,
          html`#${pr.number} ${pr.title}</a><button class="btn gh" data-a="mergepr" data-n="${pr.number}">`,
          html`Aceitar (merge) e apagar branch</button><button class="btn gh2" data-a="closepr" data-n="${pr.number}">`,
          html`✖ Fechar sem aceitar</button>${actBtn(target, [c.path])}`
        )
      );
    } else
      mostraStatusCard(
        k,
        juntaHtml(
          html`<span style="color:var(--g2)">Commit feito em</span> <code>${estado.branch}</code>`,
          html`${siteLink([c.path])}<button class="btn gh2" data-a="undo" data-sha="${put.commit.sha}" data-br="${estado.branch}">`,
          html`↩ Desfazer este commit</button>${homeBtn(nd)}${pwaBtn(nd)}`
        )
      );
  } catch (e) {
    mostraStatusCard(k, html`<span style="color:var(--r)">${e.message}</span>`);
  }
  btns.forEach(b => (b.disabled = false));
}

export { mostraStatusCard, commitDoCard };
