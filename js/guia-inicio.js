/* Tela guiada do primeiro acesso: explica os 4 modos do app. Aparece uma vez; depois de vista,
   não aparece de novo — dá para reabrir em Ajustes ("Ver guia de início"). */
import { $, prefs, salvar } from './base.js';
/** Mostra a tela guiada (a senha do app, quando pedida, fica por cima: #pwd tem z-index maior). */
function mostraGuia() {
  const g = $('#guia');
  if (!g) return;
  g.hidden = false;
  const b = $('#guia-fechar');
  if (b) b.focus();
}
/** Fecha a tela e marca como vista, para não aparecer de novo no próximo acesso. */
function escondeGuia() {
  const g = $('#guia');
  if (!g) return;
  g.hidden = true;
  prefs.guiaVista = true;
  salvar('pf', prefs);
}
/** Mostra a tela só no primeiro acesso. */
function mostraGuiaSePreciso() {
  if (!prefs.guiaVista) mostraGuia();
}
const fechar = $('#guia-fechar');
if (fechar) fechar.addEventListener('click', escondeGuia);
document.addEventListener('click', e => {
  if (/** @type {HTMLElement} */ (e.target).closest('[data-a="guia"]')) mostraGuia();
});
export { mostraGuia, escondeGuia, mostraGuiaSePreciso };
