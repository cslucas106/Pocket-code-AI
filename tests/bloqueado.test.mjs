/* Estado bloqueado sem sessão (12/12/2026): depois do "Atualizar app", o aparelho do Lucas
   ficou mostrando "sem chave no Cloudflare" e "sem GitHub", sem pedido de senha e com os
   Ajustes gerais em branco. Causa: uma tentativa de entrada que falhasse fechava a janela
   para sempre e o botão Entrar sumia justamente no bloqueio. Estes testes guardam a correção. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('login: senha errada ou erro passageiro pede de novo, não desiste', () => {
  const s = ler('js/senha.js');
  assert.match(s, /for \(;;\) \{[\s\S]*?await askPw\(\)/, 'loginFlow repete o pedido até entrar');
  assert.doesNotMatch(
    s,
    /r\.st !== 401\) \{\s*toast\(r\.msg \|\| 'Não deu para entrar\.', 6000\);\s*return false;/,
    'migração da senha antiga com erro não pode encerrar o fluxo sem pedir a senha'
  );
});

test('ajustes bloqueado: botão Entrar visível e textos honestos, sem afirmar falta de chave', () => {
  const s = ler('js/painel-apis.js');
  assert.match(
    s,
    /!servidor\.session && servidor\.ok !== false \? html`<button class="aj-lk aj-pri" data-a="pw">Entrar<\/button>`/,
    'Entrar aparece também bloqueado (antes o bloqueio escondia o botão)'
  );
  assert.match(s, /servidor\.locked \? 'Entre com a senha do app para ver a conexão'/);
  assert.match(s, /servidor\.locked \? ' · entre com a senha do app' : ' · sem chave'/);
  assert.match(s, /Entre com a senha do app para ver e usar as chaves já configuradas\./);
  assert.match(s, /'entre com a senha do app para ver as chaves'/);
});

test('ajustes nunca em branco: erro ao desenhar mostra o caminho de volta', () => {
  const s = ler('js/painel-apis.js');
  assert.match(s, /function desenhaAjustes\(\) \{\s*try \{\s*desenhaAjustesMiolo\(\);/);
  assert.match(s, /logErr\('desenhar Ajustes', e\);/);
  assert.match(s, /data-a="pw">Entrar<\/button>/);
  assert.match(s, /data-a="reload"/);
});

test('cabeçalho e provedores bloqueados não dizem "sem chave"', () => {
  const cab = ler('js/cabecalho-abas.js');
  assert.match(cab, /servidor\.locked\s*\? 'Bloqueado'/);
  assert.match(cab, /servidor\.locked\s*\? 'Entre com a senha do app'/);
  const mod = ler('js/modelos-ia.js');
  assert.match(mod, /servidor\.locked\s*\? 'entre com a senha do app'\s*: 'sem chave no Cloudflare'/);
});
