/* Commit e Pull Request dos arquivos entregues pela IA: mostraStatusCard, commitDoCard. */
/* Commit / PR */
import { b64, estado, gh, ghSha, html, juntaHtml, logErr, toast } from './base.js';
import { avisoTxt } from './avisos-sensiveis.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { phaserNoSite, siteLink } from './entrega-projeto.js';
import { ehJogo } from './motores-jogos.js';
import { publicaJogo } from './projetos-destino.js';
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
  if (!c || !c.path) return;
  const path = c.path,
    code = c.code || '';
  if (estado.busy && k !== 'ed') return toast('Espere a IA terminar a resposta atual.');
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (mode !== 'pr' && !auto && k !== 'ed') {
    const av = avisoTxt([path]);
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
    (await pedeTexto('Mensagem do commit:', c.msg || 'AI: atualizar ' + path, {
      sim: mode === 'pr' ? 'Criar PR' : 'Fazer commit'
    }));
  if (msg === null) return;
  const btns = /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll(`[data-k="${k}"]`)
  );
  btns.forEach(b => (b.disabled = true));
  try {
    if (ehJogo([{ path, code }])) {
      const publicado = await publicaJogo([{ path, code }], msg, mode);
      mostraStatusCard(k, mode === 'pr'
        ? html`<span style="color:var(--brand)">Jogo enviado para meus-apps:</span> <a href="${publicado.url}" target="_blank" rel="noopener">PR #${publicado.pr}</a><div class="hint">Pasta: ${publicado.pasta}/. O repositório do PocketCode AI não foi alterado.</div>`
        : html`<span style="color:var(--brand)">Jogo publicado em meus-apps:</span> <a href="${publicado.url}" target="_blank" rel="noopener">${publicado.pasta}/</a><div class="hint">${publicado.arquivos} arquivos enviados. O repositório do PocketCode AI não foi alterado.</div>`);
    } else {
    let target = estado.branch;
    if (mode === 'pr') {
      mostraStatusCard(k, 'Criando branch…');
      const ref = await (
        await gh(`/repos/${estado.repo}/git/ref/heads/${encodeURI(estado.branch)}`)
      ).json();
      target =
        'ai/' +
        (path.split('/').pop() || 'arquivo').replace(/[^\w.-]/g, '-') +
        '-' +
        Date.now().toString(36);
      await gh(`/repos/${estado.repo}/git/refs`, {
        method: 'POST',
        body: JSON.stringify({ ref: 'refs/heads/' + target, sha: ref.object.sha })
      });
    }
    mostraStatusCard(k, 'Enviando commit…');
    const sha = await ghSha(path, target);
    const put = await (
      await gh(`/repos/${estado.repo}/contents/${encodeURI(path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: msg,
          content: b64(code),
          branch: target,
          ...(sha ? { sha } : {})
        })
      })
    ).json();
    const nd = newAppDir([path]);
    if (!estado.tree.some(f => f.path === path)) {
      estado.tree.push({ path, type: 'blob' });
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
          html`<span style="color:var(--brand)">PR criado:</span> <a href="${pr.html_url}" target="_blank" rel="noopener">`,
          html`#${pr.number} ${pr.title}</a><button class="btn gh" data-a="mergepr" data-n="${pr.number}">`,
          html`Aceitar (merge) e apagar branch</button><button class="btn gh2" data-a="closepr" data-n="${pr.number}">`,
          html`✖ Fechar sem aceitar</button>${actBtn(target, [path])}`
        )
      );
      phaserNoSite([{ path, code }], k, { pr: true }).catch(e => logErr('Phaser', e));
    } else {
      mostraStatusCard(
        k,
        juntaHtml(
          html`<span style="color:var(--brand)">Commit feito em</span> <code>${estado.branch}</code>`,
          html`${siteLink([path])}<button class="btn gh2" data-a="undo" data-sha="${put.commit.sha}" data-br="${estado.branch}">`,
          html`↩ Desfazer este commit</button>${homeBtn(nd)}${pwaBtn(nd)}`
        )
      );
      phaserNoSite([{ path, code }], k, { auto: !!auto }).catch(e => logErr('Phaser', e));
    }
    }
  } catch (e) {
    mostraStatusCard(k, html`<span style="color:var(--danger)">${e.message}</span>`);
  }
  btns.forEach(b => (b.disabled = false));
}

export { mostraStatusCard, commitDoCard };
