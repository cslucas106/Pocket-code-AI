/* Janela de escolha (sheet). */
/* MÓDULO (sem dependências além do base.js). */
import { $, html, juntaHtml } from './base.js';
/* Sheet. Cada item: t (título/valor), rotulo (texto mostrado, se diferente de t), s (linha de baixo), ic (ícone SVG), sel (ativo, com selo), cor (classe de acento), perigo, grupo (cabeçalho de seção), tg (etiquetas), nop, k, mais (escondido até filtrar). */
/* um item da lista (botão) */
const itemHtml = (i, n) =>
  i.grupo
    ? html`<div class="it-grupo">${i.grupo}</div>`
    : juntaHtml(
        html`<button class="it${i.nop ? ' off' : ''}${i.sel ? ' sel' : ''}${i.perigo ? ' perigo' : ''}${i.cor ? ' modo-' + i.cor : ''}" data-n="${n}"${i.nop ? html` aria-disabled="true"` : ''}${i.sel ? html` aria-current="true"` : ''}>`,
        i.ic || '',
        html`<span class="it-tx"><b>${i.rotulo || i.t}</b>${i.s ? html`<small>${i.s}</small>` : ''}${etiquetas(i)}</span>`,
        i.sel ? html`<span class="selo uso">${i.selo || 'Ativo'}</span>` : '',
        html`</button>`
      );
/* etiquetas de um item: [texto, classe] */
const etiquetas = i =>
  i.tg && i.tg.length
    ? html`<span class="tgs">${i.tg.map(([t, c]) => html`<span class="tg ${c || ''}">${t}</span>`)}</span>`
    : '';
function closeSh() {
  $('#sh').classList.remove('on');
}
function sheet(title, items, pick, filter, placeholder) {
  $('#sh-t').textContent = title;
  const f = $('#sh-q');
  f.style.display = filter ? '' : 'none';
  f.placeholder = placeholder || 'Filtrar…';
  f.value = '';
  const draw = () => {
    const q = f.value.toLowerCase();
    // item com mais:true fica fora da lista até a pessoa digitar no filtro (assim o filtro acha qualquer modelo)
    const casa = i =>
      !i.grupo &&
      (!i.mais || q) &&
      (i.t + ' ' + (i.rotulo || '') + ' ' + (i.s || '')).toLowerCase().includes(q);
    const lista = items
      .map((i, n) => [i, n])
      .filter(([i], idx, todos) => {
        if (!i.grupo) return casa(i);
        for (let j = idx + 1; j < todos.length; j++) {
          if (todos[j][0].grupo) break;
          if (casa(todos[j][0])) return true;
        }
        return false;
      });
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
      if (!it || it.nop || it.grupo) return;
      closeSh();
      pick(it);
    }
  };
  $('#sh').classList.add('on');
}
$('#sh').onclick = e => {
  if (e.target.id === 'sh') closeSh();
};
/* AV-007: fechar visível (✕) e arrastando a alça/topo para baixo */
$('#sh-x').onclick = closeSh;
(function () {
  const b = $('#shb');
  let y0 = null;
  const comeca = e => {
    y0 = e.clientY;
  };
  const move = e => {
    if (y0 == null) return;
    const dy = Math.max(0, e.clientY - y0);
    b.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
  };
  const solta = e => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    y0 = null;
    b.style.transform = '';
    if (dy > 70) closeSh();
  };
  for (const el of [$('#sh-alca'), $('.sh-topo')]) {
    el.addEventListener('pointerdown', comeca);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', solta);
    el.addEventListener('pointercancel', solta);
  }
})();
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
              html`<span class="it-tx"><b>${sel.has(n) ? '☑' : '☐'} ${i.rotulo || i.t}</b>${i.s ? html`<small>${i.s}</small>` : ''}${etiquetas(i)}</span></button>`
            )
          )
        : html`<div class="em"><b>Nada encontrado</b>Nenhum item com esse filtro.</div>`,
      html`<button class="btn gh shv-ok" data-v="ok"${sel.size ? '' : html` disabled`}>${rotulo(sel.size)}</button>`,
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
