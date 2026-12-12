/* Janelas próprias no lugar de confirm(), prompt() e alert() do navegador (que no celular ficam feias, mostram o endereço do site
   e travam a página inteira). Todas devolvem uma Promise, então quem chama usa await (e a função que chama precisa ser async):
     pergunta(texto,{sim,nao,perigo})   → true (tocou no botão principal) ou false (Cancelar, Esc ou toque fora da janela)
     pedeTexto(texto,padrao,{sim,nao,linhas,perigo,exato}) → o texto digitado (pode ser '') ou null se cancelou, igual ao prompt();
                                          linhas:true = caixa de várias linhas (Enter quebra a linha)
     escolhe(texto,[opções],{nao})      → o índice da opção tocada ou null se cancelou
     avisa(texto)                       → só mostra o texto com um botão OK
     marca(texto,[{t,s?,on?}],{sim,nao,extra}) → os índices marcados (pode ser []) e extra (a caixinha de baixo), ou null se cancelou
   perigo:true pinta o botão principal de vermelho (apagar, desfazer...). exato:'nome' mantém o botão principal desabilitado de verdade até o campo ser exatamente esse texto (AV-002). O foco, o fundo inativo e o Esc são cuidados pelo
   acessibilidade.js, que trata toda janela com a classe .dlg (Esc = botão .dlg-c, o de cancelar). */
/* MÓDULO (sem dependências além do base.js). */
import { html, juntaHtml } from './base.js';
let dlgN = 0;
/* base das quatro: devolve {i: índice do botão (null = cancelou), v: texto do campo} */
function janela(texto, o) {
  o = o || {};
  return new Promise(res => {
    const d = document.createElement('div'),
      id = 'dlg-t' + ++dlgN,
      bs = o.botoes || [];
    d.className = 'dlg';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-labelledby', id);
    d.innerHTML = juntaHtml(
      html`<form><div class="dlg-t" id="${id}" tabindex="-1">`,
      String(texto)
        .split('\n')
        .map((linha, n) => (n ? html`<br>${linha}` : linha)),
      html`</div>`,
      o.campo
        ? o.linhas
          ? html`<textarea class="dlg-i dlg-ta" rows="9" aria-labelledby="${id}" autocomplete="off"></textarea>`
          : html`<input type="text" class="dlg-i" aria-labelledby="${id}" autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="done">`
        : '',
      (o.marcar || []).map(
        (m, n) =>
          html`<label class="dlg-m"><input type="checkbox" data-m="${n}"${m.on === false ? '' : html` checked`}><span><b>${m.t}</b>${m.s ? html`<small>${m.s}</small>` : ''}</span></label>`
      ),
      o.extra
        ? html`<label class="dlg-m dlg-x"><input type="checkbox" data-x="1"><span>${o.extra}</span></label>`
        : '',
      bs.map(
        (b, n) =>
          html`<button class="btn ${n ? 'gh2' : o.perigo ? 'dlg-p' : 'gh'}" type="${n ? 'button' : 'submit'}" data-i="${n}">${b}</button>`
      ),
      o.exato
        ? html`<div class="btn-motivo dlg-motivo">Digite exatamente “${o.exato}” para liberar o botão.</div>`
        : '',
      html`<button class="btn gh2 dlg-c" type="button">${o.nao || 'Cancelar'}</button></form>`
    );
    const f = /** @type {HTMLFormElement} */ (d.querySelector('form')),
      inp = /** @type {HTMLInputElement} */ (d.querySelector('.dlg-i'));
    if (inp) inp.value = o.padrao == null ? '' : String(o.padrao);
    /* AV-002: confirmação digitada só libera com o texto exato */
    const principal = /** @type {HTMLButtonElement|null} */ (
      d.querySelector('button[type=submit]')
    );
    const confereExato = () => {
      if (!o.exato || !principal) return;
      principal.disabled = !inp || inp.value !== o.exato;
    };
    if (inp && o.exato) inp.addEventListener('input', confereExato);
    confereExato();
    const fim = i => {
      if (d.dataset.fim) return;
      d.dataset.fim = '1';
      d.remove();
      const caixas = o.marcar || o.extra;
      res({
        i,
        v: inp ? inp.value : '',
        m: caixas
          ? [...d.querySelectorAll('input[data-m]')]
              .filter(c => /** @type {HTMLInputElement} */ (c).checked)
              .map(c => +(/** @type {HTMLElement} */ (c).dataset.m ?? 0))
          : [],
        x: caixas
          ? !!(/** @type {HTMLInputElement|null} */ (d.querySelector('input[data-x]'))?.checked)
          : false
      });
    };
    f.onsubmit = e => {
      e.preventDefault();
      if (o.exato && (!inp || inp.value !== o.exato)) return;
      fim(bs.length ? 0 : null);
    };
    f.onclick = e => {
      const b = /** @type {HTMLButtonElement} */ (
        /** @type {HTMLElement} */ (e.target).closest('button')
      );
      if (!b || b.type === 'submit') return;
      fim(b.classList.contains('dlg-c') ? null : +(b.dataset.i ?? 0));
    };
    d.onclick = e => {
      if (e.target === d) fim(null);
    };
    document.body.appendChild(d);
    /* com campo: foca nele e seleciona o texto (dá para digitar por cima); sem campo: foca o texto, para o leitor de tela ler a pergunta
     e para um Enter sem querer não confirmar nada */
    setTimeout(() => {
      if (!d.isConnected) return;
      if (inp) {
        inp.focus();
        try {
          inp.select();
        } catch {}
      } else /** @type {HTMLElement} */ (d.querySelector('.dlg-t')).focus();
    }, 50);
  });
}
async function pergunta(texto, o) {
  o = o || {};
  return (await janela(texto, { botoes: [o.sim || 'OK'], nao: o.nao, perigo: o.perigo })).i === 0;
}
async function pedeTexto(texto, padrao, o) {
  o = o || {};
  const r = await janela(texto, {
    campo: 1,
    linhas: !!o.linhas,
    padrao,
    botoes: [o.sim || 'OK'],
    nao: o.nao,
    perigo: o.perigo,
    exato: o.exato
  });
  return r.i === 0 ? r.v : null;
}
async function escolhe(texto, opcoes, o) {
  o = o || {};
  return (await janela(texto, { botoes: opcoes, nao: o.nao })).i;
}
/** Caixinhas para marcar: { m: índices marcados, x: caixinha extra } ou null se cancelou (o 2º botão, se houver, devolve m: []) */
async function marca(texto, itens, o) {
  o = o || {};
  const r = await janela(texto, {
    marcar: itens,
    extra: o.extra,
    botoes: [o.sim || 'OK', ...(o.outro ? [o.outro] : [])],
    nao: o.nao
  });
  if (r.i === null) return null;
  return { m: r.i === 0 ? r.m : [], x: r.x };
}
async function avisa(texto) {
  await janela(texto, { nao: 'OK' });
}

export { janela, pergunta, pedeTexto, escolhe, marca, avisa };
