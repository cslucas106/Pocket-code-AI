/* Chat livre e menu de repositórios (setFree, openRepos). */
/* Chat livre: o primeiro item do menu de repositórios leva para a conversa sem GitHub */
import { servidor, salvar, estado, exitFree, gh, ghAll, loadTree, toast } from './base.js';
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
      : 'De volta ao repositório ' + estado.repo + '.',
    4000
  );
}
const itemChatLivre = () => ({
  t: estado.free ? '💬 Chat livre · ativo' : '💬 Chat livre (sem GitHub)',
  s: 'conversar com a IA sem repositório, arquivos nem commits',
  fr: 1
});
const itemVoltarAoRepo = () =>
  estado.free && estado.repo
    ? [{ t: '↩ Voltar para ' + estado.repo, s: 'branch ' + estado.branch, back: 1 }]
    : [];
async function openRepos() {
  const pick = r => {
    if (r.fr) return setFree(true);
    if (r.back) return setFree(false);
    if (r.nw) return newRepo();
    if (estado.busy) return toast('Espere a IA terminar antes de trocar de repositório.');
    estado.repo = r.t;
    estado.branch = r.d || 'main';
    salvar('repo', estado.repo);
    salvar('branch', estado.branch);
    estado.ctx = [];
    salvar('ctx', estado.ctx);
    exitFree();
    swChat();
    desenhaCabecalho();
    loadTree();
    openBranches();
  };
  sheet(
    'Repositórios',
    [itemChatLivre(), ...itemVoltarAoRepo(), { t: 'Carregando…', nop: 1 }],
    pick
  );
  try {
    const a = await ghAll('/user/repos?sort=updated');
    sheet(
      'Repositórios (ou digite dono/nome e Enter)',
      [
        itemChatLivre(),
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
      [
        itemChatLivre(),
        ...itemVoltarAoRepo(),
        { t: 'Não consegui listar os repositórios', s: e.message, nop: 1 }
      ],
      pick
    );
  }
}

export { setFree, itemChatLivre, itemVoltarAoRepo, openRepos };
