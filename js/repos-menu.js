/* Chat livre e menu de repositórios (setFree, openRepos). */
/* O Chat livre tem o próprio modo (botão de modos): o menu de repositórios só lista repositórios */
import { servidor, salvar, estado, exitFree, ganchos, gh, ghAll, loadTree, toast } from './base.js';
import { newRepo } from './branches.js';
import { sheet } from './sheet.js';
import { swChat } from './chat-envio.js';
import { desenhaCabecalho, abreAba } from './cabecalho-abas.js';
import { desenhaArquivos } from './lista-arquivos.js';
import { repoProtegido } from './repos-protegidos.js';
import { ic } from './icones.js';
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
  /* AV-005: sem toast de troca de modo */
}
const itemVoltarAoRepo = () =>
  estado.free && estado.repo
    ? [{ t: '↩ Voltar para ' + estado.repo, s: 'branch ' + estado.branch, back: 1 }]
    : [];
async function openRepos() {
  const pick = r => {
    if (r.back) return ganchos.trocaModo('codigo');
    if (r.nw) return ganchos.trocaModo('repositorios');
    if (estado.busy) return toast('Espere a IA terminar antes de trocar de repositório.');
    estado.repo = r.t;
    estado.branch = r.d || 'main';
    salvar('repo', estado.repo);
    salvar('branch', estado.branch);
    estado.ctx = [];
    salvar('ctx', estado.ctx);
    /* AV-037: escolher o repositório não abre a folha de branches sozinha;
       branch se troca tocando no nome dela no topo. */
    if (estado.free) {
      ganchos.trocaModo('codigo');
      return;
    }
    exitFree();
    swChat();
    desenhaCabecalho();
    loadTree();
  };
  sheet('Repositórios', [...itemVoltarAoRepo(), { t: 'Carregando…', nop: 1 }], pick);
  try {
    const a = await ghAll('/user/repos?sort=updated');
    sheet(
      'Repositórios',
      [
        ...itemVoltarAoRepo(),
        /* AV-028: criar/gerenciar mora na aba Repositórios; aqui é só troca rápida */
        {
          t: 'Criar ou gerenciar repositórios',
          s: 'abre a aba Repositórios (ZIP, novo, excluir)',
          ic: ic('repositorios'),
          nw: 1
        },
        ...a.map(r => ({
          t: r.full_name,
          rotulo: r.name || r.full_name.split('/')[1] || r.full_name,
          s: [
            r.private ? 'Privado' : 'Público',
            repoProtegido(r.full_name, r.id) ? 'protegido' : '',
            r.default_branch && r.default_branch !== 'main' ? 'branch ' + r.default_branch : '',
            /* AV-038: data de atualização, igual ao cartão da aba Repositórios */
            r.updated_at
              ? 'atualizado em ' + new Date(r.updated_at).toLocaleDateString('pt-BR')
              : ''
          ]
            .filter(Boolean)
            .join(' · '),
          sel: r.full_name === estado.repo && !estado.free,
          d: r.default_branch
        }))
      ],
      pick,
      'manual',
      'Filtrar ou digitar dono/nome e Enter'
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
