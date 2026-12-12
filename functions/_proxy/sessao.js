/* Login, sessão por cookie, limite de tentativas e aparelhos conectados (KV LOCK). Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';

// ---------- Sessão por cookie ----------
// Depois de acertar a senha em POST /api/login, o servidor entrega um cookie HttpOnly (o JavaScript do app não consegue ler) assinado
// com HMAC-SHA256. Dura 30 dias. A chave da assinatura vem de chaveSessao(): com SESSION_SECRET (32+ caracteres, texto aleatório) ela é
// SESSION_SECRET + APP_PASSWORD, então quem copiar um cookie não consegue descobrir a senha por tentativa offline (falta o segredo) e
// trocar a APP_PASSWORD ou o SESSION_SECRET encerra todas as sessões. Sem SESSION_SECRET (ou com menos de 32 caracteres) a chave é só a
// APP_PASSWORD, como nas versões antigas: funciona, mas uma senha curta pode ser adivinhada a partir de um cookie copiado.
const SESS = 'pc_session',
  SESS_DIAS = 30,
  SEG_MIN = 32;
const segredoSessao = env => String((env && env.SESSION_SECRET) || '').trim();
const chaveSessao = (env, pw) => {
  const s = segredoSessao(env);
  return s.length >= SEG_MIN ? s + '\n' + pw : pw;
};
// estado do SESSION_SECRET para o painel do app: 'ok' (em uso), 'curto' (existe mas tem menos de 32 caracteres, ignorado) ou 'nenhum'
const estadoSegredo = env => {
  const n = segredoSessao(env).length;
  return n >= SEG_MIN ? 'ok' : n ? 'curto' : 'nenhum';
};
const eq = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
async function assina(pw, msg) {
  const te = new TextEncoder();
  const k = await crypto.subtle.importKey(
    'raw',
    te.encode(pw),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, te.encode(msg)))]
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');
}
// Formatos do cookie: "validade.assinatura" (antigo, sem id) ou "validade.id.assinatura" (com id, desde a lista de aparelhos).
// O id (16 letras hex, sorteado no login) identifica a sessão no KV (sess:<id>), para listar e encerrar aparelhos à distância.
async function novaSessao(pw, id) {
  const exp = Date.now() + SESS_DIAS * 864e5;
  if (!id) return exp + '.' + (await assina(pw, 'pc1.' + exp));
  return exp + '.' + id + '.' + (await assina(pw, 'pc2.' + exp + '.' + id));
}
// {exp, id} se o cookie é válido (assinatura certa e dentro da validade); id = null no formato antigo. Senão null.
async function lerSessao(c, pw) {
  let m = /^(\d{10,16})\.([0-9a-f]{64})$/.exec(c || '');
  if (m)
    return +m[1] > Date.now() && eq(m[2], await assina(pw, 'pc1.' + m[1]))
      ? { exp: +m[1], id: null }
      : null;
  m = /^(\d{10,16})\.([0-9a-f]{16})\.([0-9a-f]{64})$/.exec(c || '');
  if (m)
    return +m[1] > Date.now() && eq(m[3], await assina(pw, 'pc2.' + m[1] + '.' + m[2]))
      ? { exp: +m[1], id: m[2] }
      : null;
  return null;
}
async function sessaoOk(c, pw) {
  return !!(await lerSessao(c, pw));
}

// ---------- Aparelhos conectados (precisa do KV LOCK; sem ele, as sessões valem só pela assinatura, como antes) ----------
// sess:<id> = {c: criada, u: último uso, a: aparelho, p: país}, com validade de 30 dias. Apagar a chave encerra a sessão
// (o Cloudflare espalha a mudança em até ~1 minuto). sess-corte = hora do "encerrar os outros": cookies do formato antigo
// (sem id) criados antes dela deixam de valer. KV fora do ar (erro ao ler ou gravar): vale só a assinatura do cookie, como sem KV,
// igual ao limite de tentativas (o app não fica inacessível por uma falha do Cloudflare; o cookie continua exigindo a senha certa).
const SESS_KV = 'sess:',
  SESS_REVOG = 'revog:',
  SESS_CORTE = 'sess-corte',
  SESS_TOQUE = 3600e3;
const novoId = () =>
  [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');
function aparelhoDe(request) {
  const ua = request.headers.get('User-Agent') || '';
  const so = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iPhone/iPad'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X/.test(ua)
          ? 'Mac'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Outro';
  const nav = /EdgA?\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /OPR\//.test(ua)
          ? 'Opera'
          : /CriOS|Chrome/.test(ua)
            ? 'Chrome'
            : /Safari/.test(ua)
              ? 'Safari'
              : 'navegador';
  return so + ' · ' + nav;
}
async function criaSessao(env, request, chave) {
  if (!env.LOCK) return novaSessao(chave);
  const id = novoId(),
    agora = Date.now();
  const p = (request.headers.get('CF-IPCountry') || '').slice(0, 2);
  try {
    await env.LOCK.put(
      SESS_KV + id,
      JSON.stringify({ c: agora, u: agora, a: aparelhoDe(request), p }),
      { expirationTtl: SESS_DIAS * 86400 }
    );
  } catch {
    return novaSessao(chave);
  }
  return novaSessao(chave, id);
}
/* encerra uma sessão: apaga o registro e deixa a marca revog:<id>, para a janela de
   propagação do login (sessaoDoPedido) não ressuscitar sessão encerrada de propósito */
async function encerraSessaoKv(env, id) {
  await env.LOCK.put(SESS_REVOG + id, '1', { expirationTtl: SESS_DIAS * 86400 });
  await env.LOCK.delete(SESS_KV + id);
}
// a sessão do pedido, já conferida no KV: {exp, id, dados} ou null
async function sessaoDoPedido(env, request, chave) {
  const s = await lerSessao(cookieDe(request, SESS), chave);
  if (!s || !env.LOCK) return s;
  try {
    if (!s.id) {
      const corte = +(await env.LOCK.get(SESS_CORTE)) || 0;
      return corte && s.exp - SESS_DIAS * 864e5 <= corte ? null : s; // <= : cookie criado no mesmo milissegundo do corte também cai
    }
    const v = await env.LOCK.get(SESS_KV + s.id);
    if (!v) {
      /* KV é consistente só com o tempo: logo depois do login, a leitura pode ainda não enxergar
         a sessão recém-gravada e o app voltava bloqueado em silêncio (senha aceita, nada mudava).
         Sessão criada há pouco vale pela assinatura enquanto o KV espalha; depois da janela,
         faltar no KV significa encerrada. */
      const criadaEm = s.exp - SESS_DIAS * 864e5;
      if (Date.now() - criadaEm >= 15 * 60e3) return null;
      return (await env.LOCK.get(SESS_REVOG + s.id)) ? null : s;
    }
    const dados = JSON.parse(v);
    if (Date.now() - (dados.u || 0) > SESS_TOQUE) {
      dados.u = Date.now();
      await env.LOCK.put(SESS_KV + s.id, JSON.stringify(dados), {
        expirationTtl: Math.max(60, Math.round((s.exp - Date.now()) / 1000))
      });
    }
    return { ...s, dados };
  } catch {
    return s;
  }
}
async function listaSessoes(env, atual) {
  const r = await env.LOCK.list({ prefix: SESS_KV, limit: 100 });
  const out = [];
  for (const k of r.keys) {
    let d = {};
    try {
      d = JSON.parse((await env.LOCK.get(k.name)) || '{}');
    } catch {}
    const id = k.name.slice(SESS_KV.length);
    out.push({
      id,
      criada: d.c || 0,
      uso: d.u || 0,
      aparelho: d.a || '?',
      pais: d.p || '',
      atual: id === atual
    });
  }
  return out.sort((a, b) => b.atual - a.atual || b.uso - a.uso);
}
function cookieDe(request, nome) {
  for (const p of (request.headers.get('Cookie') || '').split(';')) {
    const i = p.indexOf('=');
    if (i > 0 && p.slice(0, i).trim() === nome) return p.slice(i + 1).trim();
  }
  return '';
}
const setCookie = (v, age) =>
  SESS + '=' + v + '; Path=/api; Max-Age=' + age + '; HttpOnly; Secure; SameSite=Strict';

// Limite de tentativas: 5 senhas erradas seguidas bloqueiam o endereço. O bloqueio cresce se o endereço insistir: 15 minutos na 1ª vez,
// 1 hora na 2ª, 4 horas na 3ª, 16 horas na 4ª e 24 horas daí em diante (a conta de bloqueios dura 24 h e zera quando a senha certa entra).
// IPv6 conta pelo bloco /64, porque uma casa ou um servidor costuma ter o bloco inteiro e trocar de endereço dentro dele é fácil.
// Precisa do KV ligado ao projeto com o nome LOCK. Sem ele, tudo funciona como antes (sem limite). ok = a senha desta tentativa estava certa.
// O KV não é atômico: muitas tentativas ao mesmo tempo podem passar antes da conta subir. A proteção principal é a senha longa.
const TENT_MAX = 5,
  TENT_ESPERA = 900,
  TENT_TETO = 86400;
/* endereço usado na conta: o IPv4 inteiro ou o bloco /64 do IPv6 */
function ipChave(ip) {
  ip = String(ip || '')
    .trim()
    .toLowerCase();
  if (!ip) return 'desconhecido';
  if (!ip.includes(':')) return ip;
  const [a, b = ''] = ip.split('::'),
    ga = a ? a.split(':') : [],
    gb = b ? b.split(':') : [];
  const grupos = [...ga, ...Array(Math.max(0, 8 - ga.length - gb.length)).fill('0'), ...gb];
  return (
    grupos
      .slice(0, 4)
      .map(g => g.replace(/^0+(?=.)/, ''))
      .join(':') + '::/64'
  );
}
/* segundos de bloqueio na vez número b (1, 2, 3...) */
const tempoBloqueio = b => Math.min(TENT_TETO, TENT_ESPERA * 4 ** Math.max(0, b - 1));
const tempoTxt = seg =>
  seg >= 3600
    ? seg / 3600 + (seg === 3600 ? ' hora' : ' horas')
    : Math.round(seg / 60) + ' minutos';
async function limite(env, request, ok) {
  if (!env.LOCK) return null;
  const ip = ipChave(request.headers.get('CF-Connecting-IP')),
    lk = 'fail:' + ip,
    bk = 'bloq:' + ip;
  let n = 0,
    b = 0;
  try {
    n = parseInt(await env.LOCK.get(lk), 10) || 0;
    if (n >= TENT_MAX || (!ok && n + 1 >= TENT_MAX)) b = parseInt(await env.LOCK.get(bk), 10) || 0;
  } catch {}
  if (n >= TENT_MAX)
    return J(
      {
        error:
          'Muitas tentativas de senha. Espere ' +
          tempoTxt(tempoBloqueio(Math.max(1, b))) +
          ' e tente de novo.'
      },
      429
    );
  try {
    if (!ok) {
      if (n + 1 >= TENT_MAX) {
        await env.LOCK.put(bk, String(b + 1), { expirationTtl: TENT_TETO });
        await env.LOCK.put(lk, String(n + 1), { expirationTtl: tempoBloqueio(b + 1) });
      } else await env.LOCK.put(lk, String(n + 1), { expirationTtl: TENT_ESPERA });
    } else {
      // senha certa: zera a conta de erros e a de bloqueios (login é raro: a sessão dura 30 dias)
      if (n > 0) await env.LOCK.delete(lk);
      await env.LOCK.delete(bk);
    }
  } catch {}
  return null;
}

/* POST /api/login e POST /api/logout (não exigem estar autenticado). Devolve a resposta, ou null se o caminho não é destas rotas. */
async function rotaLogin(path, request, env, pw, chave, sessao) {
  if (path === 'login' && request.method === 'POST') {
    if (!pw)
      return J({ error: 'Defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy.' }, 400);
    let b = {};
    try {
      b = await request.json();
    } catch {}
    const ok = eq(String((b && b.password) || '').trim(), pw);
    const lim = await limite(env, request, ok);
    if (lim) return lim;
    if (!ok) return J({ error: 'Senha incorreta.' }, 401);
    return J({ ok: true }, 200, {
      'Set-Cookie': setCookie(await criaSessao(env, request, chave), SESS_DIAS * 86400),
      'Cache-Control': 'no-store'
    });
  }
  if (path === 'logout' && request.method === 'POST') {
    if (sessao && sessao.id && env.LOCK)
      try {
        await encerraSessaoKv(env, sessao.id);
      } catch {}
    return J({ ok: true }, 200, { 'Set-Cookie': setCookie('', 0), 'Cache-Control': 'no-store' });
  }
  return null;
}
/* Aparelhos conectados: listar, encerrar um, encerrar todos os outros (já autenticado). null se o caminho não é destas rotas. */
async function rotaSessoes(path, request, env, chave, sessao) {
  if (path === 'sessoes' && request.method === 'GET') {
    if (!env.LOCK) return J({ kv: false, sessoes: [] });
    try {
      return J({ kv: true, antiga: !sessao.id, sessoes: await listaSessoes(env, sessao.id) });
    } catch (e) {
      return J({ error: 'Não consegui ler as sessões no KV: ' + String(e.message || e) }, 502);
    }
  }
  if (path === 'sessoes/encerrar' && request.method === 'POST') {
    if (!env.LOCK)
      return J({ error: 'Ligue o KV LOCK no Cloudflare para encerrar sessões à distância.' }, 400);
    let b = {};
    try {
      b = await request.json();
    } catch {}
    const id = String((b && b.id) || '');
    if (!/^[0-9a-f]{16}$/.test(id)) return J({ error: 'Sessão inválida.' }, 400);
    await encerraSessaoKv(env, id);
    const minha = id === sessao.id;
    return J({ ok: true, minha }, 200, minha ? { 'Set-Cookie': setCookie('', 0) } : {});
  }
  if (path === 'sessoes/outras' && request.method === 'POST') {
    if (!env.LOCK)
      return J({ error: 'Ligue o KV LOCK no Cloudflare para encerrar sessões à distância.' }, 400);
    const agora = Date.now();
    let n = 0;
    for (const x of await listaSessoes(env, sessao.id))
      if (!x.atual) {
        await encerraSessaoKv(env, x.id);
        n++;
      }
    await env.LOCK.put(SESS_CORTE, String(agora), { expirationTtl: SESS_DIAS * 86400 });
    // quem está com cookie antigo (sem id) ganha um novo, para não cair junto com os outros
    const h = sessao.id
      ? {}
      : { 'Set-Cookie': setCookie(await criaSessao(env, request, chave), SESS_DIAS * 86400) };
    return J({ ok: true, encerradas: n }, 200, h);
  }
  return null;
}

export {
  SESS,
  SESS_DIAS,
  SESS_KV,
  chaveSessao,
  estadoSegredo,
  eq,
  assina,
  novaSessao,
  lerSessao,
  sessaoOk,
  aparelhoDe,
  criaSessao,
  sessaoDoPedido,
  listaSessoes,
  cookieDe,
  setCookie,
  limite,
  ipChave,
  tempoBloqueio,
  rotaLogin,
  rotaSessoes
};
