/* IA personalizada sem autenticação (ex.: faixa anônima da OVH): o proxy não exige segredo nem envia
   Authorization — qualquer chave, mesmo inventada, é recusada pela OVH como chave inválida (403).
   Cobre pickProv, hdrs, rotaModelos e rotaChat de functions/_proxy/ia.js (fetch mockado, sem rede). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickProv, hdrs, rotaModelos, rotaChat } from '../functions/_proxy/ia.js';

const OVH = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions';
const ENV = { CUSTOM_HOSTS: 'oai.endpoints.kepler.ai.cloud.ovh.net' };
const semAuth = (o = {}) => ({ u: OVH, k: '', f: 'openai', a: 'none', ...o });

const json = async r => ({ status: r.status, corpo: await r.json() });

function mockFetch(resposta, vistos = []) {
  const antes = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    vistos.push([String(u), i]);
    return typeof resposta === 'function' ? resposta(u, i) : resposta;
  };
  return () => {
    globalThis.fetch = antes;
  };
}
/* nenhum cabeçalho de autorização no pedido que o proxy fez */
const semAuthHeader = i => {
  const h = (i && i.headers) || {};
  return (
    !('Authorization' in h) && !('x-api-key' in h) && !('x-goog-api-key' in h) && !('api-key' in h)
  );
};

test('pickProv: IA sem autenticação vale sem segredo e ignora o nome do segredo', () => {
  const r = pickProv('custom', semAuth(), ENV);
  assert.equal(r.error, undefined);
  assert.equal(r.p.a, 'none');
  assert.equal(r.p.k, '');
  // mesmo com um nome de segredo perigoso, sem autenticação ele não é lido
  assert.equal(pickProv('custom', semAuth({ k: 'GITHUB_TOKEN' }), ENV).p.k, '');
});

test('pickProv: com chave, o segredo continua obrigatório e no formato CUSTOM_*_KEY', () => {
  assert.ok(pickProv('custom', semAuth({ a: 'bearer', k: '' }), ENV).error);
  assert.ok(pickProv('custom', semAuth({ a: 'bearer', k: 'GITHUB_TOKEN' }), ENV).error);
  assert.ok(pickProv('custom', semAuth({ a: 'bearer', k: 'CUSTOM_OVH_KEY' }), ENV).p);
  assert.ok(pickProv('custom', semAuth({ a: 'x-qualquer' }), ENV).error);
});

test('hdrs: sem autenticação não manda Authorization; com chave, manda no cabeçalho certo', () => {
  assert.ok(semAuthHeader(hdrs({ a: 'none', f: 'openai' })));
  assert.equal(hdrs({ a: 'bearer', f: 'openai' }, 'k1').Authorization, 'Bearer k1');
  assert.equal(hdrs({ a: 'api-key', f: 'openai' }, 'k1')['api-key'], 'k1');
  // Anthropic sem autenticação: leva a versão da API, mas nenhum cabeçalho de chave
  const h = hdrs({ a: 'none', f: 'anthropic' });
  assert.equal(h['anthropic-version'], '2023-06-01');
  assert.ok(semAuthHeader(h));
});

test('rotaModelos: sem autenticação lista os modelos sem chave e sem Authorization', async () => {
  const vistos = [];
  const volta = mockFetch(
    new Response(JSON.stringify({ data: [{ id: 'gpt-oss-120b' }] }), {
      headers: { 'Content-Type': 'application/json' }
    }),
    vistos
  );
  try {
    const url = new URL(
      'https://x/api/models?provider=custom&u=' + encodeURIComponent(OVH) + '&k=&f=openai&a=none'
    );
    const r = await json(await rotaModelos(ENV, url));
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo.models, ['gpt-oss-120b']);
    assert.equal(vistos.length, 1);
    assert.ok(semAuthHeader(vistos[0][1]));
    assert.match(vistos[0][0], /\/models$/);
  } finally {
    volta();
  }
});

test('rotaModelos: com chave e sem segredo no Cloudflare, recusa com 400', async () => {
  const url = new URL(
    'https://x/api/models?provider=custom&u=' +
      encodeURIComponent(OVH) +
      '&k=CUSTOM_OVH_KEY&f=openai&a=bearer'
  );
  const r = await json(await rotaModelos(ENV, url));
  assert.equal(r.status, 400);
  assert.match(r.corpo.error, /Chave não configurada/);
});

test('rotaChat: sem autenticação conversa sem chave e sem Authorization', async () => {
  const vistos = [];
  const volta = mockFetch(
    new Response(JSON.stringify({ choices: [{ message: { content: 'oi' } }] }), {
      headers: { 'Content-Type': 'application/json' }
    }),
    vistos
  );
  try {
    const req = new Request('https://x/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'custom',
        model: 'gpt-oss-120b',
        messages: [{ role: 'user', content: 'oi' }],
        custom: { u: OVH, k: '', f: 'openai', a: 'none' }
      })
    });
    const r = await json(await rotaChat(req, ENV));
    assert.equal(r.status, 200);
    assert.equal(r.corpo.text, 'oi');
    assert.equal(vistos.length, 1);
    assert.ok(semAuthHeader(vistos[0][1]));
  } finally {
    volta();
  }
});

test('rotaChat: com chave e sem segredo no Cloudflare, recusa com 400', async () => {
  const req = new Request('https://x/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'custom',
      model: 'gpt-oss-120b',
      messages: [{ role: 'user', content: 'oi' }],
      custom: { u: OVH, k: 'CUSTOM_OVH_KEY', f: 'openai', a: 'bearer' }
    })
  });
  const r = await json(await rotaChat(req, ENV));
  assert.equal(r.status, 400);
  assert.match(r.corpo.error, /Chave não configurada/);
});
