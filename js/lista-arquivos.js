/* Lista de arquivos da aba Arquivos (desenhaArquivos). */
/* Arquivos */
import { $, estado, ganchos, html, juntaHtml, loadTree, salvar, toast } from './base.js';
import { ic } from './icones.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { siteSheet } from './pagina-inicial.js';
/* AV-036: binário não parece texto na lista */
const tipoArquivo = caminho => {
  const ext = (String(caminho).split('.').pop() || '').toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'avif'].includes(ext)) return 'imagem';
  if (['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext)) return 'áudio';
  if (['mp4', 'webm', 'mov'].includes(ext)) return 'vídeo';
  if (['zip', 'pdf', 'woff', 'woff2', 'ttf', 'otf', 'exe', 'bin', 'wasm'].includes(ext))
    return 'binário';
  return '';
};
/* Pedido do Lucas (2026-12-12): pastas vêm FECHADAS primeiro; ele abre a que
   quiser. O que ele abrir/fechar vale na sessão (por repositório+branch+pasta)
   e sobrevive ao redesenho da lista; buscar mostra os resultados abertos. */
const pastasAbertas = new Set();
const chavePasta = pasta => (estado.repo || '') + '@' + (estado.branch || '') + ':' + pasta;
function desenhaArquivos() {
  const q = $('#q').value.toLowerCase(),
    a = estado.tree.filter(f => f.path.toLowerCase().includes(q));
  /* título da seção (index.html): quantos arquivos a lista tem */
  $('#arqN').textContent =
    estado.free || !estado.repo || !estado.tree.length
      ? ''
      : estado.tree.length + (estado.tree.length === 1 ? ' arquivo' : ' arquivos');
  $('#fl').innerHTML = estado.free
    ? html`<div class="em"><b>Sem arquivos aqui</b>No Chat livre não há arquivos. Escolha um repositório no topo para usar esta aba.</div>`
    : !estado.repo
      ? html`<div class="em"><b>Sem repositório</b>Escolha um repositório no topo para listar os arquivos.</div>`
      : !estado.tree.length
        ? html`<div class="em"><b>Nenhum arquivo</b>A lista está vazia ou ainda não carregou. Toque em ↻ para recarregar.</div>`
        : !a.length
          ? html`<div class="em"><b>Sem resultados</b>Nenhum arquivo com “${$('#q').value}”.</div>`
          : juntaHtml(
              /* AV-016: marcar em bloco o que a busca mostra (ou a lista toda) */
              html`<div class="arq-massa"><button class="lk" data-massa="visiveis">${ic('check')} Marcar ${q ? 'os da busca' : 'todos'} (${Math.min(a.length, 400)})</button><button class="lk" data-massa="nenhum">Desmarcar ${q ? 'os da busca' : 'todos'}</button></div>`,
              estado.treeCut
                ? html`<div class="em"><b>Repositório muito grande</b>O GitHub mandou a lista incompleta (${estado.tree.length} arquivos). Os que faltam não aparecem aqui, mas a IA ainda pode ler pastas e arquivos fora dela.</div>`
                : '',
              /* AV-015: agrupado por pasta (recolhível), nome relativo dentro do grupo */
              (() => {
                const grupos = new Map();
                for (const f of a.slice(0, 400)) {
                  const corte = f.path.lastIndexOf('/'),
                    pasta = corte < 0 ? '' : f.path.slice(0, corte);
                  if (!grupos.has(pasta)) grupos.set(pasta, []);
                  grupos.get(pasta).push(f);
                }
                const tam = n =>
                  !n
                    ? ''
                    : n < 1024
                      ? n + ' B'
                      : n < 1048576
                        ? Math.max(1, Math.round(n / 1024)) + ' KB'
                        : (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
                return [...grupos.entries()].map(([pasta, fs]) => {
                  const marcados = fs.filter(f => estado.ctx.includes(f.path)).length;
                  const todosMarcados = fs.length > 0 && marcados === fs.length;
                  const aberta = !!q || pastasAbertas.has(chavePasta(pasta));
                  return juntaHtml(
                    html`<details class="arq-grupo" data-pasta-grupo="${pasta}"${aberta ? ' open' : ''}><summary><span class="arq-seta" aria-hidden="true">›</span>${pasta || 'Raiz do repositório'} <span class="arq-n">${fs.length} ${fs.length === 1 ? 'arquivo' : 'arquivos'}${marcados ? ' · ' + marcados + ' marcado(s)' : ''}</span><button class="lk arq-pasta" data-massa="pasta" data-pasta="${pasta}" aria-label="${todosMarcados ? 'Desmarcar' : 'Marcar'} os arquivos de ${pasta || 'raiz do repositório'}">${todosMarcados ? 'Desmarcar pasta' : 'Marcar pasta'}</button></summary>`,
                    fs.map(f => {
                      const tipo = tipoArquivo(f.path);
                      return juntaHtml(
                        html`<label class="fi"><input type="checkbox" data-p="${f.path}" aria-label="Enviar ${f.path} à IA" ${estado.ctx.includes(f.path) ? 'checked' : ''}>`,
                        html`<span class="fn">${pasta ? f.path.slice(pasta.length + 1) : f.path}${tipo ? html` <span class="selo arq-tipo">${tipo}</span>` : ''}</span><small>${tam(f.size)}</small>`,
                        html`<button class="mn" data-a="fmenu" data-p="${f.path}" aria-label="Opções de ${f.path}">`,
                        html`⋯</button></label>`
                      );
                    }),
                    html`</details>`
                  );
                });
              })(),
              a.length > 400
                ? html`<div class="em"><b>Mostrando 400 de ${a.length}</b>Refine a busca para ver o resto.</div>`
                : ''
            );
  desenhaCabecalho();
}
$('#q').oninput = desenhaArquivos;
$('#reload').onclick = loadTree;
$('#siteBtn').onclick = () => siteSheet();
$('#clrSel').onclick = () => {
  estado.ctx = [];
  salvar('ctx', estado.ctx);
  desenhaArquivos();
};
/* AV-016: marcar/desmarcar em bloco (visíveis da busca ou pasta inteira) */
$('#fl').onclick = e => {
  const b = e.target.closest('[data-massa]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const q = $('#q').value.toLowerCase(),
    visiveis = estado.tree.filter(f => f.path.toLowerCase().includes(q)).slice(0, 400);
  let alvos = visiveis;
  if (b.dataset.massa === 'pasta')
    alvos = visiveis.filter(f => {
      const corte = f.path.lastIndexOf('/');
      return (corte < 0 ? '' : f.path.slice(0, corte)) === b.dataset.pasta;
    });
  const caminhos = alvos.map(f => f.path),
    desmarcar =
      b.dataset.massa === 'nenhum' ||
      (b.dataset.massa === 'pasta' && caminhos.length > 0 && caminhos.every(c => estado.ctx.includes(c)));
  estado.ctx = desmarcar
    ? estado.ctx.filter(x => !caminhos.includes(x))
    : [...new Set([...estado.ctx, ...caminhos])];
  salvar('ctx', estado.ctx);
  desenhaArquivos();
  toast(
    (desmarcar ? 'Desmarcados ' : 'Marcados ') +
      caminhos.length +
      ' arquivo(s). No contexto: ' +
      estado.ctx.length +
      '.'
  );
};
/* abrir/fechar pasta fica guardado na sessão; durante a busca os grupos vêm
   abertos para mostrar o resultado, sem gravar isso como escolha dele */
$('#fl').addEventListener(
  'toggle',
  e => {
    const d = /** @type {HTMLDetailsElement} */ (e.target);
    if (!d.classList || !d.classList.contains('arq-grupo')) return;
    if ($('#q').value) return;
    const chave = chavePasta(d.dataset.pastaGrupo || '');
    if (d.open) pastasAbertas.add(chave);
    else pastasAbertas.delete(chave);
  },
  true
);
$('#fl').onchange = e => {
  const p = e.target.dataset.p;
  if (!p) return;
  estado.ctx = e.target.checked
    ? [...new Set([...estado.ctx, p])]
    : estado.ctx.filter(x => x !== p);
  salvar('ctx', estado.ctx);
  desenhaCabecalho();
};

export { desenhaArquivos };
/* a base chama desenhaArquivos por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.desenhaArquivos = desenhaArquivos;
