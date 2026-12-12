/* Pacote A + B da passada 2 da auditoria visual (auditoria-passada-2.md): regressões dos achados. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('AV-042/043: revisão com resumo/estado no topo, problemas primeiro e motivo colado no aprovar', () => {
  const v = ler('js/video.js');
  const rev = v.slice(v.indexOf('function telaRevisao'), v.indexOf('function telaGerando'));
  assert.match(rev, /vrev-topo/, 'topo de resumo da revisão');
  assert.match(rev, /Pronto para gerar/, 'estado liberado dito no topo');
  assert.match(rev, /problema\(s\)<\/span>/, 'estado travado dito no topo, selo curto');
  assert.ok(
    rev.indexOf('A conferência achou') < rev.indexOf('Roteiro (${cenas.length} cenas)'),
    'problemas antes das cenas'
  );
  assert.match(rev, /data-v="irPara"/, 'problema linka para a cena/dado');
  assert.match(rev, /<details class="vcena"/, 'cena compacta expansível');
  assert.match(rev, /<details class="sec vdet" id="vdados"/, 'Dados recolhido');
  assert.match(rev, /Texto para postar<\/summary>/, 'post recolhido');
  assert.match(rev, /Ajustes deste vídeo<\/summary>/, 'metadados recolhidos');
  assert.match(
    rev,
    /data-v="aprovar"[\s\S]*?btn-motivo[\s\S]*?data-v="mudar"/,
    'motivo colado no botão de aprovar'
  );
  assert.match(ler('css/style.css'), /\.vrev-topo\{position:sticky/, 'resumo fixo no topo');
});

test('AV-044: dado sem rótulo humano não aparece como c1; selos dizem a saída', () => {
  const v = ler('js/video.js');
  assert.match(v, /const rotuloDado/, 'rótulo humano do dado');
  assert.match(v, /Valor sem nome/);
  assert.match(v, /Dados internos \(/);
  assert.match(v, /sem fonte — confira ou remova/);
  assert.doesNotMatch(v, /conta com a tabela|fora da tabela|tem número fora/);
});

test('AV-047: erro não apaga o tema; tentar de novo e trocar de modelo mantêm a entrada', () => {
  const v = ler('js/video.js');
  assert.match(v, /data-v="tentarDeNovo"/);
  assert.match(v, /data-v="trocarModelo"/);
  assert.match(v, /Seu tema e os ajustes ficam como estão/);
  assert.match(v, /Recomeçar do zero/, 'recomeçar nomeado pelo que apaga');
  assert.match(v, /Apagar o tema digitado e começar do zero\?/);
  const c = ler('js/cinematic.js');
  assert.match(c, /promptAtual/, 'Cinematic preserva o tema no erro/redesenho');
});

test('AV-050: Cinematic descarta o roteiro de verdade e diz onde o rascunho fica', () => {
  const c = ler('js/cinematic.js');
  assert.match(c, /Descartar roteiro/);
  assert.match(c, /async function discardDraft/);
  assert.match(c, /guardado neste aparelho até você descartar ou renderizar/);
  assert.match(c, /'Limpar tema'/, 'limpar só o tema, nomeado assim');
  assert.doesNotMatch(c, /fica aqui apenas até você iniciar/);
  assert.match(ler('css/cinematic.css'), /\.cin-danger\{[^}]*--danger/);
});

test('AV-046: valores que se explicam (modelo e direção)', () => {
  assert.match(ler('js/video-ia.js'), /nome: 'A IA escolhe'/);
  assert.doesNotMatch(ler('js/video-ia.js'), /Livre escolha/);
  const v = ler('js/video.js');
  assert.match(v, /Padrão do app/);
  assert.match(v, /Direção do roteiro/);
  assert.match(v, /a IA escolhe a estrutura que combina/);
});

test('AV-053/062: provedor de voz por extenso e seletor único nos Ajustes', () => {
  const v = ler('js/video.js');
  assert.doesNotMatch(v, /'F Fish Audio'|'M Microsoft'/);
  assert.match(v, /ajustesVozAberto/, 'Ajustes com seletor em dois níveis');
  assert.match(v, /data-vs="vozprov"/);
  const m = ler('js/midia.js');
  assert.doesNotMatch(m, /geradas no GitHub Actions do repositório/);
  assert.match(m, /gerada no seu repositório de vídeos e leva 1–2 minutos/);
});

test('AV-057: Fontes é livro e Criar do Cinematic é claquete', () => {
  const h = ler('index.html');
  const fontes = h.match(/<button data-tab="vfontes".*?<\/button>/)[0];
  assert.doesNotMatch(fontes, /ellipse/, 'sem banco de dados');
  assert.match(fontes, /M2 3h6a4 4 0 0 1 4 4v14/, 'livro da família ic()');
  const cin = h.match(/<button data-tab="cinematic" data-m="cinematic">.*?<\/button>/)[0];
  assert.match(cin, /M20\.2 6 3 11/, 'claquete');
  assert.doesNotMatch(cin, /M12 3v18/, 'sem a mira antiga');
});

test('AV-060: lista de vídeos com erro em linguagem de uso e ação', () => {
  const v = ler('js/video.js');
  assert.match(v, /Não achei o repositório dos vídeos/);
  assert.match(v, /data-vc="recarrega"/);
  assert.match(v, /Abrir Ajustes do vídeo/);
  const c = ler('js/cinematic.js');
  assert.match(c, /videosErro/, 'Cinematic mostra o erro na lista, não só toast cru');
  assert.doesNotMatch(c, /Não consegui atualizar os vídeos: ' \+/);
});

test('AV-065/068: vazios curtos e bastidor fora do resultado', () => {
  const m = ler('js/midia.js');
  assert.doesNotMatch(m, /Escreva o texto acima e toque em Gerar narração/);
  assert.doesNotMatch(m, /Abrir a Galeria/);
  const v = ler('js/video.js');
  assert.match(v, /Capa para postar/);
  assert.match(v, /Texto para postar', 'post\.txt'/);
  assert.doesNotMatch(v, /Vai junto do vídeo no Release/);
  assert.match(v, /Abrir no GitHub \(Release\)/);
});

test('Correção da revisão: topo fixo encolhe ao rolar sem vazar cena, Cancelar preserva o tema', () => {
  const v = ler('js/video.js');
  const rev = v.slice(v.indexOf('function telaRevisao'), v.indexOf('function telaGerando'));
  assert.match(rev, /id="vrevTopo"/, 'topo identificável para encolher');
  assert.match(rev, /vrev-linha/, 'título e estado na mesma linha');
  assert.doesNotMatch(rev, /btn-motivo">Pronto para gerar\./, 'sem repetir o estado sob o Aprovar');
  assert.match(rev, /data-v="cancelarRevisao">Cancelar</, 'revisão cancela, não recomeça');
  assert.doesNotMatch(rev, /data-v="recomecar"/, 'sem Recomeçar na revisão');
  assert.match(v, /function ajustaTopoRevisao/, 'encolhe ao rolar');
  assert.match(v, /Cancelar este roteiro\? As cenas são descartadas e nenhum vídeo é gerado\. O tema que você digitou continua/);
  assert.match(v, /sim: 'Cancelar roteiro'/);
  const css = ler('css/style.css');
  assert.match(css, /\.vrev-topo\{position:sticky;top:-12px;z-index:6;margin:0 -12px/, 'topo cobre o respiro da rolagem');
  assert.match(css, /\.vrev-topo\.compacto \.vrev-resumo\{white-space:nowrap/, 'resumo em uma linha ao rolar');
  assert.match(css, /scroll-margin-top:92px/, 'ver onde não para atrás do topo');
});
