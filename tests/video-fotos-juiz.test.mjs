/* Juiz de fotos (B): uma chamada de IA de texto por vídeo julgando as candidatas por metadados.
   IA mockada: escolha válida, inválida, falha e demora caem para o ranking sem quebrar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cenasParaJulgar, escolhasDaResposta, julgaFotos } from '../js/video-fotos-juiz.js';

const CENA = {
  tipo: 'numero',
  titulo: 'População de Acaraú',
  narracao: 'Acaraú tem cerca de 65 mil habitantes.',
  fotoBusca: 'Acaraú Ceará Brazil aerial beach town',
  fotoBuscaPt: 'Acaraú Ceará vista aérea praia cidade'
};
const STOCK = {
  url: 'https://magnific.com/acarau.jpg',
  pagina: 'https://magnific.com/foto',
  autor: 'magnific.com',
  fonte: 'Brave',
  titulo: 'Acaraú Ceará Brazil aerial beach town',
  largura: 1600,
  altura: 900
};
const CERTA = {
  url: 'https://upload.wikimedia.org/acarau.jpg',
  pagina: 'https://commons.wikimedia.org/wiki/File:Acaraú',
  autor: 'Fulana',
  fonte: 'Wikimedia Commons',
  titulo: 'Vista aérea de Acaraú, Ceará, praia e cidade',
  largura: 1200,
  altura: 1600
};
const BRASAO = {
  url: 'https://exemplo.com/brasao.png',
  autor: 'exemplo.com',
  fonte: 'Brave',
  titulo: 'Brasão de Acaraú Ceará praia cidade',
  largura: 1000,
  altura: 1000
};

test('só julga cena com dúvida real: vencedora óbvia não gasta chamada', async () => {
  let chamadas = 0;
  const pedeIa = async () => {
    chamadas++;
    return '{"escolhas":{"0":0}}';
  };
  const obvia = [{ ...CERTA, titulo: 'Acaraú Ceará Brazil aerial beach town praia cidade vista' }];
  const r = await julgaFotos(
    [CENA],
    { 0: [...obvia, { url: 'x.jpg', titulo: 'galáxia', autor: 'x.com' }] },
    pedeIa,
    {}
  );
  assert.deepEqual(r, {});
  assert.equal(chamadas, 0);
  assert.equal(cenasParaJulgar([CENA], { 0: [CERTA] }).length, 0); // candidata única também não
});

test('IA escolhe índice válido e a foto trocada é a dela', async () => {
  let pedido = '';
  const pedeIa = async msgs => {
    pedido = msgs[0].content;
    return '```json\n{"escolhas":{"0":1}}\n```';
  };
  const r = await julgaFotos([CENA], { 0: [STOCK, CERTA] }, pedeIa, { formato: 'vertical' });
  assert.equal(r[0].autor, 'Fulana');
  assert.match(pedido, /magnific\.com/);
  assert.match(pedido, /65 mil habitantes/);
});

test('uma chamada só para todas as cenas do vídeo', async () => {
  let chamadas = 0;
  const pedeIa = async () => {
    chamadas++;
    return '{"escolhas":{"0":1,"1":0}}';
  };
  const cenas = [CENA, { ...CENA, narracao: 'Outra cena sobre Acaraú.' }];
  const r = await julgaFotos(cenas, { 0: [STOCK, CERTA], 1: [BRASAO, CERTA] }, pedeIa, {});
  assert.equal(chamadas, 1);
  assert.equal(r[0].autor, 'Fulana');
  assert.equal(r[1].autor, 'exemplo.com');
});

test('resposta inválida ou índice fora da lista: vale o ranking (sem escolha do juiz)', async () => {
  for (const resposta of [
    'não sei',
    '{"escolhas":{"0":9}}',
    '{"escolhas":{"0":"1"}}',
    '{"outra":1}'
  ]) {
    const r = await julgaFotos([CENA], { 0: [STOCK, CERTA] }, async () => resposta, {});
    assert.deepEqual(r, {}, resposta);
  }
  assert.deepEqual(escolhasDaResposta('lixo', [{ i: 0, candidatas: [STOCK] }]), {});
});

test('falha ou demora da IA: vale o ranking, sem quebrar a montagem', async () => {
  const falha = await julgaFotos(
    [CENA],
    { 0: [STOCK, CERTA] },
    async () => {
      throw Error('sem rede');
    },
    {}
  );
  assert.deepEqual(falha, {});
  const lenta = await julgaFotos(
    [CENA],
    { 0: [STOCK, CERTA] },
    () => new Promise(res => setTimeout(() => res('{"escolhas":{"0":1}}'), 200)),
    { tempoMaxMs: 20 }
  );
  assert.deepEqual(lenta, {});
});

test('sem candidatas, não chama a IA', async () => {
  let chamadas = 0;
  const r = await julgaFotos(
    [CENA],
    {},
    async () => {
      chamadas++;
      return '{}';
    },
    {}
  );
  assert.deepEqual(r, {});
  assert.equal(chamadas, 0);
});
