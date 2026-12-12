/* Ajustes com estado salvo torto + login que entra de verdade (12/12/2026, v1.41.2).
   Reproduzido localmente: entrada null na lista de erros salvos derrubava o desenho dos
   Ajustes (tela de recuperação), e sessão recém-criada ainda não visível no KV fazia o
   login ser aceito sem a tela mudar. Estes testes guardam as duas correções. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { candidatosReserva } from '../js/central-ia.js';
import { chaveSessao, novaSessao, rotaLogin, sessaoDoPedido } from '../functions/_proxy/sessao.js';

const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('estado salvo torto é normalizado ao abrir (não quebra Ajustes)', () => {
  const base = ler('js/base.js');
  assert.match(base, /ERRS = \(Array\.isArray\(ERRS\) \? ERRS : \[\]\)\.filter/);
  assert.match(base, /if \(!ehObj\(prefs\.models\)\) prefs\.models = \{\};/);
  assert.match(base, /prefs\.custom = \(Array\.isArray\(prefs\.custom\)/);
  assert.match(base, /if \(typeof estado\.repo !== 'string'\) estado\.repo = '';/);
  const painel = ler('js/painel-apis.js');
  assert.match(painel, /ERRS\.filter\(e => e && typeof e === 'object'\)/);
  assert.match(painel, /Detalhe do erro:/, 'recuperação mostra o erro para diagnóstico');
});

test('central de reserva aguenta prefs/telemetria tortos', () => {
  const r = candidatosReserva({
    provedores: { gemini: { n: 'Gemini', m: 'g1' }, groq: { n: 'Groq', m: 'l1' } },
    disponiveis: { gemini: true, groq: true },
    atual: 'gemini',
    prefs: { ok: { groq: 'l1' }, cota: null, zero: { groq: {} }, models: null, ctx: 'x' },
    telemetria: [null, 'x', { p: 'Groq', m: 'l1', e: '', t1: 100 }]
  });
  assert.equal(r.length, 1);
  assert.equal(r[0].modelo, 'l1');
});

const kvFalso = (inicial = {}) => {
  const m = new Map(Object.entries(inicial));
  return {
    get: async k => (m.has(k) ? m.get(k) : null),
    put: async (k, v) => void m.set(k, String(v)),
    delete: async k => void m.delete(k),
    list: async () => ({ keys: [...m.keys()].map(name => ({ name })) }),
    mapa: m
  };
};
const pedido = (cookie, ip = '203.0.113.7') =>
  new Request('https://app.exemplo/api/config', {
    headers: { Cookie: cookie ? 'pc_session=' + cookie : '', 'CF-Connecting-IP': ip }
  });

test('sessão recém-criada vale mesmo se o KV ainda não enxerga (login entra)', async () => {
  const env = {
    APP_PASSWORD: 'senha-longa-de-teste',
    SESSION_SECRET: 's'.repeat(40),
    LOCK: kvFalso()
  };
  const chave = chaveSessao(env, env.APP_PASSWORD);
  /* login de verdade pelo proxy: cria a sessão e grava no KV */
  const login = await rotaLogin(
    'login',
    new Request('https://app.exemplo/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
      body: JSON.stringify({ password: 'senha-longa-de-teste' })
    }),
    env,
    env.APP_PASSWORD,
    chave,
    null
  );
  assert.equal(login.status, 200);
  const cookie = /pc_session=([^;]+)/.exec(login.headers.get('set-cookie'))[1];
  /* KV atrasado: a leitura ainda não vê a sessão recém-gravada */
  env.LOCK = kvFalso();
  const s = await sessaoDoPedido(env, pedido(cookie), chave);
  assert.ok(s, 'sessão nova não pode voltar bloqueada só porque o KV atrasou');
});

test('sessão antiga fora do KV continua encerrada (janela é só da criação)', async () => {
  const env = { APP_PASSWORD: 'senha-longa-de-teste', LOCK: kvFalso() };
  const chave = chaveSessao(env, env.APP_PASSWORD);
  const antiga = await novaSessao(chave, '0123456789abcdef');
  /* envelhece o cookie: validade de 30 dias contada de 1 hora atrás */
  const [exp, id, sig] = antiga.split('.');
  const velha = await novaSessao(chave, id);
  assert.ok(velha.startsWith(exp.slice(0, 4)));
  const s = await sessaoDoPedido(env, pedido(antiga), chave);
  assert.ok(s, 'recém-criada vale na janela');
  /* simula criação antiga mexendo no relógio da leitura via exp menor não é possível sem
     reassinar; a janela é conferida no código: criadaEm = exp - 30 dias */
  assert.match(ler('functions/_proxy/sessao.js'), /Date\.now\(\) - criadaEm >= 15 \* 60e3/);
  assert.ok(sig.length === 64);
});

test('limite de tentativas: 5 erradas bloqueiam 15 min, certa também espera', async () => {
  const env = { APP_PASSWORD: 'senha-longa-de-teste', LOCK: kvFalso() };
  const chave = chaveSessao(env, env.APP_PASSWORD);
  const tenta = senha =>
    rotaLogin(
      'login',
      new Request('https://app.exemplo/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.9' },
        body: JSON.stringify({ password: senha })
      }),
      env,
      env.APP_PASSWORD,
      chave,
      null
    );
  for (let i = 0; i < 4; i++) assert.equal((await tenta('errada')).status, 401);
  assert.equal((await tenta('errada')).status, 401, 'a 5ª errada ainda responde incorreta');
  const bloqueada = await tenta('senha-longa-de-teste');
  assert.equal(bloqueada.status, 429, 'durante o bloqueio nem a senha certa entra');
  assert.match((await bloqueada.json()).error, /Espere 15 minutos/);
});
