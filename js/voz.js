/* 🎤 Ditado por voz no campo de mensagem (Web Speech API do navegador, em português).
   O botão só aparece quando o navegador tem reconhecimento de voz (Chrome e Edge no Android, Safari no iPhone). Tocar começa a ouvir;
   tocar de novo (ou ficar em silêncio) para. O texto entra no fim do que já estava escrito; nada é enviado sozinho.
   O áudio é tratado pelo próprio navegador (no Chrome, pelos servidores do Google), não pelo PocketCode. */
import { $, toast } from './base.js';
import { anunciaLeitorTela } from './acessibilidade.js';

/** junta o texto já escrito com a frase ditada (um espaço entre eles, sem espaço sobrando) */
const juntaDitado = (base, frase) => {
  base = String(base || '');
  frase = String(frase || '').trim();
  if (!frase) return base;
  return base && !/\s$/.test(base) ? base + ' ' + frase : base + frase;
};
const W = /** @type {any} */ (globalThis),
  Reconhecedor = W.SpeechRecognition || W.webkitSpeechRecognition;
/** @type {any} o reconhecimento em andamento (null = parado) */
let ouvindo = null;
function paraDeOuvir() {
  if (ouvindo) ouvindo.stop();
}
function ditar() {
  if (ouvindo) return paraDeOuvir();
  const ta = /** @type {HTMLTextAreaElement} */ ($('#ta')),
    b = $('#mic'),
    r = new Reconhecedor();
  let base = ta.value,
    final = '';
  r.lang = 'pt-BR';
  r.interimResults = true;
  r.continuous = true;
  r.onresult = e => {
    let parcial = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) final = juntaDitado(final, t);
      else parcial = juntaDitado(parcial, t);
    }
    ta.value = juntaDitado(juntaDitado(base, final), parcial);
    ta.dispatchEvent(new Event('input'));
  };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
      toast('O navegador não deixou usar o microfone. Libere nas permissões do site.', 6000);
    else if (e.error !== 'no-speech' && e.error !== 'aborted')
      toast('O ditado parou: ' + e.error, 5000);
  };
  r.onend = () => {
    ouvindo = null;
    b.classList.remove('gravando');
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Ditar por voz');
    ta.value = juntaDitado(base, final);
    ta.dispatchEvent(new Event('input'));
    anunciaLeitorTela('Ditado encerrado');
  };
  try {
    r.start();
  } catch (e) {
    return toast('Não deu para começar o ditado: ' + (e && e.message), 5000);
  }
  ouvindo = r;
  b.classList.add('gravando');
  b.setAttribute('aria-pressed', 'true');
  b.setAttribute('aria-label', 'Parar o ditado');
  anunciaLeitorTela('Ouvindo. Toque de novo para parar.');
}
const mic = $('#mic');
if (mic) {
  if (Reconhecedor) {
    mic.hidden = false;
    mic.onclick = ditar;
  } else mic.hidden = true;
}

export { juntaDitado, ditar, paraDeOuvir };
