/* 📊 Gasto por chat: quanto cada chat já mandou e recebeu da IA, em tokens aproximados (4 caracteres ≈ 1 token).
   Conta cada resposta que deu certo nos pedidos do chat (mensagem, leitura de arquivos, autoverificação, 🔁 Até terminar, continuar,
   resumo); testes de modelo ficam de fora. O que vai junto em cada pedido (instruções, arquivos marcados, histórico) conta como enviado,
   por isso o enviado cresce rápido em conversa longa. Guardado só neste aparelho (localStorage gasto:<chave do chat>). */
import { carregar, milTxt, salvar } from './base.js';

const chaveGasto = k => 'gasto:' + k;
/** {e: caracteres enviados, r: recebidos, n: pedidos} do chat, ou null */
const gastoDe = k => {
  const g = carregar(chaveGasto(k), null);
  return g && +g.n > 0 ? { e: +g.e || 0, r: +g.r || 0, n: +g.n } : null;
};
/** soma um pedido ao chat k (caracteres enviados e recebidos) */
function somaGasto(k, enviados, recebidos) {
  if (!k) return;
  const g = gastoDe(k) || { e: 0, r: 0, n: 0 };
  g.e += Math.max(0, enviados | 0);
  g.r += Math.max(0, recebidos | 0);
  g.n++;
  salvar(chaveGasto(k), g);
}
function apagaGasto(k) {
  try {
    localStorage.removeItem(chaveGasto(k));
  } catch {}
}
/** caracteres de um pedido: instruções + texto de cada mensagem */
const tamanhoPedido = (msgs, sys) =>
  String(sys || '').length +
  (msgs || []).reduce((s, m) => s + String((m && m.content) || '').length, 0);
const tokens = chars => milTxt(Math.round(chars / 4));
/** texto curto para a lista de chats ("~12 mil tokens") */
const gastoCurto = g => (g ? '~' + tokens(g.e + g.r) + ' tokens' : '');
/** texto completo (menu do chat) */
const gastoTxt = g =>
  g
    ? g.n +
      ' pedido(s) à IA · ~' +
      tokens(g.e) +
      ' tokens enviados e ~' +
      tokens(g.r) +
      ' recebidos (estimativa: 4 caracteres ≈ 1 token)'
    : 'Nenhum pedido à IA neste chat ainda.';

export { gastoDe, somaGasto, apagaGasto, tamanhoPedido, gastoCurto, gastoTxt };
