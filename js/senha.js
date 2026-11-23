/* Senha do app: login por cookie. A senha só viaja uma vez (POST /api/login); o servidor devolve uma sessão protegida (HttpOnly, que o JavaScript não lê)
   e a senha não fica guardada no aparelho. Quem tinha a senha antiga salva (localStorage 'pw') é migrado sozinho: ela é usada uma vez e apagada. */
/* janela de senha (campo de senha com "mostrar"); devolve o texto ou null se cancelar */
import { cabecalhosApp, carregar, estado, ganchos, loadCfg, logErr, toast } from './base.js';
import { pergunta } from './dialogos.js';
function askPw() {
  return new Promise(res => {
    const d = document.createElement('div');
    d.id = 'pwd';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-labelledby', 'pwd-t');
    d.innerHTML =
      '<form id="pwd-f"><b id="pwd-t">Senha do app</b><small>A mesma do segredo APP_PASSWORD no Cloudflare. ' +
      'Ela não fica guardada neste aparelho: depois de entrar, o app mantém só uma sessão protegida.</small>' +
      '<input type="password" id="pwd-i" autocomplete="current-password" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="Senha do app">' +
      '<label class="pwd-s"><input type="checkbox" id="pwd-v"> Mostrar a senha</label><button class="btn ai" type="submit">' +
      'Entrar</button><button class="btn gh2" type="button" id="pwd-c">Cancelar</button>' +
      '</form>';
    document.body.appendChild(d);
    const i = /** @type {HTMLInputElement} */ (d.querySelector('#pwd-i')),
      end = v => {
        d.remove();
        res(v);
      };
    /** @type {HTMLInputElement} */ (d.querySelector('#pwd-v')).onchange = e => {
      i.type = /** @type {HTMLInputElement} */ (e.target).checked ? 'text' : 'password';
    };
    /** @type {HTMLButtonElement} */ (d.querySelector('#pwd-c')).onclick = () => end(null);
    /** @type {HTMLFormElement} */ (d.querySelector('#pwd-f')).onsubmit = e => {
      e.preventDefault();
      end(i.value.trim() || null);
    };
    d.onclick = e => {
      if (e.target === d) end(null);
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
/* migra a senha antiga (se houver) e, se preciso, pede a senha na janela. Devolve true se entrou. */
async function loginFlow() {
  const old = carregar('pw', '');
  if (old) {
    const r = await doLogin(old);
    if (r.ok || r.st === 401)
      try {
        localStorage.removeItem('pw');
      } catch {} /* a senha nunca mais fica guardada */
    if (r.ok) return true;
    if (r.st !== 401) {
      toast(r.msg, 6000);
      return false;
    }
  }
  const v = await askPw();
  if (!v) return false;
  const r = await doLogin(v);
  if (!r.ok) toast(r.msg, 6000);
  return r.ok;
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

export { askPw, doLogin, loginFlow, logout };
/* a base chama loginFlow por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.loginFlow = loginFlow;
