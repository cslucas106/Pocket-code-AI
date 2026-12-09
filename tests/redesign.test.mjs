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

test('validacao-ao-vivo: cabeçalho com respiro, atalhos rolam por dentro e toast acima dos controles', () => {
  const c = ler('css/style.css');
  assert.match(
    c,
    /header\{[^}]*padding:calc\(8px \+ env\(safe-area-inset-top\)\)/,
    'cabeçalho com respiro no topo e nas laterais'
  );
  assert.doesNotMatch(
    c,
    /\}padding:calc\(8px \+ env\(safe-area-inset-top\)\)/,
    'sem declarações de cabeçalho órfãs fora de regra'
  );
  assert.match(c, /\.chips\{[^}]*min-width:0/, 'atalhos cabem na largura (rolam por dentro)');
  assert.match(c, /\.chips\{[^}]*scroll-snap-type:x mandatory/, 'atalhos com snap obrigatório');
  assert.match(
    c,
    /\.chips\{[^}]*scroll-padding:0 10px/,
    'atalhos com scroll-padding à direita (o último botão entra inteiro)'
  );
  assert.match(c, /\.prev\{[^}]*min-width:0/, 'miniaturas rolam por dentro');
  assert.match(c, /\.bar input\{[^}]*min-width:0/, 'busca da barra cabe na largura');
  assert.match(
    c,
    /#toast\{[^}]*top:calc\(68px \+ env\(safe-area-inset-top\)\)/,
    'toast no topo, abaixo do cabeçalho (não cobre nav, compositor nem atalhos)'
  );
  assert.doesNotMatch(c, /#toast\{[^}]*bottom:calc\(184px/, 'sem o valor fixo de 184px no rodapé');
  const base = ler('js/base.js');
  assert.match(
    base,
    /getBoundingClientRect\(\)\.bottom\) \+ 8/,
    'toast mede a altura real do cabeçalho em vez de usar valor fixo'
  );
});

test('validacao-ao-vivo: botões principais com a marca e motivo de Missão/Equipe visível', () => {
  const v = ler('js/video.js');
  assert.match(v, /<button class="btn gh" data-v="montar"/, 'montar com a marca');
  assert.doesNotMatch(v, /btn ai" data-v="montar"/, 'montar sem gradiente roxo/azul');
  assert.match(
    v,
    /Carregando a configuração do servidor/,
    'montar distingue configuração ainda não carregada de falta de chave'
  );
  assert.match(v, /recarregarCfg/, 'montar com Tentar de novo quando a configuração falha');
  assert.match(v, /Entre com a senha do app/, 'montar distingue falta de login de falta de chave');
  const m = ler('js/midia.js');
  assert.match(
    m,
    /<button class="btn gh\$\{semPrompt \? ' vazio' : ''\}" data-m="gera"/,
    'Gerar imagem com a marca (sem verde com prompt vazio)'
  );
  assert.match(m, /<button class="btn gh" data-m="narra"/, 'Gerar narração com a marca');
  const c = ler('css/style.css');
  assert.match(
    c,
    /\.vc\.on\{[^}]*#f97316/,
    'seleção de tipo de vídeo continua laranja (acento do modo)'
  );
  const h = ler('index.html');
  assert.match(h, /id="chips-motivo"/, 'linha de motivo abaixo dos atalhos');
  const cb = ler('js/cabecalho-abas.js');
  assert.match(
    cb,
    /precisam de um repositório e uma branch do GitHub/,
    'motivo de Missão e Equipe visível na tela'
  );
  assert.match(c, /\.btn-motivo:empty\{display:none\}/, 'motivo some quando vazio');
});

test('validacao-ao-vivo: títulos de seção e estados vazios com ação', () => {
  const h = ler('index.html');
  assert.match(h, /<b>Arquivos<\/b> <span id="arqN"/, 'Arquivos com título e contador');
  assert.match(h, /<b>Fontes<\/b>/, 'Fontes com título');
  const l = ler('js/lista-arquivos.js');
  assert.match(l, /Sem resultados/, 'Arquivos: busca sem resultado tem estado vazio');
  const cl = ler('js/chats-lista.js');
  assert.match(cl, /Nenhum chat ainda/, 'Chats: lista vazia tem estado vazio');
  assert.match(cl, /data-a="newchat"/, 'Chats: ação Novo chat');
  const v = ler('js/video.js');
  assert.match(v, /data-vc="criar"/, 'Vídeos: ação Criar um vídeo');
  const m = ler('js/midia.js');
  assert.match(m, /data-g="criarImg"/, 'Galeria: ação Criar uma imagem');
  assert.match(m, /data-g="criarVoz"/, 'Galeria: ação Criar narração');
  assert.match(m, /data-m="galeria"/, 'Mídia: ação Abrir a Galeria');
  assert.match(m, /Nenhuma narração pronta/, 'Mídia: voz sem narração tem estado vazio');
});

test('lote-pequeno: alvos de toque restantes com 44px', () => {
  const c = ler('css/style.css');
  assert.match(c, /\.mbt\{[^}]*min-height:44px/, '.mbt com 44px');
  assert.match(c, /\.cbmais\{[^}]*min-height:44px/, '.cbmais com 44px');
  assert.match(c, /\.aj-acts \.aj-lk\{[^}]*min-height:44px/, 'ações do provedor com 44px');
  assert.match(c, /details summary\{[^}]*min-height:44px/, 'summary de details com 44px');
  assert.match(
    c,
    /#pvw:fullscreen #pvsair[^}]*width:44px;height:44px/,
    'sair da tela cheia com 44px'
  );
  assert.match(c, /\.pvigrid input\{[^}]*min-height:44px/, 'inputs do inspetor com 44px');
  assert.match(c, /\.vvol input\{[^}]*height:44px/, 'slider de volume com 44px');
});

test('lote-pequeno: campos principais com 16px (sem zoom do iOS ao focar)', () => {
  const c = ler('css/style.css');
  assert.match(c, /textarea,input,select\{font-size:16px\}/, 'compositor e campos com 16px');
  assert.match(
    c,
    /#edta\{[^}]*font:13px\/1\.45 var\(--mono\)/,
    'editor de código mantém 13px mono, de propósito'
  );
  assert.match(
    c,
    /\.dlg-ta\{[^}]*font:14px\/1\.45 var\(--mono\)/,
    'textarea de diálogo mantém 14px mono, de propósito'
  );
});

test('lote-pequeno: seletor de modelo visível também no modo Mídia', () => {
  const c = ler('css/style.css');
  assert.doesNotMatch(
    c,
    /body\[data-modo=midia\] \.pill\{display:none\}/,
    'pill não é escondido em Mídia'
  );
  assert.match(
    c,
    /body\[data-modo=midia\] \.pill,body\[data-modo=midia\] \.rb\{border-color:var\(--mode-media\)\}/,
    'pill com a cor do modo Mídia, como no Vídeo'
  );
});

test('lote-pequeno: bolinha de status com texto no cabeçalho e no resumo de Ajustes', () => {
  const h = ler('index.html');
  assert.match(
    h,
    /<small><span id="pv"><\/span><span id="pv-ok"><\/span><\/small>/,
    'pill com linha de provedor e de chave'
  );
  const cb = ler('js/cabecalho-abas.js');
  assert.match(cb, /SEM CHAVE/, 'sem chave vira texto no cabeçalho');
  assert.match(cb, /COM CHAVE/, 'com chave vira texto no cabeçalho');
  assert.match(cb, /\(sem chave\)/, 'nome acessível do pill avisa sem chave');
  const c = ler('css/style.css');
  assert.match(
    c,
    /@media \(max-width:559px\)\{#pv-ok\{display:none\}\}/,
    '"COM CHAVE" some em tela estreita para o modelo não sumir'
  );
  const p = ler('js/painel-apis.js');
  assert.match(p, /· com chave/, 'IA ativa diz com chave');
  assert.match(p, /· sem sessão/, 'Conexão diz quando não há sessão');
});

test('lote-pequeno: botões desabilitados mostram o motivo visível', () => {
  const h = ler('index.html');
  assert.match(h, /<div class="btn-motivo" id="snd-motivo"><\/div>/, 'motivo abaixo do compositor');
  const e = ler('js/chat-envio.js');
  assert.match(e, /snd-motivo/, 'Enviar mostra o motivo enquanto a IA responde');
  assert.match(e, /A IA está respondendo\. Toque em ⏹ para parar\./, 'motivo do Enviar');
  const im = ler('js/imagens.js');
  assert.match(im, /Gerando a imagem…/, 'Enviar mostra o motivo enquanto a imagem é gerada');
  const r = ler('js/chat-render.js');
  assert.match(
    r,
    /A IA está respondendo\. Aguarde para continuar\./,
    'Continuar resposta com motivo'
  );
  const m = ler('js/midia.js');
  assert.match(m, /btn-motivo.*Falta configurar um gerador de imagens/, 'Gerar imagem com motivo');
  const v = ler('js/video.js');
  assert.match(v, /btn-motivo.*Resolva o aviso/, 'Aprovar com motivo');
  const p = ler('js/painel-apis.js');
  assert.match(
    p,
    /Sem registros para exportar ou limpar ainda/,
    'exportar/limpar registros com motivo'
  );
  const s = ler('js/sheet.js');
  assert.match(s, /Marque ao menos um item para continuar/, 'confirmar seleção com motivo');
});

test('lote-completo: contador de letras da narração (Mídia > Voz)', () => {
  const m = ler('js/midia.js');
  assert.match(m, /const TEXTO_MAX = 3000/, 'limite continua 3000 letras');
  assert.match(m, /id="mcontador"/, 'contador existe na tela de voz');
  assert.match(m, /aria-live="polite"/, 'contador anunciado para leitor de tela');
  assert.match(m, /function atualizaContador/, 'função que atualiza o contador');
  assert.match(m, /toLocaleString\('pt-BR'\)/, 'contagem formatada em pt-BR (3.000)');
  assert.match(m, /limite atingido/, 'aviso quando bate no limite');
  assert.match(m, /TEXTO_MAX - 300/, 'aviso quando faltam 300 letras');
  assert.match(m, /atualizaContador\(\);/, 'contador atualizado ao desenhar e ao digitar');
  const c = ler('css/style.css');
  assert.match(c, /\.mcont\{[^}]*text-align:right/, 'contador alinhado à direita');
  assert.match(
    c,
    /\.mcont-aviso\{[^}]*color:var\(--warning\)/,
    'perto do limite usa a cor de aviso'
  );
  assert.match(c, /\.mcont-limite\{[^}]*color:var\(--danger-text\)/, 'no limite usa a cor de erro');
});

test('lote-completo: tela guiada do primeiro acesso', () => {
  const h = ler('index.html');
  assert.match(
    h,
    /<div id="guia" role="dialog" aria-modal="true" aria-labelledby="guia-t" hidden>/,
    'tela guiada existe, escondida por padrão'
  );
  for (const modo of ['Código', 'Chat livre', 'Vídeo', 'Mídia'])
    assert.ok(h.includes('<b>' + modo + '</b>'), 'guia explica o modo ' + modo);
  assert.match(h, /id="guia-fechar">Começar a usar<\/button>/, 'botão para fechar o guia');
  assert.match(
    h,
    /<script type="module" src="js\/guia-inicio\.js"><\/script>/,
    'módulo do guia carregado'
  );
  assert.match(
    h,
    /guia-inicio\.js[\s\S]*iniciar\.js/,
    'guia-inicio.js antes do iniciar.js (que liga o app)'
  );
  const g = ler('js/guia-inicio.js');
  assert.match(g, /function mostraGuiaSePreciso/, 'mostra só no primeiro acesso');
  assert.match(g, /prefs\.guiaVista = true/, 'fechar marca como vista');
  assert.match(g, /salvar\('pf', prefs\)/, 'marca guardada nas preferências do aparelho');
  const i = ler('js/iniciar.js');
  assert.match(i, /mostraGuiaSePreciso\(\)/, 'boot chama o guia depois da senha');
  const p = ler('js/painel-apis.js');
  assert.match(p, /data-a="guia">Ver guia de início/, 'dá para reabrir em Ajustes');
  const c = ler('css/style.css');
  assert.match(c, /#guia\{[^}]*z-index:35/, 'guia abaixo da senha (z-index 40)');
  assert.match(
    c,
    /\.guia-modos\{[^}]*grid-template-columns:1fr 1fr/,
    'modos em grade de 2 colunas'
  );
  assert.match(
    c,
    /@media \(max-width:480px\)\{\.guia-modos\{grid-template-columns:1fr\}\}/,
    'em tela estreita os modos empilham'
  );
  const e2e = ler('tests/navegador/app.e2e.mjs');
  assert.match(
    e2e,
    /entra\(\)[\s\S]*?#guia-fechar[\s\S]*?#guia['"]\)\.waitFor\(\{ state: 'hidden'/,
    'entra() fecha a tela guiada antes de tocar na interface (senão a guia intercepta o clique e o teste trava)'
  );
});

test('lote-completo: ícones de interface unificados em SVG (js/icones.js)', () => {
  const ic = ler('js/icones.js');
  assert.match(ic, /const ic =/, 'ic() existe');
  assert.match(ic, /aria-hidden="true" viewBox="0 0 24 24"/, 'SVG 24x24 com aria-hidden');
  assert.match(ic, /stroke="currentColor" stroke-width="2"/, 'mesmo traço do nav');
  assert.match(ic, /bruto\(/, 'ícone passa como HtmlSeguro (não é escapado em html``)');
  // todo ícone usado existe; nenhum definido sem uso
  const defs = new Set([...ic.matchAll(/^  ([a-z]+):/gm)].map(m => m[1]));
  assert.ok(defs.size >= 20, 'biblioteca com os ícones usados');
  const usados = new Set();
  for (const f of fs.readdirSync(path.join(RAIZ, 'js')).filter(f => f.endsWith('.js')))
    for (const m of ler('js/' + f).matchAll(/ic\('([a-z]+)'\)/g)) usados.add(m[1]);
  for (const u of usados) assert.ok(defs.has(u), 'ícone usado existe: ' + u);
  for (const d of defs) assert.ok(usados.has(d), 'ícone definido é usado: ' + d);
  // nenhum emoji pictórico em rótulo de botão ou título (só glifos de texto: ✓ ✕ ▶ ⏳ ↻ ⚠)
  const pic = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
  const glifos = new Set([...'✓✕✖▶⏳↻⏹⚠⛶⬆⬇☑☐•…⎇★☆↩↗']);
  for (const f of fs.readdirSync(path.join(RAIZ, 'js')).filter(f => f.endsWith('.js'))) {
    const src = ler('js/' + f);
    src.split('\n').forEach((line, i) => {
      if (!line.includes('<button') && !line.includes('<h3')) return;
      for (const ch of line.match(pic) || [])
        assert.ok(glifos.has(ch), `js/${f}:${i + 1} emoji em botão/título: ${ch}`);
    });
  }
  // index.html: botões principais com SVG, sem emoji
  const h = ler('index.html');
  assert.match(h, /aria-label="Trocar o modo"><svg/, 'botão de modo com SVG');
  assert.match(h, /<svg[^>]*>.*<\/svg> Limpar todos<\/button>/, 'Limpar todos com SVG');
  assert.match(h, /id="pvi"[^>]*><svg/, 'Inspecionar com SVG');
  assert.match(h, /id="edsv"[^>]*><svg/, 'Commit na branch com SVG');
  assert.doesNotMatch(h, /🧑‍💻|🗑 Limpar|🔍 Inspecionar|💾 Commit/, 'sem emoji nos botões do HTML');
  // sheet: títulos de opção só com texto (o emoji era decoração)
  const linhas = ler('js/arquivos.js').split('\n');
  assert.ok(
    linhas.some(l => /t: 'Renomear \/ mover'/.test(l)),
    'opção de sheet sem emoji'
  );
  // o que fica com emoji, de propósito e documentado: nome de opção e atalho de prompt
  const v = ler('js/video.js');
  assert.ok(v.includes("t: '🌊 Calma'"), 'nome da trilha mantém o emoji (é o nome da opção)');
  assert.ok(v.includes("t: '🤖 IA decide'"), 'nome do efeito mantém o emoji');
  assert.ok(ler('js/base.js').includes("'🐛 Revisar bugs"), 'atalho de prompt mantém o emoji');
  const c = ler('css/style.css');
  assert.match(c, /\.btn svg,.mbt svg,.lk svg/, 'tamanho do SVG nos botões');
  assert.match(c, /\.vgancho svg,.it svg,.vs svg,.hint svg/, 'tamanho do SVG na abertura, na lista de vídeos e nos textos com ícone');
  assert.match(c, /\.vlthumb\{[^}]*width:96px/, 'miniatura da capa na lista de vídeos');
  assert.ok(v.includes('class="vlthumb"'), 'lista de vídeos usa a capa como miniatura');
  assert.match(v, /\/\^video-\/\.test\(r\.tag_name\)/, 'aba Vídeos lista só os vídeos');
  assert.doesNotMatch(v, /\/\^\(video\|voz\)-\//, 'narração solta fora da aba Vídeos');
  assert.match(ler('docs/design.md'), /## Ícones/, 'guia registra a regra dos ícones');
});

test('lote-completo: revisão dos motivos e estados vazios restantes', () => {
  const s = ler('js/senha.js');
  assert.match(s, /Nenhuma outra sessão para encerrar/, 'Encerrar todos os outros com motivo');
  const a = ler('js/ate-terminar.js');
  assert.match(
    a,
    /A IA está respondendo\. Aguarde para ver a prévia, aceitar ou fechar/,
    'ações do PR com motivo enquanto a IA responde'
  );
  const g = ler('js/github-actions.js');
  assert.match(
    g,
    /A IA está respondendo\. Aguarde para criar o workflow, pedir a correção ou rodar de novo/,
    'ações do GitHub Actions com motivo enquanto a IA responde'
  );
  const v = ler('js/video.js');
  assert.match(v, /desligado: o vídeo não tem fontes nem aviso/, 'Falar as fontes diz por que está desligado');
  assert.match(v, /<b>Nada aqui ainda<\/b>O vídeo pronto aparece aqui/, 'Vídeos: estado vazio com título');
  assert.match(
    v,
    /<b>Nada aqui ainda<\/b>O storyboard aparece aqui quando for gerado/,
    'Storyboard: estado vazio com título'
  );
  const sh = ler('js/sheet.js');
  assert.match(sh, /<b>Nada encontrado<\/b>Nenhum item com esse filtro/, 'sheet: vazio com título');
  const p = ler('js/previa-eventos.js');
  assert.match(p, /<b>Nada no console ainda<\/b>/, 'console: vazio com título');
  const l = ler('js/lista-arquivos.js');
  assert.match(l, /<b>Repositório muito grande<\/b>/, 'aviso de repo grande com título');
  assert.match(l, /<b>Mostrando 400 de/, 'limite de 400 arquivos com título');
});

test('validacao-1390: token --disabled, campo sem rolagem vazio e Enviar só verde com texto', () => {
  const c = ler('css/style.css');
  assert.match(c, /--disabled:#1a2438/, 'token --disabled próprio (superfície, texto --muted)');
  assert.match(
    c,
    /\.btn:disabled\{[^}]*background:var\(--disabled\);color:var\(--muted\)/,
    'botão desabilitado usa o token, não opacity sobre a marca'
  );
  assert.doesNotMatch(c, /\.btn:disabled\{opacity:\.5\}/, 'sem opacity .5 no botão desabilitado');
  assert.match(
    c,
    /\.send\.vazio\{background:var\(--disabled\);color:var\(--muted\)\}/,
    'Enviar vazio sem fill --brand (superfície desabilitada, seta --muted)'
  );
  assert.match(c, /#ta\{overflow-y:hidden\}/, 'campo sem rolagem enquanto vazio');
  const e = ler('js/chat-envio.js');
  assert.match(
    e,
    /t\.style\.overflowY = t\.scrollHeight > 140 \? 'auto' : 'hidden'/,
    'grow() só mostra a rolagem quando o texto passa do teto'
  );
  assert.match(
    e,
    /if \(!t\.value\) t\.style\.height = 'auto';/,
    'campo vazio volta a uma linha (o placeholder não infla a altura)'
  );
  assert.match(e, /function pintaEnviar\(\)/, 'pintaEnviar() existe');
  assert.match(
    e,
    /b\.classList\.toggle\('vazio', !\$\('#ta'\)\.value\.trim\(\)\)/,
    'Enviar fica vazio quando o campo não tem texto'
  );
  assert.match(e, /b\.classList\.remove\('vazio'\)/, '⏹ fica verde mesmo com o campo vazio');
  const h = ler('index.html');
  assert.match(h, /<button class="send vazio" id="snd"/, 'Enviar nasce vazio (campo vazio)');
});

test('validacao-1390: "Gerar narração" só fica verde com texto', () => {
  const m = ler('js/midia.js');
  assert.match(
    m,
    /const semTexto = !String\(v\.texto \|\| ''\)\.trim\(\)/,
    'narração sabe quando o texto está vazio'
  );
  assert.match(
    m,
    /data-m="narra"\$\{!servidor\.github \|\| semTexto \? ' disabled' : ''\}/,
    'narração desabilitada sem texto (ou sem GitHub)'
  );
  assert.match(
    m,
    /const b = \$\('#mm \[data-m="narra"\]'\);\n\s*if \(b\) b\.disabled = !String\(M\.voz\.texto \|\| ''\)\.trim\(\) \|\| !servidor\.github;/,
    'botão de narração atualizado ao digitar'
  );
  assert.match(m, /btn-motivo.*Conecte o GitHub em Ajustes/, 'motivo do GitHub mantido');
});

test('validacao-1390: troca de modo avisa com um só toast, igual nos 4 modos', () => {
  const m = ler('js/modos.js');
  assert.match(
    m,
    /if \(novo !== antes\) toast\(MODOS\[novo\]\.ic \+ ' Modo ' \+ MODOS\[novo\]\.n, 4000\);/,
    'um só toast de troca de modo, mesmo texto-padrão e mesma duração (~4s)'
  );
  assert.doesNotMatch(
    m,
    /novo === 'midia'.*toast|toast.*midia/i,
    'sem toast só para a Mídia (ou só para um modo): a chamada é única'
  );
  assert.match(
    m,
    /if \(estado\.busy\) return toast\('Espere a IA terminar antes de trocar de modo\.'\);/,
    'troca bloqueada enquanto a IA responde continua avisando'
  );
});

test('validacao-1390: "Gerar imagem" só fica verde com prompt', () => {
  const c = ler('css/style.css');
  assert.match(
    c,
    /\.btn\.vazio\{background:var\(--disabled\);color:var\(--muted\)/,
    '"Gerar imagem" vazio sem fill --brand (superfície desabilitada, rótulo --muted)'
  );
  const m = ler('js/midia.js');
  assert.match(
    m,
    /const semPrompt = !String\(M\.prompt \|\| ''\)\.trim\(\)/,
    'imagem sabe quando o prompt está vazio'
  );
  assert.match(
    m,
    /<button class="btn gh\$\{semPrompt \? ' vazio' : ''\}" data-m="gera"/,
    '"Gerar imagem" nasce sem verde com prompt vazio'
  );
  assert.match(
    m,
    /const g = \$\('#mm \[data-m="gera"\]'\);\n\s*if \(g\) g\.classList\.toggle\('vazio', !String\(M\.prompt \|\| ''\)\.trim\(\)\);/,
    'botão de imagem atualizado ao digitar'
  );
  assert.match(
    m,
    /if \(!p\) return toast\('Descreva a imagem primeiro\.'\);/,
    'toque com prompt vazio continua avisando com toast'
  );
});

test('video-flash: gaveta tem Transição ("IA decide" por padrão) e a revisão mostra a escolha', () => {
  const v = ler('js/video.js');
  assert.match(v, /TRANSICOES_TELA/, 'lista de transições da gaveta');
  assert.match(v, /secao\(\s*'transicao',\s*'Transição',/, 'menu Transição na gaveta');
  assert.match(v, /{ v: 'ia', t: '🤖 IA decide'/, 'IA decide é a primeira (padrão)');
  assert.match(v, /nomeTransicao\(o\.transicao\)/, 'resumo do menu mostra a escolha');
  assert.match(
    v,
    /transicao: TRANSICOES\.includes\(V\.o\.transicao\) \? V\.o\.transicao : 'ia'/,
    'opção normalizada, com IA decide como padrão'
  );
  assert.match(v, /· transição: /, 'revisão mostra a transição escolhida');
  const ia = ler('js/video-ia.js');
  assert.match(ia, /transicaoFinal/, 'a escolha da gaveta vale mais que a da IA');
  assert.match(ia, /"transicao" em TODAS as cenas/, 'o pedido à IA pede uma só transição quando escolhida');
});

test('midia: voz Fish mostra o Edge de fallback', () => {
  const m = ler('js/midia.js');
  assert.match(m, /Se o Fish Audio falhar/, 'aviso do fallback quando a voz é do Fish');
  assert.match(m, /vozEdgeFallback\(\)/, 'usa o mesmo fallback do Vídeo');
  assert.match(m, /typeof voz === 'string' && voz\.startsWith\('fish:'\)/, 'o aviso só aparece com voz do Fish');
});

test('voz: seletor em dois níveis — provedor primeiro, depois só as vozes dele, com selo F/M', () => {
  const v = ler('js/video.js');
  const m = ler('js/midia.js');
  assert.match(v, /function escolhaVoz/, 'a gaveta usa a escolha em dois níveis');
  assert.match(v, /escolhaVoz\(o\.vozEscolhida\)/, 'a seção Voz da gaveta chama a escolha em dois níveis');
  assert.match(v, /rotuloVoz\(o\.vozEscolhida\)/, 'o resumo da seção Voz leva o selo F/M');
  assert.match(v, /data-v="vozprov"/, 'botão de provedor e de voltar na gaveta');
  assert.match(v, /V\.maisVoz/, 'o nível do provedor fica no estado do vídeo');
  assert.match(m, /M\.voz\.prov/, 'o nível do provedor fica no estado da voz do Mídia');
  assert.match(m, /data-m="vozprov"/, 'botão de provedor e de voltar no Mídia');
  assert.match(m, /rotuloVoz\(x\.v\)/, 'as vozes do Mídia levam o selo F/M');
  assert.match(m, /PROVEDORES_VOZ/, 'o Mídia usa os provedores do Vídeo');
  assert.doesNotMatch(m, /VOZES_TELA\.map/, 'o Mídia não lista mais as vozes misturadas');
  assert.match(
    v,
    /if \(V\.mais === g\) V\.mais = null/,
    'escolher uma opção na gaveta fecha o ＋ (a voz recolhe o menu)'
  );
  assert.match(m, /M\.voz\.aberto/, 'o Mídia guarda se o seletor de voz está aberto');
  assert.match(m, /data-m="vozmais"/, 'botão ＋ abre/fecha o seletor no Mídia');
  assert.match(
    m,
    /M\.voz\.prov = null; \/\/ escolher a voz recolhe o menu/,
    'escolher a voz no Mídia recolhe o menu e volta ao nível dos provedores'
  );
  assert.match(
    m,
    /M\.voz\.aberto = !M\.voz\.aberto/,
    'o ＋ do Mídia alterna o seletor e volta ao nível dos provedores'
  );
});
