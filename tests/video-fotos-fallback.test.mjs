import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscaFotoComFallback } from '../js/video-fotos-fallback.js';

test('usa NASA automaticamente quando Commons e Pixabay não retornam fotos', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback('Saturno', async (_termo, fonte) => {
    chamadas.push(fonte);
    return fonte === 'nasa' ? [{ titulo: 'Saturno' }] : [];
  }, true);
  assert.deepEqual(chamadas, ['commons', 'pixabay', 'nasa']);
  assert.deepEqual(resultado, [{ titulo: 'Saturno' }]);
});

test('usa NASA sem tentar Pixabay quando a chave não está configurada', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback('Marte', async (_termo, fonte) => {
    chamadas.push(fonte);
    return fonte === 'nasa' ? [{ titulo: 'Marte' }] : [];
  }, false);
  assert.deepEqual(chamadas, ['commons', 'nasa']);
  assert.equal(resultado[0].titulo, 'Marte');
});

test('para na primeira fonte que encontra fotos', async () => {
  const chamadas = [];
  const resultado = await buscaFotoComFallback('Lua', async (_termo, fonte) => {
    chamadas.push(fonte);
    return fonte === 'commons' ? [{ titulo: 'Lua Commons' }] : [];
  }, true);
  assert.deepEqual(chamadas, ['commons']);
  assert.equal(resultado[0].titulo, 'Lua Commons');
});

test('devolve lista vazia quando nenhuma fonte encontra imagens', async () => {
  const resultado = await buscaFotoComFallback('objeto inexistente', async () => [], true);
  assert.deepEqual(resultado, []);
});
