/* Onda 3 da passada 1: identidade unificada — um sistema só de cor, tipo,
   raio, superfície e controles entre os seis modos. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const css = ler('css/style.css') + ler('css/cinematic.css');

test('Onda 3: acento do modo atual alimenta cabeçalho, nav e folha de modos', () => {
  for (const modo of ['codigo', 'livre', 'video', 'midia', 'cinematic', 'repositorios'])
    assert.match(css, new RegExp(`body\\[data-modo=${modo}\\]\\{--modo:`), modo);
  assert.match(css, /nav button\.on\{color:var\(--modo-texto\);font-weight:700\}/);
  assert.match(css, /\.tx em\{[^}]*color:var\(--modo-texto\)/);
  assert.match(css, /\.it\[class\*=modo-\] svg\{color:var\(--modo-item/);
});

test('Onda 3: sem alias legado e sem cor solta fora do :root', () => {
  const arquivos = [
    ...fs.readdirSync(path.join(RAIZ, 'css')).map(f => 'css/' + f),
    ...fs.readdirSync(path.join(RAIZ, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)
  ];
  for (const f of arquivos)
    assert.doesNotMatch(ler(f), /var\(--(c|b|t|m|g|g2|i|r)\)/, f + ' sem alias legado');
  const corpo = css.replace(/:root\{[^}]*\}/, '');
  assert.doesNotMatch(corpo, /#[0-9a-fA-F]{3,8}\b/, 'hex só nos tokens do :root');
});

test('Onda 3: escala de tipo fechada e raios do sistema', () => {
  const tamanhos = [...css.matchAll(/font-size:(\d+)px/g)].map(m => +m[1]);
  for (const t of tamanhos) assert.ok([13, 14, 15, 16, 17, 20].includes(t), 'tamanho ' + t);
  const raios = [...css.matchAll(/border-radius:([^;}]+)/g)].map(m => m[1].trim());
  for (const r of raios)
    assert.ok(
      ['var(--raio-xs)', 'var(--raio-s)', 'var(--raio-m)', 'var(--raio-l)', 'var(--raio-full)', '50%', '0', 'inherit',
        'var(--raio-l) var(--raio-l) 0 0'].includes(r),
      'raio fora do sistema: ' + r
    );
  assert.match(css, /\.btn\{[^}]*border-radius:var\(--raio-m\)/, 'botão com raio de cartão');
  assert.match(css, /\.dlg form\{[^}]*border-radius:var\(--raio-l\)/, 'diálogo com raio de sobreposição');
});

test('Onda 3: campos, interruptores e progresso iguais entre modos', () => {
  assert.match(css, /input\[type=text\],input\[type=search\]\{[^}]*border:1px solid var\(--border-input\);border-radius:var\(--raio-m\)/);
  assert.match(css, /\.cin-panel textarea\{[^}]*border:1px solid var\(--border-input\)/);
  assert.match(css, /\.aj-sw\{[^}]*width:52px;height:32px;border-radius:var\(--raio-full\)/);
  assert.match(css, /\.vtg-s\{[^}]*width:52px;height:32px;border-radius:var\(--raio-full\)/);
  assert.match(css, /\.rp-barra\{height:8px/);
  assert.match(css, /\.vespera-barra\{height:8px/);
});

test('Onda 3: guia abre do topo e nunca atrás da senha', () => {
  const guia = ler('js/guia-inicio.js');
  assert.match(guia, /card\.scrollTop = 0/, 'guia começa no primeiro modo');
  assert.match(guia, /focus\(\{ preventScroll: true \}\)/, 'foco não rola o cartão');
  assert.match(guia, /!servidor\.ok \|\| document\.querySelector\('#pwd'\)/, 'espera saber se há senha');
  assert.match(css, /#pwd\{[^}]*background:var\(--bg\)/, 'senha em tela própria, sem guia atrás');
});
