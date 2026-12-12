/* Quando o patch não bate: diagnóstico, motivo e novo pedido à IA. */
/* Etapa 2: quando o trecho não bate, o app mostra o MOTIVO (qual alteração, qual linha difere) e manda à IA o texto REAL de mais linhas ao redor,
   em até 3 tentativas: ±12 linhas, ±40 linhas e, por último, o arquivo inteiro. Cada tentativa respeita o limite de contexto (no máximo 1/4 dele em texto de apoio). */
import { ctxLim, estado, html, juntaHtml, readFile, telMark, toast } from './base.js';
import { ic } from './icones.js';
import { mostraStatusCard } from './commit-pr.js';
import { patchesPreparados, applyPairs, findFuzzy, patchCard, assinaturaPatch } from './patch.js';
import { abreAba } from './cabecalho-abas.js';
import { send } from './chat-envio.js';
const PFIX = {},
  PTRY = {}; /* PTRY: tentativas por repo|branch|arquivo, só em memória; zera quando o patch bate */
const PPAD = [12, 40],
  PVPAD = [6, 15],
  PCAP = [5000, 14000];
const clip = (t, n) => {
  t = String(t).replace(/\s+/g, ' ').trim();
  n = n || 90;
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};
/* onde, no arquivo, o trecho deveria estar: usa uma linha do trecho que existe (de preferência uma só vez) ou, se nenhuma é igual, a mais parecida */
function anchorOf(sl, a) {
  const al = a.split('\n');
  while (al.length && !al[0].trim()) al.shift();
  while (al.length && !al[al.length - 1].trim()) al.pop();
  if (!al.length) return null;
  const cand = al
    .map((x, j) => ({ j, t: x.trim() }))
    .filter(c => c.t.length >= 6)
    .sort((x, y) => y.t.length - x.t.length)
    .slice(0, 8);
  let best = null;
  for (const c of cand) {
    const hit = [];
    for (let q = 0; q < sl.length; q++) if (sl[q].trim() === c.t) hit.push(q);
    if (hit.length === 1) return { line: hit[0], j: c.j, al };
    if (hit.length && !best) best = { line: hit[0], j: c.j, al };
  }
  if (best) return best;
  const words = x => new Set(x.toLowerCase().match(/[\wÀ-ÿ$]+/g) || []);
  let top = null;
  for (const c of cand.slice(0, 3)) {
    const w = words(c.t);
    if (w.size < 2) continue;
    for (let q = 0; q < sl.length; q++) {
      const v = words(sl[q]);
      if (!v.size) continue;
      let n = 0;
      w.forEach(x => {
        if (v.has(x)) n++;
      });
      const sc = n / Math.max(w.size, v.size);
      if (sc >= 0.6 && (!top || sc > top.sc)) top = { sc, line: q, j: c.j };
    }
  }
  return top ? { line: top.line, j: top.j, al } : null;
}
/* primeira linha do trecho que difere do arquivo, a partir do ponto achado */
function firstDiff(sl, an) {
  const st = an.line - an.j;
  for (let k = 0; k < an.al.length; k++) {
    if (st + k < 0) continue;
    const r = sl[st + k];
    if (r === undefined) return { n: k + 1, esp: an.al[k], real: null, ln: st + k + 1 };
    if (r.trim() !== an.al[k].trim()) return { n: k + 1, esp: an.al[k], real: r, ln: st + k + 1 };
  }
  return null;
}
/* situação de UMA alteração contra o arquivo: ok, vazio, varias (com as linhas) ou nao */
function pairStat(src, p) {
  const a = p.a;
  if (!a.trim()) return { kind: 'vazio' };
  const c = src.split(a).length - 1;
  if (c === 1) return { kind: 'ok' };
  if (c > 1) {
    const ls = [];
    let q = -1;
    while (ls.length < 5 && (q = src.indexOf(a, q + 1)) >= 0)
      ls.push(src.slice(0, q).split('\n').length);
    return { kind: 'varias', n: c, lines: ls };
  }
  const sl = src.split('\n'),
    h = findFuzzy(sl, a);
  if (h.length === 1) return { kind: 'ok' };
  if (h.length > 1) return { kind: 'varias', n: h.length, lines: h.slice(0, 5).map(x => x[0] + 1) };
  return { kind: 'nao' };
}
/* confere todas as alterações (cada uma contra o arquivo original) e explica as que falham; r = erro do applyPairs */
function diagPatch(src, pairs, r) {
  const sl = src.split('\n'),
    items = [],
    okI = [];
  pairs.forEach((p, q) => {
    const st = pairStat(src, p);
    if (st.kind === 'ok') {
      okI.push(q + 1);
      return;
    }
    const it = { i: q + 1, kind: st.kind, n: st.n, lines: st.lines, p };
    if (st.kind === 'nao') {
      it.an = anchorOf(sl, p.a);
      it.df = it.an ? firstDiff(sl, it.an) : null;
    }
    items.push(it);
  });
  if (!items.length && r && r.i != null) {
    const q = r.i;
    items.push({ i: q + 1, kind: 'seq', p: pairs[q] });
    const x = okI.indexOf(q + 1);
    if (x >= 0) okI.splice(x, 1);
  }
  return { items, okI, sl };
}
function motivoTxt(it) {
  const k = 'Alteração ' + it.i + ': ';
  if (it.kind === 'vazio') return k + 'o trecho BUSCAR veio vazio.';
  if (it.kind === 'varias')
    return (
      k +
      'o trecho BUSCAR aparece ' +
      it.n +
      ' vezes no arquivo (linhas ' +
      it.lines.join(', ') +
      (it.n > it.lines.length ? '…' : '') +
      '); precisa ser único.'
    );
  if (it.kind === 'seq')
    return k + 'não bateu depois de aplicar as alterações anteriores do mesmo bloco.';
  if (!it.an)
    return (
      k +
      'nenhuma linha do trecho foi encontrada no arquivo. A IA pode ter usado uma versão antiga do arquivo ou inventado o trecho.'
    );
  if (!it.df)
    return k + 'o trecho não existe igual no arquivo (perto da linha ' + (it.an.line + 1) + ').';
  return (
    k +
    'o trecho não existe igual no arquivo. Perto da linha ' +
    it.df.ln +
    ' do arquivo, a linha ' +
    it.df.n +
    ' do trecho difere: a IA escreveu «' +
    clip(it.df.esp) +
    '» e ' +
    (it.df.real === null ? 'o arquivo acaba antes.' : 'o arquivo tem «' + clip(it.df.real) + '».')
  );
}
/* janelas de linhas reais ao redor de cada alteração que falhou (juntando as que se sobrepõem) */
function winRanges(d, lvl) {
  const sl = d.sl,
    R = [];
  for (const it of d.items) {
    const hl = Math.min(40, String(it.p.a).split('\n').length);
    if (it.kind === 'varias') {
      for (const ln of it.lines.slice(0, 3)) {
        const q = ln - 1;
        R.push([q - PVPAD[lvl - 1], q + hl + PVPAD[lvl - 1]]);
      }
    } else if (it.kind === 'nao' && it.an) {
      const st = it.an.line - it.an.j;
      R.push([st - PPAD[lvl - 1], st + it.an.al.length + PPAD[lvl - 1]]);
    } else R.push([0, 2 * PPAD[lvl - 1] + 10]);
  }
  R.sort((x, y) => x[0] - y[0]);
  const M = [];
  for (const r of R) {
    const a = Math.max(0, r[0]),
      b = Math.min(sl.length - 1, r[1]);
    if (b < a) continue;
    const l = M[M.length - 1];
    if (l && a <= l[1] + 1) l[1] = Math.max(l[1], b);
    else M.push([a, b]);
  }
  return M;
}
/* encolhe a janela até caber no limite de caracteres, tirando do lado mais longe do centro */
function cutWin(sl, f, t, cap) {
  const c = Math.floor((f + t) / 2);
  while (t > f && sl.slice(f, t + 1).join('\n').length > cap) {
    if (c - f > t - c) f++;
    else t--;
  }
  return [f, t];
}
function fixMsg(path, m, src, pairs, lvl, d, key) {
  if (!src || !d)
    return {
      key,
      show: 'Pedir os trechos de novo (' + path + ')',
      text:
        'A alteração em ' +
        path +
        ' não pôde ser aplicada: ' +
        m +
        '\nSe o arquivo ainda não existe na branch, entregue-o COMPLETO em um bloco ```file:' +
        path +
        '. Se existe, reenvie SÓ os blocos ```patch:' +
        path +
        ' corrigidos, com o BUSCAR copiado exatamente do arquivo.'
    };
  const lim = ctxLim(),
    mot = d.items
      .map(motivoTxt)
      .map(x => '- ' + x)
      .join('\n');
  const bate = d.okI.length
    ? '\n' +
      (d.okI.length > 1
        ? 'As alterações ' + d.okI.join(', ') + ' batem'
        : 'A alteração ' + d.okI[0] + ' bate') +
      ' com o arquivo: repita-' +
      (d.okI.length > 1 ? 'as' : 'a') +
      ' exatamente como está' +
      (d.okI.length > 1 ? 'm' : '') +
      '.'
    : '';
  const head =
    'A alteração em ' +
    path +
    ' não pôde ser aplicada (tentativa ' +
    lvl +
    ' de 3). Motivo:\n' +
    mot +
    bate;
  if (lvl >= 3)
    return {
      key,
      show: 'Pedir o arquivo inteiro (' + path + ')',
      text:
        head +
        '\n\nOs trechos não bateram nas tentativas anteriores. Entregue agora o arquivo COMPLETO em um bloco ```file:' +
        path +
        ', já com todas as alterações pedidas, copiando o restante exatamente como está na branch.'
    };
  const R = winRanges(d, lvl),
    cap = Math.floor(Math.min(PCAP[lvl - 1], lim / 4) / Math.max(1, R.length));
  const win = R.map(([f, t]) => {
    [f, t] = cutWin(d.sl, f, t, cap);
    return (
      '\n\nTexto real do arquivo, linhas ' +
      (f + 1) +
      ' a ' +
      (t + 1) +
      ' (copie o BUSCAR daqui):\n```\n' +
      d.sl
        .slice(f, t + 1)
        .join('\n')
        .slice(0, cap) +
      '\n```'
    );
  }).join('');
  return {
    key,
    show: 'Pedir os trechos de novo (' + path + ' · tentativa ' + lvl + ')',
    text:
      head +
      '\n\nReenvie UM bloco ```patch:' +
      path +
      [
        ' com TODAS as alterações (as que já batem, iguais; as que falharam, corrigidas), sem reescrever o arquivo inteiro. ',
        'O BUSCAR precisa ser copiado exatamente do texto real abaixo, com os mesmos espaços e recuos, e aparecer uma única vez no arquivo (inclua linhas vizinhas se precisar).'
      ].join('') +
      win
  };
}
/* texto e botão do card quando o patch não bate */
function failHtml(m, src, d, lvl, big, k) {
  if (!src || !d)
    return html`<span style="color:var(--danger)">${m}</span><button class="btn ai" data-pa="again" data-k="${k}">${ic('atualizar')} Pedir os trechos de novo</button>`;
  const mot = d.items.map((it, n) => html`${n ? html`<br>` : ''}• ${motivoTxt(it)}`);
  const bate = d.okI.length
    ? html`<div class="hint">${d.okI.length > 1 ? 'Batem sem problema: alterações ' : 'Bate sem problema: alteração '}${d.okI.join(', ')}.</div>`
    : '';
  const nx =
    lvl === 1
      ? 'vou mandar à IA o texto real de ±' +
        PPAD[0] +
        ' linhas ao redor e pedir só os blocos corrigidos.'
      : lvl === 2
        ? 'vou mandar à IA o texto real de ±' +
          PPAD[1] +
          ' linhas ao redor e pedir só os blocos corrigidos.'
        : 'vou pedir o arquivo inteiro, porque os trechos não deram certo.';
  const lb =
    lvl === 1
      ? html`${ic('atualizar')} Pedir os trechos de novo`
      : lvl === 2
        ? html`${ic('atualizar')} Pedir de novo, com mais contexto`
        : html`${ic('arquivo')} Pedir o arquivo inteiro`;
  return juntaHtml(
    html`<span style="color:var(--danger)"><b>Não consegui aplicar a alteração.</b></span><div class="hint" style="color:var(--danger)">`,
    html`${mot}</div>${bate}<div class="hint">Tentativa ${lvl} de 3: ao tocar no botão, ${nx}${big && lvl === 2 ? ' Se falhar de novo, use ⋯ → 📝 Editar na mão (o arquivo passa do limite de contexto, então não dá para pedir inteiro).' : ''}</div>`,
    html`<button class="btn ai" data-pa="again" data-k="${k}">${lb}</button>`
  );
}
document.addEventListener('click', e => {
  const b = /** @type {HTMLButtonElement} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-pa="again"]')
  );
  if (!b) return;
  const f = PFIX[b.dataset.k];
  if (!f) return toast('Toque em Preparar alteração de novo.');
  if (estado.busy) return toast('Espere a IA terminar a resposta atual.');
  if (f.key) PTRY[f.key] = (PTRY[f.key] || 0) + 1;
  b.disabled = true;
  abreAba('chat');
  send(f.text, f.show);
});
async function preparePatch(k, btn) {
  const c = estado.cards[k];
  if (!c || !c.pairs) return;
  if (estado.busy) return toast('Espere a IA terminar a resposta atual.');
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (btn) btn.disabled = true;
  const tid = (estado.chat[parseInt(k, 10)] || {})
    .tid; /* a chave do card é <índice da mensagem>_<n> */
  const key = estado.repo + '|' + estado.branch + '|' + c.path;
  const bad = (m, src, r) => {
    telMark(tid, { pa: 'falhou' });
    const lim = ctxLim(),
      big = !!src && src.length > lim,
      lvl = src ? Math.min((PTRY[key] || 0) + 1, big ? 2 : 3) : 0,
      d = src ? diagPatch(src, c.pairs, r) : null;
    PFIX[k] = fixMsg(c.path, m, src, c.pairs, lvl, d, key);
    mostraStatusCard(k, failHtml(m, src, d, lvl, big, k));
  };
  try {
    mostraStatusCard(k, 'Lendo ' + c.path + '…');
    let src;
    try {
      src = await readFile(String(c.path));
    } catch (e) {
      if (/not found/i.test(e.message))
        return bad('O arquivo ' + c.path + ' não existe na branch ' + estado.branch + '.');
      throw e;
    }
    const r = applyPairs(src, c.pairs);
    if (r.err) return bad(r.err, src, r);
    if (r.code === src) return mostraStatusCard(k, 'Essa alteração não muda nada no arquivo.');
    delete PTRY[key];
    patchesPreparados[k] = { sig: assinaturaPatch(c.path, c.pairs), code: r.code };
    estado.statusCards[k] = '';
    {
      const x = tid && estado.telemetria.find(z => z.id === tid);
      if (x && x.pa !== 'falhou') telMark(tid, { pa: 'ok' });
    }
    const el = document.getElementById('pc-' + k);
    if (el) el.outerHTML = patchCard(k, c.path, c.pairs);
  } catch (e) {
    mostraStatusCard(k, html`<span style="color:var(--danger)">${e.message}</span>`);
  } finally {
    if (btn) btn.disabled = false;
  }
}

export {
  PFIX,
  PTRY,
  PPAD,
  PVPAD,
  PCAP,
  clip,
  anchorOf,
  firstDiff,
  pairStat,
  diagPatch,
  motivoTxt,
  winRanges,
  cutWin,
  fixMsg,
  failHtml,
  preparePatch
};
