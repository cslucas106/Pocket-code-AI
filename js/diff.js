/* Ver mudanças (diff) antes do commit: diffLines, diffHtml, showDiff. */
/* Ver mudanças (diff) antes do commit */
import { $, estado, html, juntaHtml, readFile, toast } from './base.js';
import { avisoSens } from './avisos-sensiveis.js';
const emLinhas = s => {
  const l = String(s).split(/\r?\n/);
  if (l.length && l[l.length - 1] === '') l.pop();
  return l;
};
function diffLines(a, b) {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length,
    eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  const A = a.slice(s, ea),
    B = b.slice(s, eb),
    n = A.length,
    m = B.length,
    out = [];
  for (let i = 0; i < s; i++) out.push([' ', a[i]]);
  if (n * m > 4e6) {
    A.forEach(x => out.push(['-', x]));
    B.forEach(x => out.push(['+', x]));
  } else {
    const w = m + 1,
      t = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        t[i * w + j] =
          A[i] === B[j]
            ? t[(i + 1) * w + j + 1] + 1
            : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0,
      j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        out.push([' ', A[i]]);
        i++;
        j++;
      } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) out.push(['-', A[i++]]);
      else out.push(['+', B[j++]]);
    }
    while (i < n) out.push(['-', A[i++]]);
    while (j < m) out.push(['+', B[j++]]);
  }
  for (let i = ea; i < a.length; i++) out.push([' ', a[i]]);
  return out;
}
function diffHtml(path, old, code) {
  const nw = emLinhas(code);
  if (old === null)
    return juntaHtml(
      html`<h3>${path} <span style="color:var(--success)">· arquivo novo · ${nw.length} linhas</span></h3>`,
      nw.slice(0, 60).map(x => html`<div class="l a">+ ${x}</div>`),
      nw.length > 60 ? html`<div class="g">… mais ${nw.length - 60} linhas</div>` : ''
    );
  const d = diffLines(emLinhas(old), nw),
    ad = d.filter(x => x[0] === '+').length,
    rm = d.filter(x => x[0] === '-').length;
  if (!ad && !rm) return html`<h3>${path} <span style="color:var(--muted)">· sem mudanças</span></h3>`;
  const keep = new Array(d.length).fill(false),
    rows = [];
  let gap = false;
  d.forEach((x, i) => {
    if (x[0] !== ' ')
      for (let k = Math.max(0, i - 3); k <= Math.min(d.length - 1, i + 3); k++) keep[k] = true;
  });
  d.forEach((x, i) => {
    if (!keep[i]) {
      gap = true;
      return;
    }
    if (gap) {
      rows.push(html`<div class="g">…</div>`);
      gap = false;
    }
    rows.push(
      html`<div class="l ${x[0] === '+' ? 'a' : x[0] === '-' ? 'd' : ''}">${x[0]} ${x[1]}</div>`
    );
  });
  return juntaHtml(
    html`<h3>${path} <span style="color:var(--success)">+${ad}</span> <span style="color:var(--danger)">−${rm}</span></h3>`,
    rows.slice(0, 800),
    rows.length > 800 ? html`<div class="g">… mostrando as primeiras 800 linhas</div>` : ''
  );
}
async function showDiff(k) {
  const c = estado.cards[k];
  if (!c) return;
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  const fl = c.files || [{ path: c.path, code: c.code }];
  toast('Comparando com a branch ' + estado.branch + '…', 60000);
  try {
    const partes = [avisoSens(fl.map(f => f.path))];
    for (const f of fl) {
      let old = null;
      try {
        old = await readFile(String(f.path));
      } catch (e) {
        if (!/not found/i.test(e.message)) throw e;
      }
      partes.push(diffHtml(f.path, old, f.code));
    }
    $('#toast').style.display = 'none';
    estado.pvErrs = [];
    estado.pvLog = [];
    $('#pvc').classList.remove('on');
    $('#pvcb').hidden = true; /* o diff não tem console */
    estado.pvFiles = [];
    estado.pvPR = null;
    $('#pve').classList.remove('on');
    $('#pvt').textContent = 'Mudanças · ' + (fl.length > 1 ? fl.length + ' arquivos' : fl[0].path);
    $('#pvf').srcdoc =
      '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:0;padding:12px;background:#0b1220;color:#e6edf3;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace}h3{font:600 13px system-ui,sans-serif;margin:16px 0 6px;overflow-wrap:anywhere}.l{white-space:pre-wrap;overflow-wrap:anywhere;padding:0 6px}.a{background:#10b98133}.d{background:#f8514933}.g{color:var(--muted);padding:2px 6px}.warn{margin:0 0 10px;padding:8px 10px;border:1px solid #f0b429;border-radius:12px;background:#f0b42918;color:#ffd479;font:13px/1.5 system-ui,sans-serif}.warn .wm{font-size:13px}</style>' +
      '</head><body>' +
      juntaHtml(...partes) +
      '</body></html>'; /* moldura fixa (sem nada de fora) + o corpo montado com html`` */
    $('#pvw').classList.add('on');
  } catch (e) {
    toast(e.message, 8000);
  }
}

export { emLinhas, diffLines, diffHtml, showDiff };
