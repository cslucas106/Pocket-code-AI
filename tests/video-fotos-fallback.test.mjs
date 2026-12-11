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
