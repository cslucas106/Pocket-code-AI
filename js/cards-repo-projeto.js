/* Cards de memória do projeto (PROJETO.md) e de criação de repositório pela IA. */
/* Criar repositório pedindo à IA */
/* Card da memória do projeto: só Pull Request (nunca commit direto). Reaproveita commitDoCard(k,'pr') e showDiff(k) */
import { estado, exitFree, gh, html, juntaHtml, loadTree, salvar, toast } from './base.js';
import { ic } from './icones.js';
import { mostraStatusCard } from './commit-pr.js';
import { HOLD } from './entrega-projeto.js';
import { swChat } from './chat-envio.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
function memCard(key, code, h) {
  if (h) return html`<div class="card"><div class="cp">📝 PROJETO.md</div>${HOLD}</div>`;
  if (!code.trim())
    return html`<div class="card"><div class="cp">📝 PROJETO.md</div><div class="st">Bloco vazio: nada para atualizar.</div></div>`;
  estado.cards[key] = { path: 'PROJETO.md', code };
  const ls = code.split('\n'),
    pv = ls.slice(0, 14).join('\n') + (ls.length > 14 ? '\n…' : '');
  return juntaHtml(
    html`<div class="card"><div class="cp">📝 Memória do projeto · PROJETO.md</div><pre>${pv}</pre>`,
    html`<div class="st" id="s-${key}">${estado.statusCards[key] || ''}</div><button class="btn gh2" data-a="diff" data-k="${key}">`,
    html`${ic('busca')} Ver mudanças</button><button class="btn gh" data-a="pr" data-k="${key}">Abrir Pull Request</button>`,
    html`</div>`
  );
}
function repoCard(key, name, desc, h) {
  const nm = String(name)
    .replace(/[^\w.-]/g, '-')
    .replace(/^[-.]+/, '')
    .replace(/[-.]+$/, '')
    .slice(0, 100);
  if (!nm) {
    estado.cards[key] = {};
    return html`<div class="card"><div class="cp">📁 Novo repositório</div><div class="st">A IA não informou um nome válido.</div></div>`;
  }
  estado.cards[key] = {
    rn: nm,
    rd: String(desc || '')
      .trim()
      .slice(0, 300)
  };
  return juntaHtml(
    html`<div class="card"><div class="cp">📁 Novo repositório · ${nm}</div>`,
    estado.cards[key].rd ? html`<div class="st">${estado.cards[key].rd}</div>` : '',
    html`<div class="st" id="s-${key}">${estado.statusCards[key] || ''}</div>`,
    h
      ? HOLD
      : juntaHtml(
          html`<button class="btn gh" data-a="mkrepo" data-k="${key}" data-v="pub">Criar público (permite GitHub Pages)</button>`,
          html`<button class="btn gh2" data-a="mkrepo" data-k="${key}" data-v="priv">Criar privado</button>`
        ),
    html`</div>`
  );
}
async function mkRepo(k, priv) {
  const c = estado.cards[k];
  if (!c || !c.rn) return;
  if (estado.busy) return toast('Espere a IA terminar antes de criar o repositório.');
  const btns = /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll(`[data-k="${k}"]`)
  );
  btns.forEach(b => (b.disabled = true));
  let ok = false;
  try {
    mostraStatusCard(k, 'Criando…');
    const r = await (
      await gh('/user/repos', {
        method: 'POST',
        body: JSON.stringify({
          name: c.rn,
          private: !!priv,
          auto_init: true,
          ...(c.rd ? { description: c.rd } : {})
        })
      })
    ).json();
    ok = true;
    mostraStatusCard(
      k,
      html`<span style="color:var(--brand)">Criado:</span> <code>${r.full_name}</code> (${r.private ? 'privado' : 'público'})<button class="btn gh" data-a="openrepo" data-r="${r.full_name}" data-b="${r.default_branch || 'main'}">Abrir este repositório</button>`
    );
  } catch (e) {
    const m = /not accessible|forbidden|403/i.test(e.message)
      ? 'O token do GitHub não tem permissão para criar repositórios: dê a ele a permissão Repository creation (leitura e escrita) e acesso a All repositories. Veja o GUIA-COMPLETO (seção Token do GitHub).'
      : /creation failed|already|422/i.test(e.message)
        ? 'Não deu para criar: talvez já exista um repositório com esse nome.'
        : e.message;
    mostraStatusCard(k, html`<span style="color:var(--danger)">${m}</span>`);
  }
  if (!ok) btns.forEach(b => (b.disabled = false));
}
function openRepo(r, b) {
  if (!r) return;
  if (estado.busy) return toast('Espere a IA terminar antes de trocar de repositório.');
  estado.repo = r;
  estado.branch = b || 'main';
  salvar('repo', estado.repo);
  salvar('branch', estado.branch);
  estado.ctx = [];
  salvar('ctx', estado.ctx);
  exitFree();
  swChat();
  desenhaCabecalho();
  loadTree();
  toast('Repositório aberto: ' + estado.repo);
}

export { memCard, repoCard, mkRepo, openRepo };
