/* Novo repositório e branches (newRepo, openBranches, delBranches). */
import { salvar, estado, exitFree, gh, ghAll, loadTree, toast } from './base.js';
import { escolhe, pedeTexto, pergunta } from './dialogos.js';
import { enablePages } from './pagina-inicial.js';
import { openPRs } from './pull-requests.js';
import { openRepos } from './repos-menu.js';
import { closeSh, sheet, sheetVarios } from './sheet.js';
import { undoLast } from './continuar-desfazer.js';
import { openHistory } from './historico.js';
import { swChat } from './chat-envio.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
/* cria um repositório vazio (com README) e o deixa ativo. Devolve o nome completo, ou null se cancelou/falhou. */
async function newRepo() {
  if (estado.busy) {
    toast('Espere a IA terminar antes de criar outro repositório.');
    return null;
  }
  const n = await pedeTexto('Nome do novo repositório:', 'meus-apps', { sim: 'Continuar' });
  if (!n || !n.trim()) return null;
  const vis = await escolhe('O repositório ' + n.trim() + ' vai ser público ou privado?', [
    '🔒 Privado',
    '🌐 Público (permite GitHub Pages grátis)'
  ]);
  if (vis === null) return null;
  const priv = vis === 0;
  try {
    const r = await (
      await gh('/user/repos', {
        method: 'POST',
        body: JSON.stringify({
          name: n.trim().replace(/\s+/g, '-'),
          private: priv,
          auto_init: true
        })
      })
    ).json();
    estado.repo = r.full_name;
    estado.branch = r.default_branch;
    salvar('repo', estado.repo);
    salvar('branch', estado.branch);
    estado.ctx = [];
    salvar('ctx', estado.ctx);
    exitFree();
    swChat();
    desenhaCabecalho();
    loadTree();
    toast('Repositório criado: ' + estado.repo);
    if (
      !priv &&
      (await pergunta('Ativar o GitHub Pages agora?', { sim: 'Ativar', nao: 'Agora não' }))
    )
      enablePages();
    return estado.repo;
  } catch (e) {
    toast(e.message);
    return null;
  }
}
async function openBranches() {
  if (estado.free || !estado.repo) return openRepos();
  sheet('Branches', [{ t: 'Carregando…', nop: 1 }], () => {});
  try {
    const a = await ghAll(`/repos/${estado.repo}/branches`);
    sheet(
      'Branches de ' + estado.repo,
      [
        { grupo: 'Branch ativa: ' + estado.branch },
        ...a.map(b => ({
          t: b.name,
          s: b.name === estado.branch ? 'ativa agora' : 'tocar para usar esta',
          sel: b.name === estado.branch
        })),
        { grupo: 'Histórico e revisão' },
        { t: 'Histórico de commits', s: 'comparar versões e restaurar uma antiga', hist: 1 },
        { t: 'Pull requests abertos', s: 'ver prévia, aceitar ou fechar', pr: 1 },
        { grupo: 'Cuidado' },
        {
          t: 'Desfazer último commit',
          s: 'da branch ativa, sem apagar o histórico',
          un: 1,
          perigo: true
        },
        {
          t: 'Apagar branches…',
          s: 'escolha uma ou várias que você não usa mais',
          del: 1,
          perigo: true
        }
      ],
      b => {
        if (b.hist) return openHistory();
        if (b.un) return undoLast();
        if (b.pr) return openPRs();
        if (b.del) return delBranches();
        estado.branch = b.t;
        salvar('branch', estado.branch);
        estado.ctx = [];
        salvar('ctx', estado.ctx);
        desenhaCabecalho();
        loadTree();
      },
      true
    );
  } catch (e) {
    closeSh();
    toast(e.message);
  }
}
/* apaga branches: escolha múltipla. Mostra quais têm PR aberto (o GitHub fecha o PR junto) e quais são do modo 🔁 / da IA (ai/…).
   A branch principal e a ativa não aparecem. Apaga uma por uma e conta o que deu certo. */
async function delBranches() {
  sheet('Apagar branches', [{ t: 'Carregando…', nop: 1 }], () => {});
  try {
    const d = (await (await gh(`/repos/${estado.repo}`)).json()).default_branch;
    const a = (await ghAll(`/repos/${estado.repo}/branches`)).filter(
      b => b.name !== d && b.name !== estado.branch
    );
    if (!a.length) {
      closeSh();
      return toast('Nenhuma branch para apagar.');
    }
    let prs = [];
    try {
      prs = await ghAll(`/repos/${estado.repo}/pulls?state=open`, 300);
    } catch {}
    const prDe = n => (Array.isArray(prs) ? prs : []).find(p => p.head && p.head.ref === n);
    const its = a.map(b => {
      const p = prDe(b.name);
      return {
        t: b.name,
        s: p ? 'PR #' + p.number + ' aberto: será fechado sem aceitar' : 'sem PR aberto',
        tg: [...(p ? [['PR aberto', 'uso']] : []), ...(/^ai\//.test(b.name) ? [['IA', '']] : [])],
        pr: p
      };
    });
    sheetVarios(
      'Apagar quais branches?',
      its,
      n => (n ? '🗑 Apagar ' + n + ' branch' + (n > 1 ? 'es' : '') : 'Marque as branches'),
      async sel => {
        const comPr = sel.filter(x => x.pr).length;
        if (
          !(await pergunta(
            'Apagar ' +
              sel.length +
              ' branch' +
              (sel.length > 1 ? 'es' : '') +
              '?\n' +
              sel
                .slice(0, 8)
                .map(x => '• ' + x.t)
                .join('\n') +
              (sel.length > 8 ? '\n• …e mais ' + (sel.length - 8) : '') +
              (comPr
                ? '\n\n' + comPr + ' delas têm PR aberto: o PR será fechado sem aceitar.'
                : '') +
              '\nA ' +
              d +
              ' não é afetada.',
            { sim: 'Apagar', perigo: true }
          ))
        )
          return;
        let ok = 0;
        const erro = [];
        for (const x of sel) {
          toast('Apagando ' + (ok + erro.length + 1) + ' de ' + sel.length + '…', 30000);
          try {
            await gh(`/repos/${estado.repo}/git/refs/heads/${encodeURI(x.t)}`, {
              method: 'DELETE'
            });
            ok++;
          } catch (e) {
            erro.push(x.t + ' (' + e.message + ')');
          }
        }
        toast(
          ok +
            ' branch' +
            (ok === 1 ? '' : 'es') +
            ' apagada' +
            (ok === 1 ? '' : 's') +
            (erro.length ? '. Não consegui apagar: ' + erro.join('; ') : '.'),
          erro.length ? 9000 : 4000
        );
      }
    );
  } catch (e) {
    closeSh();
    toast(e.message);
  }
}

export { newRepo, openBranches, delBranches };
