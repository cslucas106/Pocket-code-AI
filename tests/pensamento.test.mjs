/* Pensamento das IAs: seletor (Automático/Desligado/Low/Medium/High), tradução por provedor no
   proxy, recusa do parâmetro sem quebrar, stream cortado e descida de nível. Fetch mockado, sem rede. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NIVEIS_PENSAMENTO,
  aplicaPensamento,
  nomePensamento,
  pensamentoAtual,
  sequenciaDescida
} from '../js/pensamento.js';
import { buildReq, chatInteiro, pensamentoValido, streamChat } from '../functions/_proxy/ia.js';

const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const msgs = [{ role: 'user', content: 'crie um jogo de nave' }];
const OA = u => ({ f: 'openai', u, a: 'bearer' });

test('níveis: padrão Automático, inválido volta para Automático, nomes da tela', () => {
  assert.deepEqual(Object.keys(NIVEIS_PENSAMENTO), ['auto', 'off', 'low', 'medium', 'high']);
  assert.equal(pensamentoAtual({}), 'auto');
  assert.equal(pensamentoAtual({ pensamento: 'xpto' }), 'auto');
  assert.equal(pensamentoAtual({ pensamento: 'low' }), 'low');
  assert.equal(nomePensamento('off'), 'Desligado');
  assert.equal(nomePensamento('auto'), 'Automático');
  assert.equal(pensamentoValido('auto'), '');
  assert.equal(pensamentoValido('lixo'), '');
  assert.equal(pensamentoValido('high'), 'high');
});

test('onde vale: conversa sim, teste/resumo/sugestão de equipe ficam no automático', () => {
  for (const k of ['chat', 'corr', 'cont', 'ler', 'ate', 'agente', 'video', 'cinematic'])
    assert.equal(aplicaPensamento({ k }), true, k);
  for (const k of ['teste', 'resumo', 'equipe']) assert.equal(aplicaPensamento({ k }), false, k);
  assert.equal(aplicaPensamento(undefined), false, 'sem meta = teste de modelo');
});

test('descida de nível: auto/high/medium -> low -> off; low -> off; off não desce', () => {
  assert.deepEqual(sequenciaDescida('auto'), ['low', 'off']);
  assert.deepEqual(sequenciaDescida('high'), ['low', 'off']);
  assert.deepEqual(sequenciaDescida('medium'), ['low', 'off']);
  assert.deepEqual(sequenciaDescida('low'), ['off']);
  assert.deepEqual(sequenciaDescida('off'), []);
});

test('tradução DeepSeek: desligado é thinking disabled, nível é reasoning_effort, nunca os dois', () => {
  const p = OA('https://api.deepseek.com/v1/chat/completions');
  const off = buildReq(p, 'deepseek-v4-flash', '', msgs, true, 65536, 'off').body;
  assert.deepEqual(off.thinking, { type: 'disabled' });
  assert.equal(off.reasoning_effort, undefined);
  for (const nivel of ['low', 'medium', 'high']) {
    const b = buildReq(p, 'deepseek-v4-flash', '', msgs, true, 65536, nivel).body;
    assert.equal(b.reasoning_effort, nivel);
    assert.equal(b.thinking, undefined);
  }
  const gateway = buildReq(
    OA('https://api.together.xyz/v1/chat/completions'),
    'deepseek-ai/DeepSeek-R1',
    '',
    msgs,
    true,
    65536,
    'off'
  ).body;
  assert.deepEqual(
    gateway.thinking,
    { type: 'disabled' },
    'modelo deepseek* fora do host oficial também'
  );
  assert.equal(gateway.reasoning_effort, undefined);
});

test('tradução OpenRouter e OpenAI genérico (Groq/personalizada)', () => {
  const or = OA('https://openrouter.ai/api/v1/chat/completions');
  assert.deepEqual(
    buildReq(or, 'deepseek/deepseek-r1', '', msgs, true, 65536, 'off').body.reasoning,
    {
      effort: 'none'
    }
  );
  assert.deepEqual(buildReq(or, 'x/y', '', msgs, true, 65536, 'medium').body.reasoning, {
    effort: 'medium'
  });
  const groq = OA('https://api.groq.com/openai/v1/chat/completions');
  assert.equal(
    buildReq(groq, 'qwen-qwq-32b', '', msgs, true, 65536, 'off').body.reasoning_effort,
    'none'
  );
  assert.equal(
    buildReq(groq, 'qwen-qwq-32b', '', msgs, true, 65536, 'low').body.reasoning_effort,
    'low'
  );
  const auto = buildReq(groq, 'qwen-qwq-32b', '', msgs, true, 65536, 'auto').body;
  assert.equal(auto.reasoning_effort, undefined, 'automático não manda parâmetro');
  const invalido = buildReq(groq, 'm', '', msgs, true, 65536, 'turbo').body;
  assert.equal(invalido.reasoning_effort, undefined, 'valor inválido é ignorado');
});

test('tradução Gemini: orçamento zero desliga, nível com pensamentos, sem maxOutputTokens novo', () => {
  const g = { f: 'gemini', a: 'x-goog-api-key' };
  assert.deepEqual(
    buildReq(g, 'gemini-3.1-flash-lite', '', msgs, true, 65536, 'off').body.generationConfig,
    { thinkingConfig: { thinkingBudget: 0 } }
  );
  assert.deepEqual(
    buildReq(g, 'gemini-3.1-flash-lite', '', msgs, true, 65536, 'high').body.generationConfig,
    { thinkingConfig: { thinkingLevel: 'HIGH', includeThoughts: true } }
  );
  const auto = buildReq(g, 'gemini-3.1-flash-lite', '', msgs, true, 65536, 'auto').body;
  assert.equal(auto.generationConfig, undefined);
});

test('tradução Anthropic e Cohere: orçamento sempre menor que max_tokens', () => {
  const a = { f: 'anthropic', u: 'https://api.anthropic.com/v1/messages', a: 'x-api-key' };
  assert.deepEqual(buildReq(a, 'claude', '', msgs, true, 65536, 'off').body.thinking, {
    type: 'disabled'
  });
  assert.deepEqual(buildReq(a, 'claude', '', msgs, true, 65536, 'low').body.thinking, {
    type: 'enabled',
    budget_tokens: 2048
  });
  assert.deepEqual(buildReq(a, 'claude', '', msgs, true, 65536, 'high').body.thinking, {
    type: 'enabled',
    budget_tokens: 24576
  });
  assert.deepEqual(
    buildReq(a, 'claude', '', msgs, true, 8192, 'high').body.thinking,
    { type: 'enabled', budget_tokens: 7168 },
    'teto menor reduz o orçamento para caber'
  );
  assert.equal(
    buildReq(a, 'claude', '', msgs, true, 1500, 'high').body.thinking,
    undefined,
    'teto pequeno demais omite o parâmetro'
  );
  const c = { f: 'cohere', u: 'https://api.cohere.com/v2/chat', a: 'bearer' };
  assert.deepEqual(buildReq(c, 'command', '', msgs, true, 65536, 'off').body.thinking, {
    type: 'disabled'
  });
  assert.deepEqual(buildReq(c, 'command', '', msgs, true, 65536, 'medium').body.thinking, {
    type: 'enabled',
    token_budget: 8192
  });
});

/* fetch de mentira: fila de respostas, guarda os corpos pedidos */
function mockFetch(respostas) {
  const pedidos = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, op) => {
    pedidos.push({ url, body: JSON.parse(op.body) });
    const r = respostas.shift();
    if (!r) throw new Error('mock sem resposta');
    return r;
  };
  return { pedidos, restaura: () => (globalThis.fetch = original) };
}
const sse = linhas =>
  new Response(linhas.map(l => 'data: ' + l + '\n\n').join(''), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' }
  });
const erroJson = (status, message) =>
  new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
const eventos = async r =>
  (await r.text())
    .split('\n')
    .filter(l => l.startsWith('data:'))
    .map(l => JSON.parse(l.slice(5)));

test('stream: provedor recusa o parâmetro de pensamento, tenta sem ele no mesmo teto e marca ignorado', async () => {
  const { pedidos, restaura } = mockFetch([
    erroJson(400, "Unknown parameter: 'reasoning_effort'"),
    sse([
      JSON.stringify({ choices: [{ delta: { content: 'oi' }, finish_reason: 'stop' }] }),
      '[DONE]'
    ])
  ]);
  try {
    const r = await streamChat(
      OA('https://api.groq.com/openai/v1/chat/completions'),
      'k',
      'm',
      '',
      msgs,
      65536,
      {
        pensamento: 'low'
      }
    );
    const evs = await eventos(r);
    assert.equal(pedidos.length, 2);
    assert.equal(pedidos[0].body.reasoning_effort, 'low');
    assert.equal(pedidos[1].body.reasoning_effort, undefined, 'segunda tentativa sem o parâmetro');
    assert.equal(pedidos[1].body.max_tokens, 65536, 'mesmo teto');
    const fim = evs.at(-1);
    assert.equal(fim.done, true);
    assert.equal(fim.ignorado, 1);
    assert.equal(fim.mt, 65536);
    assert.equal(fim.pensamento, 'low');
    assert.equal(fim.fr, 'stop');
  } finally {
    restaura();
  }
});

test('stream: redução de teto continua valendo e preserva o nível de pensamento', async () => {
  const { pedidos, restaura } = mockFetch([
    erroJson(400, 'Invalid max_tokens value, the valid range of max_tokens is [1, 8192]'),
    sse([
      JSON.stringify({ choices: [{ delta: { reasoning_content: 'pensando…' } }] }),
      JSON.stringify({ choices: [{ delta: { content: 'jogo' }, finish_reason: 'length' }] })
    ])
  ]);
  try {
    const r = await streamChat(
      OA('https://api.deepseek.com/v1/chat/completions'),
      'k',
      'deepseek-v4-flash',
      '',
      msgs,
      65536,
      {
        pensamento: 'low'
      }
    );
    const evs = await eventos(r);
    assert.equal(pedidos[1].body.max_tokens, 8192, 'teto que o provedor informou');
    assert.equal(pedidos[1].body.reasoning_effort, 'low', 'nível preservado na redução');
    const fim = evs.at(-1);
    assert.equal(fim.mt, 8192);
    assert.equal(fim.fr, 'length');
    assert.equal(fim.cut, true);
    assert.equal(fim.ignorado, undefined);
  } finally {
    restaura();
  }
});

test('stream só com pensamento e fim sem motivo: interrupção marcada, não término normal', async () => {
  const { restaura } = mockFetch([
    sse([
      JSON.stringify({ choices: [{ delta: { reasoning_content: 'linha 1\n' } }] }),
      JSON.stringify({ choices: [{ delta: { reasoning_content: 'linha 1000\n' } }] })
    ])
  ]);
  try {
    const r = await streamChat(
      OA('https://api.deepseek.com/v1/chat/completions'),
      'k',
      'deepseek-v4-flash',
      '',
      msgs
    );
    const evs = await eventos(r);
    assert.equal(evs.filter(e => e.rt).length, 2);
    const fim = evs.at(-1);
    assert.equal(fim.done, true);
    assert.equal(fim.cut, true);
    assert.equal(fim.fr, 'interrompido');
    assert.equal(fim.pensamento, 'auto');
  } finally {
    restaura();
  }
});

test('stream com [DONE] sem finish_reason não é interrupção', async () => {
  const { restaura } = mockFetch([
    sse([JSON.stringify({ choices: [{ delta: { content: 'pronto' } }] }), '[DONE]'])
  ]);
  try {
    const r = await streamChat(
      OA('https://api.groq.com/openai/v1/chat/completions'),
      'k',
      'm',
      '',
      msgs
    );
    const fim = (await eventos(r)).at(-1);
    assert.equal(fim.cut, false);
    assert.equal(fim.fr, undefined);
  } finally {
    restaura();
  }
});

test('resposta inteira: recusa do thinking tenta sem ele e marca ignorado', async () => {
  const { pedidos, restaura } = mockFetch([
    erroJson(400, 'thinking.budget_tokens must be less than max_tokens'),
    new Response(
      JSON.stringify({
        content: [{ type: 'text', text: 'ok' }],
        stop_reason: 'end_turn'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  ]);
  try {
    const a = { f: 'anthropic', u: 'https://api.anthropic.com/v1/messages', a: 'x-api-key' };
    const r = await chatInteiro(a, 'k', 'claude', '', msgs, 'high', false);
    const j = await r.json();
    assert.equal(pedidos[0].body.thinking.type, 'enabled');
    assert.equal(pedidos[1].body.thinking, undefined);
    assert.equal(j.text, 'ok');
    assert.equal(j.fr, 'end_turn');
    assert.equal(j.ignorado, 1);
    assert.equal(j.mt, 4096);
  } finally {
    restaura();
  }
});

test('UI: chip Pensamento, folha com as cinco opções, Ajustes e persistência', () => {
  const cab = ler('js/cabecalho-abas.js');
  assert.match(cab, /id="pensb" data-a="pens"/);
  assert.match(cab, /Pensamento: \$\{nomePensamento\(nivel\)\}/);
  assert.match(cab, /x\.id !== 'pensb'/, 'chip visível também no Chat livre');
  assert.match(cab, /Object\.entries\(NIVEIS_PENSAMENTO\)/);
  assert.match(cab, /prefs\.pensamento = it\.k;\s*\n\s*salvar\('pf', prefs\)/);
  assert.match(ler('js/cliques.js'), /a === 'pens'\) escolherPensamento\(\)/);
  assert.match(ler('js/painel-apis.js'), /data-a="pens"/);
  assert.match(ler('js/painel-apis.js'), /Pensamento das IAs/);
  assert.match(ler('index.html'), /src="js\/pensamento\.js"/);
  assert.match(ler('tipos/app.d.ts'), /pensamento\?: string/);
  const chamada = ler('js/chamada-ia.js');
  assert.match(chamada, /aplicaPensamento\(meta\) \? pensamentoAtual\(prefs\) : 'auto'/);
  assert.match(chamada, /sequenciaDescida\(escolhido\)/);
  assert.match(chamada, /textoResposta\(a\)\.trim\(\)\) got = true/, 'raciocínio não marca got');
});
