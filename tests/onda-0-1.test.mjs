/* Onda 0 + Onda 1 da auditoria visual (auditoria-passada-1.md): regressões dos achados. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('AV-001: ícone da prévia do bloco tem tamanho (20px)', () => {
  assert.match(ler('css/style.css'), /\.cbprev svg[^{]*\{width:20px;height:20px/);
});
test('AV-002: apagar repositório é perigo e só libera com o nome exato', () => {
  assert.match(ler('js/repositorios.js'), /perigo: true, exato: nomeCompleto/);
  const d = ler('js/dialogos.js');
  assert.match(d, /principal\.disabled = !inp \|\| inp\.value !== o\.exato/);
  assert.match(d, /o\.perigo \? 'dlg-p' : 'gh'/, 'primário comum verde, perigo vermelho');
});
test('AV-004: agente fora da fileira de atalhos, com explicação', () => {
  const h = ler('index.html');
  assert.match(
    h,
    /id="agente-bar"[^>]*>.*id="ateb".*id="missaob".*id="equipeb".*id="agente-info"/s
  );
  assert.match(ler('js/cabecalho-abas.js'), /Como o agente trabalha/);
});
test('AV-005: toast embaixo e erro do ZIP só inline', () => {
  assert.match(ler('css/style.css'), /#toast\{[^}]*bottom:calc\(76px/);
  assert.doesNotMatch(ler('js/repositorios.js'), /toast\(imp\.erro/);
  assert.doesNotMatch(ler('js/modos.js'), /toast\(MODOS/);
});
test('AV-007/010: folha com alça, fechar e modos como no guia', () => {
  const h = ler('index.html');
  assert.match(h, /id="sh-alca"/);
  assert.match(h, /id="sh-x" aria-label="Fechar"/);
  const m = ler('js/modos.js');
  assert.match(m, /sheet\(\s*'Modos'/);
  assert.match(m, /sel: k === modo/);
  assert.match(m, /Trabalhe num repositório do GitHub/);
});
test('AV-003/011/012: cabeçalho sem dono, botão de modo fixo, status só com problema', () => {
  assert.match(ler('js/modos.js'), /'ativo: ' \+ estado\.repo\.split\('\/'\)\[1\]/);
  assert.doesNotMatch(ler('js/modos.js'), /b\.textContent = m\.ic/);
  assert.match(ler('js/cabecalho-abas.js'), /ready-wrap'\)\.hidden = !problema/);
  assert.match(ler('index.html'), /Limpar conversa/);
});
test('AV-006: um primário por card de entrega', () => {
  for (const f of ['js/markdown.js', 'js/entrega-projeto.js', 'js/patch.js', 'js/ate-terminar.js'])
    assert.doesNotMatch(ler(f), /btn ai" data-a="(ate)?prev"/, f);
});
test('AV-015/031/033: arquivos agrupados, tamanho com unidade, nomes claros', () => {
  const a = ler('js/lista-arquivos.js');
  assert.match(a, /arq-grupo/);
  assert.match(a, /' KB'/);
  const h = ler('index.html');
  assert.match(h, /Limpar seleção/);
  assert.match(h, />Ver site</);
  assert.match(h, />Conversa</);
});
test('AV-017/018: chats com busca por nome, selos e apagar todos no fim', () => {
  const c = ler('js/chats-lista.js');
  assert.match(c, /semAcento\(c\.name\)/);
  assert.match(c, /class="selo uso">Aberto/);
  assert.match(c, /chats-fim.*Apagar todos os chats/s);
  assert.match(c, /grupo: 'Este chat'/);
  assert.match(ler('index.html'), /Buscar por nome ou mensagem/);
});
test('AV-021/022/023/028: folha de repos, anexar agrupado, cartão compacto, portas', () => {
  const r = ler('js/repos-menu.js');
  assert.match(r, /Criar ou gerenciar repositórios/);
  assert.match(r, /sel: r\.full_name === estado\.repo/);
  assert.match(ler('js/anexos.js'), /grupo: 'Mostrar para a IA'/);
  const rp = ler('js/repositorios.js');
  assert.doesNotMatch(rp, /Protegido contra exclusão pelo app: \$\{protegido\.motivo\}/);
  assert.match(rp, /rp-naoexcluir/);
  assert.match(ler('js/skills-tela.js'), /Skills deste chat/);
  assert.match(ler('js/painel-apis.js'), /Gerenciar skills/);
});
test('AV-026/027/029: cor com dicionário, mono restrito, tokens', () => {
  const c = ler('css/style.css');
  const corpo = c.slice(c.indexOf('*{box-sizing'));
  assert.doesNotMatch(corpo, /#58a6ff|#ffa198|#b62324/);
  assert.match(c, /\.it\{[^}]*font-size:15px/);
  assert.doesNotMatch(c, /\.it\{[^}]*var\(--mono\)/);
  assert.doesNotMatch(corpo, /font-size:12px/);
});
