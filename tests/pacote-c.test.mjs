/* Pacote C da passada 2 da auditoria visual (auditoria-passada-2.md): criar, esperar e
   resultado — regressões dos achados AV-045/048/049/054/055/056/063/064/066/067. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('AV-045: criar com essencial visível, acabamento recolhido com resumo e gerar fixo', () => {
  const v = ler('js/video.js');
  const criar = v.slice(v.indexOf('function telaPedido'), v.indexOf('function telaBuscando'));
  assert.match(criar, /vgrupo">Essencial</, 'grupo Essencial');
  assert.ok(
    criar.indexOf("'formato'") < criar.indexOf('data-v="acabamento"'),
    'formato/duração/voz antes do acabamento'
  );
  assert.ok(
    criar.indexOf('data-v="acabamento"') < criar.indexOf("'modelo'"),
    'modelo dentro do acabamento'
  );
  assert.match(criar, /resumoAcabamento\(o, modelo\)/, 'resumo dos padrões no acabamento fechado');
  assert.match(criar, /Os padrões já funcionam/, 'acabamento diz que não precisa abrir');
  assert.match(criar, /class="vcriar-acao"><button class="btn gh" data-v="montar"/, 'gerar na barra fixa');
  assert.match(ler('css/style.css'), /\.vcriar-acao\{position:sticky/, 'gerar alcançável sem rolar tudo');
  assert.match(v, /a === 'acabamento'/, 'abrir/fechar o acabamento');
  /* nenhum ajuste sumiu: todas as seções continuam na tela de criar */
  for (const sec of [
    'modelo', 'formato', 'duracao', 'voz', 'trilha', 'legenda', 'imagens', 'tema',
    'efeitos', 'transicao', 'sons', 'direcao', 'final', 'animacoes', 'storyboard'
  ])
    assert.match(criar, new RegExp("'" + sec + "'"), 'seção ' + sec + ' continua existindo');
});

test('AV-048/066: espera com barra, etapa, estimativa, movimento discreto e cancelar discreto', () => {
  const v = ler('js/video.js');
  const gerando = v.slice(v.indexOf('function telaGerando'), v.indexOf('/** Texto do post'));
  assert.match(gerando, /Gerando seu vídeo/, 'título em linguagem de uso, sem GitHub Actions');
  assert.doesNotMatch(gerando, /Gerando no GitHub Actions/);
  assert.match(gerando, /barraEspera\(V\.t0/, 'barra de progresso com tempo decorrido');
  assert.match(gerando, /Pode sair desta tela/, 'diz que pode sair e o app retoma');
  assert.match(gerando, /cancelar-espera/, 'cancelar discreto, não é a ação principal');
  assert.doesNotMatch(gerando, /btn gh2" data-v="cancelaRun"/, 'cancelar não é o contorno verde grande');
  const buscando = v.slice(v.indexOf('function telaBuscando'), v.indexOf('function telaRevisao'));
  assert.match(buscando, /Montando o roteiro/);
  assert.match(buscando, /Não feche o app nesta etapa/, 'montagem do roteiro avisa que depende da página');
  assert.match(v, /passoEspera/, 'etapas com estado em texto (pronta/agora/aguardando)');
  assert.match(v, /textoFalta/, 'estimativa de quanto falta, rotulada como estimativa');
  assert.match(v, /passou da estimativa; continua trabalhando/, 'estimativa honesta quando estoura');
  const css = ler('css/style.css');
  assert.match(css, /\.vgira\{[^}]*animation:vgira/, 'indicador animado discreto');
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.vgira/, 'movimento reduzido desliga a animação');
  assert.doesNotMatch(v, /⏳ Montando o vídeo|class="faz">⏳/, 'sem ampulheta emoji como estado');
  /* mesmo tratamento na narração da Mídia */
  const m = ler('js/midia.js');
  assert.match(m, /barraEspera\(v\.t0/, 'narração com progresso e estimativa');
  assert.match(m, /Pode sair desta tela: a narração continua/);
});

test('AV-049/054: resultado em camadas, narração sem repetir e player de áudio no tema', () => {
  const v = ler('js/video.js');
  const pronto = v.slice(v.indexOf('function telaPronto'), v.indexOf('/* 🎞️ Storyboard'));
  assert.ok(pronto.indexOf('kitPostar(r)') < pronto.indexOf('Arquivos para baixar'), 'assistir → postar → arquivos');
  assert.match(pronto, /<details class="sec vdet"><summary>[^<]*Arquivos para baixar \(\$\{arqs\.length\}\)/);
  assert.match(pronto, /Refazer ou trocar a voz<\/summary>/, 'refazer recolhido');
  assert.equal(
    (pronto.match(/Narração separada/g) || []).length,
    1,
    'narração separada aparece uma vez só (dentro de Arquivos)'
  );
  assert.match(pronto, /btn gh2 perigo-outline" data-v="apagaRel"/, 'excluir discreto em perigo no fim');
  assert.match(pronto, /btn ai" data-v="novo"/, 'novo vídeo é o primário do fim');
  const css = ler('css/style.css');
  assert.match(css, /:root\{color-scheme:dark/, 'controles nativos no tema escuro');
  assert.match(css, /audio\.vplay\{[^}]*color-scheme:dark/, 'player de áudio escuro');
  assert.doesNotMatch(ler('js/midia.js'), /preload="none"/, 'duração do áudio antes do play');
  assert.doesNotMatch(v, /<audio[^>]*preload="none"/);
});

test('AV-055/056: imagem com esqueleto e erro recuperável; Galeria por tipo com erro em linguagem de uso', () => {
  const m = ler('js/midia.js');
  assert.match(m, /mesqueleto/, 'esqueleto do tamanho do resultado enquanto gera');
  assert.match(m, /Gerando sua imagem…/, 'estado de geração dito na área do resultado');
  assert.match(m, /data-m="gera"\$\{semGerador \|\| ocupado \? ' disabled'/, 'botão desabilitado gerando');
  assert.match(m, /imgErro/, 'erro fica na tela, não só no toast');
  assert.match(m, /Sua descrição continua no campo acima/, 'erro preserva o prompt');
  assert.match(m, /data-g="filtro"/, 'filtro por tipo na Galeria');
  assert.match(m, /aba\('imagens', 'Imagens', nImgs\)/, 'contagem de imagens no filtro');
  assert.match(m, /aba\('narracoes', 'Narrações', vozes\.length\)/, 'contagem de narrações no filtro');
  assert.match(m, /Não consegui carregar as narrações/, 'erro da Galeria em linguagem de uso');
  assert.match(m, /data-g="recarrega"/, 'tentar de novo no erro da Galeria');
  assert.match(m, /class="mg-titulo"/, 'título da narração quebra inteiro, sem corte');
  const gal = m.slice(m.indexOf('async function desenhaGaleria'), m.indexOf('async function acaoImagem'));
  assert.equal((gal.match(/btn gh"/g) || []).length, 4, 'primários só nos vazios (total/tipo) e no tentar de novo');
});

test('AV-063: Testar todos com progresso na folha e relatório persistente', () => {
  const mo = ler('js/modelos-ia.js');
  assert.match(mo, /folhaProgressoTeste/, 'progresso dentro da folha');
  const todos = mo.slice(mo.indexOf('async function testAll'), mo.indexOf('async function pickModel'));
  assert.doesNotMatch(todos, /toast\('Testando '/, 'sem toast cobrindo a tela por minutos');
  assert.match(mo, /prefs\.testeTodos\[k\] = \{/, 'relatório guardado por provedor');
  assert.match(mo, /Último teste: ' \+ resumoTeste/, 'resumo persistente na lista de modelos');
  assert.match(mo, /function relatorioTeste/, 'relatório expansível com quem respondeu e quem falhou');
  assert.match(mo, /falhaDetalhe\[list\[i\]\] = \{ tipo: t, msg:/, 'erro de cada modelo guardado');
  assert.match(mo, /testandoTodos/, 'não roda dois testes ao mesmo tempo');
  assert.match(mo, /Pode fechar esta folha/, 'fechar a folha não cancela o teste');
});

test('AV-064: apagar vários com seleção e confirmação única (Vídeos, Galeria e Cinematic)', () => {
  const v = ler('js/video.js');
  assert.match(v, /Selecionar vários/, 'seleção na lista de Vídeos');
  assert.match(v, /data-vc="apagaMarcados"/, 'excluir marcados na lista de Vídeos');
  assert.match(v, /silencioso: true/, 'lote sem confirmação/toast por item');
  assert.match(v, /Não dá para desfazer/, 'confirmação diz que não desfaz');
  const m = ler('js/midia.js');
  assert.match(m, /data-g="apagaMarcados"/, 'seleção na Galeria');
  assert.match(m, /apagaMarcadosGaleria/, 'lote da Galeria reaproveita os apagar existentes');
  assert.match(m, /e do GitHub, as salvas lá/, 'confirmação diz que a cópia do GitHub também sai');
  const cin = ler('js/cinematic.js');
  assert.match(cin, /Selecionar vários/, 'seleção nos vídeos do Cinematic');
  assert.match(cin, /async function deleteMarcados/, 'lote do Cinematic com uma confirmação');
  assert.match(cin, /async function apagaProjeto/, 'apagar extraído e reaproveitado');
  const css = ler('css/style.css');
  assert.match(css, /\.sel-barra\{position:sticky/, 'barra de seleção alcançável');
  assert.match(css, /\.sel-check\{/, 'check visível da seleção');
});

test('AV-067: estado ativo sem só-cor e “mais opções” com rótulo', () => {
  const css = ler('css/style.css');
  assert.match(css, /\.vc\.on\{font-weight:700/, 'chip ativo com peso');
  assert.match(css, /\.vc\.on::before\{content:'✓ '/, 'chip ativo com check');
  assert.match(css, /\.vaba\.on::before\{content:'✓ '\}/, 'aba ativa com check');
  for (const f of ['js/video.js', 'js/midia.js']) {
    const src = ler(f);
    assert.match(src, /＋ Mais opções/, f + ': mais opções com texto');
    assert.doesNotMatch(src, /\? '✕' : '＋'\}<\/button>/, f + ': sem botão só com símbolo');
  }
});
