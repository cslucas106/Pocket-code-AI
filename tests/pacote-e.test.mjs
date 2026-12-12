/* Pacote E: Onda 2 da passada 1 + AV-035 a AV-040 + ordem dos modos
   (Chat livre primeiro, Código em segundo, abertura padrão preservada). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.join(import.meta.dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('ordem dos modos: Chat livre, Código, Vídeo, Mídia, Cinematic, Repositórios', () => {
  const modos = ler('js/modos.js');
  const ordem = [...modos.matchAll(/^  (livre|codigo|video|midia|cinematic|repositorios): \{/gm)].map(m => m[1]);
  assert.deepEqual(ordem, ['livre', 'codigo', 'video', 'midia', 'cinematic', 'repositorios']);
  assert.match(modos, /carregar\('modo', 'codigo'\)/, 'abertura padrão continua Código');
  const guia = ler('index.html');
  const ordemGuia = [...guia.matchAll(/data-guia-modo="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(ordemGuia, ordem, 'guia na mesma ordem da folha');
});

test('AV-008/009: senha limpa sem Cancelar e guia que entra no modo', () => {
  const senha = ler('js/senha.js');
  assert.doesNotMatch(senha, /pwd-c|Cancelar<\/button>/, 'sem Cancelar sem destino');
  assert.match(senha, /Não sei a senha/, 'detalhe técnico recolhido');
  assert.match(senha, /Digite a senha do app para entrar/, 'texto curto');
  const guia = ler('js/guia-inicio.js');
  assert.match(guia, /servidor\.locked/, 'guia só depois de entrar');
  assert.match(guia, /trocaModo\(modo\.getAttribute\('data-guia-modo'\)\)/, 'tocar entra no modo');
  assert.match(ler('index.html'), /id="guia-fechar">Agora não</);
});

test('AV-035/037: estado fresco e branches sem abrir sozinha', () => {
  assert.match(ler('js/chat-render.js'), /welcomeAtual/, 'boas-vindas com o repositório atual');
  assert.match(ler('js/chat-envio.js'), /desenhaListaChats\(\)/, 'aba Chats redesenha ao trocar');
  assert.doesNotMatch(ler('js/repos-menu.js'), /openBranches\(\)/, 'escolher repo não abre branches');
  const branches = ler('js/branches.js');
  assert.match(branches, /grupo: 'Cuidado'/);
  assert.match(branches, /Apagar branches…[\s\S]*?perigo: true/, 'apagar branches em perigo');
  assert.match(ler('js/repos-menu.js'), /atualizado em /, 'AV-038: data no seletor rápido');
  assert.match(ler('js/painel-apis.js'), /Chats por lugar:/, 'contagem por modo/repositório');
});

test('AV-016/036: marcar em bloco, binário identificado, tema escuro', () => {
  const arq = ler('js/lista-arquivos.js');
  assert.match(arq, /Marcar \$\{q \? 'os da busca'/);
  assert.match(arq, /Marcar pasta|Desmarcar pasta/);
  assert.match(arq, /tipoArquivo/);
  const css = ler('css/style.css');
  assert.match(css, /scrollbar-color:var\(--border-strong\)/);
  assert.match(css, /input\[type=checkbox\]\{accent-color:var\(--brand\)/);
});

test('AV-013/014/032/034: compositor, código, vazio e desfazer', () => {
  assert.match(ler('js/cabecalho-abas.js'), /Peça uma alteração…/);
  assert.doesNotMatch(ler('index.html'), /Peça uma alteração, novo arquivo ou revisão/);
  assert.match(ler('css/style.css'), /\.cb pre,\.card pre\{-webkit-mask-image:linear-gradient\(to right/);
  assert.doesNotMatch(ler('js/autoverificacao.js'), /ℹ️ Autoverificação|🔎 Autoverificação/);
  assert.match(ler('js/chat-render.js'), /em-conversa/, 'vazio com próximo passo');
  const envio = ler('js/chat-envio.js');
  assert.match(envio, /rotulo: 'Desfazer'/, 'limpar com desfazer');
  assert.doesNotMatch(envio, /Limpar o histórico deste chat\?/, 'sem confirmação para limpar');
  assert.match(ler('js/base.js'), /toast-acao/, 'toast com ação');
});

test('AV-019/020/039: Ajustes com busca, ícones de linha e sem jargão no resumo', () => {
  const aj = ler('js/painel-apis.js');
  assert.match(aj, /id="aj-q"/, 'busca nos Ajustes');
  assert.doesNotMatch(aj, /'🤖'|'🔌'|'⚙️'|'💾'|'🛠'/, 'grupos sem emoji');
  assert.doesNotMatch(aj, /KV CONNECTORS configurado|limite atômico|proteção \$\{prot\}/);
  assert.match(aj, /Falta ligar \(segredo KV CONNECTORS/, 'estado primeiro, nome técnico depois');
  assert.ok(aj.indexOf('Ver guia de início') > aj.indexOf('gAv,'), 'guia no fim da lista');
  assert.match(ler('css/style.css'), /\.aj-mod\{background:none/, 'modelo sem faixa cinza');
});

test('AV-024/025/040: repositórios filtráveis, ZIP com confirmar fixo, desktop', () => {
  const rp = ler('js/repositorios.js');
  for (const t of ['data-rp-filtro', 'rp-ordem', 'https://github.com/${r.full_name}', 'rp-confirmar', 'O que fica de fora'])
    assert.ok(rp.includes(t), t);
  assert.doesNotMatch(rp, /muse design/, 'dica de nome genérica');
  const css = ler('css/style.css');
  assert.match(css, /@media \(min-width:900px\)\{\s*#app\{max-width:880px\}/);
  assert.match(css, /#shb\{max-width:720px/, 'folha não estica no desktop');
  assert.match(css, /body\[data-modo=repositorios\] nav\{display:none\}/, 'sem menu de aba única');
  assert.match(css, /\.rp-confirmar\{position:sticky/);
});
