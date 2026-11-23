/* Compartilhar para o PocketCode: no celular, o app instalado aparece na lista de "Compartilhar" de outros apps (manifest.webmanifest,
   share_target). Um texto, link ou mensagem de erro compartilhado abre o app com ?titulo=&texto=&link= no endereço; aqui isso vai para
   o campo de mensagem (sem enviar) e o endereço volta a ficar limpo. Só texto e links: arquivos e imagens não entram por aqui. */
import { $, toast } from './base.js';

/** monta o texto a partir dos parâmetros do endereço (vazio se não veio nada compartilhado) @param {string} busca location.search */
function textoCompartilhado(busca) {
  const q = new URLSearchParams(busca || ''),
    partes = [];
  for (const k of ['titulo', 'texto', 'link']) {
    const v = (q.get(k) || '').trim();
    if (v && !partes.some(p => p.includes(v))) partes.push(v);
  }
  return partes.join('\n').slice(0, 20000);
}
function recebeCompartilhado() {
  const t = textoCompartilhado(location.search);
  if (!t) return;
  const ta = /** @type {HTMLTextAreaElement} */ ($('#ta'));
  ta.value = ta.value ? ta.value + '\n' + t : t;
  ta.dispatchEvent(new Event('input'));
  try {
    history.replaceState(null, '', location.pathname + location.hash);
  } catch {}
  toast('Texto compartilhado colado no campo de mensagem. Revise e envie.', 5000);
}
if (typeof location !== 'undefined' && location.search) recebeCompartilhado();

export { textoCompartilhado, recebeCompartilhado };
