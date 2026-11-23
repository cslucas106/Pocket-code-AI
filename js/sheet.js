/* Janela de escolha (sheet). */
/* MÓDULO (sem dependências além do base.js). */
import { $, esc } from './base.js';
/* Sheet. Cada item: t (título), s (linha de baixo), tg (etiquetas [texto, classe]: ok, ruim, uso), nop (não dá para escolher), k (código). */
/* um item da lista (botão) */
const itemHtml = (i, n) =>
  `<button class="it ${i.nop ? 'off' : ''}" data-n="${n}"${i.nop ? ' aria-disabled="true"' : ''}>` +
  `<b>${esc(i.t)}</b>${i.s ? '<small>' + esc(i.s) + '</small>' : ''}${i.tg && i.tg.length ? '<span class="tgs">' + i.tg.map(([t, c]) => '<span class="tg ' + esc(c || '') + '">' + esc(t) + '</span>').join('') + '</span>' : ''}</button>`;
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
    $('#sh-l').innerHTML =
      items
        .map((i, n) => [i, n])
        .filter(([i]) => i.t.toLowerCase().includes(q))
        .map(([i, n]) => itemHtml(i, n))
        .join('') || '<div class="em">Nada encontrado</div>';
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
    $('#sh-l').innerHTML =
      `<div class="shv-bar"><button class="lk" data-v="todas">${todas ? 'Desmarcar todas' : 'Marcar todas'}${f.value ? ' (filtradas)' : ''}</button>` +
      `<span class="hint">${sel.size} marcada(s)</span></div>` +
      (v
        .map(
          ([i, n]) =>
            `<button class="it shv${sel.has(n) ? ' sel' : ''}" data-n="${n}" role="checkbox" aria-checked="${sel.has(n)}">` +
            `<b>${sel.has(n) ? '☑' : '☐'} ${esc(i.t)}</b>${i.s ? '<small>' + esc(i.s) + '</small>' : ''}${i.tg && i.tg.length ? '<span class="tgs">' + i.tg.map(([t, c]) => '<span class="tg ' + esc(c || '') + '">' + esc(t) + '</span>').join('') + '</span>' : ''}</button>`
        )
        .join('') || '<div class="em">Nada encontrado</div>') +
      `<button class="btn dlg-p shv-ok" data-v="ok"${sel.size ? '' : ' disabled'}>${esc(rotulo(sel.size))}</button>`;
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
