/* Alterações em trechos (patch): leitura e aplicação. */
/* Alterações em trechos (patch): a IA manda só o que muda */
import { esc, estado } from './base.js';
import { avisoSens } from './avisos-sensiveis.js';
import { HOLD } from './entrega-projeto.js';
const patchesPreparados = {};
function parsePatch(b) {
  const pairs = [];
  let st = 0,
    a = [],
    n = [];
  for (const l of b.split(/\r?\n/)) {
    if (st === 0) {
      if (/^<{7}/.test(l)) {
        st = 1;
        a = [];
        n = [];
      }
    } /* aceita qualquer rótulo depois de <<<<<<< (BUSCAR, SEARCH…) */
    else if (st === 1) {
      if (/^={7}\s*$/.test(l)) st = 2;
      else a.push(l);
    } else if (/^>{7}/.test(l)) {
      pairs.push({ a: a.join('\n'), n: n.join('\n') });
      st = 0;
    } else n.push(l);
  }
  return st === 0 ? pairs : null;
}
function findFuzzy(sl, a) {
  const al = a.split('\n').map(x => x.trim());
  while (al.length && al[0] === '') al.shift();
  while (al.length && al[al.length - 1] === '') al.pop();
  const hit = [];
  if (!al.length) return hit;
  for (let i = 0; i + al.length <= sl.length; i++) {
    let ok = true;
    for (let j = 0; j < al.length; j++)
      if (sl[i + j].trim() !== al[j]) {
        ok = false;
        break;
      }
    if (ok) hit.push([i, al.length]);
  }
  return hit;
}
function applyPairs(src, pairs) {
  let out = src;
  for (let i = 0; i < pairs.length; i++) {
    const { a, n } = pairs[i],
      k = 'A alteração ' + (i + 1);
    if (!a.trim()) return { err: k + ' veio com o trecho a buscar vazio.', i, kind: 'vazio' };
    const c = out.split(a).length - 1;
    if (c > 1)
      return {
        err: k + ': o trecho a buscar aparece ' + c + ' vezes no arquivo (precisa ser único).',
        i,
        kind: 'varias'
      };
    if (c === 1) {
      if (n === '') {
        const p = out.indexOf(a),
          e = p + a.length,
          ln = (p === 0 || out[p - 1] === '\n') && out[e] === '\n';
        out = out.slice(0, p) + out.slice(ln ? e + 1 : e);
      } else out = out.replace(a, () => n);
      continue;
    }
    const sl = out.split('\n'),
      h = findFuzzy(sl, a);
    if (h.length > 1)
      return {
        err:
          k + ': o trecho a buscar aparece ' + h.length + ' vezes no arquivo (precisa ser único).',
        i,
        kind: 'varias'
      };
    if (!h.length)
      return {
        err:
          k +
          ': não achei o trecho a buscar no arquivo (ele precisa ser igual ao que está na branch).',
        i,
        kind: 'nao'
      };
    sl.splice(h[0][0], h[0][1], ...(n === '' ? [] : n.split('\n')));
    out = sl.join('\n');
  }
  return { code: out };
}
const assinaturaPatch = (path, pairs) =>
  estado.repo + '|' + estado.branch + '|' + path + '|' + JSON.stringify(pairs);
function patchCard(key, path, pairs, raw, h) {
  if (h === true) return `<div class="card"><div class="cp">🩹 ${esc(path)}</div>${HOLD}</div>`;
  /* sem alterações reconhecidas: mostra as primeiras linhas do que a IA mandou, para dar para ver o que veio */
  if (!pairs || !pairs.length) {
    estado.cards[key] = { path };
    return (
      `<div class="card" id="pc-${key}"><div class="cp">🩹 ${esc(path)}</div><div class="st">` +
      `${pairs ? 'Nenhuma alteração encontrada neste bloco (o app não reconheceu o formato).' : 'Alteração incompleta (a resposta pode ter sido cortada).'}</div>` +
      `${raw ? `<pre>${esc(String(raw).split('\n').slice(0, 10).join('\n'))}</pre>` : ''}</div>`
    );
  }
  const pa =
    patchesPreparados[key] && patchesPreparados[key].sig === assinaturaPatch(path, pairs)
      ? patchesPreparados[key]
      : null;
  estado.cards[key] = pa ? { path, code: pa.code } : { path, pairs };
  const ln = (t, sg, c) =>
    t === ''
      ? ''
      : t
          .split('\n')
          .slice(0, 8)
          .map(x => `<span style="color:${c}">${sg} ${esc(x)}</span>`)
          .join('\n') +
        (t.split('\n').length > 8 ? '\n…' : '') +
        '\n';
  const pv = pairs
    .map(
      (p, i) =>
        `<div class="hint" style="padding:6px 10px 0">Alteração ${i + 1}</div><pre>${ln(p.a, '-', 'var(--r)')}${ln(p.n, '+', 'var(--g2)')}</pre>`
    )
    .join('');
  return (
    `<div class="card" id="pc-${key}"><div class="cp">🩹 ${esc(path)} · ${pairs.length} alteração(ões)</div>` +
    `${pv}${avisoSens([path])}<div class="st" id="s-${key}">${estado.statusCards[key] || ''}</div>` +
    (typeof h === 'string'
      ? h
      : pa
        ? `${/\.(html?|css|m?js)$/i.test(path) ? `<button class="btn ai" data-a="prev" data-k="${key}">👁 Ver prévia</button>` : ''}<button class="btn gh2" data-a="diff" data-k="${key}">` +
          `🔍 Ver mudanças</button><button class="btn gh" data-a="commit" data-k="${key}">Fazer Commit na Branch</button>` +
          `<button class="btn gh2" data-a="pr" data-k="${key}">Criar Branch + Abrir PR</button>`
        : `<button class="btn ai" data-a="patch" data-k="${key}">🔧 Preparar alteração</button>`) +
    `</div>`
  );
}

export { patchesPreparados, parsePatch, findFuzzy, applyPairs, assinaturaPatch, patchCard };
