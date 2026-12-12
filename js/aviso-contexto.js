/* Aviso de tamanho do contexto (aba Arquivos): ctxInfo. */
/* Aviso de tamanho do contexto (aba Arquivos) */
import { $, ctxLim, ctxTok, estado, html, juntaHtml, milTxt, model, prefs, PROV } from './base.js';
function ctxInfo() {
  const e = $('#cx');
  if (!e) return;
  if (!estado.ctx.length) {
    e.style.display = 'none';
    return;
  }
  const lim = ctxLim(),
    jan = ctxTok();
  let tot = 0,
    cut = 0,
    unk = 0;
  for (const p of estado.ctx) {
    const f = estado.tree.find(x => x.path === p);
    if (!f || f.size == null) {
      unk++;
      continue;
    }
    tot += Math.min(f.size, lim);
    if (f.size > lim) cut++;
  }
  /* faixas de "pesado" e "muito pesado" em tokens, proporcionais ao limite (40.000 → 6 mil e 12 mil; 120.000 ou mais → 30 mil e 100 mil) */
  const tk = Math.round(tot / 4),
    lt = lim / 4,
    y = lim >= 120000 ? [lt, lt * 3.3] : [lt * 0.6, lt * 1.2],
    k = milTxt;
  e.style.display = 'block';
  e.style.color = tk > y[1] ? 'var(--danger-text)' : tk > y[0] ? 'var(--warning-text)' : 'var(--text)';
  const pesado =
    tk > y[1]
      ? '. Muito pesado: pode estourar a cota.'
      : tk > y[0]
        ? '. Já está pesado: desmarque o que não precisa.'
        : '';
  /* AV-015: uma linha + barra de uso; detalhe só expandindo (ou quando está pesado) */
  const pct = Math.min(100, Math.round((tk / Math.max(1, y[1])) * 100));
  e.innerHTML = juntaHtml(
    html`<div class="cx-linha"><span>${estado.ctx.length} marcado(s) · ~${k(tk)} tokens${pesado}</span>`,
    html`<span class="cx-barra${tk > y[0] ? ' perto' : ''}" role="img" aria-label="Uso do contexto: ${pct}% do limite confortável"><i style="width:${pct}%"></i></span></div>`,
    html`<details${tk > y[0] ? ' open' : ''}><summary>Detalhes do contexto</summary>`,
    html`Cerca de ${k(tot)} caracteres. Limite por arquivo em ${(PROV[prefs.prov] || { n: 'IA' }).n + ' · ' + model()}: ${k(lim)} caracteres${jan ? ' (janela de ' + k(jan) + ' tokens)' : ' (janela do modelo ainda não informada)'}. Os marcados são enviados de novo a cada mensagem.`,
    cut ? html`<br>${cut} arquivo(s) passam de ${k(lim)} caracteres e serão cortados.` : '',
    unk ? html`<br>${unk} arquivo(s) sem tamanho conhecido (toque em ↻).` : '',
    html`</details>`
  );
}

export { ctxInfo };
