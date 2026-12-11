import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscaFotoComFallback, pontuaFoto, rankearFotos } from '../js/video-fotos-fallback.js';

test('tenta a consulta em português quando a busca em inglês não combina com a cena', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback(
    {
      en: 'International Space Station orbiting Earth at night',
      pt: 'Estação Espacial Internacional orbitando a Terra à noite'
    },
    async (termo, fonte, _pagina, _erro, idioma) => {
      chamadas.push([fonte, idioma, termo]);
      if (idioma === 'pt')
        return [
          { url: 'pt.jpg', titulo: 'Estação Espacial Internacional orbitando a Terra à noite' }
        ];
      return [{ url: 'ruim.jpg', titulo: 'galáxia distante e estrelas' }];
    },
    false
  );
  assert.deepEqual(
    chamadas.map(x => x[1]),
    ['en', 'pt']
  );
  assert.equal(resultado[0].url, 'pt.jpg');
});

test('não considera resultados genéricos como correspondência suficiente', () => {
  const consultas = ['International Space Station orbiting Earth at night'];
  assert.ok(pontuaFoto({ titulo: 'galaxy stars universe' }, consultas) < 0.2);
  assert.ok(pontuaFoto({ titulo: 'International Space Station over Earth' }, consultas) > 0.5);
});

test('prefere uma imagem mais relacionada encontrada numa fonte posterior', async () => {
  const resultado = await buscaFotoComFallback(
    { en: 'red fox in snowy forest', pt: 'raposa vermelha em floresta nevada' },
    async (_termo, fonte, _pagina, _erro, idioma) => {
      if (fonte === 'commons' && idioma === 'en')
        return [{ url: 'fraca.jpg', titulo: 'fox animal' }];
      if (fonte === 'commons') return [];
      if (fonte === 'nasa' && idioma === 'en')
        return [{ url: 'boa.jpg', titulo: 'red fox in snowy forest' }];
      return [];
    },
    false
  );
  assert.equal(resultado[0].url, 'boa.jpg');
});

test('ordena e remove duplicatas, descartando resultados sem relação', () => {
  const fotos = [
    { url: 'a.jpg', titulo: 'fox animal' },
    { url: 'b.jpg', titulo: 'red fox in snowy forest' },
    { url: 'b.jpg', titulo: 'red fox in snowy forest' },
    { url: 'c.jpg', titulo: 'galaxy stars' }
  ];
  const resultado = rankearFotos(fotos, ['red fox in snowy forest']);
  assert.deepEqual(
    resultado.map(x => x.url),
    ['b.jpg']
  );
});

test('usa NASA sem Pixabay quando a chave não está configurada', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback(
    { en: 'Mars rover on the surface', pt: 'rover em Marte na superfície' },
    async (_termo, fonte, _pagina, _erro, idioma) => {
      chamadas.push([fonte, idioma]);
      return fonte === 'nasa' ? [{ url: 'mars.jpg', titulo: 'Mars rover on the surface' }] : [];
    },
    false
  );
  assert.deepEqual(
    chamadas.map(x => x[0]),
    ['commons', 'commons', 'nasa']
  );
  assert.equal(resultado[0].url, 'mars.jpg');
});

test('devolve lista vazia quando nenhuma fonte encontra resultados relevantes', async () => {
  const resultado = await buscaFotoComFallback(
    { en: 'deep sea submarine', pt: 'submarino em águas profundas' },
    async () => [{ url: 'unrelated.jpg', titulo: 'flower garden' }],
    true
  );
  assert.deepEqual(resultado, []);
});

test('Brave é o motor principal: com resultado bom nele, nem procura nas fontes de fallback', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback(
    { en: 'red fox in snowy forest', pt: 'raposa vermelha em floresta nevada' },
    async (_termo, fonte, _pagina, _erro, idioma) => {
      chamadas.push([fonte, idioma]);
      return fonte === 'brave' ? [{ url: 'brave.jpg', titulo: 'red fox in snowy forest' }] : [];
    },
    { brave: true, pixabay: true }
  );
  assert.deepEqual(chamadas, [['brave', 'en']]);
  assert.equal(resultado[0].url, 'brave.jpg');
});

test('se o Brave falhar ou não retornar nada, cai para Wikimedia, Pixabay e NASA nessa ordem', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback(
    { en: 'Mars rover on the surface', pt: 'rover em Marte na superfície' },
    async (_termo, fonte, _pagina, _erro, idioma) => {
      chamadas.push(fonte);
      if (fonte === 'brave') return []; // buscaFotos já transforma erro em lista vazia
      return fonte === 'pixabay'
        ? [{ url: 'pixabay.jpg', titulo: 'Mars rover on the surface' }]
        : [];
    },
    { brave: true, pixabay: true }
  );
  assert.deepEqual(chamadas, ['brave', 'brave', 'commons', 'commons', 'pixabay']);
  assert.equal(resultado[0].url, 'pixabay.jpg');
});

test('sem a chave do Brave, a ordem antiga continua (Wikimedia, Pixabay, NASA)', async () => {
  const chamadas = [];
  await buscaFotoComFallback(
    { en: 'deep sea submarine', pt: 'submarino em águas profundas' },
    async (_termo, fonte) => {
      chamadas.push(fonte);
      return [];
    },
    { brave: false, pixabay: false }
  );
  assert.deepEqual(chamadas, ['commons', 'commons', 'nasa', 'nasa']);
});

/* --- Ranking sem visão (A): a nota não é só palavra do termo no título --- */
import { ordenarFotos, penalidadeFoto } from '../js/video-fotos-fallback.js';

const CONSULTAS_ACARAU = [
  { termo: 'Acaraú Ceará Brazil aerial beach town', idioma: 'en' },
  { termo: 'Acaraú Ceará vista aérea praia cidade', idioma: 'pt' }
];
const MAGNIFIC = {
  url: 'https://magnific.com/acarau.jpg',
  pagina: 'https://magnific.com/foto-acarau',
  autor: 'magnific.com',
  fonte: 'Brave',
  titulo: 'Acaraú Ceará Brazil aerial beach town',
  largura: 1600,
  altura: 900
};
const COMMONS_ACARAU = {
  url: 'https://upload.wikimedia.org/acarau.jpg',
  pagina: 'https://commons.wikimedia.org/wiki/File:Acaraú',
  autor: 'Fulana',
  fonte: 'Wikimedia Commons',
  titulo: 'Vista aérea de Acaraú, Ceará, praia e cidade',
  largura: 1200,
  altura: 1600
};

test('caso Acaraú: stock com título espelho perde para a foto certa do Commons', () => {
  const notaStock = pontuaFoto(MAGNIFIC, CONSULTAS_ACARAU, { formato: 'vertical' });
  const notaCerta = pontuaFoto(COMMONS_ACARAU, CONSULTAS_ACARAU, { formato: 'vertical' });
  assert.ok(notaCerta > notaStock, `certa ${notaCerta} deveria ganhar do stock ${notaStock}`);
  assert.ok(penalidadeFoto(MAGNIFIC, CONSULTAS_ACARAU, {}) >= 0.4);
  const ordem = rankearFotos([MAGNIFIC, COMMONS_ACARAU], CONSULTAS_ACARAU, 0.3, {
    formato: 'vertical'
  });
  assert.equal(ordem[0].autor, 'Fulana');
});

test('stock penalizado não encerra a busca: português e fallback ainda competem', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback(
    { en: 'Acaraú Ceará Brazil aerial beach town', pt: 'Acaraú Ceará vista aérea praia cidade' },
    async (_termo, fonte, _pagina, _erro, idioma) => {
      chamadas.push([fonte, idioma]);
      if (fonte === 'brave') return [MAGNIFIC];
      if (fonte === 'commons') return [COMMONS_ACARAU];
      return [];
    },
    { brave: true, pixabay: false },
    { formato: 'vertical' }
  );
  assert.ok(chamadas.length > 1, 'não podia parar no Brave em inglês');
  assert.equal(resultado[0].autor, 'Fulana');
});

test('palavra rara (nome do lugar) pesa mais que palavra genérica', () => {
  const consultas = [{ termo: 'Acaraú Ceará aerial beach', idioma: 'en' }];
  const soGenerica = { url: 'g.jpg', autor: 'x.com', titulo: 'aerial beach paradise' };
  const soNome = { url: 'n.jpg', autor: 'x.com', titulo: 'Acaraú Ceará' };
  assert.ok(pontuaFoto(soNome, consultas) > pontuaFoto(soGenerica, consultas));
});

test('radical simples: praias combina com praia, orbiting com orbit', () => {
  assert.ok(pontuaFoto({ titulo: 'praias do Ceará' }, ['praia Ceará']) > 0.5);
  assert.ok(pontuaFoto({ titulo: 'station orbiting earth' }, ['station orbit earth']) > 0.5);
  /* erro de digitação não é radical: "coffe beens" não combina com "Coffee in space" */
  assert.ok(pontuaFoto({ titulo: 'Coffee in space' }, ['coffe beens']) < 0.3);
});

test('logo/brasão/mapa perdem ponto; foto pequena e proporção errada também', () => {
  const consultas = CONSULTAS_ACARAU;
  const brasao = {
    url: 'b.png',
    autor: 'x.com',
    titulo: 'Brasão de Acaraú Ceará',
    largura: 800,
    altura: 800
  };
  assert.ok(penalidadeFoto(brasao, consultas, {}) >= 0.3);
  assert.ok(
    pontuaFoto(brasao, consultas, { formato: 'vertical' }) <
      pontuaFoto(COMMONS_ACARAU, consultas, { formato: 'vertical' })
  );
  const pequena = { ...COMMONS_ACARAU, url: 'p.jpg', largura: 320, altura: 240 };
  assert.ok(
    pontuaFoto(pequena, consultas, { formato: 'vertical' }) <
      pontuaFoto(COMMONS_ACARAU, consultas, { formato: 'vertical' })
  );
  const deitada = { ...COMMONS_ACARAU, url: 'd.jpg', largura: 1920, altura: 600 };
  assert.ok(
    pontuaFoto(deitada, consultas, { formato: 'vertical' }) <
      pontuaFoto(COMMONS_ACARAU, consultas, { formato: 'vertical' })
  );
});

test('não repete a imagem de outra cena; mesmo site repetido perde um pouco', () => {
  const consultas = CONSULTAS_ACARAU;
  const usada = pontuaFoto(COMMONS_ACARAU, consultas, { usadas: new Set([COMMONS_ACARAU.url]) });
  assert.equal(usada, 0);
  const mesmoSite = pontuaFoto(COMMONS_ACARAU, consultas, {
    sitesUsados: new Set(['commons.wikimedia.org'])
  });
  assert.ok(mesmoSite < pontuaFoto(COMMONS_ACARAU, consultas, {}));
});

test('grade manual ordena pelo ranking sem esconder nenhum resultado', () => {
  const semRelacao = { url: 'z.jpg', autor: 'x.com', titulo: 'galáxia distante' };
  const ordem = ordenarFotos([MAGNIFIC, semRelacao, COMMONS_ACARAU], CONSULTAS_ACARAU, {
    formato: 'vertical'
  });
  assert.equal(ordem.length, 3);
  assert.equal(ordem[0].autor, 'Fulana');
  assert.equal(ordem[2].url, 'z.jpg');
});
