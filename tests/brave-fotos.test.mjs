/* Brave como motor principal de imagens: proxy /api/fotos?fonte=brave (chave só no servidor, Safe Search
   ligado/desligado) e download da imagem original assinada pelo /api/foto. Sem rede externa: fetch mockado. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rotaFotos, fotosDoBrave } from '../functions/_proxy/fotos.js';
import { rotaFoto } from '../functions/_proxy/dados.js';
import { fotoValida, MAX_FOTOS, MAX_CENAS } from '../js/video-regras.js';

const ENV = {
  BRAVE_API_KEY: 'chave-de-teste',
  SESSION_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres'
};
const pede = (q, env = ENV) =>
  rotaFotos(new Request('https://x/api/fotos'), env, new URL('https://x/api/fotos?' + q));

const RESULTADO = {
  title: 'Caju maduro no pé',
  url: 'https://exemplo.com/caju',
  source: 'exemplo.com',
  thumbnail: {
    src: 'https://imgs.search.brave.com/abc/rs:fit:500:0:0:0/g:ce/x',
    width: 500,
    height: 333
  },
  properties: { url: 'https://cdn.exemplo.com/caju.jpg', width: 1920, height: 1280 }
};

function mockFetch(resposta, vistos = []) {
  const antes = globalThis.fetch;
  globalThis.fetch = async (u, init) => {
    vistos.push([String(u), init]);
    return typeof resposta === 'function' ? resposta(u, init) : resposta;
  };
  return () => {
    globalThis.fetch = antes;
  };
}

test('brave: sem a chave no Cloudflare responde 501 (e o app cai para o fallback)', async () => {
  const r = await pede('fonte=brave&q=caju', {});
  assert.equal(r.status, 501);
  assert.match((await r.json()).error, /BRAVE_API_KEY/);
});

test('brave: busca com a chave no cabeçalho, Safe Search ligado por padrão, e normaliza o resultado', async () => {
  const vistos = [];
  const volta = mockFetch(
    Response.json({
      results: [
        RESULTADO,
        { ...RESULTADO, title: 'duplicada' },
        {
          title: 'sem miniatura do Brave',
          url: 'https://exemplo.com/x',
          thumbnail: { src: 'https://evil.test/x.jpg' },
          properties: { url: 'https://evil.test/x.jpg' }
        }
      ]
    }),
    vistos
  );
  try {
    const r = await pede('fonte=brave&q=caju&idioma=pt');
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.fotos.length, 1, 'duplicada e resultado fora do Brave saem');
    const f = j.fotos[0];
    assert.equal(f.url, 'https://cdn.exemplo.com/caju.jpg');
    assert.equal(f.miniatura, RESULTADO.thumbnail.src);
    assert.equal(f.pagina, 'https://exemplo.com/caju');
    assert.equal(f.autor, 'exemplo.com');
    assert.equal(f.licenca, '', 'sem frase de licença no crédito do vídeo');
    assert.equal(f.fonte, 'Brave');
    assert.ok(f.assinatura, 'imagem original leva a assinatura do servidor');
    assert.ok(fotoValida(f), 'a foto do Brave vale na cena do vídeo');
    assert.ok(!JSON.stringify(j).includes(ENV.BRAVE_API_KEY), 'a chave não volta para o app');
    const [url, init] = vistos[0];
    assert.match(url, /^https:\/\/api\.search\.brave\.com\/res\/v1\/images\/search\?/);
    assert.match(url, /safesearch=strict/);
    assert.match(url, /search_lang=pt/);
    assert.equal(init.headers['X-Subscription-Token'], ENV.BRAVE_API_KEY);
    assert.equal(init.redirect, 'manual', 'a chave não acompanha redirecionamentos');
  } finally {
    volta();
  }
});

test('brave: safesearch=0 desliga o filtro (safesearch=off na API)', async () => {
  const vistos = [];
  const volta = mockFetch(Response.json({ results: [RESULTADO] }), vistos);
  try {
    await pede('fonte=brave&q=caju&safesearch=0');
    assert.match(vistos[0][0], /safesearch=off/);
    await pede('fonte=brave&q=caju&safesearch=1');
    assert.match(vistos[1][0], /safesearch=strict/);
  } finally {
    volta();
  }
});

test('brave: página 2 pede mais resultados de uma vez e corta a fatia (a API não tem offset)', async () => {
  const vistos = [];
  const muitos = Array.from({ length: 30 }, (_, i) => ({
    ...RESULTADO,
    title: 'foto ' + i,
    url: 'https://exemplo.com/foto-' + i,
    properties: { url: 'https://cdn.exemplo.com/foto-' + i + '.jpg', width: 1000, height: 800 }
  }));
  const volta = mockFetch(Response.json({ results: muitos }), vistos);
  try {
    const j = await (await pede('fonte=brave&q=caju&pagina=2')).json();
    assert.match(vistos[0][0], /count=48/);
    assert.equal(j.fotos.length, 6);
    assert.equal(j.fotos[0].titulo, 'foto 24');
  } finally {
    volta();
  }
});

test('brave: /api/foto baixa a imagem original só com a assinatura do servidor', async () => {
  const voltaBusca = mockFetch(Response.json({ results: [RESULTADO] }));
  let foto;
  try {
    foto = (await (await pede('fonte=brave&q=caju')).json()).fotos[0];
  } finally {
    voltaBusca();
  }
  const vistos = [];
  const volta = mockFetch(
    () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }),
    vistos
  );
  try {
    const baixa = q =>
      rotaFoto(new Request('https://x/api/foto'), new URL('https://x/api/foto?' + q), ENV);
    const semAssinatura = await baixa('url=' + encodeURIComponent(foto.url));
    assert.equal(semAssinatura.status, 403, 'sem assinatura, site fora da lista não baixa');
    const errada = await baixa(
      'url=' + encodeURIComponent(foto.url) + '&assinatura=assinatura-errada'
    );
    assert.equal(errada.status, 403);
    const ok = await baixa(
      'url=' + encodeURIComponent(foto.url) + '&assinatura=' + encodeURIComponent(foto.assinatura)
    );
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).mime, 'image/jpeg');
    /* a miniatura do Brave baixa pela lista liberada, sem assinatura (é o plano B do app) */
    const mini = await baixa('url=' + encodeURIComponent(foto.miniatura));
    assert.equal(mini.status, 200);
    assert.deepEqual(
      vistos.map(x => x[0]),
      [foto.url, foto.miniatura],
      'só os endereços autorizados foram buscados'
    );
  } finally {
    volta();
  }
});

test('brave: fotosDoBrave usa a miniatura quando a original não é site público https', () => {
  const [f] = fotosDoBrave({
    results: [
      {
        ...RESULTADO,
        properties: { url: 'http://127.0.0.1/caju.jpg', width: 10, height: 10 }
      }
    ]
  });
  assert.equal(f.url, RESULTADO.thumbnail.src);
  assert.ok(fotoValida(f));
});

test('brave: crédito sem frase de licença e teto de fotos é uma por cena', () => {
  const f = {
    url: 'https://cdn.exemplo.com/caju.jpg',
    pagina: 'https://exemplo.com/caju',
    autor: 'exemplo.com',
    licenca: '',
    fonte: 'Brave'
  };
  assert.ok(fotoValida(f));
  assert.ok(fotoValida({ ...f, licenca: 'Confira a licença na fonte' }), 'pedido antigo continua válido');
  assert.equal(MAX_FOTOS, MAX_CENAS);
  assert.ok(MAX_FOTOS > 6, 'sem o teto antigo de 6 fotos por vídeo');
});
