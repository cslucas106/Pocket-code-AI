/* Markdown: transforma o texto da IA em HTML, com os cards de arquivo, patch, repo e tarefas. */
/* Markdown */
import { $, blocos, bruto, esc, estado, html, juntaHtml } from './base.js';
import { avisoSens } from './avisos-sensiveis.js';
import { memCard, repoCard } from './cards-repo-projeto.js';
import { ultimaRespostaIa } from './chat-render.js';
import { contLive } from './continuar-desfazer.js';
import { ATEHOLD, HOLD, projCard } from './entrega-projeto.js';
import { tarefasCard } from './ate-terminar.js';
import { buscarCard, lerCard } from './leitura-auto.js';
import { parsePatch, patchCard } from './patch.js';
/* o texto é escapado ANTES (esc) e só depois ganha <code>, <b> e links de https: por isso o bruto() é seguro aqui */
const formataTrecho = s =>
  bruto(
    esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(
        /\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener">$1</a>'
      )
  );
const textoParaHtml = s =>
  html`${s.split('\n').map(l => {
    let m;
    if ((m = l.match(/^#{1,6}\s+(.*)/))) return html`<h4>${formataTrecho(m[1])}</h4>`;
    if ((m = l.match(/^\s*[-*]\s+(.*)/))) return html`<div>• ${formataTrecho(m[1])}</div>`;
    return l.trim() ? html`<p>${formataTrecho(l)}</p>` : '';
  })}`;
/* Blocos que abrem e fecham dentro do chat (<details data-w>): 💭 raciocínio da IA e, enquanto a resposta chega, o código sendo escrito.
   O chat é redesenhado o tempo todo (a cada pedaço da resposta), então quais estão abertos fica em ABRE (evento toggle em #msgs). */
const ABRE = new Set();
$('#msgs').addEventListener(
  'toggle',
  e => {
    const w = e.target.dataset && e.target.dataset.w;
    if (!w) return;
    if (e.target.open) ABRE.add(w);
    else ABRE.delete(w);
  },
  true
);
const abre = w => (ABRE.has(w) ? html` open` : '');
const palavras = s => (String(s).match(/\S+/g) || []).length;
/* bloco do raciocínio. ativo = ainda pensando (seg = segundos, opcional) */
function pensou(th, ativo, w, seg) {
  if (!th || !String(th).trim())
    return ativo
      ? html`<div class="pens ativo"><span class="pens-s">💭 Pensando…${seg != null ? ' ' + seg + 's' : ''}</span></div>`
      : '';
  return juntaHtml(
    html`<details class="pens${ativo ? ' ativo' : ''}" data-w="${w}"${abre(w)}><summary class="pens-s">`,
    html`${ativo ? '💭 Pensando…' + (seg != null ? ' ' + seg + 's' : '') : '💭 Raciocínio'} <small>`,
    html`${palavras(th)} palavras · toque para ${ativo ? 'acompanhar' : 'ver'}</small></summary>`,
    html`<div class="pens-t">${String(th).trim()}</div></details>`
  );
}
/* código enquanto a resposta chega: uma linha que abre (o último bloco, ainda sendo escrito, mostra as linhas finais ao vivo) */
function escrevendo(nome, code, ativo, w) {
  const ls = code.split('\n'),
    n = ls.length,
    pv = ls.slice(-80).join('\n');
  return juntaHtml(
    html`<details class="esc${ativo ? ' ativo' : ''}" data-w="${w}"${abre(w)}><summary>`,
    html`${ativo ? '✍️ Escrevendo' : '✔️'} <b>${nome}</b>${ativo ? '…' : ''} <small>`,
    html`${n} linha${n === 1 ? '' : 's'}</small></summary><pre>${n > 80 ? '…\n' : ''}${pv}</pre>`,
    html`</details>`
  );
}
function markdownParaHtml(t, mi) {
  t = String(t || '');
  let pre = '';
  const vivo = mi === 'live';
  /* <think> no começo (mensagem antiga ou resposta chegando): vira o bloco 💭 */
  const tk =
    /^\s*<think>([\s\S]*?)(<\/think>\s*|$)/i.exec(t) ||
    (i =>
      i > 0 && !t.slice(0, i).includes('<think>')
        ? [t.slice(0, i + 8), t.slice(0, i), '</think>']
        : null)(t.indexOf('</think>'));
  if (tk) {
    pre = pensou(tk[1], vivo && !tk[2], vivo ? 'live-th' : 'th-' + mi);
    t = t.slice(tk[0].length);
  }
  /* chegando: fecha o bloco de código aberto e lembra que ele ainda está sendo escrito */
  const ks = blocos(t),
    aberto = vivo && ks.length > 0 && !ks[ks.length - 1].ok;
  /* a IA às vezes repete a lista de tarefas fora do bloco: essas linhas soltas ([x] …) somem quando há o card 📋 */
  const semLista = /```tarefas/i.test(t)
    ? s => s.replace(/^[ \t]*(?:[-*][ \t]*)?\[[ xX>~✓✔]?\][ \t]+.*(?:\n|$)/gm, '')
    : s => s;
  const out = [pre];
  let last = 0,
    n = 0,
    files = [],
    am = typeof mi === 'number' && estado.chat[mi] && estado.chat[mi].ate,
    hold = mi === 'live' || (contLive && mi === ultimaRespostaIa) || (am ? ATEHOLD : false),
    grp = !estado.free && ks.filter(k => /^file:/i.test(k.info)).length > 1;
  for (let bi = 0; bi < ks.length; bi++) {
    const k = ks[bi];
    out.push(textoParaHtml(semLista(t.slice(last, k.a))));
    last = k.b;
    const info = k.info,
      code = k.code.replace(/\n$/, '');
    /* resposta salva que acabou dentro deste bloco (cortada): mostra o código, sem botões de commit */
    if (!vivo && !k.ok && !/^(tarefas|ler|buscar)$/i.test(info)) {
      estado.blocosCodigo.push(code);
      out.push(
        html`<div class="cb"><div><span>${info || 'código'} · ✂️ incompleto (a resposta foi cortada)</span>`,
        html`<button class="cpy" data-a="copy" data-n="${estado.blocosCodigo.length - 1}">Copiar</button>`,
        html`</div><pre>${code}</pre></div>`
      );
      continue;
    }
    if (vivo) {
      const ult = aberto && bi === ks.length - 1,
        tipo = ((info.match(/^(file|patch|repo):/i) || [])[1] || '').toLowerCase(),
        nome = info.replace(/^(file|patch|repo):/i, '').trim() || 'código';
      /* recolhe: o bloco ainda sendo escrito, código solto e arquivos de projeto (vários file:); arquivo único já terminado mostra o card normal com ⏳ */
      if (
        !/^(ler|buscar|projeto|tarefas)$/i.test(info) &&
        (ult || !tipo || (tipo === 'file' && grp))
      ) {
        out.push(escrevendo(nome, code, ult, 'live-' + n));
        n++;
        continue;
      }
    }
    if (!estado.free && /^tarefas$/i.test(info)) {
      out.push(tarefasCard(code));
      continue;
    }
    if (!estado.free && /^repo:/i.test(info)) {
      out.push(repoCard(mi + '_' + n++, info.slice(5).trim(), code, hold === true));
      continue;
    }
    if (!estado.free && /^ler$/i.test(info)) {
      out.push(lerCard(code));
      continue;
    }
    if (!estado.free && /^buscar$/i.test(info)) {
      out.push(buscarCard(code));
      continue;
    }
    if (!estado.free && /^projeto$/i.test(info)) {
      out.push(memCard(mi + '_' + n++, code, hold === true));
      continue;
    }
    if (!estado.free && /^patch:/i.test(info)) {
      out.push(
        patchCard(
          mi + '_' + n++,
          info.slice(6).trim().replace(/^\/+/, ''),
          parsePatch(code),
          code,
          hold
        )
      );
      continue;
    }
    if (!estado.free && /^file:/i.test(info)) {
      const path = info.slice(5).trim().replace(/^\/+/, '');
      if (grp) {
        files.push({ path, code });
        continue;
      }
      const key = mi + '_' + n++;
      estado.cards[key] = { path, code };
      const ls = code.split('\n'),
        pv = ls.slice(0, 14).join('\n') + (ls.length > 14 ? '\n…' : '');
      /* botões do card: 👁 só para HTML/CSS/JS; hold = resposta ainda chegando (true: ⏳; texto: no lugar dos botões) */
      const botaoPrevia = /\.(html?|css|m?js)$/i.test(path)
        ? html`<button class="btn ai" data-a="prev" data-k="${key}">👁 Ver prévia</button>`
        : '';
      const botoes =
        hold ||
        juntaHtml(
          html`<button class="btn gh2" data-a="diff" data-k="${key}">🔍 Ver mudanças</button>`,
          html`<button class="btn gh" data-a="commit" data-k="${key}">Fazer Commit na Branch</button>`,
          html`<button class="btn gh2" data-a="pr" data-k="${key}">Criar Branch + Abrir PR</button>`
        );
      out.push(
        html`<div class="card"><div class="cp">${path}</div><pre>${pv}</pre>`,
        avisoSens([path]),
        html`<div class="st" id="s-${key}">${estado.statusCards[key] || ''}</div>`,
        hold === true ? HOLD : juntaHtml(botaoPrevia, botoes),
        html`</div>`
      );
    } else {
      estado.blocosCodigo.push(code);
      const pv =
        !hold &&
        (/^(html?|file:.*\.html?)$/i.test(info) || /^\s*(<!doctype html|<html[\s>])/i.test(code));
      out.push(
        html`<div class="cb"><div><span>${info || 'código'}</span><button class="cpy" data-a="copy" data-n="${estado.blocosCodigo.length - 1}">`,
        html`Copiar</button></div><pre>${code}</pre>${pv ? html`<button class="btn ai" data-a="cprev" data-n="${estado.blocosCodigo.length - 1}">👁 Ver prévia</button>` : ''}</div>`
      );
    }
  }
  out.push(textoParaHtml(semLista(t.slice(last))), files.length ? projCard(files, mi, hold) : '');
  return juntaHtml(...out);
}
function scrollEnd() {
  const m = $('#msgs');
  m.scrollTop = m.scrollHeight;
}

export { ABRE, pensou, escrevendo, formataTrecho, textoParaHtml, markdownParaHtml, scrollEnd };
