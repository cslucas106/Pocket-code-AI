/* Histórico de versões da branch: listar, comparar e restaurar commits do GitHub. */
import { estado, ganchos, gh, loadTree, salvar, toast } from './base.js';
import { avisoTxt } from './avisos-sensiveis.js';
import { pergunta } from './dialogos.js';
import { sheet } from './sheet.js';
import { showDiff } from './diff.js';

const HIST_MAX = 40,
  DIFF_MAX = 30;
const TEXTO =
  /\.(?:html?|css|m?js|c?js|ts|tsx|jsx|jsonc?|md|markdown|txt|ya?ml|xml|svg|webmanifest|toml|ini|cfg|py|sh|bash|sql|csv|go|rs|java|kt|cs|rb|php|vue|svelte|astro|graphql|gql|r|m|swift|dart|ex|exs|erl|hs|lua|pl|pm|scala|gradle|properties)$/i;
const shaValido = s => /^[0-9a-f]{7,40}$/i.test(String(s || ''));
const linha = s => String(s || '').split(/\r?\n/, 1)[0].trim().slice(0, 100);
function dataTxt(s) {
  const n = Date.parse(s || '');
  return Number.isFinite(n)
    ? new Date(n).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : 'data desconhecida';
}
function caminhoApi(p) {
  return String(p).split('/').map(encodeURIComponent).join('/');
}
async function compareDados(repo, base, head) {
  if (!shaValido(base) || !shaValido(head))
    throw Error('Não consegui validar as versões para comparar.');
  const r = await gh('/repos/' + repo + '/compare/' + base + '...' + head);
  const j = await r.json();
  if (!Array.isArray(j.files))
    throw Error('O GitHub não devolveu a lista de arquivos dessa comparação.');
  return j;
}
/* Lê um arquivo de uma versão histórica. 404 significa que ele ainda não existia naquela versão. */
async function conteudoNoCommit(repo, path, sha) {
  try {
    return await (
      await gh('/repos/' + repo + '/contents/' + caminhoApi(path) + '?ref=' + encodeURIComponent(sha), {
        headers: { Accept: 'application/vnd.github.raw+json' }
      })
    ).text();
  } catch (e) {
    if (e && e.st === 404) return '';
    throw e;
  }
}
function menuCommit(c, repo, branch) {
  const sha = String(c.sha || ''),
    titulo = linha(c.commit && c.commit.message) || 'Commit sem mensagem';
  if (!shaValido(sha)) return toast('O GitHub devolveu um commit inválido.');
  sheet(
    'Commit ' + sha.slice(0, 7),
    [
      { t: '🔍 Comparar com a versão atual', s: 'ver o que muda em relação à branch ' + branch, comparar: 1 },
      { t: '↩ Restaurar esta versão', s: 'cria um novo commit; não apaga o histórico', restaurar: 1 },
      { t: '↗ Abrir commit no GitHub', s: 'ver detalhes e arquivos no GitHub', github: 1 }
    ],
    acao => {
      if (acao.comparar) compararCommit(c, repo, branch);
      else if (acao.restaurar) restaurarCommit(c, repo, branch);
      else if (acao.github)
        window.open('https://github.com/' + repo + '/commit/' + sha, '_blank', 'noopener');
    }
  );
}
async function openHistory() {
  if (!estado.repo || !estado.branch || estado.free)
    return toast('Escolha um repositório e uma branch.');
  const repo = estado.repo,
    branch = estado.branch;
  sheet('Histórico de ' + branch, [{ t: 'Carregando commits…', nop: 1 }], () => {});
  try {
    const r = await gh(
      '/repos/' + repo + '/commits?sha=' + encodeURIComponent(branch) + '&per_page=' + HIST_MAX
    );
    const a = await r.json();
    if (!Array.isArray(a)) throw Error('O GitHub não devolveu uma lista de commits.');
    if (estado.repo !== repo || estado.branch !== branch)
      return toast('O repositório ou a branch mudou. Abra o histórico novamente.');
    if (!a.length) {
      sheet('Histórico de ' + branch, [{ t: 'Nenhum commit encontrado', nop: 1 }], () => {});
      return;
    }
    sheet(
      'Histórico de ' + branch + ' · ' + a.length + ' recentes',
      a.map(c => ({
        t: linha(c.commit && c.commit.message) || 'Commit sem mensagem',
        s:
          String(c.sha || '').slice(0, 7) +
          ' · ' +
          ((c.commit && c.commit.author && c.commit.author.name) ||
            (c.author && c.author.login) ||
            'autor desconhecido') +
          ' · ' +
          dataTxt(c.commit && c.commit.author && c.commit.author.date),
        c
      })),
      item => menuCommit(item.c, repo, branch),
      true
    );
  } catch (e) {
    sheet('Histórico de ' + branch, [{ t: 'Não consegui carregar o histórico', s: e.message, nop: 1 }], () => {});
  }
}
async function compararCommit(c, repo, branch) {
  if (estado.repo !== repo || estado.branch !== branch)
    return toast('O repositório ou a branch mudou. Abra o histórico novamente.');
  const sha = String(c.sha || '');
  try {
    toast('Comparando as versões…', 60000);
    const ref = await (await gh('/repos/' + repo + '/git/ref/heads/' + encodeURI(branch))).json();
    const head = ref.object && ref.object.sha;
    if (!shaValido(head)) throw Error('Não consegui identificar a versão atual da branch.');
    if (head === sha) return toast('Esse commit já é a versão atual da branch.');
    const cmp = await compareDados(repo, sha, head);
    const caminhos = new Set();
    for (const f of cmp.files) {
      if (f && typeof f.filename === 'string') caminhos.add(f.filename);
      if (f && typeof f.previous_filename === 'string') caminhos.add(f.previous_filename);
    }
    const todos = [...caminhos],
      textos = todos.filter(p => TEXTO.test(p)).slice(0, DIFF_MAX);
    if (!textos.length)
      return toast(
        'Não há arquivos de texto para comparar. Arquivos binários podem ser restaurados, mas não aparecem no diff.'
      );
    const arquivos = [];
    for (const p of textos) arquivos.push({ path: p, code: await conteudoNoCommit(repo, p, sha) });
    if (estado.repo !== repo || estado.branch !== branch)
      return toast('A branch mudou durante a comparação. Tente novamente.');
    const k = '_hist_' + sha.slice(0, 12);
    estado.cards[k] = { files: arquivos };
    try {
      await showDiff(k);
    } finally {
      delete estado.cards[k];
    }
    if (todos.length > textos.length)
      toast(
        'Comparação textual: ' +
          textos.length +
          ' arquivo(s). ' +
          (todos.length - textos.length) +
          ' arquivo(s) binário(s) ou além do limite não aparecem no diff.',
        8000
      );
  } catch (e) {
    toast(e.message, 8000);
  }
}
async function restaurarCommit(c, repo, branch) {
  const sha = String(c.sha || ''),
    titulo = linha(c.commit && c.commit.message) || 'commit sem mensagem';
  if (!shaValido(sha)) return toast('O GitHub devolveu um commit inválido.');
  if (estado.repo !== repo || estado.branch !== branch)
    return toast('O repositório ou a branch mudou. Abra o histórico novamente.');
  if (estado.busy) return toast('Espere a IA terminar antes de restaurar uma versão.');
  try {
    toast('Conferindo a versão para restaurar…', 60000);
    const [info, ref] = await Promise.all([
      gh('/repos/' + repo + '/git/commits/' + sha).then(r => r.json()),
      gh('/repos/' + repo + '/git/ref/heads/' + encodeURI(branch)).then(r => r.json())
    ]);
    const head = ref.object && ref.object.sha;
    if (!info.tree || !shaValido(info.tree.sha) || !shaValido(head))
      throw Error('O GitHub não devolveu os dados necessários para restaurar essa versão.');
    if (head === sha) return toast('Essa já é a versão atual da branch.');
    const cmp = await compareDados(repo, sha, head);
    if (!cmp.files.length)
      return toast('A branch já contém o mesmo conteúdo desse commit. Nenhuma alteração necessária.');
    const nomes = cmp.files.map(f => f.filename).filter(Boolean),
      sensivel = avisoTxt(nomes),
      extra =
        cmp.files.length >= 300
          ? '\n\nO GitHub atingiu o limite de arquivos exibidos na comparação; a restauração ainda afeta o repositório inteiro.'
          : '';
    const aviso = sensivel ? sensivel + '\n\n' : '';
    if (
      !(await pergunta(
        aviso +
          'Restaurar a branch ' +
          branch +
          ' para o estado do commit ' +
          sha.slice(0, 7) +
          '?\n\n' +
          'Isso substitui o conteúdo de TODOS os arquivos pelo estado daquela versão, inclusive configurações e workflows. ' +
          'A comparação encontrou ' +
          cmp.files.length +
          ' arquivo(s) diferente(s). ' +
          'Arquivos binários também serão restaurados.\n\n' +
          'O PocketCode criará um novo commit apontando para esse estado. Nenhum commit antigo será apagado.' +
          extra,
        { sim: 'Restaurar versão', perigo: true }
      ))
    )
      return;
    if (estado.repo !== repo || estado.branch !== branch)
      return toast('O repositório ou a branch mudou. Nada foi restaurado.');
    if (estado.busy) return toast('A IA começou a trabalhar. Nada foi restaurado.');
    /* Confere a ponta de novo imediatamente antes da gravação. O commit novo tem esse SHA como pai.
       O PATCH sem force é recusado pelo GitHub se outra pessoa avançar a branch durante a operação. */
    const atual = await (await gh('/repos/' + repo + '/git/ref/heads/' + encodeURI(branch))).json();
    const pai = atual.object && atual.object.sha;
    if (!shaValido(pai)) throw Error('Não consegui confirmar a versão atual da branch.');
    const novo = await (
      await gh('/repos/' + repo + '/git/commits', {
        method: 'POST',
        body: JSON.stringify({
          message: 'Restaurar versão ' + sha.slice(0, 7) + ': ' + titulo,
          tree: info.tree.sha,
          parents: [pai]
        })
      })
    ).json();
    if (!shaValido(novo.sha)) throw Error('O GitHub não devolveu o novo commit de restauração.');
    await gh('/repos/' + repo + '/git/refs/heads/' + encodeURI(branch), {
      method: 'PATCH',
      body: JSON.stringify({ sha: novo.sha })
    });
    if (estado.repo === repo && estado.branch === branch) {
      await loadTree();
      /* Se a árvore veio completa, remove do contexto arquivos que deixaram de existir na versão restaurada.
         Com árvore truncada, não descarta caminhos que podem existir fora da lista parcial. */
      if (!estado.treeCut) {
        const n = estado.ctx.length;
        estado.ctx = estado.ctx.filter(p => estado.tree.some(f => f.path === p));
        if (estado.ctx.length !== n) {
          salvar('ctx', estado.ctx);
          ganchos.desenhaArquivos();
          ganchos.desenhaCabecalho();
        }
      }
    }
    toast(
      'Versão restaurada em ' + repo + ' · ' + branch + '. Novo commit criado; o histórico anterior foi preservado.',
      8000
    );
  } catch (e) {
    toast(
      e && e.st === 422
        ? 'A branch mudou durante a restauração. Nada foi sobrescrito; abra o histórico e tente novamente.'
        : e.message,
      9000
    );
  }
}

export { HIST_MAX, DIFF_MAX, dataTxt, openHistory, menuCommit, compararCommit, restaurarCommit };
