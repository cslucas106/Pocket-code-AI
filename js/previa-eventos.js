/* Botões e eventos da prévia: preview, cprev, fechar, mensagens do iframe e "Pedir à IA para corrigir". */
/* junta os .css/.js que a página usa e não vieram nesta resposta (previaCompleta, previa.js) e avisa de onde vieram */
import { $, estado, html, logErr, toast } from './base.js';
import { abreAba } from './cabecalho-abas.js';
import { send } from './chat-envio.js';
import { previaCompleta, showPreview } from './previa.js';
async function preview(k) {
  const c = estado.cards[k];
  if (!c) return;
  /** @type {{files: any[], notas: string[]}} */
  let r = { files: c.files || [{ path: c.path, code: c.code }], notas: [] };
  try {
    r = await previaCompleta(r.files);
  } catch (e) {
    logErr('prévia: juntar arquivos', e);
  }
  if (!r.files.some(x => /\.html?$/i.test(x.path)))
    return toast(
      'Não achei o index.html que usa esses arquivos (nem no chat nem na branch).',
      7000
    );
  showPreview(r.files);
  if (r.notas.length) toast('Prévia: juntei ' + r.notas.join(', ') + '.', 8000);
}
/* Prévia de bloco de código HTML comum (botão dentro do bloco, em qualquer chat) */
document.addEventListener('click', e => {
  const b = /** @type {HTMLButtonElement} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-a="cprev"]')
  );
  if (!b) return;
  const code = estado.blocosCodigo[+(b.dataset.n ?? -1)];
  if (code) showPreview([{ path: 'index.html', code }]);
});
/* ⛶ Tela cheia da prévia: a janela da prévia (#pvw) ocupa a tela toda, sem a barra "Prévia · …" e sem as barras do celular; um ✕
   pequeno (#pvsair) sai. O botão some onde o navegador não deixa (ex.: iPhone). allow="fullscreen" no iframe deixa o próprio app gerado
   ter o botão dele de tela cheia. */
const telaCheia = () => document.fullscreenElement || document.webkitFullscreenElement;
function sairTelaCheia() {
  if (!telaCheia()) return;
  try {
    (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  } catch (e) {
    logErr('sair da tela cheia', e);
  }
}
$('#pvfs').hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
$('#pvfs').onclick = async () => {
  const w = $('#pvw'),
    req = w.requestFullscreen || w.webkitRequestFullscreen;
  try {
    await req.call(w, { navigationUI: 'hide' });
  } catch (e) {
    logErr('tela cheia da prévia', e);
    return toast('O navegador não deixou abrir em tela cheia.');
  }
  toast('Tela cheia: toque no ✕ no canto ou use o gesto de voltar para sair.', 4000);
};
$('#pvsair').onclick = sairTelaCheia;
$('#pvx').onclick = () => {
  sairTelaCheia();
  $('#pvw').classList.remove('on');
  $('#pvf').onload = null;
  $('#pvf').removeAttribute('srcdoc');
  $('#pvf').src = 'about:blank';
  estado.pvErrs = [];
  estado.pvLog = [];
  $('#pve').classList.remove('on');
  $('#pvc').classList.remove('on');
  $('#pvcb').setAttribute('aria-pressed', 'false');
  desenhaConsole();
};
/* 🧾 Console da prévia: o app gerado manda cada console.log/info/warn/error (PVSHIM, previa.js); o botão 🧾 mostra a lista */
const CONSOLE_MAX = 200;
const desenhaConsole = () => {
  const b = $('#pvcb'),
    n = estado.pvLog.length;
  b.textContent = n ? '🧾 ' + n : '🧾';
  $('#pvc').innerHTML = n
    ? html`${estado.pvLog.map(x => html`<div class="${x.n}">${x.n === 'log' ? '' : x.n + ': '}${x.m}</div>`)}`
    : html`<div class="em">Nada no console ainda (console.log, avisos e erros do app aparecem aqui).</div>`;
};
$('#pvcb').onclick = () => {
  const on = !$('#pvc').classList.contains('on');
  $('#pvc').classList.toggle('on', on);
  $('#pvcb').setAttribute('aria-pressed', String(on));
  desenhaConsole();
};
window.addEventListener('message', e => {
  const d = e.data;
  if (!d || !d.pclog || e.source !== $('#pvf').contentWindow) return;
  if (estado.pvLog.length >= CONSOLE_MAX) estado.pvLog.shift();
  estado.pvLog.push({
    n: ['log', 'info', 'warn', 'error', 'debug'].includes(d.n) ? d.n : 'log',
    m: String(d.m).slice(0, 500)
  });
  desenhaConsole();
});
window.addEventListener('message', e => {
  const d = e.data;
  if (!d || !d.pc || e.source !== $('#pvf').contentWindow || estado.pvErrs.length >= 3) return;
  const m = String(d.m).slice(0, 300);
  if (estado.pvErrs.some(x => x.m === m)) return;
  estado.pvErrs.push({ m, l: d.l | 0 });
  $('#pvet').textContent =
    '⚠️ O app deu erro:\n' +
    estado.pvErrs.map(x => x.m + (x.l ? ' (linha ' + x.l + ')' : '')).join('\n');
  $('#pve').classList.add('on');
});
$('#pvfix').onclick = () => {
  if (estado.busy) return toast('Espere a IA terminar a resposta atual.');
  if (!estado.pvErrs.length) return;
  const er = estado.pvErrs.map(x => '- ' + x.m + (x.l ? ' (linha ' + x.l + ')' : '')).join('\n'),
    msg =
      'A prévia do app deu erro de JavaScript:\n' +
      er +
      '\n\nCorrija o problema e entregue de novo os arquivos completos e corrigidos.';
  let full = msg,
    show = null;
  if (estado.pvPR) {
    let cod = '',
      n = 0;
    for (const f of estado.pvFiles) {
      const c = '\n\n### ' + f.path + '\n```\n' + f.code + '\n```';
      if (n + c.length > 30000) break;
      cod += c;
      n += c.length;
    }
    full = msg + '\n\nCódigo atual do PR #' + estado.pvPR.number + ':' + cod;
    show = msg + '\n(código do PR #' + estado.pvPR.number + ' enviado junto)';
  }
  $('#pvx').click();
  abreAba('chat');
  send(full, show);
};

export { preview };
