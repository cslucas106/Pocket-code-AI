/* ⚡ Comandos seus: atalhos com nome (ex.: /deploy) e o texto que vai para a IA. Ficam em prefs.cmds ([{n,t,f?}], no aparelho; f = favorito).
   Só há UM chip, ⚡ Comandos, que abre a lista (favoritos primeiro, cada grupo em ordem alfabética) para usar, favoritar, editar e apagar.
   Os comandos também funcionam digitados: "/deploy" ou "/deploy mais detalhes" no começo da mensagem vira o texto do comando (+ o resto). */
import { $, html, juntaHtml, prefs, salvar, toast } from './base.js';
import { ic } from './icones.js';
import { escolhe, pedeTexto, pergunta } from './dialogos.js';
import { sheet } from './sheet.js';
import { grow } from './chat-envio.js';
const CMDMAX = 20,
  CMDTXT = 4000;
const cmds = () =>
  (Array.isArray(prefs.cmds) ? prefs.cmds : []).filter(
    c => c && typeof c.n === 'string' && typeof c.t === 'string'
  );
const nomeOk = n =>
  String(n || '')
    .trim()
    .replace(/^\/+/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
function grava(a) {
  prefs.cmds = a.slice(0, CMDMAX);
  salvar('pf', prefs);
  desenhaComandos();
}
/* "/nome resto" → texto do comando + resto; null se não é comando seu */
function expande(v) {
  const m = /^\/([\w-]+)(?:[ \t]+([\s\S]*))?$/.exec(String(v || '').trim());
  if (!m) return null;
  const c = cmds().find(x => x.n === m[1].toLowerCase());
  if (!c) return null;
  const r = (m[2] || '').trim();
  return c.t + (r ? '\n\n' + r : '');
}
/* ordem da lista: favoritos primeiro, depois os outros; cada grupo em ordem alfabética (sem diferenciar acento nem maiúscula) */
const porNome = (a, b) => a.n.localeCompare(b.n, 'pt-BR', { sensitivity: 'base' });
const ordenados = () => {
  const l = cmds();
  return [
    ...l.filter(c => c.f === true).sort(porNome),
    ...l.filter(c => c.f !== true).sort(porNome)
  ];
};
/* um chip só: ⚡ Comandos (ou Criar comando, se ainda não há nenhum). Os comandos ficam dentro da lista. */
function desenhaComandos() {
  const ch = $('#chips');
  if (!ch) return;
  ch.querySelectorAll('.cmd').forEach(b => b.remove());
  const ref = document.getElementById('tamb'),
    frag = document.createElement('div');
  frag.innerHTML = html`<button class="cmd" id="cmdsb" data-a="cmds" aria-label="Meus comandos: usar, favoritar, criar, editar ou apagar">${ic('raio')} ${cmds().length ? 'Comandos' : 'Criar comando'}</button>`;
  const after = ref && ref.nextSibling;
  [...frag.children].forEach(b => ch.insertBefore(b, after || null));
}
function usar(i) {
  const c = typeof i === 'object' && i ? i : cmds()[+i];
  if (!c) return;
  const t = $('#ta');
  t.value = c.t + (c.t.endsWith(' ') ? '' : ' ');
  grow();
  t.focus();
}
async function novo(base) {
  let n = await pedeTexto(
    'Nome do comando (letras, números e hífen). Você vai usar assim: /nome',
    base ? base.n : '',
    { sim: 'Próximo' }
  );
  if (n === null) return;
  n = nomeOk(n);
  if (!n) return toast('Nome inválido.');
  const a = cmds();
  if (a.some(x => x.n === n && x !== base)) return toast('Já existe o comando /' + n + '.');
  const t = await pedeTexto(
    'Texto que vai para a IA quando você usar /' + n + ':',
    base ? base.t : '',
    { sim: 'Salvar' }
  );
  if (t === null) return;
  const tt = t.trim().slice(0, CMDTXT);
  if (!tt) return toast('O texto não pode ficar vazio.');
  if (base) {
    base.n = n;
    base.t = tt;
    grava(a);
  } else {
    if (a.length >= CMDMAX) return toast('Limite de ' + CMDMAX + ' comandos.');
    grava([...a, { n, t: tt }]);
  }
  toast('Comando /' + n + ' salvo. Toque no chip ou digite /' + n + '.');
}
function menu() {
  const a = ordenados();
  sheet(
    'Meus comandos',
    [
      { t: 'Novo comando', s: 'nome + texto que vai para a IA', k: '+' },
      ...a.map(c => ({
        t: (c.f === true ? '⭐ ' : '') + '/' + c.n,
        s: c.t.length > 70 ? c.t.slice(0, 70) + '…' : c.t,
        k: c
      }))
    ],
    async it => {
      if (it.k === '+') return novo();
      const c = it.k;
      if (!c || typeof c !== 'object') return;
      const fav = c.f === true;
      const r = await escolhe('/' + c.n + '\n\n' + c.t, [
        'Usar',
        fav ? '☆ Tirar dos favoritos' : '⭐ Favoritar',
        'Editar',
        'Apagar'
      ]);
      if (r === 0) usar(c);
      else if (r === 1) {
        if (fav) delete c.f;
        else c.f = true;
        grava(cmds());
        menu(); // volta à lista já na nova ordem
      } else if (r === 2) novo(c);
      else if (
        r === 3 &&
        (await pergunta('Apagar o comando /' + c.n + '?', { sim: 'Apagar', perigo: true }))
      )
        grava(cmds().filter(x => x !== c));
    },
    true
  );
}

export { CMDMAX, cmds, nomeOk, expande, ordenados, desenhaComandos, usar, novo, menu };
