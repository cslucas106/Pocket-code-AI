/* Pacote D da passada 2 da auditoria visual (auditoria-passada-2.md): Cinematic e
   identidade — regressões dos achados AV-041/051/052/058/059/061/069. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('AV-051/052: Cinematic no sistema comum, sem hero e sem cor solta', () => {
  const css = ler('css/cinematic.css');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'nenhuma cor hex fora dos tokens');
  assert.doesNotMatch(css, /cin-hero|cin-tags|radial-gradient|linear-gradient/, 'sem hero/gradiente de marketing');
  assert.match(css, /--mode-cinematic/, 'violeta só como acento do modo');
  assert.match(css, /\.cin-primary\{[^}]*background:var\(--brand\)/, 'primário na marca, como o resto');
  assert.match(css, /\.cin-panel\{[^}]*border-radius:var\(--raio-m\)/, 'painel com raio de cartão (Onda 3)');
  const js = ler('js/cinematic.js');
  assert.doesNotMatch(js, /cin-hero|cin-tags|Tipografia cinética/, 'hero e tags em inglês fora');
  assert.match(js, /Criar vídeo cinematográfico/, 'título compacto de tela');
  assert.ok(
    js.indexOf('Roteiro para revisão') < js.indexOf('Criar outro roteiro'),
    'com rascunho, a revisão vem antes do formulário'
  );
  const style = ler('css/style.css');
  assert.match(style, /--mode-cinematic:#c4b5fd/, 'token do modo definido');
  assert.match(style, /body\[data-modo=cinematic\] header\{border-top-color:var\(--mode-cinematic\)\}/, 'barrinha do cabeçalho');
  assert.match(style, /body\[data-modo=cinematic\] nav button\[data-m~=cinematic\]/, 'nav do modo no CSS comum');
});

test('AV-041: iconografia de linha nos valores e escala fechada', () => {
  const v = ler('js/video.js');
  for (const trecho of [
    "ic: 'musica', t: 'Calma'",
    "ic: 'legenda', t: 'Animada'",
    "ic: 'camera'",
    "ic: 'claquete', t: 'Padrão do app'",
    "'narracao.mp3', 'mic',"
  ])
    assert.ok(v.includes(trecho), 'opção com ícone: ' + trecho);
  assert.doesNotMatch(v, /t: '(🎙️|🎬|📷|🤖|🖼️|🎞️|📚|🔇|🌊|✨)/, 'valor de ajuste sem emoji');
  const icones = ler('js/icones.js');
  for (const nome of ['claquete', 'baixar', 'camera', 'musica', 'legenda', 'reproduzir'])
    assert.match(icones, new RegExp('(^|\\s)' + nome + ':'), 'ícone ' + nome + ' na família');
  const css = ler('css/style.css');
  assert.match(css, /\.mgok svg\{width:16px/, 'selo em 16 px');
  assert.match(css, /nav svg\{width:24px/, 'nav em 24 px');
  const cin = ler('js/cinematic.js');
  assert.doesNotMatch(cin, /'▶'|⌫/, 'Cinematic sem glifo solto no lugar de ícone');
  assert.match(cin, /ic\('lixo'\)/, 'excluir com ícone de linha');
});

test('AV-041: ícone do app com fonte vetorial e geração reproduzível', () => {
  const svg = ler('icon.svg');
  assert.match(svg, /viewBox="0 0 512 512"/);
  assert.match(svg, /#0b1220/, 'fundo do tema');
  assert.match(svg, /#10b981/, 'chevrons na marca');
  assert.match(svg, /#6366f1/, 'ponto índigo da IA');
  const manifest = JSON.parse(ler('manifest.webmanifest'));
  const srcs = manifest.icons.map(i => i.src);
  assert.ok(srcs.includes('icon.svg'), 'manifest aponta a fonte vetorial');
  for (const png of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])
    assert.ok(srcs.includes(png), 'manifest mantém ' + png);
  const script = ler('ferramentas/gerar-icones.mjs');
  assert.match(script, /icon\.svg/, 'script lê a fonte vetorial');
  for (const png of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])
    assert.ok(script.includes(png), 'script gera ' + png);
  assert.match(ler('index.html'), /rel="icon" type="image\/svg\+xml" href="icon\.svg"/, 'favicon vetorial');
});

test('AV-058: Ajustes alcançável do Cinematic, com seção do modo', () => {
  assert.match(ler('index.html'), /data-tab="vset" data-m="video midia cinematic"/, 'aba Ajustes no Cinematic');
  const v = ler('js/video.js');
  assert.match(v, /Meus Cinematic<\/h3>/, 'seção do Cinematic nos Ajustes');
  assert.match(v, /Ajustes gerais do app/, 'atalho para os Ajustes gerais continua');
});

test('AV-059: pílula do modelo mostra a versão sem repetir o provedor', () => {
  const c = ler('js/cabecalho-abas.js');
  assert.match(c, /modeloCompleto\.replace\(new RegExp\('\^' \+ prefs\.prov/, 'tira o prefixo do provedor');
  assert.match(c, /\$\('#pill'\)\.title = provNome \+ ' · ' \+ modeloCompleto/, 'nome completo no título');
});

test('AV-061: Fontes compactas com detalhe expansível', () => {
  const v = ler('js/video.js');
  const fontes = v.slice(v.indexOf('function desenhaFontes'), v.indexOf('async function cliqueFontes'));
  assert.match(fontes, /<summary>Detalhes da fonte<\/summary>/, 'host/licença/exemplos recolhidos');
  assert.match(fontes, /Domínio: <code>/, 'domínio como detalhe, não como manchete');
  assert.ok(
    fontes.indexOf('${f.oque}') < fontes.indexOf('Detalhes da fonte'),
    'nome + o que cobre primeiro'
  );
});

test('AV-069: diferença prática entre Vídeo e Cinematic dita na tela', () => {
  assert.match(ler('js/modos.js'), /dados conferidos, roteiro, imagens e narração/, 'folha de modos: Vídeo');
  assert.match(ler('js/modos.js'), /Direção cinematográfica com IA/, 'folha de modos: Cinematic');
  assert.match(ler('js/video.js'), /Para direção cinematográfica, use o modo Meus Cinematic/, 'topo do Criar do Vídeo');
  assert.match(ler('js/cinematic.js'), /Para vídeo com dados conferidos e narração, use o modo Vídeo/, 'topo do Criar do Cinematic');
  assert.match(ler('js/cinematic.js'), /TIPO_CENA/, 'tipo de cena em português');
  assert.doesNotMatch(ler('js/cinematic.js'), /'PROCESSAMENTO'|'ARQUIVO PESSOAL'|'VÍDEO CONCLUÍDO'/, 'sem kicker em caixa alta');
});
