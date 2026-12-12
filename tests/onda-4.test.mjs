/* Onda 4 da passada 1 (AV-030, movimento) + pedidos do Lucas de 2026-12-12:
   pastas de Arquivos fechadas primeiro e botão curto de trocar de repositório. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const css = ler('css/style.css');

test('pastas de Arquivos vêm fechadas; busca mostra resultados e a escolha vale na sessão', () => {
  const a = ler('js/lista-arquivos.js');
  assert.doesNotMatch(a, /arq-grupo" open/, 'grupo não nasce aberto');
  assert.match(a, /const aberta = !!q \|\| pastasAbertas\.has\(chavePasta\(pasta\)\)/, 'busca abre, resto fechado');
  assert.match(a, /data-pasta-grupo=/, 'grupo identificado para guardar o estado');
  assert.match(a, /addEventListener\(\s*'toggle'/, 'abrir/fechar fica guardado');
  assert.match(a, /if \(\$\('#q'\)\.value\) return;/, 'busca não grava como escolha');
  assert.match(css, /\.arq-grupo\[open\]>summary \.arq-seta\{transform:rotate\(90deg\)\}/, 'seta mostra o estado');
});

test('botão curto de trocar de repositório ao lado do nome, só no modo Código', () => {
  const idx = ler('index.html');
  assert.match(idx, /id="trocaRepoBtn"[^>]*aria-label="Trocar de repositório"/);
  assert.ok(idx.indexOf('id="repoBtn"') < idx.indexOf('id="trocaRepoBtn"'), 'ao lado do nome');
  assert.ok(idx.indexOf('id="trocaRepoBtn"') < idx.indexOf('id="pill"'), 'antes do modelo');
  assert.match(ler('js/modelos-ia.js'), /\$\('#trocaRepoBtn'\)\.onclick = \(\) => openRepos\(\);/, 'abre a escolha direto');
  assert.match(css, /body:not\(\[data-modo=codigo\]\) \.trb\{display:none\}/, 'só no Código');
  assert.match(css, /\.trb\{[^}]*width:44px;min-height:44px/, 'alvo de toque confortável');
});

test('AV-030: folha, diálogo, toast e troca de vista entram com movimento curto', () => {
  assert.match(css, /#sh\.on #shb\{animation:folha-entra \.22s/, 'folha sobe da origem');
  assert.match(css, /\.dlg form\{animation:dialogo-entra \.18s/, 'diálogo com leve escala');
  assert.match(css, /#toast\.mostra\{animation:toast-entra \.2s/, 'toast sobe de baixo');
  assert.match(css, /\.view\.on\{animation:vista-entra \.16s/, 'troca de aba/modo esmaece');
  assert.match(ler('js/base.js'), /classList\.add\('mostra'\)/, 'toast reinicia a entrada');
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation:none!important;transition:none!important/, 'movimento reduzido desliga tudo');
});
