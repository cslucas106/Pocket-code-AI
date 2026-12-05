/* Lista de arquivos da aba Arquivos (desenhaArquivos). */
/* Arquivos */
import { $, estado, ganchos, html, juntaHtml, loadTree, salvar } from './base.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { siteSheet } from './pagina-inicial.js';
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
              estado.treeCut
                ? html`<div class="em"><b>Repositório muito grande</b>O GitHub mandou a lista incompleta (${estado.tree.length} arquivos). Os que faltam não aparecem aqui, mas a IA ainda pode ler pastas e arquivos fora dela.</div>`
                : '',
              a
                .slice(0, 400)
                .map(f =>
                  juntaHtml(
                    html`<label class="fi"><input type="checkbox" data-p="${f.path}" aria-label="Enviar ${f.path} à IA" ${estado.ctx.includes(f.path) ? 'checked' : ''}>`,
                    html`<span class="fn">${f.path}</span><small>${f.size ? Math.max(1, Math.round(f.size / 1024)) + 'k' : ''}</small>`,
                    html`<button class="mn" data-a="fmenu" data-p="${f.path}" aria-label="Opções de ${f.path}">`,
                    html`⋯</button></label>`
                  )
                ),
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
