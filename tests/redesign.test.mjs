import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* Testes do Redesign (Etapa 2, Opção B — Estúdio criativo): tokens, componentes
   padronizados e as correções visuais encontradas na auditoria ao vivo. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = p => fs.readFileSync(path.join(RAIZ, p), 'utf8');

test('redesign: tokens da Opção B existem em css/style.css', () => {
  const c = ler('css/style.css');
  for (const [token, valor] of [
    ['--bg', '#0b1220'],
    ['--surface', '#131a2a'],
    ['--surface-2', '#1a2438'],
    ['--border', '#2b3a55'],
    ['--text', '#e6edf3'],
    ['--muted', '#9aa7b8'],
    ['--brand', '#10b981'],
    ['--brand-ink', '#0b1220'],
    ['--accent', '#6366f1'],
    ['--link', '#7db8ff'],
    ['--success', '#34d399'],
    ['--danger-text', '#ffa198'],
    ['--mode-video', '#f97316'],
    ['--mode-media', '#67e8f9']
  ])
    assert.match(
      c,
      new RegExp(token.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + ':\\s*' + valor),
      token + ' = ' + valor
    );
  // aliases legados continuam existindo para o CSS e o JS antigos
  for (const alias of ['--c:', '--b:', '--t:', '--m:', '--g:', '--g2:', '--i:', '--r:'])
    assert.ok(c.includes(alias), 'alias legado ' + alias);
});

test('redesign: nenhum texto abaixo de 12px e sem meios-pixels', () => {
  const c = ler('css/style.css');
  assert.doesNotMatch(c, /font-size:\s*11px/, 'nada com 11px');
  assert.doesNotMatch(c, /font-size:\s*11\.5px/, 'nada com 11,5px');
  assert.doesNotMatch(c, /font:\s*11px/, 'nada com font 11px');
  assert.doesNotMatch(c, /font-size:\s*12\.5px/, 'nada com 12,5px');
  assert.doesNotMatch(c, /font-size:\s*13\.5px/, 'nada com 13,5px');
  assert.match(c, /\.sec h3\{[^}]*font-size:17px/, 'título de seção com 17px');
});

test('redesign: desktop com largura máxima e foco visível nunca anulado', () => {
  const c = ler('css/style.css');
  assert.match(c, /#app\{[^}]*max-width:720px/, 'largura máxima 720px');
  assert.doesNotMatch(c, /outline:none!important/, 'nenhum outline anulado com !important');
  assert.match(c, /\.dlg-t:focus-visible\{[^}]*outline:/, 'título do diálogo com foco visível');
  assert.match(
    c,
    /@media \(prefers-reduced-motion:reduce\)\{[^}]*animation:none!important;transition:none!important/,
    'movimento reduzido desliga tudo'
  );
});

test('redesign: toque mínimo de 44px e toast com variantes', () => {
  const c = ler('css/style.css');
  assert.match(c, /\.lk\{[^}]*min-height:44px/, '.lk com 44px');
  assert.match(c, /\.mb\{[^}]*width:44px;height:44px/, 'botão de modo com 44px');
  assert.match(c, /\.chips button\{[^}]*min-height:44px/, 'chips com 44px');
  assert.match(c, /#toast\.ok\{/, 'toast de sucesso');
  assert.match(c, /#toast\.erro\{/, 'toast de erro');
  assert.match(c, /#toast\.aviso\{/, 'toast de aviso');
  assert.match(c, /\.btn-motivo\{/, 'motivo de botão desabilitado');
  assert.match(c, /\.vgrupo\{/, 'grupo de seções do Vídeo');
  const base = ler('js/base.js');
  assert.match(base, /function toast\(m, ms = 3200, tipo = ''\)/, 'toast aceita o tipo');
});

test('redesign: título de Chats sem "de" vazio e botão Site com nome acessível', () => {
  const h = ler('index.html');
  assert.doesNotMatch(h, /Chats de <b/, 'sem "Chats de"');
  assert.match(h, /<b>Chats<\/b>/, 'título Chats');
  assert.match(h, /id="siteBtn" aria-label="Abrir o site gerado"/, 'Site com nome acessível');
  assert.match(h, /theme-color" content="#0b1220"/, 'theme-color da Opção B');
});

test('redesign: diálogo de senha explica que sem ela o app não abre', () => {
  const s = ler('js/senha.js');
  assert.match(s, /Sem ela, o app não abre/, 'senha com contexto');
  assert.match(s, /GUIA-COMPLETO\.md/, 'senha aponta o guia');
});

test('redesign: sem "De volta ao repositório ." com nome vazio', () => {
  const r = ler('js/repos-menu.js');
  assert.match(
    r,
    /estado\.repo\s*\n\s*\? 'De volta ao repositório '/,
    'só mostra o nome quando há repo'
  );
  assert.match(r, /De volta ao modo Código/, 'volta ao modo Código sem repo');
});

test('redesign: "Sem imagens" sem vermelho e voz padrão única', () => {
  const v = ler('js/video.js');
  assert.doesNotMatch(v, /🚫 Sem imagens/, 'sem 🚫 em Sem imagens');
  assert.match(v, /🖼️ Sem imagens/, 'Sem imagens neutra');
  assert.match(v, /VOZ_PADRAO/, 'VOZ_PADRAO exportada');
  const m = ler('js/midia.js');
  assert.match(m, /VOZ_PADRAO/, 'Mídia usa a mesma voz padrão do Vídeo');
  assert.doesNotMatch(m, /prefs\.vVoz \|\| VOZES\[0\]/, 'sem VOZES[0] como padrão');
});

test('redesign: plural de chats correto e botão desabilitado com motivo', () => {
  const p = ler('js/painel-apis.js');
  assert.doesNotMatch(p, /chat\(s\)/, 'sem "chat(s)"');
  assert.match(p, /1 chat/, 'singular 1 chat');
  const v = ler('js/video.js');
  assert.match(v, /btn-motivo/, 'botão de montar com motivo');
  const m = ler('js/midia.js');
  assert.match(m, /btn-motivo/, 'botão de narração com motivo');
});
