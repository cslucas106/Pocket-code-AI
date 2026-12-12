/* Modo Repositórios: lista os repositórios do usuário, cria um repositório inteiro a partir de um ZIP
   (js/zip-importacao.js) e apaga repositórios que não estejam protegidos (js/repos-protegidos.js).
   A exclusão pede o nome completo digitado e o proxy confere tudo de novo no servidor. */
import {
  $,
  estado,
  exitFree,
  ganchos,
  gh,
  ghAll,
  html,
  juntaHtml,
  loadTree,
  salvar,
  servidor,
  toast
} from './base.js';
import { ic } from './icones.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { newRepo } from './branches.js';
import { enablePages } from './pagina-inicial.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { swChat } from './chat-envio.js';
import { repoProtegido } from './repos-protegidos.js';
import {
  ZIP_MAX_BYTES,
  bytesParaBase64,
  extraiEntrada,
  formataBytes,
  leZip,
  nomeRepoValido,
  normalizaNomeRepo,
  planoImportacao,
  sugereNomeRepo
} from './zip-importacao.js';

/** @type {any[]|null} null = ainda não carregou */
let repos = null,
  carregando = false,
  erroLista = '',
  filtro = '',
  /* AV-024: filtro rápido e ordenação da lista */
  filtroTipo = 'todos',
  ordemRepos = 'atualizacao';
/* importação em andamento (null = mostrando a lista). Fases: previa → enviando → erro (repo já criado) */
let imp = null;

const dataCurta = iso => {
  const d = new Date(iso || '');
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
};
const tamanhoRepo = kb => formataBytes((Number(kb) || 0) * 1024);

function itemHtml(r) {
  const protegido = repoProtegido(r.full_name, r.id),
    ativo = estado.repo === r.full_name,
    /* vazio de verdade (0 B, como o muse-design recém-criado): dá para importar um ZIP
       direto para dentro dele, sem precisar digitar o nome na prévia */
    vazio = !protegido && !(Number(r.size) || 0);
  const meta = [
    r.private ? 'Privado' : 'Público',
    r.language || '',
    Number(r.size) ? tamanhoRepo(r.size) : '',
    r.updated_at ? 'atualizado em ' + dataCurta(r.updated_at) : '',
    r.default_branch && r.default_branch !== 'main' ? 'branch ' + r.default_branch : ''
  ]
    .filter(Boolean)
    .join(' · ');
  return html`<article class="rp-item${ativo ? ' ativo' : ''}">
    <div class="rp-nome">
      <b title="${r.full_name}">${r.name || r.full_name.split('/')[1] || r.full_name}</b>${ativo ? html`<span class="rp-selo uso">Ativo</span>` : ''}${
        protegido
          ? html`<button class="rp-selo protegido" data-rp="protegido" data-repo="${r.full_name}" aria-label="Por que ${r.full_name} não pode ser excluído pelo app">${ic('cadeado')} Protegido</button>`
          : ''
      }
    </div>
    ${r.description ? html`<p class="rp-desc">${r.description}</p>` : ''}
    <p class="rp-meta">${meta}</p>
    <div class="rp-acoes">
      <button class="btn gh2" data-rp="abrir" data-repo="${r.full_name}" data-branch="${r.default_branch || 'main'}">
        ${ic('console')} Abrir no Código
      </button>
      ${
        vazio
          ? html`<button class="btn gh" data-rp="importar-aqui" data-repo="${r.full_name}" data-branch="${r.default_branch || 'main'}">
            ${ic('nuvem')} Importar ZIP aqui
          </button>`
          : ''
      }
      <a class="btn gh2 rp-github" href="https://github.com/${r.full_name}" target="_blank" rel="noopener noreferrer">${ic('expandir')} GitHub</a>
      ${
        protegido
          ? html`<span class="rp-naoexcluir">${ic('cadeado')} Não pode excluir pelo app</span>`
          : html`<button class="btn perigo" data-rp="excluir" data-repo="${r.full_name}">
            ${ic('lixo')} Excluir
          </button>`
      }
    </div>
  </article>`;
}
function listaHtml() {
  if (!servidor.github)
    return html`<p class="hint">
      Configure o segredo <code>GITHUB_TOKEN</code> no Cloudflare (aba Ajustes) para listar, criar e
      apagar repositórios.
    </p>`;
  if (carregando && !repos) return html`<p class="hint">Carregando repositórios…</p>`;
  if (erroLista)
    return juntaHtml(
      html`<p class="warn">Não consegui listar os repositórios: ${erroLista}</p>`,
      html`<button class="btn gh2" data-rp="recarregar">${ic('atualizar')} Tentar de novo</button>`
    );
  const f = filtro.trim().toLowerCase(),
    visiveis = (repos || [])
      .filter(
        r =>
          (!f ||
            r.full_name.toLowerCase().includes(f) ||
            String(r.description || '')
              .toLowerCase()
              .includes(f)) &&
          (filtroTipo === 'todos' ||
            (filtroTipo === 'privados' && r.private) ||
            (filtroTipo === 'publicos' && !r.private) ||
            (filtroTipo === 'protegidos' && repoProtegido(r.full_name, r.id)))
      )
      .slice()
      .sort((a, b) =>
        ordemRepos === 'nome'
          ? a.full_name.localeCompare(b.full_name)
          : String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
      );
  if (!visiveis.length)
    return html`<p class="hint">
      ${f || filtroTipo !== 'todos' ? 'Nenhum repositório com esse filtro.' : 'Nenhum repositório ainda. Crie o primeiro de um ZIP.'}
    </p>`;
  return juntaHtml(
    html`<p class="hint">${visiveis.length} ${visiveis.length === 1 ? 'repositório' : 'repositórios'}</p>`,
    visiveis.map(itemHtml)
  );
}
function telaListaHtml() {
  return juntaHtml(
    html`<div class="rp-topo">
      <h2>${ic('repositorios')} Repositórios</h2>
      <p class="hint">
        Crie um repositório inteiro a partir de um ZIP do celular, abra um no modo Código ou apague
        os que você criou e não usa mais.
      </p>
      <button class="btn gh" data-rp="zip">${ic('nuvem')} Criar a partir de ZIP</button>
      <button class="btn gh2" data-rp="vazio">${ic('mais')} Novo repositório vazio</button>
      <div class="rp-busca">
        <input
          type="search"
          id="rp-q"
          aria-label="Buscar repositório pelo nome"
          placeholder="Buscar repositório…"
          value="${filtro}"
        /><button class="lk" data-rp="recarregar" aria-label="Recarregar a lista" title="Recarregar a lista">
          ↻
        </button>
      </div>
      <div class="rp-filtros" role="group" aria-label="Filtrar repositórios">
        ${[
          ['todos', 'Todos'],
          ['privados', 'Privados'],
          ['publicos', 'Públicos'],
          ['protegidos', 'Protegidos']
        ].map(
          ([k, rotulo]) =>
            html`<button class="chip-filtro${filtroTipo === k ? ' on' : ''}" data-rp-filtro="${k}" aria-pressed="${filtroTipo === k}">${rotulo}</button>`
        )}
        <label class="rp-ordem">Ordenar
          <select id="rp-ordem" aria-label="Ordenar repositórios">
            <option value="atualizacao"${ordemRepos === 'atualizacao' ? html` selected` : ''}>Atualização</option>
            <option value="nome"${ordemRepos === 'nome' ? html` selected` : ''}>Nome</option>
          </select>
        </label>
      </div>
    </div>`,
    html`<div id="rp-lista">${listaHtml()}</div>`
  );
}

/* ---------- prévia / progresso da importação ---------- */
function resumoExcluidos(plano) {
  const porMotivo = new Map();
  for (const x of plano.excluidos) porMotivo.set(x.motivo, (porMotivo.get(x.motivo) || 0) + 1);
  return [...porMotivo.entries()].map(([m, n]) => n + ' × ' + m);
}
function telaPreviaHtml() {
  const plano = imp.plano,
    temNode = imp.entradas.some(e => e.nome.split('/').includes('node_modules')),
    temSensivel =
      plano.excluidos.some(x => x.motivo.startsWith('arquivo sensível')) || imp.incluirSensiveis;
  const alvo = imp.alvoRepo || '';
  return juntaHtml(
    html`<div class="rp-topo">
      <h2>${alvo ? 'Importar ZIP para ' + alvo : 'Criar repositório do ZIP'}</h2>
      <p class="hint">
        ${imp.arquivoNome} · ${plano.arquivos.length} arquivo(s) · ${formataBytes(plano.totalBytes)}
        descompactados${plano.raiz ? ' · pasta raiz "' + plano.raiz + '" removida' : ''}.${
          alvo
            ? ' O projeto entra inteiro nesse repositório vazio, num commit só: confira e confirme.'
            : ' Nada foi criado ainda: confira e confirme.'
        }
      </p>
      <label class="rp-campo"
        >Nome do repositório
        <input type="text" id="rp-nome" value="${imp.nome}" autocapitalize="off" autocomplete="off" spellcheck="false"${alvo ? html` disabled` : ''} />
      </label>
      ${
        alvo
          ? html`<p class="hint">Destino fixo: o ZIP vai para dentro de <b>${alvo}</b>, que está vazio.</p>`
          : html`<p class="hint">Espaços no nome viram hífen automaticamente.</p>`
      }
      ${
        alvo
          ? ''
          : html`<label class="rp-campo"
              >Descrição (opcional)
              <input type="text" id="rp-desc" value="${imp.descricao}" autocomplete="off" />
            </label>
            <label class="rp-campo"
              >Visibilidade
              <select id="rp-vis">
                <option value="privado"${imp.privado ? html` selected` : ''}>Privado</option>
                <option value="publico"${imp.privado ? '' : html` selected`}>Público (permite GitHub Pages grátis)</option>
              </select>
            </label>`
      }
      <details class="rp-detalhes rp-opcoes">
        <summary>O que fica de fora e opções de limpeza${plano.excluidos.length ? ' (' + plano.excluidos.length + ')' : ''}</summary>
      ${
        imp.raizDetectada
          ? html`<label class="rp-check"
            ><input type="checkbox" id="rp-raiz"${imp.removerRaiz ? html` checked` : ''} /> Remover a
            pasta raiz única (${imp.raizDetectada}/)</label
          >`
          : ''
      }
      ${
        temNode
          ? html`<label class="rp-check"
            ><input type="checkbox" id="rp-node"${imp.incluirNodeModules ? html` checked` : ''} />
            Incluir node_modules (normalmente não precisa: dá para reinstalar)</label
          >`
          : ''
      }
      ${
        temSensivel
          ? html`<label class="rp-check perigo-txt"
            ><input type="checkbox" id="rp-sens"${imp.incluirSensiveis ? html` checked` : ''} />
            Incluir arquivos sensíveis mesmo assim (.env, chaves): eles vão para o GitHub como
            estão</label
          >`
          : ''
      }
      ${plano.avisos.map(a => html`<p class="warn">${a}</p>`)}
      ${
        plano.excluidos.length
          ? html`<p class="hint">Ficam fora: ${resumoExcluidos(plano).join(' · ')}.</p>`
          : html`<p class="hint">Nada fica de fora com as opções atuais.</p>`
      }
      </details>
      <details class="rp-detalhes">
        <summary>Arquivos que vão entrar (${plano.arquivos.length})</summary>
        <div class="rp-arquivos">
          ${plano.arquivos
            .slice(0, 60)
            .map(
              x => html`<div>${x.caminho} <span>${formataBytes(x.entrada.tamanho)}</span></div>`
            )}${
            plano.arquivos.length > 60 ? html`<div>…e mais ${plano.arquivos.length - 60}</div>` : ''
          }
        </div>
      </details>
      ${imp.erro ? html`<p class="warn" role="alert">${imp.erro}</p>` : ''}
      <div class="rp-confirmar">
      <button class="btn gh" data-rp="confirmar-zip">${ic('foguete')} ${
        alvo
          ? 'Importar ' + plano.arquivos.length + ' arquivo(s) para ' + alvo.split('/')[1]
          : 'Criar repositório com ' + plano.arquivos.length + ' arquivo(s)'
      }</button>
      <button class="btn gh2" data-rp="cancelar-zip">Cancelar</button>
      </div>
    </div>`
  );
}
function telaEnviandoHtml() {
  const total = imp.plano.arquivos.length,
    feitos = imp.enviados.size;
  return html`<div class="rp-topo">
    <h2>Criando ${imp.repoCriado || imp.nome}…</h2>
    <p class="hint" id="rp-progresso-txt">
      Enviando arquivo ${Math.min(feitos + 1, total)} de ${total}${imp.atual ? ': ' + imp.atual : ''}
    </p>
    <div class="rp-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${feitos}" aria-label="Progresso do envio">
      <i id="rp-barra-i" style="width:${total ? Math.round((feitos / total) * 100) : 0}%"></i>
    </div>
    <p class="hint">
      Um arquivo por vez, direto do celular para o GitHub. Não feche o app durante o envio.
    </p>
    <button class="btn perigo" data-rp="parar-envio">Cancelar o envio</button>
  </div>`;
}
function telaErroHtml() {
  return html`<div class="rp-topo">
    <h2>${imp.cancelado ? 'Envio cancelado' : 'A importação parou no meio'}</h2>
    <p class="warn">${imp.erro}</p>
    <p class="hint">
      O repositório <b>${imp.repoCriado}</b> já existe no GitHub, mas o projeto ainda não entrou
      inteiro (${imp.enviados.size} de ${imp.plano ? imp.plano.arquivos.length : 0} arquivos enviados). Você pode
      tentar de novo (os já enviados não sobem outra vez), apagar esse repositório recém-criado ou
      manter como está e resolver depois.
    </p>
    <button class="btn gh" data-rp="retomar-zip">${ic('atualizar')} Tentar de novo no mesmo repositório</button>
    <button class="btn perigo" data-rp="apagar-criado">${ic('lixo')} Apagar o repositório criado (${imp.repoCriado})</button>
    <button class="btn gh2" data-rp="manter-criado">Manter como está e voltar</button>
  </div>`;
}

function desenhaRepositorios() {
  const el = $('#rp');
  if (!el) return;
  el.innerHTML =
    imp && imp.fase === 'previa'
      ? telaPreviaHtml()
      : imp && imp.fase === 'enviando'
        ? telaEnviandoHtml()
        : imp && imp.fase === 'erro'
          ? telaErroHtml()
          : telaListaHtml();
  if (!imp && servidor.github && repos === null && !carregando) carregaRepos();
}
async function carregaRepos() {
  if (carregando) return;
  carregando = true;
  erroLista = '';
  try {
    repos = await ghAll('/user/repos?sort=updated&affiliation=owner', 1000);
  } catch (e) {
    erroLista = e.message;
    repos = repos || [];
  } finally {
    carregando = false;
    if (!imp) desenhaRepositorios();
  }
}

/* ---------- abrir no Código / criar vazio ---------- */
function abreNoCodigo(nomeCompleto, branch) {
  if (estado.busy) return toast('Espere a IA terminar antes de trocar de repositório.');
  estado.repo = nomeCompleto;
  estado.branch = branch || 'main';
  salvar('repo', estado.repo);
  salvar('branch', estado.branch);
  estado.ctx = [];
  salvar('ctx', estado.ctx);
  exitFree();
  swChat();
  desenhaCabecalho();
  loadTree();
  ganchos.trocaModo('codigo');
}
async function criaVazio() {
  const criado = await newRepo();
  repos = null; /* a lista recarrega na próxima abertura da aba */
  if (criado) ganchos.trocaModo('codigo');
  else desenhaRepositorios();
}

/* ---------- excluir (só não protegidos) ---------- */
async function apagaRepo(nomeCompleto, confirmacao) {
  await gh('/repos/' + nomeCompleto, {
    method: 'DELETE',
    body: JSON.stringify({ confirmacao })
  });
}
function erroExclusao(e) {
  const m = String((e && e.message) || e || '');
  if (/not accessible|permission|administration|403/i.test(m))
    return (
      'Não consegui apagar: provavelmente falta a permissão Administration (leitura e escrita) no ' +
      'token do GitHub. Ligue em GitHub → Settings → Developer settings → Personal access tokens → ' +
      'o token do PocketCode → Repository permissions → Administration: Read and write, salve e ' +
      'tente de novo. Detalhe: ' +
      m
    );
  return 'Não consegui apagar: ' + m;
}
async function pedeExclusao(nomeCompleto) {
  const r = (repos || []).find(x => x.full_name === nomeCompleto);
  const protegido = repoProtegido(nomeCompleto, r && r.id);
  if (protegido)
    return toast(
      nomeCompleto + ' é protegido e não pode ser excluído pelo app: ' + protegido.motivo + '.',
      8000
    );
  const digitado = await pedeTexto(
    'Apagar o repositório ' +
      nomeCompleto +
      ' para sempre?\nIsso apaga código, issues, pull requests e releases, e NÃO tem volta.\nPara confirmar, digite o nome completo: ' +
      nomeCompleto,
    '',
    { sim: 'Apagar para sempre', perigo: true, exato: nomeCompleto }
  );
  if (digitado === null) return;
  if (digitado.trim() !== nomeCompleto)
    return toast('O nome digitado não confere. Nada foi apagado.', 6000);
  try {
    toast('Apagando ' + nomeCompleto + '…', 30000);
    await apagaRepo(nomeCompleto, digitado.trim());
    repos = (repos || []).filter(x => x.full_name !== nomeCompleto);
    if (estado.repo === nomeCompleto) {
      estado.repo = '';
      estado.branch = '';
      estado.tree = [];
      estado.ctx = [];
      salvar('repo', '');
      salvar('branch', '');
      salvar('ctx', []);
      desenhaCabecalho();
    }
    toast('Repositório apagado: ' + nomeCompleto, 6000);
    desenhaRepositorios();
  } catch (e) {
    toast(erroExclusao(e), 12000);
  }
}

/* ---------- criar a partir de ZIP ---------- */
/* alvo opcional: {repo: 'dono/nome', branch, privado} de um repositório vazio da lista
   (botão "Importar ZIP aqui"); sem alvo, cria um repositório novo a partir do ZIP */
function escolheZip(alvo) {
  if (estado.busy) return toast('Espere a IA terminar antes de importar um ZIP.');
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = '.zip,application/zip,application/x-zip-compressed';
  i.onchange = async () => {
    const f = i.files && i.files[0];
    if (!f) return;
    if (f.size > ZIP_MAX_BYTES)
      return toast(
        'ZIP grande demais: ' +
          formataBytes(f.size) +
          ' (máx. ' +
          formataBytes(ZIP_MAX_BYTES) +
          ').',
        8000
      );
    try {
      toast('Lendo o ZIP…', 30000);
      const buffer = await f.arrayBuffer(),
        entradas = leZip(buffer);
      imp = {
        fase: 'previa',
        arquivoNome: f.name,
        buffer,
        entradas,
        nome: alvo ? alvo.repo.split('/')[1] : sugereNomeRepo(f.name),
        alvoRepo: alvo ? alvo.repo : '',
        alvoBranch: alvo ? alvo.branch || 'main' : 'main',
        alvoPrivado: alvo ? alvo.privado !== false : true,
        descricao: '',
        privado: true,
        removerRaiz: true,
        incluirNodeModules: false,
        incluirSensiveis: false,
        raizDetectada: '',
        plano: null,
        erro: '',
        repoCriado: '',
        branchCriada: 'main',
        headInicial: '',
        repoReaproveitado: false,
        enviados: new Map(),
        atual: '',
        cancelar: false,
        cancelado: false
      };
      imp.raizDetectada = recomputaPlano().raiz;
      $('#toast').style.display = 'none';
      desenhaRepositorios();
    } catch (e) {
      imp = null;
      toast(e.message, 10000);
      desenhaRepositorios();
    }
  };
  i.click();
}
function recomputaPlano() {
  imp.plano = planoImportacao(imp.entradas, {
    removerRaiz: imp.removerRaiz,
    incluirNodeModules: imp.incluirNodeModules,
    incluirSensiveis: imp.incluirSensiveis
  });
  return imp.plano;
}
/* lê os campos da prévia antes de redesenhar ou criar */
function lePrevia() {
  const nome = $('#rp-nome'),
    desc = $('#rp-desc'),
    vis = $('#rp-vis'),
    raiz = $('#rp-raiz'),
    node = $('#rp-node'),
    sens = $('#rp-sens');
  if (nome && !imp.alvoRepo) {
    /* espaços viram hífen, igual ao newRepo, antes da validação e da checagem de existente */
    imp.nome = normalizaNomeRepo(nome.value);
    if (nome.value !== imp.nome) nome.value = imp.nome;
  }
  if (desc) imp.descricao = desc.value.trim();
  if (vis) imp.privado = vis.value !== 'publico';
  if (raiz) imp.removerRaiz = raiz.checked;
  if (node) imp.incluirNodeModules = node.checked;
  if (sens) imp.incluirSensiveis = sens.checked;
}
function atualizaProgresso() {
  const total = imp.plano.arquivos.length,
    feitos = imp.enviados.size,
    txt = $('#rp-progresso-txt'),
    barra = $('#rp-barra-i');
  if (txt)
    txt.textContent =
      'Enviando arquivo ' +
      Math.min(feitos + 1, total) +
      ' de ' +
      total +
      (imp.atual ? ': ' + imp.atual : '');
  if (barra) {
    barra.style.width = (total ? Math.round((feitos / total) * 100) : 0) + '%';
    barra.parentElement.setAttribute('aria-valuenow', String(feitos));
  }
}
/* O GitHub recusa a API de dados do Git (blobs/trees/commits/refs) num repositório totalmente
   vazio, com 409 "Git Repository is empty." — foi o erro da primeira importação de verdade
   (muse-design, 2026-12-12). Antes de enviar qualquer blob, o repositório precisa ter um commit
   inicial: o do auto_init (repo novo) ou um criado pela Contents API (repo vazio já existente,
   ou retomada de uma importação que parou antes de inicializar). Esse commit vira o pai do
   commit de importação, cuja tree (sem base_tree) é só o conteúdo do ZIP: o README automático
   ou temporário não sobra se não estiver no ZIP. */
async function leHead(repo, branch) {
  try {
    const ref = await (
      await gh('/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch))
    ).json();
    return (ref.object && ref.object.sha) || '';
  } catch (e) {
    if (e && (e.st === 404 || e.st === 409)) return '';
    throw e;
  }
}
async function garanteHeadInicial() {
  if (imp.headInicial) return;
  imp.headInicial = await leHead(imp.repoCriado, imp.branchCriada);
  if (imp.headInicial) return;
  const nome = imp.repoCriado.split('/')[1] || imp.nome;
  const r = await (
    await gh('/repos/' + imp.repoCriado + '/contents/README.md', {
      method: 'PUT',
      body: JSON.stringify({
        message: 'Inicializar repositório para importação do ZIP pelo PocketCode',
        content: bytesParaBase64(
          new TextEncoder().encode(
            '# ' + nome + '\n\nImportando o projeto do ZIP pelo PocketCode…\n'
          )
        ),
        branch: imp.branchCriada
      })
    })
  ).json();
  imp.headInicial = (r.commit && r.commit.sha) || (await leHead(imp.repoCriado, imp.branchCriada));
  if (!imp.headInicial)
    throw Error('Não consegui inicializar o repositório ' + imp.repoCriado + '.');
}
async function enviaArquivos() {
  const fila = imp.plano.arquivos.filter(x => !imp.enviados.has(x.caminho));
  let proximo = 0,
    falha = null;
  /* no máximo 3 envios ao mesmo tempo: cada um segura só o arquivo da vez na memória */
  const trabalhador = async () => {
    while (!falha && !imp.cancelar && proximo < fila.length) {
      const item = fila[proximo++];
      imp.atual = item.caminho;
      atualizaProgresso();
      try {
        const bytes = await extraiEntrada(imp.buffer, item.entrada);
        const blob = await (
          await gh('/repos/' + imp.repoCriado + '/git/blobs', {
            method: 'POST',
            body: JSON.stringify({ content: bytesParaBase64(bytes), encoding: 'base64' })
          })
        ).json();
        imp.enviados.set(item.caminho, blob.sha);
        atualizaProgresso();
      } catch (e) {
        falha = e;
      }
    }
  };
  await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
  if (imp.cancelar) throw Error('Você cancelou o envio.');
  if (falha) throw falha;
}
async function fechaImportacao() {
  const tree = imp.plano.arquivos.map(x => ({
    path: x.caminho,
    mode: x.executavel ? '100755' : '100644',
    type: 'blob',
    sha: imp.enviados.get(x.caminho)
  }));
  const arvore = await (
    await gh('/repos/' + imp.repoCriado + '/git/trees', {
      method: 'POST',
      body: JSON.stringify({ tree })
    })
  ).json();
  const commit = await (
    await gh('/repos/' + imp.repoCriado + '/git/commits', {
      method: 'POST',
      body: JSON.stringify({
        message: 'Importar projeto do ZIP ' + imp.arquivoNome + ' pelo PocketCode',
        tree: arvore.sha,
        parents: imp.headInicial ? [imp.headInicial] : []
      })
    })
  ).json();
  /* a branch já existe (commit inicial): avança sem force. Se alguém mexeu no repositório no
     meio da importação, o GitHub recusa o avanço e o erro aparece, sem sobrescrever nada. */
  await gh('/repos/' + imp.repoCriado + '/git/refs/heads/' + encodeURIComponent(imp.branchCriada), {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha, force: false })
  });
}
async function importaZip(retomando) {
  lePrevia();
  imp.erro = '';
  if (!nomeRepoValido(imp.nome)) {
    /* erro bem visível na prévia (perto do botão, com role=alert), toast e foco no campo:
       nunca falha silenciosa — foi assim que um nome com espaço travou sem explicação */
    imp.erro =
      'Nome inválido: use letras, números, hífen, sublinhado ou ponto (até 100 caracteres). Espaços viram hífen sozinhos.';
    imp.fase = 'previa';
    desenhaRepositorios();
    /* AV-005: erro do formulário fica só inline, sem toast duplicando */
    const campo = $('#rp-nome');
    if (campo) {
      campo.setAttribute('aria-invalid', 'true');
      campo.focus();
    }
    return;
  }
  try {
    recomputaPlano();
  } catch (e) {
    imp.erro = e.message;
    imp.fase = 'previa';
    return desenhaRepositorios();
  }
  imp.cancelar = false;
  imp.cancelado = false;
  imp.fase = 'enviando';
  desenhaRepositorios();
  try {
    if (!retomando || !imp.repoCriado) {
      if (imp.alvoRepo) {
        /* "Importar ZIP aqui": destino já escolhido na lista, sem diálogo de reaproveitamento.
           Revalida no GitHub que ele continua vazio antes de enviar qualquer arquivo. */
        let existente = null;
        try {
          existente = await (await gh('/repos/' + imp.alvoRepo)).json();
        } catch (e) {
          if (e && e.st === 404)
            throw Object.assign(
              Error('O repositório ' + imp.alvoRepo + ' não existe mais. Volte e tente de novo.'),
              { antesDeCriar: true }
            );
          throw e;
        }
        const branch = existente.default_branch || imp.alvoBranch || 'main';
        if (repoProtegido(imp.alvoRepo, existente.id) || (await leHead(imp.alvoRepo, branch)))
          throw Object.assign(
            Error(
              'O repositório ' +
                imp.alvoRepo +
                ' não está mais vazio, então nada foi importado para não sobrescrever o conteúdo dele.'
            ),
            { antesDeCriar: true }
          );
        imp.repoCriado = imp.alvoRepo;
        imp.branchCriada = branch;
        imp.repoReaproveitado = true;
        imp.publicoExistente = !existente.private;
        imp.headInicial = '';
        desenhaRepositorios();
      } else {
        /* nome já existente é tratado antes de enviar qualquer arquivo */
        const eu = await (await gh('/user')).json();
        const completo = eu.login + '/' + imp.nome;
        let existente = null;
        try {
          existente = await (await gh('/repos/' + completo)).json();
        } catch (e) {
          if (!e || e.st !== 404) throw e;
        }
        if (existente) {
          const branch = existente.default_branch || 'main';
          /* repositório existente NÃO vazio nunca é sobrescrito; o vazio (ex.: criado por uma
           importação que parou antes de inicializar) pode ser reaproveitado, se ele aceitar */
          if (repoProtegido(completo, existente.id) || (await leHead(completo, branch)))
            throw Object.assign(
              Error(
                'Já existe um repositório chamado ' +
                  completo +
                  ' e ele não está vazio. Escolha outro nome para não sobrescrever nada.'
              ),
              { antesDeCriar: true }
            );
          const usar = await pergunta(
            'Já existe um repositório vazio chamado ' +
              completo +
              '.\nQuer importar o ZIP para dentro dele? Ele mantém a visibilidade atual (' +
              (existente.private ? 'privado' : 'público') +
              ') e ganha o projeto inteiro num commit só.',
            { sim: 'Usar esse repositório', nao: 'Escolher outro nome' }
          );
          if (!usar)
            throw Object.assign(
              Error('Já existe um repositório vazio chamado ' + completo + '. Escolha outro nome.'),
              { antesDeCriar: true }
            );
          imp.repoCriado = completo;
          imp.branchCriada = branch;
          imp.repoReaproveitado = true;
          imp.publicoExistente = !existente.private;
        } else {
          /* auto_init: sem um commit inicial o GitHub recusa os blobs (409 "Git Repository is
           empty."). O README automático some na tree final se o ZIP não tiver um. */
          const r = await (
            await gh('/user/repos', {
              method: 'POST',
              body: JSON.stringify({
                name: imp.nome,
                private: imp.privado,
                description: imp.descricao || undefined,
                auto_init: true
              })
            })
          ).json();
          imp.repoCriado = r.full_name;
          imp.branchCriada = r.default_branch || 'main';
          imp.repoReaproveitado = false;
        }
        imp.headInicial = '';
        desenhaRepositorios();
      }
    }
    await garanteHeadInicial();
    await enviaArquivos();
    imp.atual = 'montando o commit inicial…';
    atualizaProgresso();
    await fechaImportacao();
  } catch (e) {
    imp.erro = e.message;
    imp.cancelado = !!imp.cancelar;
    imp.fase = imp.repoCriado && !e.antesDeCriar ? 'erro' : 'previa';
    return desenhaRepositorios();
  }
  const criado = imp.repoCriado,
    branch = imp.branchCriada,
    reaproveitado = imp.repoReaproveitado,
    publico = reaproveitado ? imp.publicoExistente : !imp.privado,
    temIndex = imp.plano.arquivos.some(x => x.caminho === 'index.html');
  imp = null;
  repos = null;
  abreNoCodigo(criado, branch);
  /* depois da troca de modo, senão o toast "Modo Código" cobre este aviso */
  toast(
    reaproveitado
      ? 'Projeto importado do ZIP para ' + criado
      : 'Repositório criado do ZIP: ' + criado,
    7000
  );
  if (
    publico &&
    temIndex &&
    (await pergunta('Ativar o GitHub Pages agora?', { sim: 'Ativar', nao: 'Agora não' }))
  )
    enablePages();
}
async function apagaCriado() {
  const nome = imp.repoCriado;
  if (
    !(await pergunta(
      'Apagar o repositório recém-criado ' + nome + '? Ele ainda não tem o projeto inteiro.',
      { sim: 'Apagar', perigo: true }
    ))
  )
    return;
  try {
    toast('Apagando ' + nome + '…', 30000);
    await apagaRepo(nome, nome);
    imp = null;
    repos = null;
    toast('Repositório apagado: ' + nome, 6000);
    desenhaRepositorios();
  } catch (e) {
    toast(erroExclusao(e), 12000);
  }
}

/* ---------- cliques e campos da aba ---------- */
const raizEl = $('#rp');
if (raizEl) {
  raizEl.addEventListener('click', async e => {
    const bf = e.target.closest('[data-rp-filtro]');
    if (bf) {
      filtroTipo = bf.dataset.rpFiltro;
      desenhaRepositorios();
      return;
    }
    const b = e.target.closest('[data-rp]');
    if (!b) return;
    const a = b.dataset.rp;
    if (a === 'zip') escolheZip();
    else if (a === 'importar-aqui') {
      const r = (repos || []).find(x => x.full_name === b.dataset.repo);
      escolheZip({
        repo: b.dataset.repo,
        branch: b.dataset.branch || 'main',
        privado: r ? !!r.private : true
      });
    } else if (a === 'vazio') criaVazio();
    else if (a === 'recarregar') {
      repos = null;
      desenhaRepositorios();
      carregaRepos();
    } else if (a === 'abrir') abreNoCodigo(b.dataset.repo, b.dataset.branch);
    else if (a === 'excluir') pedeExclusao(b.dataset.repo);
    else if (a === 'protegido') {
      const p = repoProtegido(b.dataset.repo);
      toast(
        b.dataset.repo +
          ' é protegido e não pode ser excluído pelo app' +
          (p ? ': ' + p.motivo : '') +
          '. Para desbloquear, é preciso editar a lista no código; pelo site do GitHub você continua podendo apagar.',
        9000
      );
    } else if (a === 'confirmar-zip') importaZip(false);
    else if (a === 'retomar-zip') importaZip(true);
    else if (a === 'parar-envio') {
      if (imp) {
        imp.cancelar = true;
        toast('Cancelando depois do arquivo atual…', 4000);
      }
    } else if (a === 'apagar-criado') apagaCriado();
    else if (a === 'cancelar-zip' || a === 'manter-criado') {
      imp = null;
      repos = null;
      desenhaRepositorios();
    }
  });
  raizEl.addEventListener('input', e => {
    if (e.target.id === 'rp-q') {
      filtro = e.target.value;
      const lista = $('#rp-lista');
      if (lista) lista.innerHTML = listaHtml();
    }
  });
  raizEl.addEventListener('change', e => {
    if (e.target.id === 'rp-ordem') {
      ordemRepos = e.target.value;
      desenhaRepositorios();
      return;
    }
    if (!imp || imp.fase !== 'previa') return;
    if (e.target.id === 'rp-nome') {
      lePrevia(); /* normaliza espaços para hífen e mostra o nome já normalizado */
      return;
    }
    if (['rp-raiz', 'rp-node', 'rp-sens'].includes(e.target.id)) {
      lePrevia();
      try {
        recomputaPlano();
        imp.erro = '';
      } catch (err) {
        imp.erro = err.message;
      }
      desenhaRepositorios();
    }
  });
}

const _repositorios = { listaHtml, itemHtml };
export { desenhaRepositorios, carregaRepos, pedeExclusao, _repositorios };
