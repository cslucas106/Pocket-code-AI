/* Proxy /api/som (sons de ambiente do Freesound): o fetch do cdn é mockado (sem rede de verdade).
   Cobre o retry do app por baixo: 429 volta com retryAfter, timeout vira "demorou demais" e o TEMPO é 30 s,
   alinhado com os 30 s do baixaSom (js/video-sons.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rotaSom, TEMPO } from '../functions/_proxy/sons.js';

const URL_SOM = 'https://cdn.freesound.org/previews/1/1_2-hq.mp3';
const pedido = (url = URL_SOM) => new Request('https://x/api/som?url=' + encodeURIComponent(url));
/* rotaSom(request, url): o segundo argumento é o URL da requisição, como o roteador passa. */
const chama = (url = URL_SOM) => {
  const req = pedido(url);
  return rotaSom(req, new URL(req.url));
};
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

/* MP3 mínimo: começa com "ID3", como o proxy exige. */
const mp3Ok = (bytes = [0x49, 0x44, 0x33, 1, 2, 3]) => new Response(new Uint8Array(bytes));

test('sons: TEMPO é 30 s, igual ao timeout do app', () => {
  assert.equal(TEMPO, 30000);
});

test('sons: som válido → 200 com áudio base64 e mime audio/mpeg', async () => {
  const vistos = [];
  const volta = mockFetch(mp3Ok(), vistos);
  try {
    const { status, corpo } = await json(await chama());
    assert.equal(status, 200);
    assert.equal(corpo.mime, 'audio/mpeg');
    assert.equal(atob(corpo.audio), 'ID3\x01\x02\x03');
    assert.equal(vistos.length, 1);
    assert.equal(vistos[0][0], URL_SOM);
  } finally {
    volta();
  }
});

test('sons: 429 do Freesound → 502 com retryAfter do cabeçalho', async () => {
  const volta = mockFetch(
    new Response('limite', { status: 429, headers: { 'retry-after': '12' } })
  );
  try {
    const { status, corpo } = await json(await chama());
    assert.equal(status, 502);
    assert.match(corpo.error, /429/);
    assert.equal(corpo.retryAfter, 12);
  } finally {
    volta();
  }
});

test('sons: 429 sem retry-after → retryAfter padrão de 10 s', async () => {
  const volta = mockFetch(new Response('limite', { status: 429 }));
  try {
    const { corpo } = await json(await chama());
    assert.equal(corpo.retryAfter, 10);
  } finally {
    volta();
  }
});

test('sons: Freesound demorando demais (AbortError) → 502 dizendo isso', async () => {
  const volta = mockFetch(async () => {
    const e = new Error('abortado');
    e.name = 'AbortError';
    throw e;
  });
  try {
    const { status, corpo } = await json(await chama());
    assert.equal(status, 502);
    assert.match(corpo.error, /demorou demais/);
  } finally {
    volta();
  }
});

test('sons: endereço fora do cdn → 403, sem chamar o Freesound', async () => {
  const vistos = [];
  const volta = mockFetch(mp3Ok(), vistos);
  try {
    const { status, corpo } = await json(await chama('https://exemplo.com/som.mp3'));
    assert.equal(status, 403);
    assert.match(corpo.error, /cdn\.freesound\.org/);
    assert.equal(vistos.length, 0);
  } finally {
    volta();
  }
});

test('sons: resposta que não é MP3 → 502', async () => {
  const volta = mockFetch(new Response(new Uint8Array([1, 2, 3, 4])));
  try {
    const { status, corpo } = await json(await chama());
    assert.equal(status, 502);
    assert.match(corpo.error, /Não é um MP3/);
  } finally {
    volta();
  }
});

test('sons: som maior que 3 MB → 413', async () => {
  const grande = new Uint8Array(3 * 1024 * 1024 + 1).fill(0xff);
  const volta = mockFetch(new Response(grande));
  try {
    const { status, corpo } = await json(await chama());
    assert.equal(status, 413);
    assert.match(corpo.error, /grande demais/);
  } finally {
    volta();
  }
});
