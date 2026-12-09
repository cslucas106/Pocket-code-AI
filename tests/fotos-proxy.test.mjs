/* Proxy de fotos /api/foto: downloads mockados para testar allowlist, redirecionamentos e limite sem rede externa. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rotaFoto, urlFotoLiberada } from '../functions/_proxy/dados.js';

const URL_OK = 'https://pixabay.com/get/foto.jpg';
const pedido = (url = URL_OK) => {
  const req = new Request('https://x/api/foto?url=' + encodeURIComponent(url));
  return rotaFoto(req, new URL(req.url));
};
const json = async r => ({ status: r.status, corpo: await r.json() });
function mockFetch(resposta, vistos = []) {
  const antes = globalThis.fetch;
  globalThis.fetch = async (u, init) => {
    vistos.push([String(u), init]);
    return typeof resposta === 'function' ? resposta(u, init) : resposta;
  };
  return () => { globalThis.fetch = antes; };
}

test('fotos: allowlist aceita apenas HTTPS e hosts exatos', () => {
  assert.equal(urlFotoLiberada(URL_OK)?.hostname, 'pixabay.com');
  assert.equal(urlFotoLiberada('http://pixabay.com/a.jpg'), null);
  assert.equal(urlFotoLiberada('https://pixabay.com.evil.test/a.jpg'), null);
  assert.equal(urlFotoLiberada('https://evil.test/a.jpg'), null);
  assert.equal(urlFotoLiberada('https://user@pixabay.com/a.jpg'), null);
});

test('fotos: redireciona Pixabay para CDN autorizada e baixa a imagem', async () => {
  const vistos = [];
  const volta = mockFetch((u) => String(u) === URL_OK
    ? new Response(null, { status: 302, headers: { location: 'https://cdn.pixabay.com/a.jpg' } })
    : new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }), vistos);
  try {
    const { status, corpo } = await json(await pedido());
    assert.equal(status, 200);
    assert.equal(corpo.mime, 'image/jpeg');
    assert.equal(atob(corpo.image), '\x01\x02\x03');
    assert.deepEqual(vistos.map(x => x[0]), [URL_OK, 'https://cdn.pixabay.com/a.jpg']);
    assert.equal(vistos[0][1].redirect, 'manual');
  } finally { volta(); }
});

test('fotos: bloqueia redirecionamento para domínio não autorizado sem requisitá-lo', async () => {
  const vistos = [];
  const volta = mockFetch(new Response(null, { status: 302, headers: { location: 'https://evil.test/foto.jpg' } }), vistos);
  try {
    const { status, corpo } = await json(await pedido());
    assert.equal(status, 502);
    assert.match(corpo.error, /domínio não permitido/);
    assert.equal(vistos.length, 1);
  } finally { volta(); }
});

test('fotos: limita a cadeia de redirecionamentos', async () => {
  const vistos = [];
  const volta = mockFetch((u) => {
    const n = vistos.length;
    return new Response(null, { status: 302, headers: { location: n % 2 ? URL_OK : 'https://cdn.pixabay.com/proximo.jpg' } });
  }, vistos);
  try {
    const { status, corpo } = await json(await pedido());
    assert.equal(status, 502);
    assert.match(corpo.error, /muitas vezes/);
    assert.equal(vistos.length, 4);
  } finally { volta(); }
});

test('fotos: recusa Content-Length maior que 6 MB antes de ler o corpo', async () => {
  let lido = false;
  const body = new ReadableStream({ pull(c) { lido = true; c.enqueue(new Uint8Array([1])); c.close(); } }, { highWaterMark: 0 });
  const volta = mockFetch(new Response(body, { headers: {
    'content-type': 'image/jpeg', 'content-length': String(6 * 1024 * 1024 + 1)
  }}));
  try {
    const { status, corpo } = await json(await pedido());
    assert.equal(status, 413);
    assert.match(corpo.error, /6 MB/);
    assert.equal(lido, false);
  } finally { volta(); }
});

test('fotos: interrompe stream ao ultrapassar 6 MB mesmo sem Content-Length', async () => {
  let cancelado = false;
  const body = new ReadableStream({
    pull(c) { c.enqueue(new Uint8Array(1024 * 1024)); },
    cancel() { cancelado = true; }
  }, { highWaterMark: 0 });
  const volta = mockFetch(new Response(body, { headers: { 'content-type': 'image/png' } }));
  try {
    const { status, corpo } = await json(await pedido());
    assert.equal(status, 413);
    assert.match(corpo.error, /6 MB/);
    assert.equal(cancelado, true);
  } finally { volta(); }
});
