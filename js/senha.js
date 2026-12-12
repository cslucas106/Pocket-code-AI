/* Senha do app: login por cookie. A senha só viaja uma vez (POST /api/login); o servidor devolve uma sessão protegida (HttpOnly, que o JavaScript não lê)
   e a senha não fica guardada no aparelho. Quem tinha a senha antiga salva (localStorage 'pw') é migrado sozinho: ela é usada uma vez e apagada. */
/* janela de senha (campo de senha com "mostrar"); devolve o texto ou null se cancelar */
import {
  cabecalhosApp,
  carregar,
  estado,
  ganchos,
  html,
  juntaHtml,
  loadCfg,
  logErr,
  toast
} from './base.js';
import { pergunta } from './dialogos.js';
function askPw() {
  return new Promise(res => {
    const d = document.createElement('div');
    d.id = 'pwd';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-labelledby', 'pwd-t');
    /* AV-008: tela própria e limpa — texto curto, detalhe técnico recolhido e sem
       Cancelar (sem senha não há para onde ir). */
    d.innerHTML = juntaHtml(
      html`<form id="pwd-f"><b id="pwd-t">Senha do app</b><small>Digite a senha do app para entrar. `,
      html`Sem ela, o app não abre — e ela não fica guardada neste aparelho.</small>`,
      html`<input type="password" id="pwd-i" autocomplete="current-password" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="Senha do app">`,
      html`<p class="warn" id="pwd-erro" role="alert" hidden>Digite a senha para entrar.</p>`,
      html`<label class="pwd-s"><input type="checkbox" id="pwd-v"> Mostrar a senha</label><button class="btn gh" type="submit">Entrar</button>`,
      html`<details class="pwd-ajuda"><summary>Não sei a senha</summary><small>É a mesma do segredo `,
      html`<code>APP_PASSWORD</code> no Cloudflare. Se você não souber qual é, veja o passo de `,
      html`Configuração no GUIA-COMPLETO.md.</small></details></form>`
    );
    document.body.appendChild(d);
    const i = /** @type {HTMLInputElement} */ (d.querySelector('#pwd-i')),
      end = v => {
        d.remove();
        res(v);
      };
    /** @type {HTMLInputElement} */ (d.querySelector('#pwd-v')).onchange = e => {
      i.type = /** @type {HTMLInputElement} */ (e.target).checked ? 'text' : 'password';
    };
    /** @type {HTMLFormElement} */ (d.querySelector('#pwd-f')).onsubmit = e => {
      e.preventDefault();
      const v = i.value.trim();
      if (!v) {
        const erro = /** @type {HTMLElement} */ (d.querySelector('#pwd-erro'));
        if (erro) erro.hidden = false;
        i.focus();
        return;
      }
      end(v);
    };
    setTimeout(() => i.focus(), 50);
  });
}
/* envia a senha ao servidor; devolve {ok} ou {ok:false, st:código, msg} */
async function doLogin(v) {
  try {
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cabecalhosApp() },
      body: JSON.stringify({ password: v })
    });
    if (r.ok) return { ok: true };
    let m = '';
    try {
      m = (await r.json()).error;
    } catch {}
    return { ok: false, st: r.status, msg: m || 'Erro ' + r.status };
  } catch {
    return { ok: false, st: 0, msg: 'Sem conexão com o servidor.' };
  }
}
/* migra a senha antiga (se houver) e, se preciso, pede a senha na janela. Devolve true se entrou.
   Senha errada ou erro passageiro NÃO desiste: pede de novo. Antes, uma tentativa que falhasse
   fechava a janela para sempre (askedPw travava) e o app ficava "sem chave", sem caminho para entrar. */
async function loginFlow() {
  const old = carregar('pw', '');
  if (old) {
    const r = await doLogin(old);
    if (r.ok || r.st === 401)
      try {
        localStorage.removeItem('pw');
      } catch {} /* a senha nunca mais fica guardada */
    if (r.ok) return true;
    if (r.st !== 401) toast(r.msg || 'Não deu para entrar.', 6000);
  }
  for (;;) {
    const v = await askPw();
    if (!v) return false;
    const r = await doLogin(v);
    if (r.ok) return true;
    toast(r.msg || 'Não deu para entrar.', 6000);
  }
}
/* encerra a sessão deste aparelho (apaga o cookie no servidor) */
async function logout() {
  if (
    !(await pergunta(
      'Sair deste aparelho? Para voltar a usar o app você vai precisar digitar a senha de novo.',
      { sim: 'Sair', perigo: true }
    ))
  )
    return;
  try {
    await fetch('/api/logout', { method: 'POST', headers: cabecalhosApp() });
  } catch (e) {
    logErr('sair (logout)', e);
  }
  estado.askedPw = 1;
  loadCfg();
}

/* ---------- Aparelhos conectados (aba Ajustes → Avançado) ----------
   O servidor guarda cada login no KV (sess:<id>) e devolve a lista em GET /api/sessoes. Daqui dá para encerrar um aparelho
   (ex.: celular perdido) ou todos os outros, sem trocar a senha. Sem o KV LOCK no Cloudflare, a lista não existe. */
/** @type {null | {kv: boolean, sessoes: {id: string, criada: number, uso: number, aparelho: string, pais: string, atual: boolean}[], antiga?: boolean, erro?: string}} */
let sessoes = null,
  sessoesCarregando = false;
async function carregaSessoes() {
  if (sessoesCarregando) return;
  sessoesCarregando = true;
  try {
    const r = await fetch('/api/sessoes', { headers: cabecalhosApp() });
    const j = await r.json();
    sessoes = r.ok ? j : { kv: true, sessoes: [], erro: j.error || 'Erro ' + r.status };
  } catch (e) {
    sessoes = { kv: true, sessoes: [], erro: 'Sem conexão com o servidor.' };
  }
  sessoesCarregando = false;
  ganchos.desenhaAjustes();
}
/** "há 5 min", "há 3 h", "há 2 dias" */
function haQuanto(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 90) return 'agora';
  if (s < 5400) return 'há ' + Math.round(s / 60) + ' min';
  if (s < 129600) return 'há ' + Math.round(s / 3600) + ' h';
  return 'há ' + Math.round(s / 86400) + ' dias';
}
/** miolo da seção "Aparelhos conectados" (servidor.sessoes = o Cloudflare tem o KV LOCK) */
function sessoesHtml(temKv) {
  if (!temKv)
    return juntaHtml(
      html`<div class="hint">Para ver e encerrar aparelhos à distância, ligue o KV <code>LOCK</code> no Cloudflare `,
      html`(o mesmo do limite de tentativas; veja o passo 4 da Configuração no guia). Sem ele, a única forma de derrubar `,
      html`um aparelho é trocar a <code>APP_PASSWORD</code> ou o <code>SESSION_SECRET</code>.</div>`
    );
  if (!sessoes) {
    carregaSessoes();
    return html`<div class="hint">Carregando…</div>`;
  }
  if (sessoes.erro)
    return html`<div class="hint" style="color:var(--danger)">${sessoes.erro}</div>`;
  const linhas = (Array.isArray(sessoes.sessoes) ? sessoes.sessoes : [])
    .filter(x => x && typeof x === 'object')
    .map(x =>
      juntaHtml(
        html`<div class="aj-row"><span class="aj-tt"><b>${x.aparelho}${x.atual ? html` <em>este aparelho</em>` : ''}</b>`,
        html`<small>último uso ${haQuanto(x.uso)} · entrou ${haQuanto(x.criada)}${x.pais ? ' · ' + x.pais : ''}</small></span>`,
        x.atual
          ? ''
          : html`<button class="aj-lk aj-ruim" data-a="sessend" data-id="${x.id}">Encerrar</button>`,
        html`</div>`
      )
    );
  const outros = (Array.isArray(sessoes.sessoes) ? sessoes.sessoes : []).filter(
    x => x && typeof x === 'object' && !x.atual
  ).length;
  return juntaHtml(
    linhas.length ? linhas : html`<div class="hint">Nenhuma sessão registrada ainda.</div>`,
    sessoes.antiga
      ? html`<div class="hint">Este aparelho entrou antes da lista existir; ele aparece aqui na próxima vez que o app abrir.</div>`
      : '',
    html`<div class="aj-bts"><button class="btn gh2" data-a="sessout"${outros ? '' : html` disabled`}>Encerrar todos os outros</button>`,
    html`<button class="btn gh2" data-a="sessrel">↻ Atualizar lista</button></div>`,
    outros ? '' : html`<div class="btn-motivo">Nenhuma outra sessão para encerrar.</div>`,
    html`<div class="hint">O aparelho encerrado volta a pedir a senha (o Cloudflare leva até 1 minuto para valer em todo lugar).</div>`
  );
}
async function encerraSessao(id) {
  const x = sessoes && sessoes.sessoes.find(s => s.id === id);
  if (
    !(await pergunta(
      'Encerrar a sessão de ' +
        (x ? x.aparelho : 'outro aparelho') +
        '? Ele vai precisar digitar a senha de novo.',
      { sim: 'Encerrar', perigo: true }
    ))
  )
    return;
  const r = await fetch('/api/sessoes/encerrar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabecalhosApp() },
    body: JSON.stringify({ id })
  });
  const j = await r.json().catch(() => ({}));
  toast(r.ok ? 'Sessão encerrada.' : j.error || 'Erro ' + r.status, 5000);
  sessoes = null;
  if (j.minha) loadCfg();
  else ganchos.desenhaAjustes();
}
async function encerraOutras() {
  if (
    !(await pergunta(
      'Encerrar todos os outros aparelhos? Só este continua conectado; os outros vão precisar da senha.',
      { sim: 'Encerrar os outros', perigo: true }
    ))
  )
    return;
  const r = await fetch('/api/sessoes/outras', { method: 'POST', headers: cabecalhosApp() });
  const j = await r.json().catch(() => ({}));
  toast(
    r.ok ? 'Pronto: ' + j.encerradas + ' aparelho(s) encerrado(s).' : j.error || 'Erro ' + r.status,
    6000
  );
  sessoes = null;
  ganchos.desenhaAjustes();
}
const recarregaSessoes = () => {
  sessoes = null;
  ganchos.desenhaAjustes();
};

export {
  askPw,
  doLogin,
  loginFlow,
  logout,
  sessoesHtml,
  encerraSessao,
  encerraOutras,
  recarregaSessoes
};
/* a base chama loginFlow por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.loginFlow = loginFlow;
