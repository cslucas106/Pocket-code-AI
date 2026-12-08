/* Proxy /api/tts (Fish Audio): autenticação, validação da entrada, montagem da resposta e erros do Fish.
   O fetch do Fish é mockado (sem rede de verdade); a sessão por cookie usa o sessao.js de verdade. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_FISH, VOZES_FISH, rotaTts } from '../functions/_proxy/tts.js';
import { chaveSessao, novaSessao } from '../functions/_proxy/sessao.js';

const PW = 'senha-longa-de-teste-123';
const TOKEN = 'token-de-chamada-longo';
const VOZ = VOZES_FISH[0];
const envBase = () => ({ APP_PASSWORD: PW, FISH_KEY: 'fish-teste', TTS_CALLER_KEY: TOKEN });

const pedido = (corpo, extras = {}) =>
  new Request('https://x/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extras },
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo)
  });
const comToken = corpo => pedido(corpo, { 'X-Video-Token': TOKEN });
const json = async r => ({ status: r.status, corpo: await r.json() });

async function comSessao(corpo) {
  const env = envBase();
  const cookie = await novaSessao(chaveSessao(env, PW));
  return { env, req: pedido(corpo, { Cookie: 'pc_session=' + cookie }) };
}

/* Stream SSE do Fish: eventos com áudio e tempos; os primeiros vêm com alignment null. */
const sse = eventos => eventos.map(e => 'data: ' + JSON.stringify(e)).join('\n\n') + '\n\n';
const evAudio = (seq, txt, alinhamento = null) => ({
  audio_base64: btoa(txt),
  chunk_seq: seq,
  chunk_audio_offset_sec: 0,
  alignment: alinhamento,
  content: ''
});
const alinhamento = (segs, duracao) => ({
  segments: segs.map(([text, start, end]) => ({ text, start, end })),
  ...(duracao == null ? {} : { duration: duracao })
});
const peixeOk = (eventos = null) =>
  new Response(
    sse(
      eventos || [
        evAudio(0, 'OI'),
        evAudio(
          1,
          'OLA',
          alinhamento(
            [
              ['No', 0, 0.08],
              ['Censo', 0.08, 0.4]
            ],
            12.4
          )
        )
      ]
    )
  );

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

test('tts: sem sessão e sem token → 401, sem chamar o Fish', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    const { status, corpo } = await json(await rotaTts(pedido({ text: 'Oi' }), envBase()));
    assert.equal(status, 401);
    assert.equal(corpo.error, 'Não autorizado');
    assert.equal(vistos.length, 0);
  } finally {
    volta();
  }
});

test('tts: token errado → 401', async () => {
  const { status } = await json(
    await rotaTts(pedido({ text: 'Oi' }, { 'X-Video-Token': 'errado' }), envBase())
  );
  assert.equal(status, 401);
});

test('tts: token válido → 200 com áudio, segmentos e duração do Fish', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    const { status, corpo } = await json(
      await rotaTts(comToken({ text: 'No Censo de 2022' }), envBase())
    );
    assert.equal(status, 200);
    assert.equal(corpo.ok, true);
    assert.equal(corpo.provider, 'fish');
    assert.equal(corpo.model, MODEL_FISH);
    assert.equal(corpo.model, 's3-pro-free');
    assert.equal(atob(corpo.audio_base64), 'OIOLA');
    assert.deepEqual(corpo.segments, [
      { text: 'No', start: 0, end: 0.08 },
      { text: 'Censo', start: 0.08, end: 0.4 }
    ]);
    assert.equal(corpo.duration_s, 12.4);
    assert.equal(vistos.length, 1);
    assert.equal(vistos[0][0], 'https://api.fish.audio/v1/tts/stream/with-timestamp');
    assert.equal(vistos[0][1].headers.Authorization, 'Bearer fish-teste');
    assert.equal(vistos[0][1].headers.model, 's3-pro-free');
    const enviado = JSON.parse(vistos[0][1].body);
    assert.equal(enviado.text, 'No Censo de 2022');
    assert.equal(enviado.format, 'mp3');
    assert.equal(enviado.mp3_bitrate, 128);
    assert.equal(enviado.language, 'pt-BR');
    assert.deepEqual(enviado.prosody, { speed: 1 });
    assert.equal('reference_id' in enviado, false);
    assert.equal('latency' in enviado, false);
    assert.equal('temperature' in enviado, false);
    assert.equal('top_p' in enviado, false);
  } finally {
    volta();
  }
});

test('tts: sessão por cookie válida também entra (sem token)', async () => {
  const volta = mockFetch(peixeOk());
  try {
    const { env, req } = await comSessao({ text: 'Oi' });
    const { status, corpo } = await json(await rotaTts(req, env));
    assert.equal(status, 200);
    assert.equal(corpo.provider, 'fish');
  } finally {
    volta();
  }
});

test('tts: sem FISH_KEY → 501 dizendo onde criar o segredo', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    const env = envBase();
    delete env.FISH_KEY;
    const { status, corpo } = await json(await rotaTts(comToken({ text: 'Oi' }), env));
    assert.equal(status, 501);
    assert.match(corpo.error, /FISH_KEY/);
    assert.equal(vistos.length, 0);
  } finally {
    volta();
  }
});

test('tts: texto vazio, só espaços, JSON inválido ou longo demais → 400', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    for (const corpo of [{ text: '' }, { text: '   ' }, {}, { text: 'a'.repeat(3001) }]) {
      const { status } = await json(await rotaTts(comToken(corpo), envBase()));
      assert.equal(status, 400, JSON.stringify(corpo).slice(0, 40));
    }
    const { status } = await json(
      await rotaTts(pedido('não-json', { 'X-Video-Token': TOKEN }), envBase())
    );
    assert.equal(status, 400);
    assert.equal(vistos.length, 0);
  } finally {
    volta();
  }
});

test('tts: texto com 3000 letras passa', async () => {
  const volta = mockFetch(peixeOk());
  try {
    const { status } = await json(await rotaTts(comToken({ text: 'a'.repeat(3000) }), envBase()));
    assert.equal(status, 200);
  } finally {
    volta();
  }
});

test('tts: reference_id fora do formato ou fora da lista → 400, sem chamar o Fish', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    for (const reference_id of [
      'curto',
      'tem espaço',
      'a'.repeat(65),
      '0ba1afd27db44eb2b4cb27fd331b93ab', // 32 hex, formato ok, mas fora da lista
      'invalido!'
    ]) {
      const { status, corpo } = await json(
        await rotaTts(comToken({ text: 'Oi', reference_id }), envBase())
      );
      assert.equal(status, 400, reference_id);
      assert.match(corpo.error, /Voz/);
    }
    assert.equal(vistos.length, 0);
  } finally {
    volta();
  }
});

test('tts: reference_id da lista vai para o Fish', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    const { status } = await json(
      await rotaTts(comToken({ text: 'Oi', reference_id: VOZ }), envBase())
    );
    assert.equal(status, 200);
    assert.equal(JSON.parse(vistos[0][1].body).reference_id, VOZ);
  } finally {
    volta();
  }
});

test('tts: speed fora de 0,5–2 ou não numérico → 400; ausente ou null vira 1', async () => {
  const vistos = [];
  const volta = mockFetch(() => peixeOk(), vistos);
  try {
    for (const speed of [0.4, 2.1, 0, '1.5']) {
      const { status } = await json(await rotaTts(comToken({ text: 'Oi', speed }), envBase()));
      assert.equal(status, 400, String(speed));
    }
    const { status } = await json(await rotaTts(comToken({ text: 'Oi', speed: 1.5 }), envBase()));
    assert.equal(status, 200);
    assert.equal(JSON.parse(vistos[0][1].body).prosody.speed, 1.5);
    const nulo = await json(await rotaTts(comToken({ text: 'Oi', speed: null }), envBase()));
    assert.equal(nulo.status, 200);
    assert.equal(JSON.parse(vistos[1][1].body).prosody.speed, 1);
    assert.equal(vistos.length, 2);
  } finally {
    volta();
  }
});

test('tts: language diferente de pt-BR → 400; ausente vira pt-BR', async () => {
  const vistos = [];
  const volta = mockFetch(peixeOk(), vistos);
  try {
    const { status } = await json(
      await rotaTts(comToken({ text: 'Oi', language: 'en-US' }), envBase())
    );
    assert.equal(status, 400);
    const ok = await json(await rotaTts(comToken({ text: 'Oi', language: 'pt-BR' }), envBase()));
    assert.equal(ok.status, 200);
    assert.equal(JSON.parse(vistos[0][1].body).language, 'pt-BR');
  } finally {
    volta();
  }
});

test('tts: concatena o áudio em ordem de chunk_seq e fica com o último alignment não nulo', async () => {
  const volta = mockFetch(
    peixeOk([
      evAudio(1, 'SEGUNDO'),
      evAudio(0, 'PRIMEIRO', alinhamento([['um', 0, 0.5]], 0.5)),
      evAudio(
        2,
        'TERCEIRO',
        alinhamento(
          [
            ['um', 0, 0.5],
            ['dois', 0.5, 1]
          ],
          1
        )
      ),
      evAudio(3, 'QUARTO') // alignment null de novo: não apaga o último válido
    ])
  );
  try {
    const { status, corpo } = await json(await rotaTts(comToken({ text: 'Oi' }), envBase()));
    assert.equal(status, 200);
    assert.equal(atob(corpo.audio_base64), 'PRIMEIROSEGUNDOTERCEIROQUARTO');
    assert.deepEqual(corpo.segments, [
      { text: 'um', start: 0, end: 0.5 },
      { text: 'dois', start: 0.5, end: 1 }
    ]);
    assert.equal(corpo.duration_s, 1);
  } finally {
    volta();
  }
});

test('tts: sem duration no alignment, a duração é o fim do último segmento', async () => {
  const volta = mockFetch(peixeOk([evAudio(0, 'OI', alinhamento([['Oi', 0, 0.7]]))]));
  try {
    const { status, corpo } = await json(await rotaTts(comToken({ text: 'Oi' }), envBase()));
    assert.equal(status, 200);
    assert.equal(corpo.duration_s, 0.7);
  } finally {
    volta();
  }
});

test('tts: Fish 400/429/5xx → 502 com só o código, sem vazar o corpo dele', async () => {
  for (const statusFish of [400, 429, 500]) {
    const volta = mockFetch(new Response('{"detail":"segredo-do-fish"}', { status: statusFish }));
    try {
      const { status, corpo } = await json(await rotaTts(comToken({ text: 'Oi' }), envBase()));
      assert.equal(status, 502, String(statusFish));
      assert.equal(typeof corpo.error, 'string');
      assert.equal(corpo.error.includes('segredo-do-fish'), false);
      assert.match(corpo.error, new RegExp(String(statusFish)));
    } finally {
      volta();
    }
  }
});

test('tts: Fish demorando demais (AbortError) ou sem áudio → 502', async () => {
  const erro = new Error('a operação foi cancelada');
  erro.name = 'AbortError';
  let volta = mockFetch(() => {
    throw erro;
  });
  try {
    const { status, corpo } = await json(await rotaTts(comToken({ text: 'Oi' }), envBase()));
    assert.equal(status, 502);
    assert.match(corpo.error, /demorou demais/);
  } finally {
    volta();
  }
  volta = mockFetch(new Response(sse([{ content: 'nada de áudio aqui' }])));
  try {
    const { status } = await json(await rotaTts(comToken({ text: 'Oi' }), envBase()));
    assert.equal(status, 502);
  } finally {
    volta();
  }
});

test('tts: GET não é aceito', async () => {
  const { status } = await json(
    await rotaTts(
      new Request('https://x/api/tts', { headers: { 'X-Video-Token': TOKEN } }),
      envBase()
    )
  );
  assert.equal(status, 405);
});
