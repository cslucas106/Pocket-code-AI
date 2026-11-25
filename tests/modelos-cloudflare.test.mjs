/* Lista de modelos da Cloudflare (Workers AI) quando ela é cadastrada como IA personalizada. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rotaModelos } from '../functions/_proxy/ia.js';

const CONTA = 'a'.repeat(32);
const env = { CUSTOM_CF_KEY: 'tok', CUSTOM_HOSTS: 'api.cloudflare.com' };
const url = (u = `https://api.cloudflare.com/client/v4/accounts/${CONTA}/ai/v1/chat/completions`) =>
  new URL('https://x/api/models?provider=custom&f=openai&k=CUSTOM_CF_KEY&u=' + encodeURIComponent(u));

test('Cloudflare: usa a busca de modelos da própria Cloudflare e marca os que exigem plano pago', async () => {
  const antes = globalThis.fetch;
  const vistos = [];
  globalThis.fetch = async (u, i) => {
    vistos.push([String(u), i.headers.Authorization]);
    return new Response(
      JSON.stringify({
        result: [
          { name: '@cf/openai/gpt-oss-20b' },
          { name: '@cf/moonshotai/kimi-k2.7-code' },
          { name: 'lixo-sem-prefixo' }
        ]
      })
    );
  };
  try {
    const j = await (await rotaModelos(env, url())).json();
    assert.deepEqual(j.models, ['@cf/moonshotai/kimi-k2.7-code', '@cf/openai/gpt-oss-20b']);
    assert.equal(j.info['@cf/openai/gpt-oss-20b'].g, 1);
    assert.equal(j.info['@cf/moonshotai/kimi-k2.7-code'].g, 0);
    assert.equal(vistos.length, 1);
    assert.match(vistos[0][0], new RegExp(`/accounts/${CONTA}/ai/models/search\\?task=Text%20Generation`));
    assert.equal(vistos[0][1], 'Bearer tok');
  } finally {
    globalThis.fetch = antes;
  }
});

test('Cloudflare: se a busca falhar, mostra a lista fixa (a pessoa nunca fica sem opções)', async () => {
  const antes = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 403 });
  try {
    const j = await (await rotaModelos(env, url())).json();
    assert.ok(j.models.includes('@cf/openai/gpt-oss-20b'));
    assert.ok(j.models.includes('@cf/qwen/qwen2.5-coder-32b-instruct'));
    assert.equal(j.fixa, true);
  } finally {
    globalThis.fetch = antes;
  }
});

test('Cloudflare: outro endereço continua usando o /models normal do provedor', async () => {
  const antes = globalThis.fetch;
  let pedido = '';
  globalThis.fetch = async u => {
    pedido = String(u);
    return new Response(JSON.stringify({ data: [{ id: 'deepseek-chat' }] }));
  };
  try {
    const j = await (
      await rotaModelos({ ...env, CUSTOM_HOSTS: 'api.deepseek.com' }, url('https://api.deepseek.com/v1/chat/completions'))
    ).json();
    assert.deepEqual(j.models, ['deepseek-chat']);
    assert.equal(pedido, 'https://api.deepseek.com/v1/models');
  } finally {
    globalThis.fetch = antes;
  }
});
