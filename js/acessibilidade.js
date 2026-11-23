/* Acessibilidade (etapa F): aviso para leitor de tela (anunciaLeitorTela), janelas que prendem o foco e fecham com Esc.
   Não muda o que o app faz: só observa as janelas (#sh, #pvw, #edw, a de senha #pwd e as de pergunta .dlg, dialogos.js) e cuida do foco. */
/* fala uma frase para leitores de tela (TalkBack) sem mostrar nada na tela */
import { $ } from './base.js';
import { closeSh } from './sheet.js';
function anunciaLeitorTela(m) {
  const e = document.getElementById('sr');
  if (!e) return;
  e.textContent = '';
  setTimeout(() => {
    e.textContent = m;
  }, 60);
}

(function () {
  const app = $('#app');
  /* janela -> o que recebe o foco ao abrir (o botão de fechar ou a própria janela; nunca um campo de texto, para não abrir o teclado) */
  const OV = { '#sh': '#shb', '#pvw': '#pvx', '#edw': '#edx' };
  const on = {},
    from = {};
  const dlg = () => !!document.querySelector('.dlg');
  const aberta = () =>
    Object.keys(OV).some(s => $(s).classList.contains('on')) || !!$('#pwd') || dlg();
  const volta = el => {
    if (el && el.isConnected && typeof el.focus === 'function') el.focus();
  };
  function sync() {
    /* 1) "inert" esconde o fundo do teclado e do leitor de tela e impede foco nele; vale só enquanto houver janela aberta */
    const a = aberta();
    /* guarda quem tinha o foco ANTES de o fundo ficar inerte */
    for (const s of Object.keys(OV)) {
      const now = $(s).classList.contains('on');
      if (now && !on[s]) {
        from[s] =
          document.activeElement && document.activeElement !== document.body
            ? document.activeElement
            : null;
      }
    }
    const pw = !!$('#pwd');
    if (pw && !on.pwd)
      from.pwd =
        document.activeElement && document.activeElement !== document.body
          ? document.activeElement
          : null;
    const dl = dlg();
    if (dl && !on.dlg)
      from.dlg =
        document.activeElement && document.activeElement !== document.body
          ? document.activeElement
          : null;
    app.inert = a;
    /* 2) foco: entra na janela que abriu e volta para onde estava quando ela fecha */
    for (const s of Object.keys(OV)) {
      const now = $(s).classList.contains('on');
      if (now && !on[s]) {
        const t = $(OV[s]);
        if (t) t.focus();
      }
      if (!now && on[s]) volta(from[s]);
      on[s] = now;
    }
    if (!pw && on.pwd) volta(from.pwd);
    on.pwd = pw;
    /* a janela de pergunta foca ela mesma (dialogos.js); aqui só devolve o foco quando a última fecha */
    if (!dl && on.dlg) volta(from.dlg);
    on.dlg = dl;
  }
  if (typeof MutationObserver === 'function') {
    const ob = new MutationObserver(sync);
    for (const s of Object.keys(OV))
      ob.observe($(s), { attributes: true, attributeFilter: ['class'] });
    ob.observe(document.body, { childList: true });
  }
  /* Esc fecha a janela do topo (no editor, o botão Fechar já pergunta se há mudanças não salvas) */
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const ds = document.querySelectorAll('.dlg');
    if (ds.length) {
      const c = /** @type {HTMLButtonElement} */ (ds[ds.length - 1].querySelector('.dlg-c'));
      if (c) c.click();
      return;
    }
    const p = $('#pwd');
    if (p) {
      const c = p.querySelector('#pwd-c');
      if (c) c.click();
      return;
    }
    if ($('#sh').classList.contains('on')) closeSh();
    else if ($('#pvw').classList.contains('on')) $('#pvx').click();
    else if ($('#edw').classList.contains('on')) $('#edx').click();
  });
  /* quem usa o app já aberto numa janela (ex.: recarregou) começa sincronizado */
  sync();
})();

export { anunciaLeitorTela };
