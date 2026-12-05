/* Janela de escolha (sheet). */
/* MÓDULO (sem dependências além do base.js). */
import { $, html, juntaHtml } from './base.js';
/* Sheet. Cada item: t (título), s (linha de baixo), tg (etiquetas [texto, classe]: ok, ruim, uso), nop (não dá para escolher), k (código), mais (escondido até digitar no filtro). */
/* um item da lista (botão) */
const itemHtml = (i, n) =>
  juntaHtml(
    html`<button class="it ${i.nop ? 'off' : ''}" data-n="${n}"${i.nop ? html` aria-disabled="true"` : ''}>`,
    html`<b>${i.t}</b>${i.s ? html`<small>${i.s}</small>` : ''}${etiquetas(i)}</button>`
  );
/* etiquetas de um item: [texto, classe] */
const etiquetas = i =>
  i.tg && i.tg.length
    ? html`<span class="tgs">${i.tg.map(([t, c]) => html`<span class="tg ${c || ''}">${t}</span>`)}</span>`
    : '';
function closeSh() {
  $('#sh').classList.remove('on');
}
function sheet(title, items, pick, filter) {
  $('#sh-t').textContent = title;
  const f = $('#sh-q');
  f.style.display = filter ? '' : 'none';
  f.value = '';
  const draw = () => {
    const q = f.value.toLowerCase();
    // item com mais:true fica fora da lista até a pessoa digitar no filtro (assim o filtro acha qualquer modelo)
    const lista = items
      .map((i, n) => [i, n])
      .filter(([i]) => (!i.mais || q) && i.t.toLowerCase().includes(q));
    $('#sh-l').innerHTML = lista.length
      ? html`${lista.map(([i, n]) => itemHtml(i, n))}`
      : html`<div class="em"><b>Nada encontrado</b>Nenhum item com esse filtro.</div>`;
  };
  f.oninput = draw;
  f.onkeydown = e => {
    if (
      e.key === 'Enter' &&
      ((filter === 'free' && f.value.trim()) || (filter === 'manual' && f.value.includes('/')))
    ) {
      closeSh();
      pick({ t: f.value.trim() });
    }
  };
  draw();
  $('#sh-l').onclick = e => {
    const b = e.target.closest('.it');
    if (b) {
      const it = items[b.dataset.n];
      if (it.nop) return;
      closeSh();
      pick(it);
    }
  };
  $('#sh').classList.add('on');
}
$('#sh').onclick = e => {
  if (e.target.id === 'sh') closeSh();
};
/* Sheet de escolha MÚLTIPLA: tocar marca/desmarca (☑/☐); "Marcar todas" vale para o que o filtro mostra; o botão do fim (rotulo(n))
   confirma e chama acao(itens marcados). Itens: os mesmos campos do sheet. */
function sheetVarios(title, items, rotulo, acao) {
  $('#sh-t').textContent = title;
  const f = $('#sh-q');
  f.style.display = '';
  f.value = '';
  const sel = new Set();
  const vis = () => {
    const q = f.value.toLowerCase();
    return items.map((i, n) => [i, n]).filter(([i]) => i.t.toLowerCase().includes(q));
  };
  const draw = () => {
    const v = vis(),
      todas = v.length && v.every(([, n]) => sel.has(n));
    $('#sh-l').innerHTML = juntaHtml(
      html`<div class="shv-bar"><button class="lk" data-v="todas">${todas ? 'Desmarcar todas' : 'Marcar todas'}${f.value ? ' (filtradas)' : ''}</button>`,
      html`<span class="hint">${sel.size} marcada(s)</span></div>`,
      v.length
        ? v.map(([i, n]) =>
            juntaHtml(
              html`<button class="it shv${sel.has(n) ? ' sel' : ''}" data-n="${n}" role="checkbox" aria-checked="${sel.has(n)}">`,
              html`<b>${sel.has(n) ? '☑' : '☐'} ${i.t}</b>${i.s ? html`<small>${i.s}</small>` : ''}${etiquetas(i)}</button>`
            )
          )
        : html`<div class="em"><b>Nada encontrado</b>Nenhum item com esse filtro.</div>`,
      html`<button class="btn dlg-p shv-ok" data-v="ok"${sel.size ? '' : html` disabled`}>${rotulo(sel.size)}</button>`,
      sel.size ? '' : html`<div class="btn-motivo">Marque ao menos um item para continuar.</div>`
    );
  };
  f.oninput = draw;
  f.onkeydown = null;
  $('#sh-l').onclick = e => {
    const v = e.target.closest('[data-v]');
    if (v && v.dataset.v === 'todas') {
      const l = vis(),
        todas = l.every(([, n]) => sel.has(n));
      l.forEach(([, n]) => (todas ? sel.delete(n) : sel.add(n)));
      return draw();
    }
    if (v && v.dataset.v === 'ok') {
      if (!sel.size) return;
      closeSh();
      return acao([...sel].sort((a, b) => a - b).map(n => items[n]));
    }
    const b = e.target.closest('.it');
    if (!b) return;
    const n = +b.dataset.n;
    sel.has(n) ? sel.delete(n) : sel.add(n);
    draw();
  };
  draw();
  $('#sh').classList.add('on');
}

export { closeSh, sheet, sheetVarios, itemHtml };
