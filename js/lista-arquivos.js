/* Lista de arquivos da aba Arquivos (desenhaArquivos). */
/* Arquivos */
import { $, salvar, esc, estado, ganchos, loadTree } from './base.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { siteSheet } from './pagina-inicial.js';
function desenhaArquivos() {
  const q = $('#q').value.toLowerCase(),
    a = estado.tree.filter(f => f.path.toLowerCase().includes(q));
  $('#fl').innerHTML = estado.free
    ? '<div class="em">No Chat livre não há arquivos. Escolha um repositório no topo para usar esta aba.</div>'
    : !estado.repo
      ? '<div class="em">Escolha um repositório no topo para listar os arquivos.</div>'
      : !estado.tree.length
        ? '<div class="em">Nenhum arquivo carregado.</div>'
        : (estado.treeCut
            ? '<div class="em">⚠️ Repositório muito grande: o GitHub mandou a lista incompleta (' +
              estado.tree.length +
              ' arquivos). Os que faltam não aparecem aqui, mas a IA ainda pode ler pastas e arquivos fora dela.</div>'
            : '') +
          a
            .slice(0, 400)
            .map(
              f =>
                `<label class="fi"><input type="checkbox" data-p="${esc(f.path)}" aria-label="Enviar ${esc(f.path)} à IA" ${estado.ctx.includes(f.path) ? 'checked' : ''}>` +
                `<span class="fn">${esc(f.path)}</span><small>${f.size ? Math.max(1, Math.round(f.size / 1024)) + 'k' : ''}</small>` +
                `<button class="mn" data-a="fmenu" data-p="${esc(f.path)}" aria-label="Opções de ${esc(f.path)}">` +
                `⋯</button></label>`
            )
            .join('') +
          (a.length > 400
            ? `<div class="em">Mostrando 400 de ${a.length}. Refine a busca.</div>`
            : '');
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
