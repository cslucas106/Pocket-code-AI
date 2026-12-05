/* Chat livre e menu de repositórios (setFree, openRepos). */
/* O Chat livre tem o próprio modo (botão de modos): o menu de repositórios só lista repositórios */
import { servidor, salvar, estado, exitFree, ganchos, gh, ghAll, loadTree, toast } from './base.js';
import { newRepo, openBranches } from './branches.js';
import { sheet } from './sheet.js';
import { swChat } from './chat-envio.js';
import { desenhaCabecalho, abreAba } from './cabecalho-abas.js';
import { desenhaArquivos } from './lista-arquivos.js';
function setFree(on) {
  if (estado.busy) return toast('Espere a IA terminar antes de trocar de modo.');
  if (on === estado.free) return;
  estado.free = on;
  salvar('free', estado.free);
  swChat();
  desenhaCabecalho();
  desenhaArquivos();
  if (!estado.free && servidor.ok && servidor.github && estado.repo) loadTree();
  abreAba('chat');
  toast(
    on
      ? 'Chat livre: conversa com a IA sem GitHub.'
      : estado.repo
        ? 'De volta ao repositório ' + estado.repo + '.'
        : 'De volta ao modo Código.',
    4000
  );
}
const itemVoltarAoRepo = () =>
  estado.free && estado.repo
    ? [{ t: '↩ Voltar para ' + estado.repo, s: 'branch ' + estado.branch, back: 1 }]
    : [];
async function openRepos() {
  const pick = r => {
    if (r.back) return ganchos.trocaModo('codigo');
    if (r.nw) return newRepo();
    if (estado.busy) return toast('Espere a IA terminar antes de trocar de repositório.');
    estado.repo = r.t;
    estado.branch = r.d || 'main';
    salvar('repo', estado.repo);
    salvar('branch', estado.branch);
    estado.ctx = [];
    salvar('ctx', estado.ctx);
    if (estado.free) {
      ganchos.trocaModo('codigo');
      return openBranches();
    }
    exitFree();
    swChat();
    desenhaCabecalho();
    loadTree();
    openBranches();
  };
  sheet('Repositórios', [...itemVoltarAoRepo(), { t: 'Carregando…', nop: 1 }], pick);
  try {
    const a = await ghAll('/user/repos?sort=updated');
    sheet(
      'Repositórios (ou digite dono/nome e Enter)',
      [
        ...itemVoltarAoRepo(),
        { t: '+ Criar novo repositório', s: 'cria no GitHub já com README', nw: 1 },
        ...a.map(r => ({
          t: r.full_name,
          s: (r.private ? 'privado · ' : '') + r.default_branch,
          d: r.default_branch
        }))
      ],
      pick,
      'manual'
    );
  } catch (e) {
    sheet(
      'Repositórios',
      [...itemVoltarAoRepo(), { t: 'Não consegui listar os repositórios', s: e.message, nop: 1 }],
      pick
    );
  }
}

export { setFree, itemVoltarAoRepo, openRepos };
