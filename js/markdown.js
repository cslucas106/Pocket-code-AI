/* Markdown: transforma o texto da IA em HTML, com os cards de arquivo, patch, repo e tarefas. */
/* Markdown */
import { $, blocos, bruto, esc, estado, html, juntaHtml } from './base.js';
import { ic } from './icones.js';
import { avisoSens } from './avisos-sensiveis.js';
import { memCard, repoCard } from './cards-repo-projeto.js';
import { ultimaRespostaIa } from './chat-render.js';
import { contLive } from './continuar-desfazer.js';
import { ATEHOLD, HOLD, projCard } from './entrega-projeto.js';
import { tarefasCard } from './ate-terminar.js';
import { buscarCard, lerCard } from './leitura-auto.js';
import { skillLerCard, skillNovaCard } from './minhas-skills.js';
import { missaoCard } from './missao.js';
import { parsePatch, patchCard } from './patch.js';
import { parseApiProposal } from './apis-descoberta.js';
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
/* Bloco de código comum (fora dos cards de arquivo): ⬇️ Baixar (só no Chat livre, onde não tem commit) e Copiar no topo;
   com mais de LINHAS_RECOLHE linhas ele aparece recolhido, com "Mostrar tudo" embaixo; 👁 Abrir prévia (HTML) fica no pé do bloco. Os abertos ficam em CB_ABERTO (o chat é redesenhado o tempo todo). */
const LINHAS_RECOLHE = 8;
const CB_ABERTO = new Set();
/* extensão do arquivo baixado: pelo nome no info ("index.html", "html:jogo.html"), pela linguagem ou pelo começo do código */
const EXT = {
  html: 'html',
  htm: 'html',
  css: 'css',
  js: 'js',
  javascript: 'js',
  jsx: 'jsx',
  mjs: 'mjs',
  ts: 'ts',
  typescript: 'ts',
  tsx: 'tsx',
  json: 'json',
  py: 'py',
  python: 'py',
  sh: 'sh',
  bash: 'sh',
  shell: 'sh',
  zsh: 'sh',
  md: 'md',
  markdown: 'md',
  java: 'java',
  kotlin: 'kt',
  kt: 'kt',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cs: 'cs',
  csharp: 'cs',
  go: 'go',
  rust: 'rs',
  rs: 'rs',
  php: 'php',
  rb: 'rb',
  ruby: 'rb',
  sql: 'sql',
  xml: 'xml',
  svg: 'svg',
  yaml: 'yml',
  yml: 'yml',
  csv: 'csv',
  lua: 'lua',
  swift: 'swift',
  dart: 'dart',
  toml: 'toml',
  ini: 'ini',
  txt: 'txt',
  text: 'txt'
};
function nomeDoBloco(info, code, n) {
  const i = String(info || '').trim();
  const nome = /([\w.-]+\.[a-z0-9]{1,8})$/i.exec(i.replace(/^[a-z]+:/i, ''));
  if (nome) return nome[1];
  const ext =
    EXT[i.toLowerCase()] ||
    (/^\s*(<!doctype html|<html[\s>])/i.test(code)
      ? 'html'
      : /^\s*[{[]/.test(code)
        ? 'json'
        : 'txt');
  return 'codigo-' + (n + 1) + '.' + ext;
}
function blocoCodigo(info, code, nb, chave, hold) {
  const pv =
    !hold &&
    (/^(html?|file:.*\.html?)$/i.test(info) || /^\s*(<!doctype html|<html[\s>])/i.test(code));
  const linhas = code.split('\n').length,
    longo = linhas > LINHAS_RECOLHE,
    aberto = CB_ABERTO.has(chave);
  return juntaHtml(
    html`<div class="cb"><div><span>${info || 'código'}</span><span class="cbb">`,
    estado.free
      ? html`<button class="cpy" data-a="cbdl" data-n="${nb}" data-f="${nomeDoBloco(info, code, nb)}">⬇️ Baixar</button>`
      : '',
    html`<button class="cpy" data-a="copy" data-n="${nb}">Copiar</button></span></div>`,
    html`<pre${longo && !aberto ? html` class="rec"` : ''}>${code}</pre>`,
    longo
      ? html`<button class="cbmais" data-a="cbtog" data-w="${chave}" data-l="${linhas}" aria-expanded="${aberto}">${aberto ? 'Recolher ▲' : 'Mostrar tudo (' + linhas + ' linhas) ▼'}</button>`
      : '',
    pv
      ? html`<button class="cbprev" data-a="cprev" data-n="${nb}">${ic('olho')} Abrir prévia</button>`
      : '',
    html`</div>`
  );
}
/* abre/fecha um bloco recolhido sem redesenhar o chat (não pula a rolagem) */
function alternaBloco(b) {
  const w = b.dataset.w,
    pre = b.parentElement && b.parentElement.querySelector('pre');
  if (!w || !pre) return;
  const abrir = !CB_ABERTO.has(w);
  if (abrir) CB_ABERTO.add(w);
  else CB_ABERTO.delete(w);
  pre.classList.toggle('rec', !abrir);
  b.setAttribute('aria-expanded', String(abrir));
  b.textContent = abrir ? 'Recolher ▲' : 'Mostrar tudo (' + b.dataset.l + ' linhas) ▼';
  if (!abrir) b.parentElement.scrollIntoView({ block: 'nearest' });
}
/* Proposta estruturada: apenas leitura; não conecta nem concede permissões. */
function apiProposalCard(raw) {
  const p = parseApiProposal(raw);
  if (!p) return null;
  const lista = (xs, vazio) =>
    xs.length ? html`<ul>${xs.map(x => html`<li>${x}</li>`)}</ul>` : html`<p>${vazio}</p>`;
  const opcoes = p.opcoes.map(
    op => html`
    <section class="hint">
      <b>${op.nome}</b>
      <p>${op.documentacaoStatus === 'verificada' ? 'Documentação verificada no contexto' : 'Documentação ainda não verificada'}</p>
      ${op.documentacao ? html`<p><a href="${op.documentacao}" target="_blank" rel="noopener noreferrer">Documentação oficial informada</a></p>` : html`<p>Link oficial ainda não identificado.</p>`}
      <p><b>Capacidades:</b> ${op.capacidades.join('; ')}</p>
      <p><b>Autenticação:</b> ${op.autenticacao}</p>
      <p><b>Custos:</b> ${op.custos}</p>
      <p><b>Limites:</b> ${op.limites}</p>
      <p><b>Dados:</b> ${op.dados}</p>
    </section>`
  );
  return html`
    <div class="card api-card">
      <div class="cp">🔎 Proposta de API · revisão necessária</div>
      <div class="st"><b>Necessidade:</b> ${p.necessidade}</div>
      <div class="st"><b>Categoria:</b> ${p.categoria}</div>
      <div class="st"><b>Opções avaliadas:</b> ${opcoes}</div>
      <div class="st"><b>Recomendação:</b> ${p.recomendacao}</div>
      <div class="st"><b>Justificativa:</b> ${p.justificativa}</div>
      <div class="st"><b>Permissões mínimas:</b> ${lista(p.permissoes, 'Nenhuma permissão especificada.')}</div>
      <div class="st"><b>Riscos:</b> ${lista(p.riscos, 'Nenhum risco informado.')}</div>
      <div class="st"><b>Pendências:</b> ${lista(p.pendencias, 'Nenhuma pendência informada.')}</div>
      <div class="st"><b>Confiança:</b> ${p.confianca}</div>
      <div class="hint">Esta é apenas uma recomendação. Nenhum serviço foi conectado, nenhuma credencial foi solicitada e nenhuma permissão foi concedida. Revise as fontes e decida no chat.</div>
    </div>`;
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
    grp = !estado.free && ks.filter(k => /^file:/i.test(k.info)).length > 1,
    cb = 0;
  for (let bi = 0; bi < ks.length; bi++) {
    const k = ks[bi];
    out.push(textoParaHtml(semLista(t.slice(last, k.a))));
    last = k.b;
    const info = k.info,
      code = k.code.replace(/\n$/, '');
    /* resposta salva que acabou dentro deste bloco (cortada): mostra o código, sem botões de commit */
    if (!vivo && !k.ok && !/^(tarefas|ler|buscar|skill)$/i.test(info)) {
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
        !/^(ler|buscar|projeto|tarefas|missao|skill)$/i.test(info) &&
        (ult || !tipo || (tipo === 'file' && grp))
      ) {
        out.push(escrevendo(nome, code, ult, 'live-' + n));
        n++;
        continue;
      }
    }
    /* 📚 minhas skills: valem em todos os modos (também no Chat livre) */
    if (/^skill$/i.test(info)) {
      out.push(skillLerCard(code));
      continue;
    }
    const somentePlano = Number.isInteger(mi) && estado.chat[mi]?.missaoPlano;
    if (somentePlano && /^(file:|patch:|repo:|skill-nova:|projeto$)/i.test(info)) {
      out.push(
        html`<div class="hint">A fase de planejamento não aceita alterações. Revise o plano e aprove-o antes de executar.</div>`
      );
      continue;
    }
    if (/^skill-nova:/i.test(info)) {
      const key = mi + '_' + n++,
        path = info.slice(11).trim().replace(/^\/+/, '');
      estado.cards[key] = { skill: path, code };
      out.push(skillNovaCard(key, path, !!hold));
      continue;
    }
    if (!estado.free && /^api-proposta$/i.test(info)) {
      const card = apiProposalCard(code);
      if (card) {
        out.push(card);
        continue;
      }
    }
    if (!estado.free && /^missao$/i.test(info)) {
      out.push(missaoCard(code, mi));
      continue;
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
        ? html`<button class="btn gh2" data-a="prev" data-k="${key}">${ic('olho')} Ver prévia</button>`
        : '';
      const botoes =
        hold ||
        juntaHtml(
          html`<button class="btn gh2" data-a="diff" data-k="${key}">${ic('busca')} Ver mudanças</button>`,
          html`<button class="btn gh" data-a="commit" data-k="${key}">Fazer Commit na Branch</button>`,
          html`<button class="btn gh2" data-a="pr" data-k="${key}">${ic('trocar')} Branch + PR</button>`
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
      out.push(
        blocoCodigo(info, code, estado.blocosCodigo.length - 1, 'cb-' + mi + '-' + cb++, hold)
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

export {
  ABRE,
  CB_ABERTO,
  LINHAS_RECOLHE,
  pensou,
  escrevendo,
  formataTrecho,
  textoParaHtml,
  markdownParaHtml,
  nomeDoBloco,
  blocoCodigo,
  alternaBloco,
  scrollEnd
};
