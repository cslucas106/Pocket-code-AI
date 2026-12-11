/* Ranking + juiz dos sons de ambiente: a escolha automática não ouve o som, julga metadados.
   Cobre voz/música/efeito pontual disfarçados de ambiente, som curto, CC0, duração da cena,
   repetição entre cenas, grade manual ordenada sem esconder e o juiz de IA (dúvida/fallback). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pontuaSom,
  penalidadeSom,
  rankearSonsComNota,
  ordenarSons
} from '../js/video-sons-ranking.js';
import { cenasParaJulgarSons, julgaSons, poeSonsComJuiz } from '../js/video-sons-juiz.js';
import { somValido } from '../js/video-regras.js';

const som = (extra = {}) => ({
  url: 'https://cdn.freesound.org/previews/1/1_2-hq.mp3',
  pagina: 'https://freesound.org/people/autor/sounds/1/',
  autor: 'autor',
  licenca: 'CC BY 4.0',
  titulo: 'Rain ambience',
  duracao: 20,
  fonte: 'Freesound',
  tags: ['rain', 'ambience'],
  ...extra
});

const CHUVA = som({
  url: 'https://cdn.freesound.org/previews/2/2_2-hq.mp3',
  autor: 'chuveiro',
  licenca: 'CC0',
  titulo: 'Heavy rain in the forest',
  tags: ['rain', 'forest', 'ambience'],
  descricao: 'rain falling in a forest',
  duracao: 25,
  avaliacao: 4.5,
  downloads: 2000
});
const VOZ = som({
  url: 'https://cdn.freesound.org/previews/3/3_2-hq.mp3',
  autor: 'locutor',
  titulo: 'Rain voice narration',
  tags: ['voice', 'rain', 'speech']
});
const MUSICA = som({
  url: 'https://cdn.freesound.org/previews/4/4_2-hq.mp3',
  autor: 'musico',
  titulo: 'Rain song melody',
  tags: ['music', 'rain', 'guitar'],
  duracao: 15
});
const CURTO = som({
  url: 'https://cdn.freesound.org/previews/5/5_2-hq.mp3',
  autor: 'pingo',
  titulo: 'Rain drop',
  tags: ['rain'],
  duracao: 2
});

test('ranking: chuva de verdade ganha de voz, música e som curto disfarçados', () => {
  const lista = rankearSonsComNota([VOZ, MUSICA, CURTO, CHUVA], 'rain forest', {
    duracaoCena: 10
  });
  assert.equal(lista[0].som, CHUVA);
  assert.ok(lista[0].score >= 0.85, `nota da chuva: ${lista[0].score}`);
  assert.equal(lista[0].penalidade, 0);
  const porUrl = Object.fromEntries(lista.map(x => [x.som.url, x]));
  assert.ok(porUrl[VOZ.url].penalidade >= 0.45);
  assert.ok(porUrl[MUSICA.url].penalidade >= 0.4);
  assert.ok(porUrl[CURTO.url].penalidade >= 0.25);
  assert.ok(porUrl[VOZ.url].score < 0.2);
  assert.ok(porUrl[MUSICA.url].score < 0.2);
});

test('ranking: penalidade não dispara quando o termo pede aquilo', () => {
  assert.equal(penalidadeSom(MUSICA, 'guitar music'), 0);
  assert.equal(penalidadeSom(VOZ, 'crowd voices cheering') < 0.45, true);
});

test('ranking: CC0 e duração que cobre a cena valem bônus', () => {
  const base = som({ titulo: 'Ocean sounds', tags: ['ocean'], duracao: 6 });
  const cc0 = { ...base, licenca: 'CC0' };
  const longa = { ...base, duracao: 20 };
  assert.ok(
    pontuaSom(cc0, 'ocean waves', { duracaoCena: 10 }) >
      pontuaSom(base, 'ocean waves', { duracaoCena: 10 })
  );
  assert.ok(
    pontuaSom(longa, 'ocean waves', { duracaoCena: 10 }) >
      pontuaSom(base, 'ocean waves', { duracaoCena: 10 })
  );
});

test('ranking: descrição apoia quando título e tags são genéricos', () => {
  const generico = som({
    titulo: 'Field recording 12',
    tags: ['ambience'],
    descricao: 'ocean waves on the beach at dawn'
  });
  const nada = som({ titulo: 'Field recording 13', tags: ['ambience'], descricao: 'wind' });
  assert.ok(pontuaSom(generico, 'ocean waves') > pontuaSom(nada, 'ocean waves'));
});

test('ranking: mesmo som em outra cena fica fora; mesmo autor perde um pouco', () => {
  const usadas = new Set([CHUVA.url]);
  assert.equal(penalidadeSom(CHUVA, 'rain forest', { usadas }) >= 1, true);
  const autoresUsados = new Set(['chuveiro']);
  assert.ok(pontuaSom(CHUVA, 'rain forest', { autoresUsados }) < pontuaSom(CHUVA, 'rain forest'));
});

test('grade manual ordena pelo ranking sem esconder nenhum resultado', () => {
  const ordenados = ordenarSons([VOZ, CHUVA, MUSICA], 'rain forest', { duracaoCena: 10 });
  assert.equal(ordenados.length, 3);
  assert.equal(ordenados[0], CHUVA);
});

test('somValido: metadados novos válidos; som antigo sem eles continua válido', () => {
  assert.equal(somValido(CHUVA), true);
  const antigo = { ...CHUVA };
  delete antigo.tags;
  delete antigo.descricao;
  delete antigo.avaliacao;
  delete antigo.downloads;
  assert.equal(somValido(antigo), true);
  assert.equal(somValido({ ...CHUVA, tags: 'rain' }), false);
  assert.equal(somValido({ ...CHUVA, avaliacao: 9 }), false);
  assert.equal(somValido({ ...CHUVA, downloads: -1 }), false);
});

/* ---------- juiz + escolha completa (poeSonsComJuiz) ---------- */

const pedido = () => ({
  cenas: [
    {
      tipo: 'texto',
      narracao: 'A chuva cai na floresta durante a noite inteira.',
      somBusca: 'rain forest'
    },
    {
      tipo: 'texto',
      narracao: 'E o rio enche com tanta água descendo da serra.',
      somBusca: 'rain forest'
    }
  ]
});

test('poeSons: escolhe pelo ranking, não o primeiro, e não repete som nem autor', async () => {
  const outraChuva = {
    ...CHUVA,
    url: 'https://cdn.freesound.org/previews/6/6_2-hq.mp3',
    autor: 'outra-pessoa',
    titulo: 'Rain forest ambience loop'
  };
  const p = await poeSonsComJuiz(pedido(), async () => [VOZ, CHUVA, outraChuva], null);
  assert.equal(p.cenas[0].som, CHUVA);
  assert.equal(p.cenas[1].som, outraChuva);
});

test('poeSons: só voz/música no resultado = cena sem som (nota abaixo do mínimo)', async () => {
  const p = await poeSonsComJuiz(pedido(), async () => [VOZ, MUSICA], null);
  assert.equal(p.cenas[0].som, undefined);
  assert.equal(p.cenas[1].som, undefined);
});

test('juiz: só julga cena com dúvida real; vencedora óbvia não gasta chamada', async () => {
  const classificadas = {
    0: rankearSonsComNota([CHUVA, VOZ], 'rain forest', { duracaoCena: 10 })
  };
  assert.equal(cenasParaJulgarSons(pedido().cenas, classificadas).length, 0);
  let chamou = 0;
  const r = await julgaSons(pedido().cenas, classificadas, async () => {
    chamou++;
    return '{}';
  });
  assert.deepEqual(r, {});
  assert.equal(chamou, 0);
});

test('juiz: na dúvida, a escolha válida da IA troca o som da cena', async () => {
  const a = som({
    url: 'https://cdn.freesound.org/previews/7/7_2-hq.mp3',
    autor: 'a',
    titulo: 'Rain forest',
    tags: ['rain', 'forest'],
    duracao: 20
  });
  const b = som({
    url: 'https://cdn.freesound.org/previews/9/9_2-hq.mp3',
    autor: 'b',
    titulo: 'Rain in forest at night',
    tags: ['rain', 'forest', 'night'],
    duracao: 18
  });
  const semJuiz = await poeSonsComJuiz({ cenas: [pedido().cenas[0]] }, async () => [a, b], null);
  const comJuiz = await poeSonsComJuiz(
    { cenas: [pedido().cenas[0]] },
    async () => [a, b],
    async () => '```json\n{"escolhas":{"0":1}}\n```'
  );
  assert.ok(semJuiz.cenas[0].som);
  assert.notEqual(comJuiz.cenas[0].som, semJuiz.cenas[0].som);
});

test('juiz: resposta inválida, falha ou demora = vale o ranking', async () => {
  const quase = som({
    url: 'https://cdn.freesound.org/previews/8/8_2-hq.mp3',
    autor: 'quase2',
    titulo: 'Rain on the roof',
    tags: ['rain', 'roof'],
    duracao: 9
  });
  for (const pedeIa of [
    async () => 'não é json',
    async () => {
      throw Error('provedor fora');
    },
    () => new Promise(ok => setTimeout(() => ok('```json\n{"escolhas":{"0":0}}\n```'), 50))
  ]) {
    const classificadas = {
      0: rankearSonsComNota([quase, CHUVA], 'rain forest', { duracaoCena: 10 })
    };
    const r = await julgaSons([pedido().cenas[0]], classificadas, pedeIa, { tempoMaxMs: 10 });
    assert.deepEqual(r, {});
  }
});
