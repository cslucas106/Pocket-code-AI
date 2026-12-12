/* Site publicado, card de projeto novo e applyProject. */
import { estado, gh, html, juntaHtml, logErr, toast } from './base.js';
import { ic } from './icones.js';
import { avisoSens, avisoTxt } from './avisos-sensiveis.js';
import { mostraStatusCard } from './commit-pr.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { actBtn } from './github-actions.js';
import { enablePages, homeBtn, newAppDir, pwaBtn } from './pagina-inicial.js';
import { previaCompleta, refsAssetsDe, refsDe, usaPhaser } from './previa.js';
import { arquivosAusentes, ehJogo } from './motores-jogos.js';
import { publicaJogo } from './projetos-destino.js';
import { desenhaArquivos } from './lista-arquivos.js';
const pagesBase = () => {
  const [o, n] = estado.repo.split('/'),
    u = o.toLowerCase();
  return n.toLowerCase() === u + '.github.io'
    ? `https://${u}.github.io/`
    : `https://${u}.github.io/${n}/`;
};
function siteUrl(paths) {
  const b = pagesBase(),
    d = [...new Set(paths.map(p => (p.includes('/') ? p.split('/')[0] : '')))];
  if (d.length === 1 && d[0]) return b + d[0] + '/';
  const r = paths.find(p => /(^|\/)index\.html$/.test(p));
  return r ? b + r.replace(/index\.html$/, '') : b + paths[0];
}
const siteLink = p =>
  estado.repo ? html` · <a href="${siteUrl(p)}" target="_blank" rel="noopener">Abrir site</a>` : '';
/* Reúne HTML, CSS e JS do jogo e confere referências estáticas antes de orientar o teste publicado.
   Os recursos binários continuam no repositório: basta constarem na árvore ou entre os arquivos enviados. */
async function verificaDependenciasPublicacao(files) {
  const completa = await previaCompleta(files),
    html =
      completa.files.find(f => /(^|\/)index\.html?$/i.test(f.path)) ||
      completa.files.find(f => /\.html?$/i.test(f.path));
  if (!html)
    return {
      html: null,
      faltantes: [],
      notas: completa.notas || [],
      semHtml: true,
      parcial: !!estado.treeCut
    };
  const referencias = [...refsDe(html.code, html.path), ...refsAssetsDe(completa.files, html.path)],
    existentes = new Set([...completa.files.map(f => f.path), ...estado.tree.map(f => f.path)]);
  return {
    html: html.path,
    faltantes: arquivosAusentes(referencias, existentes),
    notas: completa.notas || [],
    parcial: !!estado.treeCut,
    semHtml: false
  };
}
/* Jogo Phaser: o teste de verdade é no GitHub Pages (a prévia não carrega as imagens e os sons do repositório).
   Depois do envio, confere referências estáticas e o estado do Pages. Erros nesta conferência nunca desfazem o commit/PR. */
const phaserPerguntou = new Set();
/**
 * @param {{path: string, code?: string}[]} files
 * @param {string} k chave do card
 * @param {{pr?: boolean, auto?: boolean}} [op]
 */
async function phaserNoSite(files, k, op = {}) {
  if (!estado.repo || !usaPhaser(files)) return;
  const repo = estado.repo,
    branch = estado.branch;
  let dica = '';
  /** @type {{ faltantes: string[], semHtml: boolean, parcial: boolean, html?: string | null, notas?: string[] }} */
  let dependencias = { faltantes: [], semHtml: false, parcial: false };
  try {
    dependencias = await verificaDependenciasPublicacao(files);
  } catch (e) {
    logErr('Phaser: conferir dependências de publicação', e);
    dependencias.semHtml = true;
  }
  const avisoDependencias = dependencias.semHtml
    ? 'Não consegui localizar o HTML principal para conferir as dependências.'
    : dependencias.faltantes.length
      ? 'Não localizei: ' +
        dependencias.faltantes.slice(0, 8).join(', ') +
        (dependencias.faltantes.length > 8 ? ' e outros arquivos' : '') +
        (dependencias.parcial
          ? '. A lista da branch está incompleta; confirme esses caminhos no GitHub.'
          : '.')
      : 'As referências estáticas locais foram localizadas no projeto.';
  if (op.pr) dica = 'Aceite o PR e teste pelo site (GitHub Pages).';
  else {
    /** @type {any} */
    let pg = null;
    try {
      pg = await (await gh(`/repos/${repo}/pages`)).json();
    } catch (e) {
      if (!/not found/i.test(e.message)) logErr('Phaser: status do Pages', e);
    }
    if (estado.repo !== repo) return;
    const fonte = pg && pg.source && pg.source.branch;
    if (fonte && fonte !== branch)
      dica = `O site publica a branch ${fonte}, não ${branch}: leve as mudanças para ${fonte} (PR) para testar no site.`;
    else if (pg) dica = 'Teste pelo "Abrir site" (em cerca de 1 minuto).';
    else if (
      !op.auto &&
      !phaserPerguntou.has(repo) &&
      (phaserPerguntou.add(repo),
      await pergunta(
        'Este jogo usa Phaser. Na prévia as imagens e os sons não carregam: o teste de verdade é no site (GitHub Pages), que ainda não está ativo neste repositório.\n\nAtivar o GitHub Pages agora?',
        { sim: 'Ativar', nao: 'Agora não' }
      ))
    ) {
      await enablePages();
      dica = 'Teste pelo "Abrir site" (em cerca de 1 minuto).';
    } else dica = 'Para testar de verdade, ative o GitHub Pages (menu do site do repositório).';
  }
  if (estado.repo !== repo || !estado.statusCards[k]) return;
  mostraStatusCard(
    k,
    html`${estado.statusCards[k]}<div class="hint">🎮 Jogo Phaser: a prévia não carrega imagens e sons do repositório. ${dica}</div><div class="hint">📦 Dependências: ${avisoDependencias} Depois de publicar, abra o site e confira o início do jogo, imagens, áudio e controles. Caminhos montados dinamicamente precisam de conferência manual.</div>`
  );
}
/* aviso no lugar dos botões enquanto a IA ainda está escrevendo (usado também no app5) */
const HOLD = html`<div class="hint">⏳ Recebendo… os botões aparecem quando a IA terminar.</div>`;
/* no lugar dos botões de commit nas respostas do modo 🔁 Até terminar (o app envia sozinho; o PR aparece no fim) */
const ATEHOLD = html`<div class="hint">🔁 O modo Até terminar envia estes arquivos sozinho para a branch de trabalho; o Pull Request aparece no fim.</div>`;
function projCard(files, mi, h) {
  const key = mi + '_p';
  estado.cards[key] = { files };
  return juntaHtml(
    html`<div class="card"><div class="cp">📦 Projeto · ${files.length} arquivos</div>`,
    files.map(f => {
      const ls = f.code.split('\n');
      return html`<details><summary class="dt">${f.path}</summary><pre>${ls.slice(0, 14).join('\n') + (ls.length > 14 ? '\n…' : '')}</pre></details>`;
    }),
    avisoSens(files.map(f => f.path)),
    html`<div class="st" id="s-${key}">${estado.statusCards[key] || ''}</div>`,
    h === true ? HOLD : botoesProjeto(key, files, h),
    html`</div>`
  );
}
/* botões do card de projeto (vários arquivos); h = texto no lugar dos botões enquanto a resposta chega */
function botoesProjeto(key, files, h) {
  const previa = files.some(f => /\.(html?|css|m?js)$/i.test(f.path))
    ? html`<button class="btn gh2" data-a="prev" data-k="${key}">${ic('olho')} Ver prévia</button>`
    : '';
  return juntaHtml(
    previa,
    h ||
      juntaHtml(
        html`<button class="btn gh2" data-a="diff" data-k="${key}">${ic('busca')} Ver mudanças</button>`,
        html`<button class="btn gh" data-a="pcommit" data-k="${key}">Enviar tudo num commit</button>`,
        html`<button class="btn gh2" data-a="ppr" data-k="${key}">${ic('trocar')} Branch + PR</button>`
      )
  );
}
async function applyProject(k, mode, auto) {
  const c = estado.cards[k];
  if (!c || !c.files) return;
  const files = c.files;
  if (estado.busy) return toast('Espere a IA terminar a resposta atual.');
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (mode !== 'pr' && !auto) {
    const av = avisoTxt(files.map(f => f.path));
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
    (await pedeTexto('Mensagem do commit:', 'AI: ' + files.length + ' arquivos', {
      sim: mode === 'pr' ? 'Criar PR' : 'Fazer commit'
    }));
  if (msg === null) return;
  const btns = /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll(`[data-k="${k}"]`)
  );
  btns.forEach(b => (b.disabled = true));
  try {
    if (ehJogo(files)) {
      mostraStatusCard(k, 'Preparando envio seguro para meus-apps…');
      const publicado = await publicaJogo(files, msg, mode);
      mostraStatusCard(
        k,
        mode === 'pr'
          ? html`<span style="color:var(--brand)">Jogo preparado em meus-apps:</span> <a href="${publicado.url}" target="_blank" rel="noopener">PR #${publicado.pr}</a><div class="hint">Pasta: ${publicado.pasta}/ · ${publicado.arquivos} arquivos. O Pocket-code-AI não recebeu nenhum arquivo do jogo.</div>`
          : html`<span style="color:var(--brand)">Jogo publicado em meus-apps:</span> <a href="${publicado.url}" target="_blank" rel="noopener">${publicado.pasta}/</a><div class="hint">${publicado.arquivos} arquivos enviados para ${publicado.repo}. O Pocket-code-AI não foi alterado.</div>`
      );
    } else {
      mostraStatusCard(k, 'Lendo branch…');
      const ref = await (
        await gh(`/repos/${estado.repo}/git/ref/heads/${encodeURI(estado.branch)}`)
      ).json();
      const base = await (await gh(`/repos/${estado.repo}/git/commits/${ref.object.sha}`)).json();
      mostraStatusCard(k, 'Montando commit…');
      const tr = await (
        await gh(`/repos/${estado.repo}/git/trees`, {
          method: 'POST',
          body: JSON.stringify({
            base_tree: base.tree.sha,
            tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', content: f.code }))
          })
        })
      ).json();
      const cm = await (
        await gh(`/repos/${estado.repo}/git/commits`, {
          method: 'POST',
          body: JSON.stringify({ message: msg, tree: tr.sha, parents: [ref.object.sha] })
        })
      ).json();
      const paths = files.map(f => f.path),
        nd = newAppDir(paths);
      if (mode === 'pr') {
        const target =
          'ai/' + paths[0].split('/')[0].replace(/[^\w.-]/g, '-') + '-' + Date.now().toString(36);
        await gh(`/repos/${estado.repo}/git/refs`, {
          method: 'POST',
          body: JSON.stringify({ ref: 'refs/heads/' + target, sha: cm.sha })
        });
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
            html`✖ Fechar sem aceitar</button>${actBtn(target, paths)}`
          )
        );
        phaserNoSite(files, k, { pr: true }).catch(e => logErr('Phaser', e));
      } else {
        await gh(`/repos/${estado.repo}/git/refs/heads/${encodeURI(estado.branch)}`, {
          method: 'PATCH',
          body: JSON.stringify({ sha: cm.sha })
        });
        mostraStatusCard(
          k,
          juntaHtml(
            html`<span style="color:var(--brand)">${paths.length} arquivos enviados em</span> <code>`,
            html`${estado.branch}</code>${siteLink(paths)}<div class="hint">O site atualiza em cerca de 1 minuto.</div>`,
            html`<button class="btn gh2" data-a="undo" data-sha="${cm.sha}" data-br="${estado.branch}">`,
            html`↩ Desfazer este commit</button>${homeBtn(nd)}${pwaBtn(nd)}`
          )
        );
        phaserNoSite(files, k, { auto: !!auto }).catch(e => logErr('Phaser', e));
      }
      paths.forEach(p => {
        if (!estado.tree.some(t => t.path === p)) estado.tree.push({ path: p, type: 'blob' });
      });
      desenhaArquivos();
    }
  } catch (e) {
    mostraStatusCard(k, html`<span style="color:var(--danger)">${e.message}</span>`);
  }
  btns.forEach(b => (b.disabled = false));
}

export {
  verificaDependenciasPublicacao,
  phaserNoSite,
  pagesBase,
  siteUrl,
  siteLink,
  HOLD,
  ATEHOLD,
  projCard,
  applyProject
};
