/* Tela guiada do primeiro acesso: explica os 6 modos do app (Chat livre primeiro, Código em segundo,
   mesma ordem da folha de modos). Aparece uma vez, só depois de entrar (senha primeiro: AV-008);
   tocar num modo entra nele. Depois de vista não aparece de novo — reabre em Ajustes. */
import { $, ganchos, prefs, salvar, servidor } from './base.js';
/** Mostra a tela guiada. */
function mostraGuia() {
  const g = $('#guia');
  if (!g) return;
  g.hidden = false;
  /* o cartão abre do topo: focar o botão final rolava o guia e cortava o primeiro modo */
  const card = g.querySelector('.guia-card');
  if (card) card.scrollTop = 0;
  const b = $('#guia-fechar');
  if (b) b.focus({ preventScroll: true });
}
/** Fecha a tela e marca como vista, para não aparecer de novo no próximo acesso. */
function escondeGuia() {
  const g = $('#guia');
  if (!g) return;
  g.hidden = true;
  prefs.guiaVista = true;
  salvar('pf', prefs);
}
/** Mostra a tela só no primeiro acesso e só já dentro do app: com a senha pendente
    (janela de senha aberta ou servidor trancado), espera o loadCfg chamar de novo. */
function mostraGuiaSePreciso() {
  if (prefs.guiaVista) return;
  /* antes de a configuração chegar, servidor.locked ainda é desconhecido: esperar o loadCfg,
     senão o guia nasce atrás da janela de senha (login sobre o guia) */
  if (!servidor.ok || document.querySelector('#pwd') || servidor.locked) return;
  mostraGuia();
}
const fechar = $('#guia-fechar');
if (fechar) fechar.addEventListener('click', escondeGuia);
document.addEventListener('click', e => {
  const alvo = /** @type {HTMLElement} */ (e.target);
  const modo = alvo.closest('[data-guia-modo]');
  if (modo) {
    escondeGuia();
    const destino = modo.getAttribute('data-guia-modo');
    if (destino) ganchos.trocaModo(destino);
    return;
  }
  if (alvo.closest('[data-a="guia"]')) mostraGuia();
});
ganchos.guiaSePreciso = mostraGuiaSePreciso;
export { mostraGuia, escondeGuia, mostraGuiaSePreciso };
