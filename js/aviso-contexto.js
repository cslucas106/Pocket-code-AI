/* Aviso de tamanho do contexto (aba Arquivos): ctxInfo. */
/* Aviso de tamanho do contexto (aba Arquivos) */
import { $, PROV, ctxLim, ctxTok, esc, estado, milTxt, model, prefs } from './base.js';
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
  e.style.color = tk > y[1] ? 'var(--r)' : tk > y[0] ? '#f0b429' : 'var(--g2)';
  e.innerHTML =
    '📏 ' +
    estado.ctx.length +
    ' arquivo(s) marcado(s): cerca de ' +
    k(tot) +
    ' caracteres (~' +
    k(tk) +
    ' tokens)' +
    (tk > y[1]
      ? '. Muito pesado: pode estourar a cota.'
      : tk > y[0]
        ? '. Já está pesado: desmarque o que não precisa.'
        : '') +
    (cut
      ? '<br>' + cut + ' arquivo(s) passam de ' + k(lim) + ' caracteres e serão cortados.'
      : '') +
    (unk ? '<br>' + unk + ' arquivo(s) sem tamanho conhecido (toque em ↻).' : '') +
    '<br><span style="color:var(--m)">Limite por arquivo em ' +
    esc((PROV[prefs.prov] || { n: 'IA' }).n + ' · ' + model()) +
    ': ' +
    k(lim) +
    ' caracteres' +
    (jan ? ' (janela de ' + k(jan) + ' tokens)' : ' (janela do modelo ainda não informada)') +
    '. Os marcados são enviados de novo a cada mensagem.</span>';
}

export { ctxInfo };
