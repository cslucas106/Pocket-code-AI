/* ⚡ Comandos seus: atalhos com nome (ex.: /deploy) e o texto que vai para a IA. Ficam em prefs.cmds ([{n,t}], no aparelho).
   Aparecem como chips (tocar põe o texto na caixa) e também funcionam digitados: "/deploy" ou "/deploy mais detalhes" no começo da
   mensagem vira o texto do comando (+ o resto). O chip ⚡ abre a lista para criar, editar e apagar. */
import { $, salvar, esc, prefs, toast } from './base.js';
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
/* chips: um por comando, depois do 🔁, e o ⚡ para gerenciar */
function desenhaComandos() {
  const ch = $('#chips');
  if (!ch) return;
  ch.querySelectorAll('.cmd').forEach(b => b.remove());
  const ref = document.getElementById('ateb'),
    frag = document.createElement('div');
  frag.innerHTML =
    cmds()
      .map(
        (c, i) =>
          `<button class="cmd" data-a="cmdusar" data-i="${i}" aria-label="Comando /${esc(c.n)}">⚡ /${esc(c.n)}</button>`
      )
      .join('') +
    (`<button class="cmd" id="cmdsb" data-a="cmds" aria-label="Meus comandos: criar, editar ou apagar">` +
      `⚡ ${cmds().length ? 'Comandos' : 'Criar comando'}</button>`);
  const after = ref && ref.nextSibling;
  [...frag.children].forEach(b => ch.insertBefore(b, after || null));
}
function usar(i) {
  const c = cmds()[+i];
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
  const a = cmds();
  sheet(
    '⚡ Meus comandos',
    [
      { t: '➕ Novo comando', s: 'nome + texto que vai para a IA', k: '+' },
      ...a.map((c, i) => ({
        t: '/' + c.n,
        s: c.t.length > 70 ? c.t.slice(0, 70) + '…' : c.t,
        k: i
      }))
    ],
    async it => {
      if (it.k === '+') return novo();
      const c = a[it.k];
      if (!c) return;
      const r = await escolhe('/' + c.n + '\n\n' + c.t, ['Usar', 'Editar', 'Apagar']);
      if (r === 0) usar(it.k);
      else if (r === 1) novo(c);
      else if (
        r === 2 &&
        (await pergunta('Apagar o comando /' + c.n + '?', { sim: 'Apagar', perigo: true }))
      )
        grava(a.filter(x => x !== c));
    }
  );
}

export { CMDMAX, cmds, nomeOk, expande, desenhaComandos, usar, novo, menu };
