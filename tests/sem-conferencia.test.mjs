// Vídeo "Sem conferência": a pessoa escolhe não ter fonte nem checagem de números. Testa só as regras (js/video-regras.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validaPedido } from '../js/video-regras.js';

const base = extra => ({
  versao: 1,
  titulo: 'Curiosidades do café',
  formato: 'vertical',
  livre: true,
  dados: [],
  cenas: [
    { tipo: 'texto', texto: 'O café tem mais de 800 compostos', narracao: 'Em 1727 o café chegou ao Brasil, com 3 mudas e 12 mil sacas.' }
  ],
  ...extra
});

test('roteiro livre comum continua barrando número fora da tabela', () => {
  const r = validaPedido(base({}));
  assert.ok(r.erros.length > 0);
});

test('sem conferência: número na narração e no texto não é barrado', () => {
  const r = validaPedido(base({ semConferencia: true }));
  assert.deepEqual(r.erros, []);
});

test('sem conferência: dado sem fonte, data e link passa; com link torto não', () => {
  const dado = { id: 'a', rotulo: 'Sacas', valor: 12000, unidade: 'sacas' };
  assert.deepEqual(validaPedido(base({ semConferencia: true, dados: [dado] })).erros, []);
  const torto = validaPedido(base({ semConferencia: true, dados: [{ ...dado, url: 'http://x' }] }));
  assert.match(torto.erros.join('\n'), /https/);
});

test('sem conferência não vale sozinho: sem a marca, dado sem fonte continua barrado', () => {
  const dado = { id: 'a', rotulo: 'Sacas', valor: 12000, unidade: 'sacas' };
  const r = validaPedido(base({ dados: [dado] }));
  assert.match(r.erros.join('\n'), /falta a fonte/);
});

test('sem conferência: a estrutura continua conferida (cena sem narração, formato errado)', () => {
  const r = validaPedido(
    base({ semConferencia: true, formato: 'quadrado', cenas: [{ tipo: 'texto', texto: 'oi' }] })
  );
  const t = r.erros.join('\n');
  assert.match(t, /formato/);
  assert.match(t, /falta a narração/);
});

test('semConferencia precisa ser true ou false', () => {
  assert.match(validaPedido(base({ semConferencia: 'sim' })).erros.join('\n'), /semConferencia/);
});
