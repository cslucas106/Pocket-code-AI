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
                  return juntaHtml(
                    html`<details class="arq-grupo" open><summary>${pasta || 'Raiz do repositório'} <span class="arq-n">${fs.length} ${fs.length === 1 ? 'arquivo' : 'arquivos'}${marcados ? ' · ' + marcados + ' marcado(s)' : ''}</span></summary>`,
                    fs.map(f =>
                      juntaHtml(
                        html`<label class="fi"><input type="checkbox" data-p="${f.path}" aria-label="Enviar ${f.path} à IA" ${estado.ctx.includes(f.path) ? 'checked' : ''}>`,
                        html`<span class="fn">${pasta ? f.path.slice(pasta.length + 1) : f.path}</span><small>${tam(f.size)}</small>`,
                        html`<button class="mn" data-a="fmenu" data-p="${f.path}" aria-label="Opções de ${f.path}">`,
                        html`⋯</button></label>`
                      )
                    ),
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
