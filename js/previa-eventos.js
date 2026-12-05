/* Botões e eventos da prévia: preview, cprev, fechar, mensagens do iframe e "Pedir à IA para corrigir". */
/* junta os .css/.js que a página usa e não vieram nesta resposta (previaCompleta, previa.js) e avisa de onde vieram */
import { $, estado, html, logErr, toast } from './base.js';
import { ic } from './icones.js';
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
  try {
    await showPreview(r.files);
  } catch (e) {
    logErr('prévia: abrir', e);
    toast('Não consegui abrir a prévia deste projeto.');
    return;
  }
  if (r.notas.length) toast('Prévia: juntei ' + r.notas.join(', ') + '.', 8000);
}
/* Prévia de bloco de código HTML comum (botão dentro do bloco, em qualquer chat) */
document.addEventListener('click', async e => {
  const b = /** @type {HTMLButtonElement} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-a="cprev"]')
  );
  if (!b) return;
  const code = estado.blocosCodigo[+(b.dataset.n ?? -1)];
  if (code) {
    try {
      await showPreview([{ path: 'index.html', code }]);
    } catch (err) {
      logErr('prévia de código', err);
      toast('Não consegui abrir a prévia deste código.');
    }
  }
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
  inspetorAtivo = false;
  $('#pvi').setAttribute('aria-pressed', 'false');
  $('#pvi').innerHTML = html`${ic('busca')} Inspecionar`;
  $('#pvw').classList.remove('inspecting');
  $('#pviw').classList.remove('on');
  $('#pvf').contentWindow?.postMessage({ pciMode: false }, '*');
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
  b.innerHTML = html`${ic('console')}${n ? ' ' + n : ''}`;
  $('#pvc').innerHTML = n
    ? html`${estado.pvLog.map(x => html`<div class="${x.n}">${x.n === 'log' ? '' : x.n + ': '}${x.m}</div>`)}`
    : html`<div class="em"><b>Nada no console ainda</b>Os console.log, avisos e erros do app aparecem aqui.</div>`;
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


/* 🔍 Inspetor visual: seleção e ajustes temporários no documento isolado da prévia. */
let inspetorAtivo = false, elementoInspecionado = null;
/** @type {Record<string, [string, (v: string) => string]>} */
const camposInspetor = {
  pvicolor: ['color', v => v],
  pvibg: ['backgroundColor', v => v],
  pvifont: ['fontSize', v => Math.max(8, Math.min(96, Number(v) || 16)) + 'px'],
  pvipad: ['padding', v => Math.max(0, Math.min(100, Number(v) || 0)) + 'px'],
  pvirad: ['borderRadius', v => Math.max(0, Math.min(60, Number(v) || 0)) + 'px'],
  pviwidth: ['width', v => Math.max(10, Math.min(100, Number(v) || 100)) + '%']
};
function aplicaInspetor(id) {
  const [prop, converte] = camposInspetor[id];
  $('#pvf').contentWindow?.postMessage({ pciApply: { [prop]: converte($('#' + id).value) } }, '*');
}
function mostraElementoInspecionado(d) {
  elementoInspecionado = d;
  $('#pviempty').hidden = true;
  $('#pvidata').hidden = false;
  $('#pvitag').textContent = '<' + d.tag + '>' + (d.id ? ' #' + d.id : '');
  $('#pvimeta').textContent =
    (d.classes ? '.' + d.classes.trim().replace(/\s+/g, '.') + ' · ' : '') +
    d.largura + ' × ' + d.altura + ' px' + (d.texto ? ' · ' + d.texto : '');
  $('#pvicolor').value = d.cor;
  $('#pvibg').value = d.fundo;
  $('#pvifont').value = d.fonte;
  $('#pvipad').value = d.padding;
  $('#pvirad').value = d.raio;
  $('#pviwidth').value = d.width;
}
$('#pvi').onclick = () => {
  inspetorAtivo = !inspetorAtivo;
  $('#pvi').setAttribute('aria-pressed', String(inspetorAtivo));
  $('#pvi').innerHTML = inspetorAtivo ? '✓ Toque em um elemento' : html`${ic('busca')} Inspecionar`;
  $('#pvw').classList.toggle('inspecting', inspetorAtivo);
  $('#pviw').classList.add('on');
  $('#pvf').contentWindow?.postMessage({ pciMode: inspetorAtivo }, '*');
  if (inspetorAtivo) toast('Toque em um elemento da prévia para selecioná-lo.', 3500);
};
$('#pvix').onclick = () => {
  inspetorAtivo = false;
  $('#pvi').setAttribute('aria-pressed', 'false');
  $('#pvi').innerHTML = html`${ic('busca')} Inspecionar`;
  $('#pvw').classList.remove('inspecting');
  $('#pvf').contentWindow?.postMessage({ pciMode: false }, '*');
  $('#pviw').classList.remove('on');
};
for (const id of Object.keys(camposInspetor))
  $('#' + id).addEventListener('input', () => aplicaInspetor(id));
$('#pvireset').onclick = () => {
  $('#pvf').contentWindow?.postMessage({ pciReset: true }, '*');
};
$('#pvitoai').onclick = () => {
  if (!elementoInspecionado) return toast('Selecione um elemento primeiro.');
  const ajustes = Object.entries(camposInspetor)
    .map(([id, [prop]]) => prop + ': ' + $('#' + id).value + (id === 'pvifont' || id === 'pvipad' || id === 'pvirad' ? 'px' : id === 'pviwidth' ? '%' : ''))
    .join('; ');
  const d = elementoInspecionado;
  const msg = 'Quero alterar o elemento selecionado na prévia do meu projeto.\n' +
    'Elemento: <' + d.tag + '>; id: ' + (d.id || '(sem id)') + '; classes: ' + (d.classes || '(sem classes)') +
    '; texto: ' + (d.texto || '(sem texto)') + '; dimensões atuais: ' + d.largura + '×' + d.altura + ' px.\n' +
    'Ajustes visuais experimentados na prévia: ' + ajustes + '.\n' +
    'Aplique esses ajustes no arquivo de origem correto, preserve o restante do projeto e entregue os arquivos completos alterados.';
  $('#pvx').click();
  abreAba('chat');
  send(msg, '🔍 Alterações visuais solicitadas para <' + d.tag + '>.');
};
window.addEventListener('message', e => {
  if (e.source !== $('#pvf').contentWindow || !e.data) return;
  if (e.data.pciSelected || e.data.pciResetDone)
    mostraElementoInspecionado(e.data.pciSelected || e.data.pciResetDone);
});

export { preview };
