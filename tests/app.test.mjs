// Testes automáticos do PocketCode AI. Rodam com `node --test` (Node 20+), sem instalar nada.
// Parte 1: funções puras do proxy. Parte 2: funções do front, carregando os scripts do index.html num Node "de mentira" (sem navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { literais } from './literais.mjs';
import { extraiTestes, validaTestes } from '../js/testes-funcionais.js';
import { MISSAO_PLAN_TXT, missaoExecTxt, parseMissao } from '../js/missao-plano.js';
import { candidatosReserva } from '../js/central-ia.js';
import { API_DESC_TXT, parseApiProposal } from '../js/apis-descoberta.js';
import { ADAPTADORES_JOGOS, arquivosAusentes, motorJogoTxt } from '../js/motores-jogos.js';
import { PHASER_SKILL } from '../js/skills-iniciais.js';
import {
  CATALOGO,
  origemOk,
  slugOk,
  validaEntrada,
  executarOpenMeteo,
  executarWikipedia,
  executarFreesound,
  limitesPublicosDO,
  gerarToken,
  hashToken,
  tokenConfere,
  rotaConectores
} from '../functions/_proxy/conectores.js';
import { LimiteConectores } from '../do-limite/src/index.js';
import { onRequest } from '../functions/api/[[path]].js';


test('testes funcionais: contrato Phaser valida toque, espera, cena, dados, entidades, corpos e posição', () => {
  const contrato = { versao:1, testes:[{ nome:'Movimento e colisão', passos:[
    {acao:'toque',x:0.5,y:0.5},{acao:'pressionar',seletor:'@jogo',valor:'ArrowRight'},{acao:'aguardar',ms:250}
  ], verificar:[
    {tipo:'phaser'},{tipo:'cena',igual:'Arena'},{tipo:'dado',chave:'colisoes',igual:1},
    {tipo:'objetos',nome:'player',igual:1},{tipo:'corpos',igual:1},{tipo:'posicao',nome:'player',eixo:'x',minimo:10,maximo:80},{tipo:'recurso',categoria:'textura',chave:'player'}
  ]}]};
  const v = validaTestes(contrato);
  assert.equal(v.ok,true, v.erros.join('; '));
  assert.equal(v.testes[0].passos[0].acao,'toque');
  assert.equal(v.testes[0].verificar[1].tipo,'cena');
  assert.equal(validaTestes({...contrato,testes:[{...contrato.testes[0],passos:[{acao:'toque',x:2,y:0}]}]}).ok,false);
  assert.equal(validaTestes({...contrato,testes:[{...contrato.testes[0],passos:[{acao:'aguardar',ms:6000}]}]}).ok,false);
  assert.equal(validaTestes({...contrato,testes:[{...contrato.testes[0],verificar:[{tipo:'dado',chave:'x',igual:{}}]}]}).ok,false);
});
test('motores de jogos: Phaser é o padrão apenas para pedidos de jogos', () => {
  assert.equal(ADAPTADORES_JOGOS.length, 1);
  assert.equal(ADAPTADORES_JOGOS[0].id, 'phaser');
  assert.equal(ADAPTADORES_JOGOS[0].versao, '3.90.0');
  assert.equal(ADAPTADORES_JOGOS[0].skill, 'jogos/phaser-3-core.md');
  assert.equal(ADAPTADORES_JOGOS[0].estado, 'previa');
  const jogo = motorJogoTxt('Crie um jogo de plataforma');
  assert.match(jogo, /Phaser 3\.90\.0/);
  assert.match(jogo, /cdn\.jsdelivr\.net\/npm\/phaser@3\.90\.0/);
  assert.match(jogo, /por toque/i);
  assert.match(jogo, /phaser-3-core\.md/);
  assert.match(jogo, /não misture APIs do Phaser 4/i);
  assert.equal(motorJogoTxt('Crie uma landing page de portfólio'), '');
  const phaser4 = motorJogoTxt('Crie um jogo de plataforma com Phaser 4');
  assert.match(phaser4, /Phaser 4/);
  assert.match(phaser4, /motor solicitado não integrado/i);
  assert.doesNotMatch(phaser4, /como padrão/);
});
test('GitHub Pages: identifica dependências locais ausentes sem duplicar referências', () => {
  assert.deepEqual(
    arquivosAusentes(
      ['jogo/css/app.css', 'jogo/assets/hero.png', 'jogo/assets/hero.png'],
      ['jogo/index.html', 'jogo/css/app.css', 'jogo/assets/hero.png']
    ),
    []
  );
  assert.deepEqual(
    arquivosAusentes(['jogo/assets/fundo.png', 'jogo/assets/hero.png'], ['jogo/index.html']),
    ['jogo/assets/fundo.png', 'jogo/assets/hero.png']
  );
  assert.deepEqual(arquivosAusentes([], []), []);
  assert.deepEqual(arquivosAusentes(['jogo/assets/hero.png'], new Set(['jogo/assets/hero.png'])), []);
});
test('motores de jogos: respeita tecnologias explicitamente pedidas e não simula motores ausentes', () => {
  const canvas = motorJogoTxt('Crie um jogo 2D usando Canvas 2D');
  assert.match(canvas, /Canvas 2D/);
  assert.doesNotMatch(canvas, /como padrão/);
  const three = motorJogoTxt('Faça um jogo 3D com Three.js');
  assert.match(three, /Three\.js/);
  const godot = motorJogoTxt('Crie um jogo de plataforma com Godot');
  assert.match(godot, /Godot/);
  assert.match(godot, /não consta no registro/i);
  assert.doesNotMatch(godot, /como padrão/);
});


test('skill Phaser: orienta gêneros variados e sistemas coerentes de jogo', () => {
  const skill = PHASER_SKILL.toLowerCase();
  assert.match(skill, /phaser 3\.90\.0/);
  assert.match(skill, /não misture exemplos de phaser 4/);
  for (const genero of ['plataforma', 'rpg', 'exploração', 'corrida', 'estratégia', 'sobrevivência', 'puzzle'])
    assert.ok(skill.includes(genero), 'a skill deve orientar o gênero ' + genero);
  for (const sistema of ['menu', 'fases', 'personagens', 'física', 'colisões', 'animações', 'controles', 'progressão'])
    assert.ok(skill.includes(sistema), 'a skill deve cobrir o sistema ' + sistema);
  assert.match(skill, /primeira versão pequena, mas completa e jogável/);
  assert.match(skill, /não force um gênero em outro/);
});


test('descoberta de APIs: valida proposta estruturada, opções e documentação HTTPS', () => {
  const proposta = {
    versao: 1, necessidade: 'Consultar previsão do tempo', categoria: 'meteorologia',
    opcoes: [{
      nome: 'Open-Meteo', documentacao: 'https://open-meteo.com/en/docs',
      documentacaoStatus: 'nao_verificada', capacidades: ['Previsão horária'],
      autenticacao: 'Sem chave para uso público, confirmar limites', custos: 'Desconhecidos',
      limites: 'Não verificados', dados: 'Localização aproximada enviada como parâmetro'
    }],
    recomendacao: 'Open-Meteo', justificativa: 'Opção alinhada ao caso, pendente de conferência oficial.',
    permissoes: ['ler'], riscos: ['Dependência de serviço externo'],
    pendencias: ['Conferir termos, limites e política de uso'], confianca: 'media'
  };
  const r = parseApiProposal(JSON.stringify(proposta));
  assert.equal(r.recomendacao, 'Open-Meteo');
  assert.equal(r.opcoes[0].documentacaoStatus, 'nao_verificada');
  assert.equal(parseApiProposal(JSON.stringify({ ...proposta, opcoes: [{ ...proposta.opcoes[0], documentacao: 'http://open-meteo.com/docs' }] })), null);
  assert.equal(parseApiProposal(JSON.stringify({ ...proposta, recomendacao: 'Outra API' })), null);
  assert.equal(parseApiProposal('não é JSON'), null);
  assert.match(API_DESC_TXT, /não dispõe de navegação nem busca web em tempo real/);
  assert.match(API_DESC_TXT, /Não conecte, não chame, não configure/);
});
test('descoberta de APIs: o card é integrado ao Markdown do Modo Código e o módulo entra no HTML', () => {
  assert.match(ler('js/markdown.js'), /apiProposalCard\(code\)/);
  assert.match(ler('index.html'), /src="js\/apis-descoberta\.js"/);
});

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = p => fs.readFileSync(path.join(RAIZ, p), 'utf8');

test('central inteligente: prioriza histórico de sucesso e latência sem tirar a escolha manual', () => {
  const provedores = {
    gemini: { n: 'Gemini', m: 'flash' }, groq: { n: 'Groq', m: 'llama-default' },
    router: { n: 'OpenRouter', m: 'mix' }, custom: { n: 'Personalizada', m: 'custom-model' }
  };
  const telemetria = [
    ...Array.from({ length: 4 }, () => ({ k: 'chat', p: 'Groq', m: 'llama-fast', t1: 900, tt: 2100 })),
    { k: 'chat', p: 'Groq', m: 'llama-default', e: 'servidor', t1: null, tt: 4000 },
    { k: 'chat', p: 'Gemini', m: 'flash', e: 'servidor', t1: null, tt: 5000 },
    { k: 'chat', p: 'OpenRouter', m: 'mix', e: 'cota', t1: null, tt: 2000 }
  ];
  const prefs = {
    models: { gemini: 'flash', groq: 'llama-default', router: 'mix', custom: 'custom-model' },
    ok: { groq: ['llama-fast'], router: ['mix'] }, cota: { router: ['mix'] },
    ctx: { groq: { 'llama-fast': 128000 } }
  };
  const r = candidatosReserva({
    provedores, disponiveis: { gemini: true, groq: true, router: true, custom: false },
    atual: 'gemini', prefs, telemetria
  });
  assert.equal(r[0].k, 'groq');
  assert.equal(r[0].modelo, 'llama-fast');
  assert.ok(!r.some(x => x.k === 'router'), 'modelo sem cota não deve ser reserva');
  const porTelemetria = candidatosReserva({
    provedores: { groq: { n: 'Groq', m: 'llama' } },
    disponiveis: { groq: true }, atual: 'gemini', prefs: { models: {}, ok: {}, ctx: {} },
    telemetria: [{ k: 'chat', p: 'Groq', m: 'llama', e: 'cota', ts: 10 }]
  });
  assert.deepEqual(porTelemetria, [], 'falha recente por cota também tira o modelo da reserva');
  assert.ok(!r.some(x => x.k === 'custom'), 'provedor sem chave não entra');
  assert.equal(r.some(x => x.k === 'gemini'), false, 'provedor principal não se repete');
});
test('central inteligente: respeita modo sem imagem e ignora registros de teste/parados', () => {
  const provedores = { groq: { n: 'Groq', m: 'llama' } }, prefs = { models: {}, ok: {}, ctx: {} };
  assert.deepEqual(candidatosReserva({
    provedores, disponiveis: { groq: true }, atual: 'gemini', prefs,
    telemetria: [{ k: 'teste', p: 'Groq', m: 'llama', t1: 1 }, { k: 'chat', p: 'Groq', m: 'llama', e: 'parado' }],
    imagem: true
  }), []);
  const r = candidatosReserva({
    provedores, disponiveis: { groq: true }, atual: 'gemini', prefs,
    telemetria: [{ k: 'teste', p: 'Groq', m: 'llama', t1: 1 }, { k: 'chat', p: 'Groq', m: 'llama', e: 'parado' }]
  });
  assert.equal(r[0].n, 0);
  assert.equal(r[0].base, 'modelo configurado');
});


/* ---------- Proxy: os módulos de functions/_proxy/ (e o roteador em functions/api/[[path]].js) carregados de verdade ---------- */
const doProxy = async p => import(pathToFileURL(path.join(RAIZ, p)).href);
const P = {
  ...(await doProxy('functions/_proxy/ia.js')),
  ...(await doProxy('functions/_proxy/github.js')),
  ...(await doProxy('functions/_proxy/sessao.js')),
  ...(await doProxy('functions/_proxy/dados.js')),
  ...(await doProxy('functions/_proxy/fotos.js')),
  ...(await doProxy('functions/_proxy/sons.js')),
  ...(await doProxy('functions/api/[[path]].js'))
};

test('testes funcionais: aceita contrato declarativo válido e extrai bloco', () => {
  const bloco = '```testes\n{"versao":1,"testes":[{"nome":"Adicionar","passos":[{"acao":"preencher","seletor":"[data-testid=campo]","valor":"Oi"},{"acao":"clicar","seletor":"[data-testid=botao]"}],"verificar":[{"tipo":"texto","seletor":"[data-testid=lista]","contem":"Oi"}]}]}\n```';
  const r = extraiTestes(bloco);
  assert.equal(r.presente, true);
  assert.equal(r.ok, true);
  assert.equal(r.testes.length, 1);
  assert.equal(r.testes[0].passos.length, 2);
});
test('testes funcionais: rejeita JavaScript e ações não permitidas', () => {
  assert.equal(extraiTestes('```testes\nalert(1)\n```').ok, false);
  const r = validaTestes({versao:1,testes:[{nome:'x',passos:[{acao:'executar',seletor:'body'}],verificar:[{tipo:'texto',seletor:'body',contem:'x'}]}]});
  assert.equal(r.ok, false);
  assert.ok(r.erros.some(x => /ação ou seletor inválido/.test(x)));
});

const planoMissaoTeste = {
  versao: 1,
  objetivo: 'Organizar o painel de projetos',
  premissas: ['Manter os dados atuais'],
  etapas: [
    { titulo: 'Inspecionar', descricao: 'Ler os módulos e localizar o fluxo atual', criterio: 'Mapa de arquivos e dependências' },
    { titulo: 'Implementar', descricao: 'Adicionar a melhoria sem alterar os fluxos existentes', criterio: 'Testes novos e antigos aprovados' }
  ]
};
test('modo missão: valida plano estruturado, aceita JSON isolado e rejeita planos incompletos', () => {
  const bloco = 'Plano proposto.\n```missao\n' + JSON.stringify(planoMissaoTeste) + '\n```';
  assert.deepEqual(parseMissao(bloco), planoMissaoTeste);
  assert.deepEqual(parseMissao(JSON.stringify(planoMissaoTeste)), planoMissaoTeste);
  assert.equal(parseMissao('\n```missao\n{"versao":1,"objetivo":"x","etapas":[]}\n```'), null);
  assert.match(MISSAO_PLAN_TXT, /NÃO altere arquivos/);
  assert.match(missaoExecTxt(planoMissaoTeste), /EXECUÇÃO AUTORIZADA/);
});
test('proxy: as partes de functions/_proxy/ não exportam onRequest (não viram rota do site)', () => {
  for (const f of fs.readdirSync(path.join(RAIZ, 'functions/_proxy')))
    assert.ok(!/export[^;]*\bonRequest/.test(ler('functions/_proxy/' + f)), f);
  assert.equal(typeof P.onRequest, 'function');
});
test('pickProv: provedores fixos', () => {
  assert.equal(P.pickProv('gemini', {}, {}).p.f, 'gemini');
  assert.equal(P.pickProv('groq', {}, {}).p.f, 'openai');
  assert.ok(P.pickProv('xyz', {}, {}).error);
});

const cu = (o = {}) => ({
  u: 'https://api.deepseek.com/v1/chat/completions',
  k: 'CUSTOM_DEEP_KEY',
  ...o
});
test('pickProv: IA personalizada válida usa o formato e a autenticação padrão', () => {
  const r = P.pickProv('custom', cu(), {});
  assert.equal(r.p.f, 'openai');
  assert.equal(r.p.a, 'bearer');
  assert.equal(r.p.k, 'CUSTOM_DEEP_KEY');
  assert.equal(
    P.pickProv('custom', cu({ u: 'https://api.anthropic.com/v1/messages', f: 'anthropic' }), {}).p
      .a,
    'x-api-key'
  );
});
test('pickProv: recusa endereços e segredos perigosos', () => {
  const ruim = [
    cu({ u: 'http://api.deepseek.com/x' }), // sem https
    cu({ u: 'https://127.0.0.1/x' }), // IP
    cu({ u: 'https://localhost/x' }), // sem ponto
    cu({ u: 'https://api.openai.com.evil.com/x' }), // domínio parecido
    cu({ u: 'https://evil.com/x' }), // fora da lista
    cu({ u: 'https://usuario:senha@api.deepseek.com/v1' }), // credenciais embutidas
    cu({ u: 'https://api.deepseek.com:8443/v1' }), // porta não padrão
    cu({ u: 'nao é endereço' }),
    cu({ k: 'GITHUB_TOKEN' }),
    cu({ k: 'APP_PASSWORD' }),
    cu({ k: 'custom_x_key' }),
    cu({ f: 'inventado' }),
    cu({ a: 'x-qualquer' })
  ];
  for (const c of ruim) assert.ok(P.pickProv('custom', c, {}).error, JSON.stringify(c));
});
test('streamChat: respostas SSE de IA não podem ser armazenadas em cache', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      [
        'data: {"choices":[{"delta":{"content":"Oi"}}]}',
        '',
        'data: [DONE]',
        ''
      ].join(String.fromCharCode(10)),
      { headers: { 'Content-Type': 'text/event-stream' } }
    );
  try {
    const p = P.pickProv('groq', {}, {}).p;
    const r = await P.streamChat(p, 'chave-teste', 'modelo-teste', '', [
      { role: 'user', content: 'Oi' }
    ]);
    assert.equal(r.headers.get('cache-control'), 'no-store, no-transform');
    assert.match(await r.text(), /"done":true/);
  } finally {
    globalThis.fetch = orig;
  }
});

test('hostOk: lista padrão, CUSTOM_HOSTS e subdomínios', () => {
  assert.ok(P.hostOk('api.openai.com', {}));
  assert.ok(P.hostOk('meu.openai.azure.com', {}));
  assert.ok(!P.hostOk('openai.azure.com', {})); // o ponto inicial exige subdomínio
  assert.ok(!P.hostOk('api.minhaia.com', {}));
  assert.ok(P.hostOk('api.minhaia.com', { CUSTOM_HOSTS: 'api.minhaia.com' }));
  assert.ok(P.hostOk('x.minhaia.com', { CUSTOM_HOSTS: 'https://*.minhaia.com/v1, outro.com' }));
  assert.ok(P.hostOk('outro.com', { CUSTOM_HOSTS: 'https://*.minhaia.com/v1, outro.com' }));
});

const msgs = [
  { role: 'assistant', content: 'oi' },
  { role: 'user', content: 'faça' },
  { role: 'assistant', content: '' },
  { role: 'user', content: 'ok', images: [{ mime: 'image/png', data: 'AAA' }] }
];
test('buildReq: Gemini', () => {
  const g = P.pickProv('gemini', {}, {}).p;
  const s = P.buildReq(g, 'gemini 2.5/flash', 'SYS', msgs, true, 100),
    n = P.buildReq(g, 'm', 'SYS', msgs, false, 100);
  assert.match(s.url, /models\/gemini%202\.5%2Fflash:streamGenerateContent\?alt=sse$/);
  assert.match(n.url, /models\/m:generateContent$/);
  assert.equal(s.body.systemInstruction.parts[0].text, 'SYS');
  assert.equal(s.body.contents[0].role, 'model');
  assert.deepEqual(s.body.contents[3].parts[1], {
    inlineData: { mimeType: 'image/png', data: 'AAA' }
  });
});
test('buildReq: Anthropic começa pelo usuário, tira vazios e põe imagem antes do texto', () => {
  const a = { f: 'anthropic', u: 'https://api.anthropic.com/v1/messages' };
  const r = P.buildReq(a, 'claude', 'SYS', msgs, true, 777);
  assert.equal(r.body.messages[0].role, 'user');
  assert.equal(r.body.messages.length, 2); // o assistant do começo e o vazio saíram
  assert.equal(r.body.max_tokens, 777);
  assert.equal(r.body.stream, true);
  assert.equal(r.body.system, 'SYS');
  assert.equal(r.body.messages[1].content[0].type, 'image');
  assert.equal(P.buildReq(a, 'c', '', msgs, false, 5).body.system, undefined);
  assert.equal(P.buildReq(a, 'c', '', msgs, false, 5).body.stream, undefined);
});
test('buildReq: OpenAI e Cohere', () => {
  const o = { f: 'openai', u: 'https://x.com/v1/chat/completions' };
  const r = P.buildReq(o, 'm', 'SYS', msgs, true, 50);
  assert.deepEqual(r.body.messages[0], { role: 'system', content: 'SYS' });
  assert.equal(r.body.stream, true);
  assert.equal(r.body.max_tokens, 50);
  assert.match(r.body.messages[4].content[1].image_url.url, /^data:image\/png;base64,AAA$/);
  assert.equal(P.buildReq(o, 'm', 'S', msgs, false, 50).body.stream, undefined);
  const c = P.buildReq({ f: 'cohere', u: 'https://x.com/v2/chat' }, 'm', '', msgs, true, 50);
  assert.equal(c.body.messages[0].role, 'assistant'); // sem system, a conversa vai como veio
  assert.equal(c.body.stream, true);
});

test('evText: cada formato lê texto, raciocínio e corte', () => {
  assert.deepEqual(
    P.evText('gemini', {
      candidates: [
        { content: { parts: [{ text: 'a' }, { text: 'b' }] }, finishReason: 'MAX_TOKENS' }
      ]
    }),
    { t: 'ab', rt: '', cut: true, fr: 'MAX_TOKENS' }
  );
  assert.deepEqual(P.evText('gemini', {}), { t: '', rt: '', cut: false, fr: '' });
  assert.deepEqual(
    P.evText('gemini', {
      candidates: [
        { content: { parts: [{ text: 'pensei', thought: true }, { text: 'resposta' }] } }
      ]
    }),
    { t: 'resposta', rt: 'pensei', cut: false, fr: '' },
    'resumo do raciocínio do Gemini vai para o 💭, não para a resposta'
  );
  assert.equal(P.evText('gemini', { promptFeedback: { blockReason: 'SAFETY' } }).fr, 'SAFETY');
  assert.deepEqual(
    P.evText('openai', { choices: [{ delta: { content: 'oi' }, finish_reason: 'length' }] }),
    { t: 'oi', rt: '', r: false, cut: true, fr: 'length' }
  );
  assert.equal(
    P.evText('openai', { choices: [{ delta: { reasoning_content: 'pensando' } }] }).r,
    true
  );
  assert.equal(
    P.evText('openai', { choices: [{ delta: { reasoning_content: 'pensando' } }] }).rt,
    'pensando',
    'repassa o texto do raciocínio'
  );
  assert.equal(
    P.evText('openai', { choices: [{ delta: { reasoning: 'via openrouter' } }] }).rt,
    'via openrouter'
  );
  assert.deepEqual(
    P.evText('anthropic', {
      type: 'content_block_delta',
      delta: { type: 'text_delta', text: 'x' }
    }),
    { t: 'x', rt: '', r: false, cut: false, fr: '' }
  );
  assert.equal(
    P.evText('anthropic', { type: 'content_block_delta', delta: { type: 'thinking_delta' } }).r,
    true
  );
  assert.equal(
    P.evText('anthropic', {
      type: 'content_block_delta',
      delta: { type: 'thinking_delta', thinking: 'hmm' }
    }).rt,
    'hmm'
  );
  assert.equal(
    P.evText('anthropic', { type: 'message_delta', delta: { stop_reason: 'max_tokens' } }).cut,
    true
  );
  assert.equal(
    P.evText('cohere', { type: 'content-delta', delta: { message: { content: { text: 'c' } } } }).t,
    'c'
  );
  assert.equal(
    P.evText('cohere', { type: 'message-end', delta: { finish_reason: 'MAX_TOKENS' } }).cut,
    true
  );
});
test('fullText: resposta inteira em cada formato', () => {
  assert.deepEqual(
    P.fullText('openai', { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }),
    { t: 'ok', rt: '', cut: false, fr: 'stop' }
  );
  assert.deepEqual(
    P.fullText('anthropic', {
      content: [{ type: 'thinking' }, { type: 'text', text: 'a' }],
      stop_reason: 'max_tokens'
    }),
    { t: 'a', rt: '', cut: true, fr: 'max_tokens' }
  );
  assert.equal(P.fullText('cohere', { message: { content: [{ text: 'z' }] } }).t, 'z');
  assert.equal(
    P.fullText('gemini', { candidates: [{ content: { parts: [{ text: 'g' }, { text: 'pensamento', thought: true }, { text: ' fim' }] } }] }).t,
    'g fim',
    'partes thought não entram na resposta final, como no streaming'
  );
});

test('ghPermitido: só as rotas da lista', () => {
  const ok = [
    ['GET', 'user'],
    ['GET', 'repos/a/b/contents/js/x.js'],
    ['GET', 'repos/a/b/commits'],
    ['GET', 'repos/a/b/releases/assets/12345'],
    ['DELETE', 'repos/cslucas106/meus-cinematic/releases/123'],
    ['DELETE', 'repos/cslucas106/meus-cinematic/git/refs/tags/cinematic-abc123'],
    ['GET', 'repos/a/b/compare/abcdef1...1234567'],
    ['PUT', 'repos/a/b/contents/x.md'],
    ['POST', 'repos/a/b/pulls'],
    ['PUT', 'repos/a/b/pulls/12/merge'],
    ['DELETE', 'repos/a/b/git/refs/heads/ai/minha-branch'],
    ['DELETE', 'repos/a/b'], // apagar o repositório: rota liberada, proteções conferidas no rotaGitHub
    ['POST', 'repos/a/b/actions/workflows/pocketcode.yml/dispatches'],
    ['HEAD', 'user']
  ];
  const no = [
    ['DELETE', 'repos/a/b/git/refs/heads/main'],
    ['DELETE', 'repos/a/b/git/refs/heads/master'],
    ['DELETE', 'repos/a/b/contents/x.js'],
    ['PATCH', 'repos/a/b'],
    ['GET', 'repos/a/b/collaborators'],
    ['GET', 'repos/a/b/actions/secrets'],
    ['GET', 'repos/a/b/releases/assets/not-a-number'],
    ['GET', 'repos/a/b/compare/main...main'],
    ['PUT', 'repos/a/b/collaborators/fulano'],
    ['POST', 'repos/a/b/hooks'],
    ['GET', 'user/keys'],
    ['TRACE', 'user']
  ];
  for (const [m, s] of ok) assert.ok(P.ghPermitido(m, s), m + ' ' + s);
  for (const [m, s] of no) assert.ok(!P.ghPermitido(m, s), m + ' ' + s);
  assert.ok(P.ghPermitido('DELETE', 'repos/a/b/git/refs/heads/main-novo')); // só "main" e "master" exatos ficam protegidos
});
test('ghCaminho: recusa caminhos disfarçados', () => {
  assert.equal(P.ghCaminho('/api/github/user'), 'user');
  assert.equal(
    P.ghCaminho('/api/github/repos/a/b/contents/a%20b.js'),
    'repos/a/b/contents/a%20b.js'
  );
  for (const x of [
    '/api/github/',
    '/api/github/repos/../x',
    '/api/github/repos/%2e%2e/x',
    '/api/github/repos/a%2Fb',
    '/api/github/a//b',
    '/api/github/a/%5Cb',
    '/api/github/a/%00',
    '/api/github/%E0%A4%A',
    '/api/outra'
  ])
    assert.equal(P.ghCaminho(x), null, x);
});

test('sessão por cookie: vale, expira, falha com senha errada ou cookie alterado', async () => {
  const c = await P.novaSessao('senha-longa');
  assert.ok(await P.sessaoOk(c, 'senha-longa'));
  assert.ok(!(await P.sessaoOk(c, 'outra-senha')));
  const [exp, sig] = c.split('.');
  assert.ok(!(await P.sessaoOk(+exp + 1 + '.' + sig, 'senha-longa')));
  assert.ok(
    !(await P.sessaoOk(exp + '.' + sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a'), 'senha-longa'))
  );
  const velho = Date.now() - 1000;
  assert.ok(
    !(await P.sessaoOk(
      velho + '.' + (await P.assina('senha-longa', 'pc1.' + velho)),
      'senha-longa'
    ))
  );
  assert.ok(
    !(await P.sessaoOk('', 'x')) &&
      !(await P.sessaoOk(undefined, 'x')) &&
      !(await P.sessaoOk('lixo', 'x'))
  );
});
test('cookieDe: acha o cookie certo', () => {
  const rq = h => ({ headers: { get: () => h } });
  assert.equal(P.cookieDe(rq('a=1; pc_session=abc.def; b=2'), 'pc_session'), 'abc.def');
  assert.equal(P.cookieDe(rq('xpc_session=1'), 'pc_session'), '');
  assert.equal(P.cookieDe(rq(null), 'pc_session'), '');
});

/* ---------- Front: carrega os scripts na ordem do index.html, num Node sem navegador ---------- */
const dummy = () =>
  new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : dummy()),
    apply: () => dummy(),
    construct: () => dummy(),
    set: () => true
  });
/* document de mentira: tudo é "qualquer coisa" (dummy), menos o texto do aviso (#toast-t), que guarda os avisos mostrados (ctx.__toasts), e o #msgs, que
   guarda cada vez que o chat é desenhado (ctx.__telas) */
function docFalso(toasts, telas) {
  const el = {
    style: {},
    set textContent(v) {
      toasts.push(String(v));
    },
    get textContent() {
      return toasts.at(-1) || '';
    }
  };
  const msgs = new Proxy(
    {},
    {
      set: (t, k, v) => {
        if (k === 'innerHTML') telas.push(String(v));
        t[k] = v;
        return true;
      },
      get: (t, k) => (k in t ? t[k] : /^(scroll|client)/.test(String(k)) ? 0 : dummy())
    }
  );
  const caixa = { style: {} }; // #toast (a caixa); o texto fica no #toast-t
  return new Proxy(dummy(), {
    get: (t, k) =>
      k === 'querySelector'
        ? q => (q === '#toast-t' ? el : q === '#toast' ? caixa : q === '#msgs' ? msgs : dummy())
        : dummy(),
    set: () => true
  });
}
function novoFront() {
  const store = new Map(),
    toasts = [],
    telas = [];
  const ctx = {
    console,
    setTimeout: () => 0,
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {} /* timers falsos: o app cria alguns ao carregar e o Node não terminaria */,
    URL,
    URLSearchParams,
    Blob,
    btoa,
    atob,
    encodeURIComponent,
    decodeURIComponent,
    encodeURI,
    escape,
    unescape,
    Date,
    JSON,
    Math,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
      key: i => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      }
    },
    document: docFalso(toasts, telas),
    __toasts: toasts,
    __telas: telas,
    navigator: {},
    location: { href: 'http://x/', hash: '' },
    addEventListener() {},
    indexedDB: dummy(),
    fetch: async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
      text: async () => '',
      headers: { get: () => null }
    })
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return ctx;
}
/* scripts do index.html, na ordem: type="module" = módulo (import/export); defer = script comum (transição, veja ARQUITETURA.md) */
const tags = [...ler('index.html').matchAll(/<script ([^>]*?)src="([^"]+)"><\/script>/g)].map(
  m => ({ src: m[2], mod: /type="module"/.test(m[1]), defer: /\bdefer\b/.test(m[1]) })
);
const scripts = tags.map(t => t.src);
if (typeof vm.SourceTextModule !== 'function')
  throw new Error(
    'Os testes carregam os módulos do app: rode com  node --experimental-vm-modules --test'
  );
/* carrega o app num contexto (como o navegador): módulos de verdade (vm.SourceTextModule: import errado já falha aqui), na ordem do
   index.html. iniciar.js fica de fora (ele liga o app). Devolve a lista de falhas.
   Para os testes, ctx.__app junta o que todos os módulos exportam e o objeto estado (estado.repo vira só "repo"). As expressões dos testes
   rodam com vmApp/run, dentro de with(__app). Os módulos do app NÃO enxergam o __app: um import esquecido continua dando erro. */
async function carregarApp(ctx) {
  const mods = new Map(),
    falhas = [];
  const pegar = p => {
    if (!mods.has(p)) mods.set(p, new vm.SourceTextModule(ler(p), { context: ctx, identifier: p }));
    return mods.get(p);
  };
  for (const t of tags) {
    if (t.src === 'js/iniciar.js') continue;
    try {
      if (!t.mod) {
        vm.runInContext(ler(t.src), ctx, { filename: t.src });
        continue;
      }
      const m = pegar(t.src);
      if (m.status === 'unlinked')
        await m.link((spec, quem) =>
          pegar(path.posix.join(path.posix.dirname(quem.identifier), spec))
        );
      if (m.status === 'linked') await m.evaluate();
      if (m.status === 'errored') throw m.error;
    } catch (e) {
      falhas.push(t.src + ': ' + e.message);
    }
  }
  const ns = [...mods.values()].filter(m => m.status === 'evaluated').map(m => m.namespace);
  const estado = (ns.find(n => 'estado' in n) || {}).estado || {};
  const dono = k =>
    typeof k === 'string' ? (k in estado ? estado : ns.find(n => k in n)) : undefined;
  ctx.__app = new Proxy(
    {},
    {
      has: (t, k) => !!dono(k),
      get: (t, k) => {
        const d = dono(k);
        return d ? d[k] : undefined;
      },
      set: (t, k, v) => {
        if (k in estado) {
          estado[k] = v;
          return true;
        }
        throw new TypeError('o teste tentou trocar ' + String(k) + ', que só o módulo dono troca');
      }
    }
  );
  return falhas;
}
/* roda uma expressão de teste no app (com os nomes exportados e o estado à mão) */
const vmApp = (code, ctx) => vm.runInContext('with(__app){' + code + '\n}', ctx);
/* devolve cópia simples (JSON) dos objetos, porque objetos criados dentro do vm têm outro "protótipo" e o assert.deepEqual reclamaria */
const run = (ctx, code) => {
  const v = vmApp(code, ctx);
  return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
};
const F = novoFront();
const falhas = await carregarApp(F);

test('syncCustom: IA personalizada sem autenticação conta como configurada (sem segredo)', () => {
  const ovh = {
    id: 'ovh',
    n: 'OVH',
    m: 'gpt-oss-120b',
    u: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions',
    e: '',
    f: 'openai',
    a: 'none'
  };
  F.__ovh = ovh;
  run(F, 'prefs.custom = [__ovh]; servidor.custom = []; syncCustom();');
  assert.equal(run(F, 'servidor.ai.c_ovh'), true);
  // com chave, sem o segredo no servidor: não configurada; com o segredo: configurada
  run(F, 'prefs.custom = [{...__ovh, e: "CUSTOM_OVH_KEY", a: "bearer"}]; syncCustom();');
  assert.equal(run(F, 'servidor.ai.c_ovh'), false);
  run(F, 'servidor.custom = ["CUSTOM_OVH_KEY"]; syncCustom();');
  assert.equal(run(F, 'servidor.ai.c_ovh'), true);
  run(F, 'prefs.custom = []; servidor.custom = []; syncCustom();');
});
test('front: todos os scripts do index.html existem e carregam na ordem, sem erro', () => {
  assert.ok(scripts.length > 30);
  assert.ok(scripts.at(-1) === 'js/iniciar.js', 'iniciar.js deve ser o último');
  // sem defer, um script comum rodaria ANTES dos módulos (que sempre esperam a página carregar) e não acharia o que eles publicam
  for (const t of tags) assert.ok(t.mod || t.defer, t.src + ' precisa de type="module" ou defer');
  assert.equal(
    ler('index.html').match(/<script\b/g).length,
    tags.length,
    'todo <script> do index.html tem src (sem código solto)'
  );
  assert.deepEqual(falhas, []);
});
test('front: todo arquivo de js/ está no index.html (e vice-versa)', () => {
  const emDisco = fs
    .readdirSync(path.join(RAIZ, 'js'))
    .filter(f => f.endsWith('.js'))
    .map(f => 'js/' + f)
    .sort();
  assert.deepEqual([...scripts].sort(), emDisco);
});

const pp = t => {
  F.__t = t;
  return run(F, 'parsePatch(__t)');
};
test('parsePatch: lê trechos, aceita qualquer rótulo e CRLF', () => {
  assert.deepEqual(pp('<<<<<<< BUSCAR\na\nb\n=======\nc\n>>>>>>> TROCAR'), [{ a: 'a\nb', n: 'c' }]);
  assert.deepEqual(pp('<<<<<<< SEARCH\r\nx\r\n=======\r\ny\r\n>>>>>>> REPLACE\r\n'), [
    { a: 'x', n: 'y' }
  ]);
  assert.equal(
    pp('<<<<<<< A\n1\n=======\n2\n>>>>>>> B\ntexto solto\n<<<<<<< A\n3\n=======\n4\n>>>>>>> B')
      .length,
    2
  );
  assert.deepEqual(pp('<<<<<<< A\n1\n=======\n>>>>>>> B'), [{ a: '1', n: '' }]);
});
test('parsePatch: resposta cortada devolve null; sem trechos devolve lista vazia', () => {
  assert.equal(pp('<<<<<<< A\n1\n=======\n2'), null);
  assert.equal(pp('<<<<<<< A\n1'), null);
  assert.deepEqual(pp('nada aqui'), []);
});

const ap = (src, pairs) => {
  F.__s = src;
  F.__p = pairs;
  return run(F, 'applyPairs(__s,__p)');
};
test('applyPairs: troca exata, em sequência e sem interpretar $', () => {
  assert.equal(ap('a\nb\nc', [{ a: 'b', n: 'X' }]).code, 'a\nX\nc');
  assert.equal(
    ap('um dois', [
      { a: 'um', n: 'UM' },
      { a: 'dois', n: 'DOIS' }
    ]).code,
    'UM DOIS'
  );
  assert.equal(ap('preço', [{ a: 'preço', n: 'US$& $1 $$' }]).code, 'US$& $1 $$');
});
test('applyPairs: apagar trecho leva junto a quebra de linha', () => {
  assert.equal(ap('a\nb\nc', [{ a: 'b', n: '' }]).code, 'a\nc');
  assert.equal(ap('a\nb', [{ a: 'a', n: '' }]).code, 'b');
});
test('applyPairs: aceita diferença de espaços/indentação (busca aproximada)', () => {
  const r = ap('function f(){\n    return 1;\n}\n', [{ a: 'return 1;', n: 'return 2;' }]); // trecho exato dentro da linha: mantém a indentação
  assert.equal(r.code, 'function f(){\n    return 2;\n}\n');
  const r2 = ap('if(x){\n    a();\n    b();\n}', [{ a: '  a();\n  b();', n: 'c();' }]);
  assert.equal(r2.code, 'if(x){\nc();\n}');
});
test('applyPairs: erros claros (vazio, repetido, não achou)', () => {
  assert.equal(ap('abc', [{ a: '  ', n: 'x' }]).kind, 'vazio');
  assert.equal(ap('x x', [{ a: 'x', n: 'y' }]).kind, 'varias');
  assert.equal(ap('  x\nx', [{ a: 'x', n: 'y' }]).kind, 'varias');
  const r = ap('abc', [{ a: 'zzz', n: 'y' }]);
  assert.equal(r.kind, 'nao');
  assert.match(r.err, /não achei/);
  assert.equal(
    ap('a b', [
      { a: 'a', n: '1' },
      { a: 'inexistente', n: '2' }
    ]).i,
    1
  ); // diz qual alteração falhou
});
test('findFuzzy: ignora espaços nas pontas e linhas vazias nas bordas', () => {
  F.__sl = ['x', '  a  ', 'b', 'y', 'a', 'b'];
  F.__a = '\n a\nb \n';
  assert.deepEqual(run(F, 'findFuzzy(__sl,__a)'), [
    [1, 2],
    [4, 2]
  ]);
  F.__a = '   ';
  assert.deepEqual(run(F, 'findFuzzy(__sl,__a)'), []);
});

const md = (t, free = true) => {
  F.__m = t;
  run(F, 'free=' + free + ';blocosCodigo.length=0');
  return run(F, 'markdownParaHtml(__m,0)');
};
test('md: nunca deixa HTML da IA virar HTML da página', () => {
  const h = md('<script>alert(1)</script> e <img src=x onerror=alert(1)>');
  assert.ok(!/<script|<img/i.test(h));
  assert.match(h, /&lt;script&gt;/);
  const c = md('```html\n<script>x()</script>\n```');
  assert.ok(!/<script>x/.test(c));
  assert.match(c, /&lt;script&gt;x\(\)&lt;\/script&gt;/);
  assert.ok(!/ onerror=/.test(md('[a](https://x.com" onclick="y)')));
  assert.ok(!/<a /.test(md('[clique](javascript:alert(1))')));
});
test('md: negrito, código, links, títulos e listas', () => {
  assert.equal(md('**oi** `x<y`'), '<p><b>oi</b> <code>x&lt;y</code></p>');
  assert.match(
    md('[site](https://a.com/x?y=1)'),
    /<a href="https:\/\/a\.com\/x\?y=1" target="_blank" rel="noopener">site<\/a>/
  );
  assert.equal(md('## Título'), '<h4>Título</h4>');
  assert.equal(md('- item\n* outro'), '<div>• item</div><div>• outro</div>');
});
test('md: bloco de código tem Copiar, guarda o texto original e (HTML) prévia', () => {
  const h = md('antes\n```js\nlet a=1<2\n```\ndepois');
  assert.match(h, /data-a="copy"/);
  assert.match(h, /let a=1&lt;2/);
  assert.equal(run(F, 'blocosCodigo[0]'), 'let a=1<2');
  assert.ok(!/data-a="cprev"/.test(h));
  assert.match(md('```html\n<!DOCTYPE html><p>oi</p>\n```'), /data-a="cprev"/);
});
test('md: no Chat livre um bloco file: vira código comum; no repositório vira card', () => {
  assert.ok(!/data-a="diff"/.test(md('```file: a/b.txt\nconteudo\n```', true)));
  const c = md('```file: pasta/a.txt\nconteudo\n```', false);
  assert.match(c, /class="card"/);
  assert.match(c, /pasta\/a\.txt/);
  assert.match(c, /data-a="diff"/);
  assert.match(md('```file: <b>.txt\nx\n```', false), /&lt;b&gt;\.txt/); // o caminho também é escapado
});
test('esc: escapa & < > " e \'', () => {
  F.__e = '<a href="x">&</a>';
  assert.equal(run(F, 'esc(__e)'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  // aspas simples também: um atributo escrito com '...' não pode ser fechado pelo texto
  F.__e = "x' onmouseover='alert(1)";
  assert.equal(run(F, 'esc(__e)'), 'x&#39; onmouseover=&#39;alert(1)');
});
/* Teste-guarda do HTML: todo HTML do app é montado com html`` (base.js), que escapa o que vem de fora. Aqui se conta, em cada arquivo,
   os textos fixos com cara de HTML que NÃO estão num html`` e os usos de esc(). Os que sobraram são de propósito: páginas inteiras que
   viram arquivo (página inicial, PWA), a moldura da prévia e do diff, e textos para a IA que citam <script>, <head> ou <think>.
   Se este teste falhar num arquivo seu, monte o HTML com html`...` (veja o comentário no base.js) em vez de somar textos ou usar esc(). */
const HTML_A_MAO = {
  'ate-entregas.js': 1, // texto para a IA (cita <script>)
  'chamada-ia.js': 2, // procura <think> na resposta
  'chat-render.js': 1, // texto para a IA (cita <head>)
  'diff.js': 4, // moldura fixa da página do diff
  'markdown.js': 6, // <code>/<b>/<a> do Markdown (já escapado antes) e <think>
  'pagina-inicial.js': 6, // a página inicial que vira arquivo no repositório
  'previa.js': 8, // documento da prévia isolada e executor funcional da prévia
  'skills-iniciais.js': 4, // textos das skills que vão para o minhas-skills (citam <script> e <meta>)
  'prompts.js': 1, // texto para a IA
  'pwa-apps.js': 6, // linhas que entram no index.html do app gerado
  'tamanhos.js': 1, // texto para a IA
  'icones.js': 49 // caminhos SVG fixos da interface (nunca vêm de texto da IA, do GitHub ou do usuário)
};
const ESC_PERMITIDO = { 'base.js': 1, 'markdown.js': 1 };
test('HTML só com html``: nenhum arquivo monta HTML à mão nem usa esc() fora dos casos conhecidos', () => {
  const tag = /<\/?[a-zA-Z!][\w-]*[\s>/]/;
  for (const f of fs.readdirSync(path.join(RAIZ, 'js'))) {
    const src = ler('js/' + f);
    const amao = literais(src).filter(x => !x.html && tag.test(x.texto));
    assert.ok(
      amao.length <= (HTML_A_MAO[f] || 0),
      `${f}: HTML montado sem html\`\` → ${amao.map(x => JSON.stringify(x.texto.slice(0, 60))).join(', ')}`
    );
    const escs = (src.replace(/\/\*[\s\S]*?\*\//g, '').match(/(^|[^\w.$])esc\(/g) || []).length;
    assert.ok(
      escs <= (ESC_PERMITIDO[f] || 0),
      `${f}: usa esc(); dentro de html\`\` o valor já é escapado`
    );
  }
});
test('literais (ajuda do teste-guarda): entende templates aninhados, regex e comentários', () => {
  const l = literais(
    "const a = html`<b>${x ? `<i>` : '<u>'}</b>`; // '<s>'\n/* `<q>` */ const r = /`<p>`/g; const s = \"<em>\";"
  );
  assert.deepEqual(
    l.map(x => [x.tipo, x.html, x.texto]),
    [
      ['`', false, '<i>'],
      ["'", false, '<u>'],
      ['`', true, '<b>${}</b>'],
      ['"', false, '<em>']
    ]
  );
});
test('🎤 ditado: junta o texto já escrito com a frase ditada', () => {
  assert.equal(run(F, 'juntaDitado("", " oi ")'), 'oi');
  assert.equal(run(F, 'juntaDitado("Faça", "um botão")'), 'Faça um botão');
  assert.equal(run(F, 'juntaDitado("Faça ", "um botão")'), 'Faça um botão');
  assert.equal(run(F, 'juntaDitado("Faça", "  ")'), 'Faça');
  assert.equal(run(F, 'juntaDitado(null, "x")'), 'x');
});
test('compartilhar: título, texto e link chegam pelo endereço (sem repetir) e viram o texto do campo', () => {
  assert.equal(run(F, 'textoCompartilhado("")'), '');
  assert.equal(
    run(
      F,
      'textoCompartilhado("?titulo=Erro&texto=TypeError%3A%20x%20is%20null&link=https%3A%2F%2Fex.com")'
    ),
    'Erro\nTypeError: x is null\nhttps://ex.com'
  );
  assert.equal(
    run(F, 'textoCompartilhado("?texto=veja%20https%3A%2F%2Fex.com&link=https%3A%2F%2Fex.com")'),
    'veja https://ex.com',
    'link que já está no texto não repete'
  );
  const m = JSON.parse(ler('manifest.webmanifest'));
  assert.deepEqual(m.share_target.params, { title: 'titulo', text: 'texto', url: 'link' });
  assert.match(
    ler('_headers'),
    /microphone=\(self\)/,
    'o ditado precisa do microfone liberado para o próprio app'
  );
});
test('🔍 busca nos chats: acha sem ligar para acento e maiúscula, conta as mensagens e mostra o trecho', () => {
  F.__m = [
    { role: 'user', content: 'Crie a função pular no jogo' },
    { role: 'assistant', content: 'Pronto: a FUNÇÃO pular soma pontos. ' + 'x'.repeat(200) },
    { role: 'err', content: 'funcao com erro' }
  ];
  const r = run(F, 'buscaNoChat(__m, "funcao")');
  assert.equal(r.n, 2, 'a mensagem de erro não conta');
  assert.deepEqual([r.antes, r.achou], ['Crie a ', 'função']);
  assert.equal(r.depois, ' pular no jogo');
  const longe = run(
    F,
    'buscaNoChat([{role:"user",content:"a".repeat(100)+" alvo "+"b".repeat(100)}], "ALVO")'
  );
  assert.match(longe.antes, /^…a+ $/);
  assert.match(longe.depois, /^ b+…$/);
  assert.equal(run(F, 'buscaNoChat(__m, "nada disso")'), null);
  assert.equal(run(F, 'buscaNoChat(__m, "  ")'), null);
});
test('🔍 inspetor visual: controles, painel e ponte isolada estão presentes', () => {
  const h = ler('index.html');
  const p = ler('js/previa.js');
  const e = ler('js/previa-eventos.js');
  const c = ler('css/style.css');
  for (const id of ['pvi', 'pviw', 'pvicolor', 'pvibg', 'pvifont', 'pvipad', 'pvirad', 'pviwidth', 'pvitoai'])
    assert.match(h, new RegExp('id="' + id + '"'), 'controle ' + id);
  assert.match(p, /pciApply/);
  assert.match(p, /pciResetDone/);
  assert.match(e, /mostraElementoInspecionado/);
  assert.match(e, /send\(msg/);
  assert.match(c, /#pviw\.on/);
});
test('🧾 console da prévia: o quadro da prévia repassa console.log/warn/error ao app', () => {
  const doc = run(
    F,
    'previewDoc([{path:"index.html",code:"<head></head><p>oi</p>"}],"index.html")'
  );
  assert.match(doc, /pclog:1/);
  assert.match(doc, /\["log","info","warn","error","debug"\]/);
  assert.ok(
    !/'/.test(doc.slice(doc.indexOf('pclog') - 400, doc.indexOf('pclog') + 200)),
    'sem aspas simples no shim'
  );
});
test('📊 gasto por chat: soma enviados e recebidos de cada pedido, mostra em tokens e apaga junto com o chat', () => {
  vmApp('apagaGasto("chat:t/g")', F);
  assert.equal(run(F, 'gastoDe("chat:t/g")'), null);
  assert.equal(run(F, 'gastoCurto(gastoDe("chat:t/g"))'), '');
  assert.equal(
    run(F, 'tamanhoPedido([{role:"user",content:"abcd"},{role:"assistant",content:"ef"}], "123")'),
    9
  );
  vmApp('somaGasto("chat:t/g", 40000, 8000); somaGasto("chat:t/g", 2000, 0)', F);
  assert.deepEqual(run(F, 'gastoDe("chat:t/g")'), { e: 42000, r: 8000, n: 2 });
  assert.equal(run(F, 'gastoCurto(gastoDe("chat:t/g"))'), '~12,5 mil tokens');
  assert.match(
    run(F, 'gastoTxt(gastoDe("chat:t/g"))'),
    /^2 pedido\(s\) à IA · ~10,5 mil tokens enviados e ~2 mil recebidos/
  );
  vmApp('apagaGasto("chat:t/g")', F);
  assert.equal(run(F, 'gastoDe("chat:t/g")'), null);
});
test('gerador de imagens: Cloudflare por padrão; Gemini só se escolhido (ou se não há Cloudflare)', () => {
  vmApp(
    'Object.assign(servidor,{image:true,imageGemini:true}); delete prefs.img; delete prefs.imgModelo',
    F
  );
  assert.equal(run(F, 'geradorImagem()'), 'cloudflare', 'o Gemini grátis não faz imagem');
  vmApp('prefs.img="gemini"', F);
  assert.equal(run(F, 'geradorImagem()'), 'gemini');
  assert.equal(run(F, 'geradorTxt()'), 'Gemini (gemini-3.1-flash-image)');
  vmApp('Object.assign(servidor,{imageGemini:false})', F);
  assert.equal(
    run(F, 'geradorImagem()'),
    'cloudflare',
    'sem a chave do Gemini, fica no Cloudflare'
  );
  vmApp('delete prefs.img; Object.assign(servidor,{image:false,imageGemini:true})', F);
  assert.equal(run(F, 'geradorImagem()'), 'gemini', 'sem o Cloudflare, usa o Gemini');
  vmApp('Object.assign(servidor,{image:false,imageGemini:false})', F);
});
test('menu de modelos: antigos, versões com data (se há a sem data) e sem plano grátis ficam atrás de Mostrar todos', () => {
  F.__l = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-001',
    'gemini-2.5-flash-preview-05-20',
    'gemini-3-flash-preview-11-05',
    'gemini-1.5-pro',
    'learnlm-2.0-flash',
    'gemini-3.1-flash-image',
    'gemini-2.5-pro',
    'text-embedding-004'
  ];
  vmApp('prefs.zero={gemini:["gemini-2.5-pro"]}', F);
  const r = run(F, 'separa("gemini", __l, {}, "")');
  assert.deepEqual(
    r.vis,
    ['gemini-2.5-flash', 'gemini-3-flash-preview-11-05'],
    'a preview com data sem irmã sem data continua'
  );
  assert.deepEqual(run(F, '__l.map(m => motivoEscondido("gemini", m, {}, __l))'), [
    '',
    'versão com data',
    'versão com data',
    '',
    'antigo',
    'antigo',
    'não conversa',
    'sem plano grátis',
    'não conversa'
  ]);
  assert.ok(run(F, 'semPlanoGratis("Quota exceeded for metric: x, limit: 0, model: y")'));
  assert.ok(!run(F, 'semPlanoGratis("Quota exceeded, limit: 20")'));
  assert.deepEqual(run(F, 'etiquetas("gemini","gemini-2.5-pro",{},"")')[0], [
    'sem plano grátis',
    'ruim'
  ]);
  vmApp('delete prefs.zero', F);
});
test('🎬 vídeo: o proxy de dados só busca https nas fontes liberadas', () => {
  assert.ok(P.urlLiberada('https://servicodados.ibge.gov.br/api/v3/agregados/6579/metadados'));
  assert.ok(
    P.urlLiberada('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/3?formato=json')
  );
  for (const u of [
    'http://servicodados.ibge.gov.br/x',
    'https://evil.com/?https://api.bcb.gov.br',
    'https://api.bcb.gov.br.evil.com/',
    'https://user:x@api.bcb.gov.br/',
    'https://api.bcb.gov.br:8443/',
    'https://169.254.169.254/latest',
    'file:///etc/passwd',
    ''
  ])
    assert.equal(P.urlLiberada(u), null, u);
});
test('🎬 vídeo: /api/foto só baixa JPEG/PNG de upload.wikimedia.org e devolve em base64', async () => {
  assert.ok(P.urlFotoLiberada('https://upload.wikimedia.org/wikipedia/commons/f/fd/Caju.jpg'));
  for (const u of [
    'http://upload.wikimedia.org/a.jpg',
    'https://upload.wikimedia.org.evil.com/a.jpg',
    'https://commons.wikimedia.org/wiki/File:a.jpg',
    'https://x@upload.wikimedia.org/a.jpg',
    'https://upload.wikimedia.org:8443/a.jpg',
    ''
  ])
    assert.equal(P.urlFotoLiberada(u), null, u);
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/jpeg' } });
    let r = await P.rotaFoto(
      new Request('https://x/api/foto'),
      new URL('https://x/api/foto?url=' + encodeURIComponent('https://upload.wikimedia.org/a.jpg'))
    );
    assert.deepEqual(await r.json(), { image: 'AQID', mime: 'image/jpeg' });
    globalThis.fetch = async () =>
      new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
    r = await P.rotaFoto(
      new Request('https://x/api/foto'),
      new URL('https://x/api/foto?url=' + encodeURIComponent('https://upload.wikimedia.org/a.jpg'))
    );
    assert.equal(r.status, 502);
    r = await P.rotaFoto(
      new Request('https://x/api/foto'),
      new URL('https://x/api/foto?url=https://evil.com/a.jpg')
    );
    assert.equal(r.status, 403);
  } finally {
    globalThis.fetch = orig;
  }
});
test('📷 /api/fotos: Pixabay (chave só no servidor) e NASA (sem foto de terceiros) no formato das fotos do Commons', async () => {
  const orig = globalThis.fetch;
  const pede = (q, env = {}) =>
    P.rotaFotos(new Request('https://x/api/fotos'), env, new URL('https://x/api/fotos?' + q));
  try {
    let visto = '',
      redirectPixabay = '';
    globalThis.fetch = async (u, op = {}) => {
      visto = String(u);
      redirectPixabay = op.redirect;
      return Response.json({
        hits: [
          {
            largeImageURL: 'https://pixabay.com/get/g1.jpg',
            webformatURL: 'https://pixabay.com/get/g1_640.jpg',
            pageURL: 'https://pixabay.com/photos/caju-1/',
            user: 'Maria',
            tags: 'caju, fruta',
            imageWidth: 4000,
            imageHeight: 3000
          },
          { largeImageURL: 'https://evil.com/x.jpg', pageURL: 'https://pixabay.com/x/' }
        ]
      });
    };
    let r = await pede('fonte=pixabay&q=caju');
    assert.equal(r.status, 501, 'sem a chave no Cloudflare');
    r = await pede('fonte=pixabay&q=caju&pagina=2', { PIXABAY_API_KEY: 'k123' });
    const j = await r.json();
    assert.equal(j.fotos.length, 1, 'endereço fora do Pixabay sai');
    assert.deepEqual(
      { ...j.fotos[0] },
      {
        url: 'https://pixabay.com/get/g1.jpg',
        miniatura: 'https://pixabay.com/get/g1_640.jpg',
        pagina: 'https://pixabay.com/photos/caju-1/',
        autor: 'Maria',
        licenca: 'Licença Pixabay',
        titulo: 'caju, fruta',
        largura: 4000,
        altura: 3000,
        fonte: 'Pixabay'
      }
    );
    assert.match(visto, /key=k123/);
    assert.match(visto, /page=2/);
    assert.equal(redirectPixabay, 'manual', 'a chave do Pixabay não pode acompanhar redirecionamentos');
    assert.ok(!JSON.stringify(j).includes('k123'), 'a chave não volta para o app');
    const destinosPixabay = [];
    globalThis.fetch = async (u, op = {}) => {
      destinosPixabay.push({ url: String(u), redirect: op.redirect });
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://evil.example/roubo?key=k123' }
      });
    };
    r = await pede('fonte=pixabay&q=caju', { PIXABAY_API_KEY: 'k123' });
    assert.equal(r.status, 502);
    assert.equal(destinosPixabay.length, 1, 'o proxy não segue o redirecionamento com a chave');
    assert.equal(destinosPixabay[0].redirect, 'manual');
    const item = (id, extra = {}) => ({
      data: [{ nasa_id: id, title: 'Saturn ' + id, center: 'JPL', ...extra }],
      links: [
        { href: `https://images-assets.nasa.gov/image/${id}/${id}~thumb.jpg`, render: 'image' }
      ]
    });
    globalThis.fetch = async () =>
      Response.json({
        collection: {
          items: [
            item('PIA1'),
            item('X2', { description: 'Photo © Getty Images' }),
            item('A3', { photographer: 'Bill Ingalls' })
          ]
        }
      });
    const n = await (await pede('fonte=nasa&q=saturn')).json();
    assert.deepEqual(
      n.fotos.map(f => [f.url, f.pagina, f.autor, f.licenca, f.fonte]),
      [
        [
          'https://images-assets.nasa.gov/image/PIA1/PIA1~large.jpg',
          'https://images.nasa.gov/details/PIA1',
          'NASA / JPL',
          'Domínio público (NASA)',
          'NASA'
        ],
        [
          'https://images-assets.nasa.gov/image/A3/A3~large.jpg',
          'https://images.nasa.gov/details/A3',
          'Bill Ingalls / NASA',
          'Domínio público (NASA)',
          'NASA'
        ]
      ]
    );
    assert.equal((await pede('fonte=flickr&q=a')).status, 400);
    assert.equal((await pede('fonte=nasa&q=')).status, 400);
    /* download: Pixabay e NASA passam; a NASA cai para ~medium quando não há ~large */
    assert.ok(P.urlFotoLiberada('https://pixabay.com/get/g1.jpg'));
    assert.ok(P.urlFotoLiberada('https://images-assets.nasa.gov/image/A3/A3~large.jpg'));
    assert.equal(P.urlFotoLiberada('https://images.nasa.gov/details/A3'), null);
    const pedidos = [];
    globalThis.fetch = async u => {
      pedidos.push(String(u));
      return /~large/.test(u)
        ? new Response('', { status: 404 })
        : new Response(new Uint8Array([9]), { headers: { 'Content-Type': 'image/jpeg' } });
    };
    r = await P.rotaFoto(
      new Request('https://x/api/foto'),
      new URL(
        'https://x/api/foto?url=' +
          encodeURIComponent('https://images-assets.nasa.gov/image/A3/A3~large.jpg')
      )
    );
    assert.equal((await r.json()).image, 'CQ==');
    assert.deepEqual(
      pedidos.map(u => u.split('~')[1]),
      ['large.jpg', 'medium.jpg']
    );
  } finally {
    globalThis.fetch = orig;
  }
});
test('🔊 /api/sons e /api/som: Freesound só CC0 e CC BY, de 1 a 30 s; a chave fica no servidor', async () => {
  const orig = globalThis.fetch;
  const busca = (q, env = {}) =>
    P.rotaSons(new Request('https://x/api/sons'), env, new URL('https://x/api/sons?' + q));
  const som = (id, license, duration = 8, extra = {}) => ({
    id,
    name: 'Rain ' + id,
    username: 'joao',
    license,
    duration,
    url: `https://freesound.org/people/joao/sounds/${id}/`,
    previews: { 'preview-hq-mp3': `https://cdn.freesound.org/previews/1/${id}_2-hq.mp3` },
    ...extra
  });
  try {
    let visto = '',
      redirectSons = '';
    globalThis.fetch = async (u, op = {}) => {
      visto = String(u);
      redirectSons = op.redirect;
      return Response.json({
        next: 'https://freesound.org/apiv2/search/text/?page=2',
        results: [
          som(1, 'http://creativecommons.org/publicdomain/zero/1.0/'),
          som(2, 'https://creativecommons.org/licenses/by/4.0/'),
          som(3, 'https://creativecommons.org/licenses/by-nc/4.0/'),
          som(4, 'http://creativecommons.org/licenses/sampling+/1.0/'),
          som(5, 'http://creativecommons.org/publicdomain/zero/1.0/', 95),
          som(6, 'http://creativecommons.org/publicdomain/zero/1.0/', 5, {
            previews: { 'preview-hq-mp3': 'https://evil.com/a.mp3' }
          })
        ]
      });
    };
    assert.equal((await busca('q=rain')).status, 501, 'sem a chave');
    const j = await (await busca('q=rain', { FREESOUND_API_KEY: 'fs1' })).json();
    assert.deepEqual(
      j.sons.map(s => [s.licenca, s.url, s.pagina, s.autor, s.duracao, s.fonte]),
      [
        [
          'CC0',
          'https://cdn.freesound.org/previews/1/1_2-hq.mp3',
          'https://freesound.org/people/joao/sounds/1/',
          'joao',
          8,
          'Freesound'
        ],
        [
          'CC BY 4.0',
          'https://cdn.freesound.org/previews/1/2_2-hq.mp3',
          'https://freesound.org/people/joao/sounds/2/',
          'joao',
          8,
          'Freesound'
        ]
      ]
    );
    assert.equal(j.mais, true);
    assert.match(visto, /token=fs1/);
    assert.match(new URL(visto).searchParams.get('filter'), /^duration:\[1 TO 30\] license:/);
    assert.equal(redirectSons, 'manual', 'o token do Freesound não pode acompanhar redirecionamentos');
    assert.ok(!JSON.stringify(j).includes('fs1'));
    const destinosFreesound = [];
    globalThis.fetch = async (u, op = {}) => {
      destinosFreesound.push({ url: String(u), redirect: op.redirect });
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://evil.example/roubo?token=fs1' }
      });
    };
    const redir = await busca('q=rain', { FREESOUND_API_KEY: 'fs1' });
    assert.equal(redir.status, 502);
    assert.equal(destinosFreesound.length, 1, 'o proxy não segue o redirecionamento com o token');
    assert.equal(destinosFreesound[0].redirect, 'manual');
    assert.equal((await busca('q=', { FREESOUND_API_KEY: 'fs1' })).status, 400);
    /* download: só prévias MP3 do cdn.freesound.org */
    assert.ok(P.urlSomLiberada('https://cdn.freesound.org/previews/1/1_2-hq.mp3'));
    for (const u of [
      'https://freesound.org/x.mp3',
      'https://cdn.freesound.org/sounds/1.wav',
      'http://cdn.freesound.org/previews/1/a.mp3',
      ''
    ])
      assert.equal(P.urlSomLiberada(u), null, u);
    globalThis.fetch = async () =>
      new Response(new Uint8Array([0x49, 0x44, 0x33, 4]), {
        headers: { 'Content-Type': 'audio/mpeg' }
      });
    let r = await P.rotaSom(
      new Request('https://x/api/som'),
      new URL(
        'https://x/api/som?url=' +
          encodeURIComponent('https://cdn.freesound.org/previews/1/1_2-hq.mp3')
      )
    );
    assert.deepEqual(await r.json(), { audio: 'SUQzBA==', mime: 'audio/mpeg' });
    globalThis.fetch = async () => new Response('<html>');
    r = await P.rotaSom(
      new Request('https://x/api/som'),
      new URL(
        'https://x/api/som?url=' +
          encodeURIComponent('https://cdn.freesound.org/previews/1/1_2-hq.mp3')
      )
    );
    assert.equal(r.status, 502, 'não é MP3');
  } finally {
    globalThis.fetch = orig;
  }
});
test('🎬 vídeo: o proxy de dados recusa redirecionamento para fora da lista', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('', { status: 302, headers: { Location: 'https://evil.com/' } });
  try {
    const r = await P.rotaDados(
      new Request('http://x/api/dados'),
      {},
      new URL(
        'http://x/api/dados?url=' + encodeURIComponent('https://brasilapi.com.br/api/taxas/v1')
      )
    );
    assert.equal(r.status, 502);
    const r2 = await P.rotaDados(
      new Request('http://x/api/dados'),
      {},
      new URL('http://x/api/dados?url=https://evil.com/')
    );
    assert.equal(r2.status, 403);
  } finally {
    globalThis.fetch = orig;
  }
});
test('🎬 vídeo: o valor da tabela precisa aparecer na resposta da fonte', () => {
  const corpo = JSON.stringify([
    { serie: { 2022: '203080756', 2010: '190755799' } },
    { valor: '10,50' },
    { v: 1234.5 }
  ]);
  vmApp('globalThis._c = ' + JSON.stringify(corpo), F);
  assert.ok(run(F, 'valorNaFonte(203080756, _c)'));
  assert.ok(run(F, 'valorNaFonte(10.5, _c)'));
  assert.ok(run(F, 'valorNaFonte(1234.5, _c)'));
  assert.ok(!run(F, 'valorNaFonte(203000000, _c)'), 'arredondado não vale na tabela');
  assert.ok(!run(F, 'valorNaFonte(215000000, _c)'));
  /* listas longas vão resumidas à IA (começo + fim), sem mudar valores */
  const c = run(F, 'compacta(JSON.stringify(Array.from({length:100},(_, i)=>({ano:1900+i}))))');
  assert.match(c, /65 itens omitidos/);
  assert.match(c, /"ano":1999/);
});
test('🎬 vídeo: conferência barra link que o app não buscou, valor fora da fonte e número inventado', () => {
  vmApp(
    `globalThis._r = [{pedida:'https://api.bcb.gov.br/a', url:'https://api.bcb.gov.br/a', corpo:'[{"data":"01/10/2026","valor":"15.00"}]'}];
     globalThis._p = { titulo:'Selic', formato:'vertical', dados:[
       {id:'selic', rotulo:'Meta da Selic', valor:15, unidade:'%', fonte:'Banco Central', url:'https://api.bcb.gov.br/a', data:'2026-10'},
       {id:'x', rotulo:'Outro', valor:3, unidade:'%', fonte:'BC', url:'https://api.bcb.gov.br/b', data:'2026'},
       {id:'y', rotulo:'Errado', valor:16, unidade:'%', fonte:'BC', url:'https://api.bcb.gov.br/a', data:'2026'}],
       cenas:[{tipo:'titulo', titulo:'Selic', narracao:'A Selic está em 15%.'},{tipo:'texto', texto:'Juros', narracao:'Já foi 40% no passado.'}]};`,
    F
  );
  const c = run(F, 'checaPedido(_p, _r)');
  assert.equal(c.ok.selic, true);
  assert.equal(c.ok.x, false);
  assert.equal(c.ok.y, false);
  const e = c.erros.join('\n');
  assert.match(e, /dado x: o link não é de nenhuma busca/);
  assert.match(e, /dado y: o valor 16 não aparece/);
  assert.match(e, /"40%" não está na tabela/);
  assert.doesNotMatch(e, /"15%"/);
});
test('🎬 vídeo: dado informado pela pessoa passa sem fonte buscada, mas a IA não cria nem muda um', () => {
  vmApp(
    `globalThis._m = [{id:'meu1', rotulo:'População do Recife', valor:1488920, unidade:'habitantes', fonte:'Prefeitura', data:'2025', manual:true}];
     globalThis._pm = { titulo:'Recife', formato:'vertical', dados:[
       {id:'meu1', rotulo:'Recife', valor:2000000, fonte:'IA', data:'2025', manual:true},
       {id:'inv', rotulo:'Inventado', valor:7, unidade:'%', fonte:'IA', data:'2025', manual:true}],
       cenas:[{tipo:'numero', dado:'meu1', narracao:'O Recife tem 1,5 milhão de habitantes.'}]};`,
    F
  );
  const p = run(F, 'aplicaManuais(_pm, _m)');
  assert.deepEqual(p.dados[0], run(F, '_m[0]'), 'a IA não muda o valor que a pessoa digitou');
  assert.equal(p.dados[1].manual, undefined, 'a IA não cria dado "manual"');
  vmApp('globalThis._pm2 = aplicaManuais(_pm, _m)', F);
  const c = run(F, 'checaPedido(_pm2, [])');
  assert.equal(c.ok.meu1, undefined, 'o manual não é conferido na fonte');
  assert.equal(c.ok.inv, false, 'o "manual" falso volta a ser conferido e falha');
  assert.doesNotMatch(c.erros.join('\n'), /1,5 milhão/);
  /* sem a cena usar, o manual entra na tabela do mesmo jeito */
  assert.equal(run(F, 'aplicaManuais({dados:[]}, _m).dados.length'), 1);
});
test('🎬 vídeo: número falado em partes e "mais de" são conferidos como uma coisa só', () => {
  vmApp(`globalThis._d = [{rotulo:'Fortaleza', valor:2428708, fonte:'IBGE', data:'2022'}]`, F);
  assert.equal(
    run(F, 'numerosDoTexto("Com mais de 2 milhões e 500 mil habitantes")[0].valor'),
    2500000
  );
  assert.ok(!run(F, 'bateComTabela(numerosDoTexto("mais de 2 milhões e 500 mil")[0], _d)'));
  assert.ok(run(F, 'bateComTabela(numerosDoTexto("mais de 2 milhões e 400 mil")[0], _d)'));
  assert.ok(run(F, 'bateComTabela(numerosDoTexto("2 milhões e 400 mil")[0], _d)'));
  vmApp(
    `globalThis._pf = {titulo:'F', formato:'vertical', dados:[{id:'f', rotulo:'Fortaleza', valor:2428708, unidade:'habitantes', fonte:'IBGE', url:'https://x.gov.br', data:'2022'}], cenas:[{tipo:'texto', texto:'F', narracao:'Com mais de 2 milhões e 500 mil habitantes.'}]}`,
    F
  );
  assert.match(
    run(F, 'validaPedido(_pf).erros.join("\\n")'),
    /"mais de 2 milhões e 500 mil" não confere/
  );
});
test('🎬 vídeo: contas da tabela sem eval (o CSP do app proíbe eval)', () => {
  assert.equal(run(F, 'calcula("(b - a) / a * 100", {a: 100, b: 110})'), 10);
  assert.equal(run(F, 'calcula("-(a + 2) * 3", {a: 1})'), -9);
  assert.throws(() => run(F, 'calcula("a; alert(1)", {a: 1})'), /não permitidos/);
  assert.throws(() => run(F, 'calcula("constructor", {a: 1})'), /não está na tabela/);
  assert.doesNotMatch(ler('js/video-regras.js'), /\bFunction\(|\beval\(/);
});
test('🎬 vídeo: nome do pedido é seguro para o workflow (minúsculas, números e hífen)', () => {
  const n = run(F, 'nomePedido("Ação & Reação: São Paulo — 2026!")');
  assert.match(n, /^[a-z0-9][a-z0-9-]{0,59}$/);
  assert.match(n, /^acao-reacao-sao-paulo-2026-\d{8}-\d{4}$/);
  assert.match(run(F, 'nomePedido("")'), /^video-\d{8}-\d{4}$/);
});
test('🎬 vídeo: o GitHub só libera para o app as chamadas novas (Releases e cancelar execução)', () => {
  assert.ok(P.ghPermitido('GET', 'repos/eu/meus-videos/releases'));
  assert.ok(P.ghPermitido('GET', 'repos/eu/meus-videos/releases/tags/video-a-1'));
  assert.ok(P.ghPermitido('POST', 'repos/eu/meus-videos/actions/runs/12/cancel'));
  assert.ok(P.ghPermitido('DELETE', 'repos/eu/meus-videos/releases/1')); // conferido de novo no rotaGitHub (repo e tag)
  assert.ok(P.ghPermitido('DELETE', 'repos/eu/meus-videos/git/refs/tags/video-a-1'));
  assert.ok(P.ghPermitido('DELETE', 'repos/eu/meus-videos/git/refs/tags/voz-a-1'));
  assert.ok(P.ghPermitido('DELETE', 'repos/cslucas106/meus-cinematic/git/refs/tags/cinematic-abc123'));

  assert.ok(!P.ghPermitido('DELETE', 'repos/eu/meus-videos/git/refs/tags/v1.0'));
  assert.ok(!P.ghPermitido('DELETE', 'repos/eu/meus-videos/releases/x'));
  assert.ok(!P.ghPermitido('DELETE', 'repos/eu/meus-videos/contents/videos/a/pedido.json'));
  assert.ok(!P.ghPermitido('POST', 'repos/eu/meus-videos/releases'));
});
test('📚 skills: lê nome e descrição do cabeçalho (ou do arquivo) e entra na instrução da IA', () => {
  assert.deepEqual(
    run(
      F,
      'cabecalhoSkill(".pocketcode/skills/video.md", "---\\nnome: video-remotion\\ndescricao: Como fazer vídeos\\n---\\n1. passo")'
    ),
    { nome: 'video-remotion', descricao: 'Como fazer vídeos', path: '.pocketcode/skills/video.md' }
  );
  assert.deepEqual(
    run(
      F,
      'cabecalhoSkill(".pocketcode/skills/jogos.md", "# Jogos\\n\\nSempre use canvas e toque.")'
    ),
    { nome: 'jogos', descricao: 'Sempre use canvas e toque.', path: '.pocketcode/skills/jogos.md' }
  );
  vmApp(
    'tree=[{path:".pocketcode/skills/a.md",type:"blob"},{path:".pocketcode/skills/b.txt",type:"blob"},{path:"x/.pocketcode/skills/c.md",type:"blob"}]',
    F
  );
  assert.deepEqual(run(F, 'skillsDaArvore().map(f=>f.path)'), ['.pocketcode/skills/a.md']);
  vmApp('tree=[]', F);
  const t = run(
    F,
    'skillsTxt([{nome:"video",descricao:"Vídeos",path:".pocketcode/skills/video.md"}])'
  );
  assert.match(t, /- video: Vídeos \(arquivo \.pocketcode\/skills\/video\.md\)/);
  assert.match(t, /bloco ler ANTES/);
  assert.match(run(F, 'skillsTxt([])'), /skill SÓ DESTE repositório/);
});
test('failHtml: card do patch que não bate escapa o motivo e põe a chave do card no botão', () => {
  F.__src = 'linha 1\nlinha <2> & "3"\n';
  const h = run(
    F,
    'failHtml("x", __src, diagPatch(__src, [{a:"nada <b>", n:"y"}, {a:"linha 1", n:"z"}]), 1, false, "4_1")'
  );
  assert.match(h, /Não consegui aplicar a alteração/);
  assert.match(h, /data-pa="again" data-k="4_1"><svg/);
  assert.match(h, /Pedir os trechos de novo<\/button>/);
  assert.match(h, /Bate sem problema: alteração 2\./);
  assert.ok(!/<b>"|nada <b>/.test(h), 'o texto da IA não vira HTML');
  assert.equal(
    run(F, 'failHtml("erro <i>", "", null, 0, false, "k")'),
    '<span style="color:var(--danger)">erro &lt;i&gt;</span><button class="btn ai" data-pa="again" data-k="k"><svg aria-hidden="true" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></g></svg> Pedir os trechos de novo</button>'
  );
});
test('html``: escapa cada valor; aninhado, listas e bruto() entram como HTML', () => {
  F.__e = '<img src=x onerror="a(\'1\')">';
  assert.equal(
    run(F, 'html`<b title="${__e}">${__e}</b>`'),
    '<b title="&lt;img src=x onerror=&quot;a(&#39;1&#39;)&quot;&gt;">&lt;img src=x onerror=&quot;a(&#39;1&#39;)&quot;&gt;</b>'
  );
  assert.equal(
    run(F, 'html`<p>${1 > 0 ? html`<i>${"<x>"}</i>` : ""}</p>`'),
    '<p><i>&lt;x&gt;</i></p>'
  );
  assert.equal(
    run(F, 'html`<ul>${["a", "<b>"].map(t => html`<li>${t}</li>`)}</ul>`'),
    '<ul><li>a</li><li>&lt;b&gt;</li></ul>'
  );
  assert.equal(
    run(F, 'html`<ul>${["<b>", 2]}</ul>`'),
    '<ul>&lt;b&gt;2</ul>',
    'lista de textos: cada um escapado'
  );
  assert.equal(run(F, 'html`${null}${undefined}${0}`'), '0');
  assert.equal(
    run(F, 'html`<b aria-checked="${false}">${true}</b>`'),
    '<b aria-checked="false">true</b>'
  );
  assert.equal(
    run(F, 'juntaHtml(html`<p>`, "<x>", [html`<i>`, "&"], html`</p>`)'),
    '<p>&lt;x&gt;<i>&amp;</p>',
    'juntaHtml: mesmas regras do html``'
  );
  assert.equal(run(F, 'html`<p>${bruto("<b>ok</b>")}</p>`'), '<p><b>ok</b></p>');
  assert.equal(run(F, 'html`a` + "<b>"'), 'a<b>', 'funciona como texto comum');
  assert.equal(
    run(F, 'html`<p>${html`<i>` + "x"}</p>`'),
    '<p>&lt;i&gt;x</p>',
    'somado com + volta a ser texto comum'
  );
});

/* ---------- Acessibilidade: todo botão só com ícone e todo campo do index.html tem nome ---------- */
test('index.html: botões sem texto e campos de texto têm aria-label; janelas têm role="dialog"', () => {
  const h = ler('index.html'),
    semNome = [];
  for (const m of h.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const texto = m[2]
      .replace(/<svg[\s\S]*?<\/svg>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&[a-z#0-9]+;/gi, '');
    if (!/[A-Za-zÀ-ÿ]/.test(texto) && !/aria-label=/.test(m[1])) semNome.push(m[0].slice(0, 80));
  }
  for (const m of h.matchAll(/<(input|textarea)\b([^>]*)>/g))
    if (!/aria-label=/.test(m[2])) semNome.push(m[0].slice(0, 80));
  assert.deepEqual(semNome, []);
  for (const id of ['shb', 'pvw', 'edw'])
    assert.match(h, new RegExp('id="' + id + '"[^>]*role="dialog"'));
});

/* ---------- CSP: a página principal tem política; a prévia não usa srcdoc (herdaria a política) ---------- */
test('CSP: _headers protege / e index.html; prévia usa o quadro sem CSP e com sandbox', () => {
  const h = ler('_headers');
  assert.match(h, /\n\/\n  Content-Security-Policy: default-src 'none'; script-src 'self'/);
  assert.match(h, /\n\/index\.html\n  Content-Security-Policy: /);
  assert.match(h, /\/previa-quadro\.html\n  Content-Security-Policy: sandbox allow-scripts/);
  assert.ok(
    fs.existsSync(path.join(RAIZ, 'previa-quadro.html')) &&
      fs.existsSync(path.join(RAIZ, 'previa-quadro.js'))
  );
  assert.ok(
    !/srcdoc\s*=\s*previewDoc/.test(ler('js/previa.js')),
    'o app gerado não pode usar srcdoc'
  );
  assert.ok(
    !/<script>/i.test(ler('index.html').replace(/<!--[\s\S]*?-->/g, '')),
    'index.html sem script inline (o CSP bloquearia)'
  );
  assert.ok(!/\son[a-z]+=["']/i.test(ler('index.html')), 'index.html sem onclick= e parecidos');
});

/* ---------- Login, limite de tentativas e SESSION_SECRET (proxy completo, com KV e pedidos simulados) ---------- */
const kvFalso = () => {
  const m = new Map();
  return {
    m,
    get: async k => (m.has(k) ? m.get(k) : null),
    ttl: new Map(),
    put: async function (k, v, o) {
      m.set(k, v);
      if (o && o.expirationTtl) this.ttl.set(k, o.expirationTtl);
    },
    delete: async k => {
      m.delete(k);
    },
    list: async ({ prefix = '' } = {}) => ({
      keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name }))
    })
  };
};
const kvQuebrado = () => ({
  get: async () => {
    throw new Error('KV fora do ar');
  },
  put: async () => {
    throw new Error('KV fora do ar');
  },
  delete: async () => {
    throw new Error('KV fora do ar');
  }
});
const SENHA = 'frase-longa-de-teste-123';
const SEGREDO = 'x'.repeat(40);
const chamar = (env, caminho, { metodo = 'GET', corpo, ip = '1.1.1.1', cab = {} } = {}) =>
  P.onRequest({
    request: new Request('https://app.exemplo/api/' + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...cab },
      body: corpo === undefined ? undefined : JSON.stringify(corpo)
    }),
    env,
    params: { path: caminho.split('/') }
  });
const entrar = (env, senha, ip) =>
  chamar(env, 'login', {
    metodo: 'POST',
    corpo: { password: senha },
    ip,
    cab: { 'X-Requested-With': 'PocketCode' }
  });
const cookieDoLogin = r => /(pc_session=[^;]+)/.exec(r.headers.get('set-cookie') || '')?.[1] || '';

test('chaveSessao / estadoSegredo: SESSION_SECRET só vale com 32+ caracteres', () => {
  assert.equal(P.chaveSessao({}, 'pw'), 'pw');
  assert.equal(P.chaveSessao({ SESSION_SECRET: 'curto' }, 'pw'), 'pw');
  assert.equal(P.chaveSessao({ SESSION_SECRET: SEGREDO }, 'pw'), SEGREDO + '\npw');
  assert.equal(P.chaveSessao({ SESSION_SECRET: '  ' + SEGREDO + '  ' }, 'pw'), SEGREDO + '\npw'); // espaços nas pontas não contam
  assert.equal(P.estadoSegredo({}), 'nenhum');
  assert.equal(P.estadoSegredo({ SESSION_SECRET: 'curto' }), 'curto');
  assert.equal(P.estadoSegredo({ SESSION_SECRET: SEGREDO }), 'ok');
});

test('login: sem APP_PASSWORD recusa; senha certa devolve cookie protegido; errada devolve 401 sem cookie', async () => {
  assert.equal((await entrar({}, SENHA)).status, 400);
  const env = { APP_PASSWORD: SENHA };
  const bom = await entrar(env, SENHA);
  assert.equal(bom.status, 200);
  const sc = bom.headers.get('set-cookie');
  assert.match(sc, /^pc_session=\d+\.[0-9a-f]{64};/);
  for (const parte of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api'])
    assert.ok(sc.includes(parte), parte);
  assert.equal(bom.headers.get('cache-control'), 'no-store');
  const ruim = await entrar(env, 'senha-errada');
  assert.equal(ruim.status, 401);
  assert.equal(ruim.headers.get('set-cookie'), null);
  assert.equal(
    (
      await chamar(env, 'logout', {
        metodo: 'POST',
        cab: { Cookie: cookieDoLogin(bom), 'X-Requested-With': 'PocketCode' }
      })
    ).headers
      .get('set-cookie')
      .includes('Max-Age=0'),
    true
  );
});

test('sessão: o cookie abre o /api/config; sem cookie fica bloqueado; pedido que muda algo exige X-Requested-With', async () => {
  const env = { APP_PASSWORD: SENHA };
  const ck = cookieDoLogin(await entrar(env, SENHA));
  const bloqueada = await chamar(env, 'config');
  assert.equal(bloqueada.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await bloqueada.json(), { locked: true, setup: false });
  const cfg = await (await chamar(env, 'config', { cab: { Cookie: ck } })).json();
  assert.equal(cfg.session, true);
  assert.equal(
    (await chamar(env, 'chat', { metodo: 'POST', corpo: {}, cab: { Cookie: ck } })).status,
    403
  ); // falta o cabeçalho do app
  assert.equal(
    (
      await chamar(env, 'chat', {
        metodo: 'POST',
        corpo: {},
        cab: { Cookie: ck, 'X-Requested-With': 'PocketCode' }
      })
    ).status,
    400
  ); // passou da trava (o corpo é que está vazio)
  const semSessao = await chamar(env, 'chat', { metodo: 'POST', corpo: {} });
  assert.equal(semSessao.status, 401); // sem sessão
  assert.equal(semSessao.headers.get('cache-control'), 'no-store');
});

test('SESSION_SECRET: cookie só vale com o mesmo segredo E a mesma senha', async () => {
  const comSeg = { APP_PASSWORD: SENHA, SESSION_SECRET: SEGREDO };
  const ck = cookieDoLogin(await entrar(comSeg, SENHA));
  const vale = env =>
    chamar(env, 'config', { cab: { Cookie: ck } })
      .then(r => r.json())
      .then(j => j.session === true);
  assert.equal(await vale(comSeg), true);
  assert.equal(await vale({ APP_PASSWORD: SENHA, SESSION_SECRET: 'y'.repeat(40) }), false); // outro segredo
  assert.equal(
    await vale({ APP_PASSWORD: 'outra-senha-longa-123', SESSION_SECRET: SEGREDO }),
    false
  ); // senha trocada encerra as sessões
  assert.equal(await vale({ APP_PASSWORD: SENHA }), false); // sem o segredo
  // cookie do modo antigo (sem segredo) deixa de valer quando o segredo é ativado, e a assinatura não é mais adivinhável só com a senha
  const antigo = cookieDoLogin(await entrar({ APP_PASSWORD: SENHA }, SENHA));
  assert.equal(
    (await (await chamar(comSeg, 'config', { cab: { Cookie: antigo } })).json()).session,
    undefined
  );
  const [exp, sig] = ck.replace('pc_session=', '').split('.');
  assert.notEqual(
    sig,
    await P.assina(SENHA, 'pc1.' + exp),
    'a assinatura não pode depender só da senha'
  );
  // segredo curto é ignorado (comportamento antigo) e o painel é avisado
  const curto = { APP_PASSWORD: SENHA, SESSION_SECRET: 'curto' };
  const ckc = cookieDoLogin(await entrar(curto, SENHA));
  assert.equal(
    (await (await chamar({ APP_PASSWORD: SENHA }, 'config', { cab: { Cookie: ckc } })).json())
      .session,
    true
  );
  assert.equal(
    (await (await chamar(curto, 'config', { cab: { Cookie: ckc } })).json()).segredoSessao,
    'curto'
  );
  assert.equal(
    (await (await chamar(comSeg, 'config', { cab: { Cookie: ck } })).json()).segredoSessao,
    'ok'
  );
});

test('limite de tentativas: 5 senhas erradas bloqueiam o IP (até com a senha certa); outro IP e a contagem zerada seguem livres', async () => {
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, LOCK: kv };
  for (let i = 1; i <= 5; i++)
    assert.equal((await entrar(env, 'errada' + i, '9.9.9.9')).status, 401, 'tentativa ' + i);
  assert.equal(kv.m.get('fail:9.9.9.9'), '5');
  const bloqueado = await entrar(env, SENHA, '9.9.9.9');
  assert.equal(bloqueado.status, 429);
  assert.equal(bloqueado.headers.get('set-cookie'), null);
  assert.equal((await entrar(env, SENHA, '8.8.8.8')).status, 200); // outro IP não é afetado
  // acertar antes da 5ª zera a contagem
  for (let i = 0; i < 4; i++) await entrar(env, 'errada', '7.7.7.7');
  assert.equal(kv.m.get('fail:7.7.7.7'), '4');
  assert.equal((await entrar(env, SENHA, '7.7.7.7')).status, 200);
  assert.equal(kv.m.has('fail:7.7.7.7'), false);
  for (let i = 0; i < 5; i++) assert.equal((await entrar(env, 'errada', '7.7.7.7')).status, 401); // recomeçou do zero
  assert.equal((await entrar(env, SENHA, '7.7.7.7')).status, 429);
});

test('limite de tentativas: o bloqueio cresce se o endereço insistir (15 min, 1 h, 4 h, 16 h, 24 h) e zera com a senha certa', async () => {
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, LOCK: kv };
  const rodada = async () => {
    kv.m.delete('fail:6.6.6.6'); // o bloqueio anterior "venceu"
    for (let i = 0; i < 5; i++) await entrar(env, 'errada', '6.6.6.6');
    const r = await entrar(env, SENHA, '6.6.6.6');
    assert.equal(r.status, 429);
    return [(await r.json()).error, kv.ttl.get('fail:6.6.6.6')];
  };
  assert.deepEqual(await rodada(), [
    'Muitas tentativas de senha. Espere 15 minutos e tente de novo.',
    900
  ]);
  assert.deepEqual(await rodada(), [
    'Muitas tentativas de senha. Espere 1 hora e tente de novo.',
    3600
  ]);
  assert.deepEqual(await rodada(), [
    'Muitas tentativas de senha. Espere 4 horas e tente de novo.',
    14400
  ]);
  assert.deepEqual(await rodada(), [
    'Muitas tentativas de senha. Espere 16 horas e tente de novo.',
    57600
  ]);
  assert.deepEqual(await rodada(), [
    'Muitas tentativas de senha. Espere 24 horas e tente de novo.',
    86400
  ]);
  assert.equal(kv.ttl.get('bloq:6.6.6.6'), 86400);
  kv.m.delete('fail:6.6.6.6');
  assert.equal((await entrar(env, SENHA, '6.6.6.6')).status, 200);
  assert.equal(kv.m.has('bloq:6.6.6.6'), false, 'a senha certa zera a conta de bloqueios');
});
test('limite de tentativas: IPv6 conta pelo bloco /64 (trocar de endereço no mesmo bloco não escapa)', async () => {
  assert.equal(P.ipChave('2001:db8:aa:1::5'), '2001:db8:aa:1::/64');
  assert.equal(P.ipChave('2001:0db8:00aa:0001:ffff:1:2:3'), '2001:db8:aa:1::/64');
  assert.equal(P.ipChave('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(P.ipChave('9.9.9.9'), '9.9.9.9');
  assert.equal(P.ipChave(''), 'desconhecido');
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, LOCK: kv };
  for (let i = 0; i < 5; i++) await entrar(env, 'errada', '2001:db8:aa:1::' + (i + 10));
  assert.equal((await entrar(env, SENHA, '2001:db8:aa:1:ffff::99')).status, 429);
  assert.equal(
    (await entrar(env, SENHA, '2001:db8:aa:2::1')).status,
    200,
    'outro bloco segue livre'
  );
});
test('config avisa quando a APP_PASSWORD é curta (menos de 16 caracteres)', async () => {
  for (const [pw, curta] of [
    ['curta-123', true],
    [SENHA, false]
  ]) {
    const env = { APP_PASSWORD: pw };
    const ck = cookieDoLogin(await entrar(env, pw));
    assert.equal(
      (await (await chamar(env, 'config', { cab: { Cookie: ck } })).json()).senhaCurta,
      curta
    );
  }
});
test('só o cookie abre o app: o cabeçalho antigo X-App-Password e o e-mail do Cloudflare Access não entram mais', async () => {
  const env = { APP_PASSWORD: SENHA, ALLOWED_EMAIL: 'eu@exemplo.com', GITHUB_TOKEN: 't' };
  const tranc = { locked: true, setup: false };
  assert.deepEqual(
    await (await chamar(env, 'config', { cab: { 'X-App-Password': SENHA } })).json(),
    tranc
  ); // nem com a senha certa
  assert.deepEqual(
    await (
      await chamar(env, 'config', {
        cab: { 'Cf-Access-Authenticated-User-Email': 'eu@exemplo.com' }
      })
    ).json(),
    tranc
  ); // cabeçalho falsificado
  assert.equal(
    (
      await chamar(env, 'github/user', {
        cab: { 'Cf-Access-Authenticated-User-Email': 'eu@exemplo.com' }
      })
    ).status,
    401
  );
  assert.equal(
    (await chamar(env, 'chat', { metodo: 'POST', corpo: {}, cab: { 'X-App-Password': SENHA } }))
      .status,
    401
  );
  // sem APP_PASSWORD o app fica no modo "configure a senha", mesmo com ALLOWED_EMAIL
  assert.deepEqual(
    await (
      await chamar({ ALLOWED_EMAIL: 'eu@exemplo.com' }, 'config', {
        cab: { 'Cf-Access-Authenticated-User-Email': 'eu@exemplo.com' }
      })
    ).json(),
    { locked: true, setup: true }
  );
  // e o login com a senha continua funcionando igual
  assert.equal((await entrar(env, SENHA)).status, 200);
});

test('limite de tentativas: cookie válido não é contado', async () => {
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, LOCK: kv };
  const ck = cookieDoLogin(await entrar(env, SENHA, '5.5.5.5'));
  for (let i = 0; i < 8; i++)
    assert.equal((await chamar(env, 'config', { ip: '5.5.5.5', cab: { Cookie: ck } })).status, 200);
  assert.equal(kv.m.has('fail:5.5.5.5'), false);
});

test('limite de tentativas: sem KV não há limite; KV fora do ar deixa passar (e não derruba o login)', async () => {
  assert.equal(await P.limite({}, { headers: { get: () => null } }, false), null);
  const semKv = { APP_PASSWORD: SENHA };
  for (let i = 0; i < 10; i++) assert.equal((await entrar(semKv, 'errada', '4.4.4.4')).status, 401);
  assert.equal((await entrar(semKv, SENHA, '4.4.4.4')).status, 200);
  const quebrado = { APP_PASSWORD: SENHA, LOCK: kvQuebrado() };
  for (let i = 0; i < 7; i++)
    assert.equal((await entrar(quebrado, 'errada', '3.3.3.3')).status, 401);
  assert.equal((await entrar(quebrado, SENHA, '3.3.3.3')).status, 200);
});

test('versão: aparece como vX.Y.Z e o CHANGELOG tem a seção dela', () => {
  const v = run(F, 'VERSAO');
  assert.match(v, /^\d+\.\d+\.\d+$/);
  assert.equal(run(F, 'versaoTxt()'), 'v' + v, 'sem deploy, sem o commit');
  assert.ok(
    ler('CHANGELOG.md').includes('## ' + v + ' '),
    'falta a seção ## ' + v + ' no CHANGELOG.md'
  );
  assert.match(
    ler('.github/workflows/testes.yml'),
    /__COMMIT__/,
    'o deploy troca o commit na versão'
  );
});

/* ---------- Aparelhos conectados (sessões no KV) ---------- */
const UA_CEL =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const UA_PC =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
const entrarCom = (env, ua) =>
  chamar(env, 'login', {
    metodo: 'POST',
    corpo: { password: SENHA },
    cab: { 'X-Requested-With': 'PocketCode', 'User-Agent': ua, 'CF-IPCountry': 'BR' }
  });
const comCk = (env, ck, caminho, o = {}) =>
  chamar(env, caminho, {
    ...o,
    cab: { Cookie: ck, 'X-Requested-With': 'PocketCode', ...(o.cab || {}) }
  });

test('aparelhos: cada login vira uma sessão com id no KV; a lista mostra aparelho, país e qual é este', async () => {
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, SESSION_SECRET: SEGREDO, LOCK: kv };
  const cel = cookieDoLogin(await entrarCom(env, UA_CEL)),
    pc = cookieDoLogin(await entrarCom(env, UA_PC));
  assert.match(cel, /^pc_session=\d+\.[0-9a-f]{16}\.[0-9a-f]{64}$/);
  assert.equal([...kv.m.keys()].filter(k => k.startsWith('sess:')).length, 2);
  const j = await (await comCk(env, cel, 'sessoes')).json();
  assert.equal(j.kv, true);
  assert.deepEqual(
    j.sessoes.map(x => [x.aparelho, x.pais, x.atual]),
    [
      ['Android · Chrome', 'BR', true],
      ['Windows · Edge', 'BR', false]
    ]
  );
  assert.equal((await (await comCk(env, cel, 'config')).json()).sessoes, true);
});

test('aparelhos: encerrar um derruba só ele; "encerrar os outros" deixa só este (e derruba cookie antigo sem id)', async () => {
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, SESSION_SECRET: SEGREDO, LOCK: kv };
  const cel = cookieDoLogin(await entrarCom(env, UA_CEL)),
    pc = cookieDoLogin(await entrarCom(env, UA_PC));
  const idPc = (await (await comCk(env, cel, 'sessoes')).json()).sessoes.find(x => !x.atual).id;
  assert.equal(
    (await comCk(env, cel, 'sessoes/encerrar', { metodo: 'POST', corpo: { id: idPc } })).status,
    200
  );
  assert.equal((await comCk(env, pc, 'config')).headers.get('content-type').includes('json'), true);
  assert.equal(
    (await (await comCk(env, pc, 'config')).json()).locked,
    true,
    'o PC encerrado volta a pedir senha'
  );
  assert.equal((await comCk(env, pc, 'sessoes')).status, 401);
  assert.equal((await comCk(env, cel, 'sessoes')).status, 200, 'o celular continua');
  assert.equal(
    (await comCk(env, cel, 'sessoes/encerrar', { metodo: 'POST', corpo: { id: 'x' } })).status,
    400
  );
  // cookie antigo (sem id, de antes desta versão) e outro aparelho novo
  const antigo = 'pc_session=' + (await P.novaSessao(P.chaveSessao(env, SENHA)));
  const tablet = cookieDoLogin(await entrarCom(env, UA_PC));
  assert.equal((await comCk(env, antigo, 'sessoes')).status, 200, 'cookie antigo vale até o corte');
  const r = await (await comCk(env, cel, 'sessoes/outras', { metodo: 'POST' })).json();
  assert.equal(r.encerradas, 1);
  for (const ck of [antigo, tablet]) assert.equal((await comCk(env, ck, 'sessoes')).status, 401);
  assert.equal((await comCk(env, cel, 'sessoes')).status, 200);
  // sem o cabeçalho do app, encerrar é recusado (site de fora não consegue)
  assert.equal(
    (await chamar(env, 'sessoes/outras', { metodo: 'POST', cab: { Cookie: cel } })).status,
    403
  );
});

test('aparelhos: cookie antigo ganha id no /api/config; sair apaga a sessão; KV fora do ar não tranca o app; sem KV a lista avisa', async () => {
  const kv = kvFalso(),
    env = { APP_PASSWORD: SENHA, LOCK: kv };
  const antigo = 'pc_session=' + (await P.novaSessao(P.chaveSessao(env, SENHA)));
  const r = await comCk(env, antigo, 'config', { cab: { 'User-Agent': UA_CEL } });
  const novo = cookieDoLogin(r);
  assert.match(novo, /\.[0-9a-f]{16}\./, 'trocado por um com id');
  assert.equal((await (await comCk(env, novo, 'sessoes')).json()).sessoes.length, 1);
  await comCk(env, novo, 'logout', { metodo: 'POST' });
  assert.equal([...kv.m.keys()].filter(k => k.startsWith('sess:')).length, 0);
  assert.equal((await comCk(env, novo, 'sessoes')).status, 401);
  // KV quebrado: entra e continua usando (vale a assinatura)
  const quebrado = { APP_PASSWORD: SENHA, LOCK: kvQuebrado() };
  const ck = cookieDoLogin(await entrar(quebrado, SENHA));
  assert.ok(ck);
  assert.equal((await comCk(quebrado, ck, 'config')).status, 200);
  // sem KV
  const semKv = { APP_PASSWORD: SENHA };
  const ck2 = cookieDoLogin(await entrar(semKv, SENHA));
  assert.deepEqual(await (await comCk(semKv, ck2, 'sessoes')).json(), { kv: false, sessoes: [] });
  assert.equal((await comCk(semKv, ck2, 'sessoes/outras', { metodo: 'POST' })).status, 400);
});

/* ---------- Proxy do GitHub: force e branch principal (fetch do GitHub simulado) ---------- */
// troca o fetch global por um falso durante o teste: devolve {default_branch} para GET /repos/dono/nome e 200 para o resto, e anota as chamadas
async function comGitHubFalso(principal, fn) {
  const orig = globalThis.fetch,
    chamadas = [];
  globalThis.fetch = async (u, o = {}) => {
    const url = String(u),
      metodo = o.method || 'GET';
    chamadas.push(metodo + ' ' + url.replace('https://api.github.com/', ''));
    if (/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+$/.test(url) && metodo === 'GET')
      return principal === null
        ? new Response('{"message":"Not Found"}', { status: 404 })
        : Response.json({ default_branch: principal });
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    return await fn(chamadas);
  } finally {
    globalThis.fetch = orig;
  }
}
async function sessaoGitHub() {
  const env = { APP_PASSWORD: SENHA, GITHUB_TOKEN: 't' };
  const ck = cookieDoLogin(await entrar(env, SENHA));
  const pedir = (metodo, caminho, corpoTexto) =>
    P.onRequest({
      request: new Request('https://app.exemplo/api/github/' + caminho, {
        method: metodo,
        headers: {
          Cookie: ck,
          'X-Requested-With': 'PocketCode',
          'Content-Type': 'application/json'
        },
        body: corpoTexto
      }),
      env,
      params: { path: ('github/' + caminho).split('/') }
    });
  return pedir;
}

test('temForce / refApagada: funções puras', () => {
  assert.equal(P.temForce({ sha: 'a', force: true }), true);
  assert.equal(P.temForce({ sha: 'a', force: 1 }), true);
  assert.equal(P.temForce({ sha: 'a', force: false }), false);
  assert.equal(P.temForce({ sha: 'a' }), false);
  assert.equal(P.temForce([{ force: true }]), false);
  assert.equal(P.temForce(null), false);
  assert.deepEqual(P.refApagada('repos/eu/app/git/refs/heads/ai/x-1'), {
    repo: 'eu/app',
    branch: 'ai/x-1'
  });
  assert.deepEqual(P.refApagada('repos/eu/app/git/refs/heads/minha%20branch'), {
    repo: 'eu/app',
    branch: 'minha branch'
  });
  assert.equal(P.refApagada('repos/eu/app/pulls/3'), null);
});

test('PATCH de branch: force é recusado mesmo disfarçado (\\u0066orce, 1, espaços); sem force passa', async () => {
  const pedir = await sessaoGitHub();
  await comGitHubFalso('main', async chamadas => {
    const ref = 'repos/eu/app/git/refs/heads/dev';
    for (const corpo of [
      '{"sha":"abc","force":true}',
      '{"sha":"abc","\\u0066orce":true}',
      '{"sha":"abc", "force" :\n 1}',
      '{"sha":"abc","force":"sim"}'
    ])
      assert.equal((await pedir('PATCH', ref, corpo)).status, 403, corpo);
    assert.equal((await pedir('PATCH', ref, 'isso não é json')).status, 400);
    assert.equal(chamadas.length, 0, 'nada recusado pode chegar ao GitHub');
    assert.equal((await pedir('PATCH', ref, '{"sha":"abc"}')).status, 200);
    assert.equal((await pedir('PATCH', ref, '{"sha":"abc","force":false}')).status, 200);
    assert.equal((await pedir('PATCH', 'repos/eu/app/pulls/7', '{"state":"closed"}')).status, 200); // fechar PR continua funcionando
    assert.equal(chamadas.length, 3);
  });
});

test('DELETE de branch: a branch principal (qualquer nome) nunca é apagada; as outras sim; sem resposta do GitHub nada é apagado', async () => {
  const pedir = await sessaoGitHub();
  await comGitHubFalso('develop', async chamadas => {
    assert.equal((await pedir('DELETE', 'repos/eu/app/git/refs/heads/develop')).status, 403);
    assert.ok(!chamadas.some(c => c.startsWith('DELETE')), 'a principal não pode chegar ao GitHub');
    assert.equal((await pedir('DELETE', 'repos/eu/app/git/refs/heads/ai/teste-1')).status, 200);
    assert.ok(chamadas.includes('DELETE repos/eu/app/git/refs/heads/ai/teste-1'));
    assert.equal((await pedir('DELETE', 'repos/eu/app/git/refs/heads/main')).status, 403); // main/master continuam bloqueadas pela lista de rotas
  });
  await comGitHubFalso('feature/x', async () => {
    assert.equal((await pedir('DELETE', 'repos/eu/app/git/refs/heads/feature/x')).status, 403); // principal com barra no nome
  });
  await comGitHubFalso(null, async chamadas => {
    assert.equal((await pedir('DELETE', 'repos/eu/app/git/refs/heads/ai/teste-2')).status, 502);
    assert.ok(!chamadas.some(c => c.startsWith('DELETE')));
  });
});

test('redirecionamento do GitHub: o token só vai para o api.github.com (o log do Actions vai a outro domínio sem token)', async () => {
  const pedir = await sessaoGitHub();
  const orig = globalThis.fetch,
    vistos = [];
  globalThis.fetch = async (u, o = {}) => {
    const url = String(u),
      cab = o.headers || {};
    vistos.push({
      url,
      token: 'Authorization' in cab,
      metodo: o.method || 'GET',
      manual: o.redirect
    });
    if (url.endsWith('/actions/jobs/7/logs'))
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://logs.exemplo.net/log?sig=abc' }
      });
    if (url.startsWith('https://logs.exemplo.net/'))
      return new Response('linha do log', { status: 200 });
    if (url.endsWith('/repos/eu/velho'))
      return new Response(null, {
        status: 301,
        headers: { Location: 'https://api.github.com/repositories/9' }
      });
    if (url.endsWith('/repositories/9')) return Response.json({ default_branch: 'main' });
    if (url.endsWith('/actions/jobs/8/logs'))
      return new Response(null, {
        status: 302,
        headers: { Location: 'http://inseguro.exemplo/log' }
      });
    if (url.endsWith('/actions/jobs/9/logs'))
      return new Response(null, {
        status: 302,
        headers: { Location: '/repos/eu/app/actions/jobs/9/logs' }
      });
    return new Response('{}', { status: 200 });
  };
  try {
    const r = await pedir('GET', 'repos/eu/app/actions/jobs/7/logs');
    assert.equal(r.status, 200);
    assert.equal(await r.text(), 'linha do log');
    assert.deepEqual(
      vistos.map(v => [v.url, v.token, v.manual]),
      [
        ['https://api.github.com/repos/eu/app/actions/jobs/7/logs', true, 'manual'],
        ['https://logs.exemplo.net/log?sig=abc', false, 'manual']
      ]
    );
    vistos.length = 0;
    assert.equal(
      (await pedir('GET', 'repos/eu/velho')).status,
      200,
      'repositório renomeado: segue no api.github.com'
    );
    assert.deepEqual(
      vistos.map(v => [v.url, v.token]),
      [
        ['https://api.github.com/repos/eu/velho', true],
        ['https://api.github.com/repositories/9', true]
      ]
    );
    vistos.length = 0;
    assert.equal(
      (await pedir('GET', 'repos/eu/app/actions/jobs/8/logs')).status,
      302,
      'http não é seguido'
    );
    assert.equal(vistos.length, 1);
    vistos.length = 0;
    await pedir('GET', 'repos/eu/app/actions/jobs/9/logs');
    assert.equal(vistos.length, 4, 'no máximo 3 saltos');
  } finally {
    globalThis.fetch = orig;
  }
});

test('imagem pelo Gemini: pede imagem ao generateContent com a chave do Gemini e devolve a parte em imagem', async () => {
  const env = { APP_PASSWORD: SENHA, GEMINI_API_KEY: 'chave-g' };
  const ck = cookieDoLogin(await entrar(env, SENHA));
  const orig = globalThis.fetch,
    vistos = [];
  let resposta = () =>
    Response.json({
      candidates: [
        {
          content: {
            parts: [{ text: 'aqui' }, { inlineData: { mimeType: 'image/png', data: 'QUJD' } }]
          }
        }
      ]
    });
  globalThis.fetch = async (u, o = {}) => {
    vistos.push({ url: String(u), corpo: JSON.parse(o.body), chave: o.headers['x-goog-api-key'] });
    return resposta();
  };
  const pede = corpo =>
    chamar(env, 'image', {
      metodo: 'POST',
      corpo,
      cab: { Cookie: ck, 'X-Requested-With': 'PocketCode' }
    });
  try {
    const r = await pede({ prompt: 'um gato', via: 'gemini' });
    assert.deepEqual(await r.json(), {
      image: 'QUJD',
      mime: 'image/png',
      via: 'gemini',
      modelo: 'gemini-3.1-flash-image'
    });
    assert.match(vistos[0].url, /\/models\/gemini-3\.1-flash-image:generateContent$/);
    assert.deepEqual(vistos[0].corpo.generationConfig.responseModalities, ['TEXT', 'IMAGE']);
    assert.equal(vistos[0].chave, 'chave-g');
    await pede({ prompt: 'x', via: 'gemini', modelo: 'gemini-2.5-flash-image' });
    assert.match(vistos[1].url, /gemini-2\.5-flash-image:generateContent$/);
    await pede({ prompt: 'x', via: 'gemini', modelo: '../../evil' });
    assert.match(
      vistos[2].url,
      /gemini-3\.1-flash-image:generateContent$/,
      'nome estranho volta ao padrão'
    );
    resposta = () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: 'não posso' }] }, finishReason: 'SAFETY' }]
      });
    const sem = await pede({ prompt: 'x', via: 'gemini' });
    assert.equal(sem.status, 502);
    assert.match((await sem.json()).error, /SAFETY.*não posso/);
    resposta = () => Response.json({ error: { message: 'quota' } }, { status: 429 });
    assert.match(
      (await (await pede({ prompt: 'x', via: 'gemini' })).json()).error,
      /cota.*faturamento/
    );
    const semChave = await chamar({ APP_PASSWORD: SENHA }, 'image', {
      metodo: 'POST',
      corpo: { prompt: 'x', via: 'gemini' },
      cab: {
        Cookie: cookieDoLogin(await entrar({ APP_PASSWORD: SENHA }, SENHA)),
        'X-Requested-With': 'PocketCode'
      }
    });
    assert.equal(semChave.status, 400);
  } finally {
    globalThis.fetch = orig;
  }
});

/* ---------- Service worker: a prévia não pode multiplicar o cache ---------- */
test('sw.js: previa-quadro.html?<número> é guardado uma vez só (sem o parâmetro); outros arquivos mantêm o endereço', async () => {
  const gravados = [],
    handlers = {};
  const ctx = {
    self: {
      addEventListener: (t, f) => {
        handlers[t] = f;
      },
      skipWaiting() {},
      clients: { claim() {} }
    },
    location: { origin: 'https://app.exemplo' },
    URL,
    Request,
    caches: {
      open: async () => ({
        put: async k => {
          gravados.push(typeof k === 'string' ? k : k.url);
        }
      }),
      match: async () => undefined,
      keys: async () => [],
      delete: async () => true
    },
    fetch: async () => ({
      ok: true,
      type: 'basic',
      clone() {
        return this;
      }
    })
  };
  vm.runInNewContext(ler('sw.js'), ctx);
  const buscar = async url => {
    let p;
    handlers.fetch({
      request: new Request(url),
      respondWith: x => {
        p = x;
      }
    });
    await p;
  };
  await buscar('https://app.exemplo/previa-quadro.html?111');
  await buscar('https://app.exemplo/previa-quadro.html?222');
  await buscar('https://app.exemplo/js/base.js');
  assert.deepEqual(gravados, [
    'https://app.exemplo/previa-quadro.html',
    'https://app.exemplo/previa-quadro.html',
    'https://app.exemplo/js/base.js'
  ]);
  assert.equal(new Set(gravados).size, 2);
  const api = [];
  handlers.fetch({
    request: new Request('https://app.exemplo/api/config'),
    respondWith: x => api.push(x)
  });
  assert.equal(api.length, 0, 'o service worker nunca mexe em /api/');
});

/* ---------- Aviso de arquivos sensíveis (js/avisos-sensiveis.js) ---------- */
const sv = p => {
  F.__p = p;
  return run(F, 'sensivel(__p)');
};
test('sensivel: reconhece workflows, dependências, scripts, publicação e segredos (qualquer pasta, maiúsculas, barra invertida)', () => {
  const sim = [
    '.github/workflows/ci.yml',
    '/.github/workflows/ci.yml',
    '.GITHUB/Workflows/A.YML',
    '.github\\workflows\\ci.yml',
    '.github/actions/x/action.yml',
    '.github/dependabot.yml',
    'package.json',
    'app/package.json',
    'package-lock.json',
    '.npmrc',
    'requirements.txt',
    'Dockerfile',
    'api/Dockerfile.prod',
    'Makefile',
    'docker-compose.yml',
    'wrangler.toml',
    'vercel.json',
    'netlify.toml',
    '_headers',
    'site/_redirects',
    'CNAME',
    'functions/api/x.js',
    'scripts/deploy.sh',
    'a.bat',
    'run.ps1',
    '.env',
    '.env.local',
    'app/.env.production',
    'chave.pem',
    'id_rsa'
  ];
  for (const p of sim) assert.ok(sv(p), 'deveria avisar: ' + p);
  assert.match(sv('.github/workflows/ci.yml'), /Actions/);
});
test('sensivel: arquivos comuns do app não geram aviso (nem nomes parecidos)', () => {
  const nao = [
    'index.html',
    'css/style.css',
    'js/app.js',
    'README.md',
    'docs/package-notes.md',
    'src/environment.js',
    'src/github/workflows.js',
    'flash.js',
    'brush.png',
    'keyboard.js',
    'monkey.js',
    'docs/makefile-dicas.md',
    'meu.envio.txt',
    'img/logo.png',
    'js/functions.js',
    '',
    undefined,
    null
  ];
  for (const p of nao) assert.equal(sv(p), '', 'não deveria avisar: ' + p);
});
test('avisoSens / avisoTxt: vazio quando está tudo normal; lista, escapa HTML e limita o tamanho quando há arquivo sensível', () => {
  const av = (fn, ps) => {
    F.__l = ps;
    return run(F, fn + '(__l)');
  };
  assert.equal(av('avisoSens', ['index.html', 'js/a.js']), '');
  assert.equal(av('avisoTxt', ['index.html']), '');
  assert.equal(av('avisoSens', []), '');
  const h = av('avisoSens', [
    'index.html',
    '.github/workflows/x.yml',
    'package.json',
    '.github/workflows/x.yml'
  ]);
  assert.match(h, /class="warn"/);
  assert.match(h, /x\.yml/);
  assert.match(h, /package\.json/);
  assert.equal((h.match(/x\.yml/g) || []).length, 1, 'sem repetir o mesmo arquivo');
  assert.ok(!h.includes('index.html'));
  const t = av('avisoTxt', ['a.sh', 'package.json']);
  assert.match(t, /ATENÇÃO/);
  assert.match(t, /a\.sh/);
  assert.match(t, /não aceite/);
  const muitos = av(
    'avisoTxt',
    Array.from({ length: 9 }, (_, i) => 'x' + i + '.sh')
  );
  assert.match(muitos, /e mais 3/);
  assert.ok(!muitos.includes('x8.sh'));
  assert.ok(
    !/<img/.test(av('avisoSens', ['<img src=x onerror=alert(1)>.sh'])),
    'o caminho é escapado'
  );
  assert.match(av('avisoSens', ['<img src=x>.sh']), /&lt;img src=x&gt;\.sh/);
});
test('cards: arquivo e projeto sensíveis mostram o aviso; arquivo normal não', () => {
  assert.match(md('```file: .github/workflows/ci.yml\non: push\n```', false), /class="warn"/);
  assert.ok(!/class="warn"/.test(md('```file: index.html\n<p>oi</p>\n```', false)));
  assert.match(
    md('```file: app/index.html\n<p>a</p>\n```\n```file: app/package.json\n{}\n```', false),
    /class="warn"[\s\S]*package\.json/
  );
  assert.ok(
    !/class="warn"/.test(
      md('```file: app/index.html\n<p>a</p>\n```\n```file: app/style.css\nbody{}\n```', false)
    )
  );
  assert.ok(
    !/class="warn"/.test(md('```file: .github/workflows/ci.yml\non: push\n```', true)),
    'no Chat livre não há card'
  );
});
/* Fronteiras simuladas para testar fluxos inteiros (os arquivos já são módulos e chamam gh/pergunta direto, então o teste não troca
   essas funções): a rede (fetch, que o gh usa) e a tela (as janelas do dialogos.js são respondidas sozinhas).
   responde(texto, temCampo) devolve: true = botão principal; 'texto' = digita e confirma; número = toca na opção; outra coisa = Cancelar. */
function janelasAuto(ctx, responde) {
  const { abertas, doc } = domFalso(),
    vistas = [],
    orig = ctx.document;
  doc.body.appendChild = d => {
    d.isConnected = true;
    abertas.push(d);
    setTimeout(() => {
      const t = (/class="dlg-t"[^>]*>([\s\S]*?)<\/div>/.exec(d.innerHTML) || [])[1] || '';
      const texto = t
        .replace(/<br>/g, '\n')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
      const campo = d.innerHTML.includes('dlg-i');
      vistas.push({ texto, campo });
      const r = responde(texto, campo),
        clique = (i, cancelar) =>
          d.form.onclick({
            target: {
              closest: () => ({
                type: 'button',
                dataset: { i: String(i) },
                classList: { contains: c => !!cancelar && c === 'dlg-c' }
              })
            }
          });
      if (r === true) d.form.onsubmit({ preventDefault() {} });
      else if (typeof r === 'string') {
        d.inp.value = r;
        d.form.onsubmit({ preventDefault() {} });
      } else if (typeof r === 'number') {
        if (r === 0) d.form.onsubmit({ preventDefault() {} });
        else clique(r);
      } else clique(0, true);
    }, 0);
  };
  doc.querySelector = q => orig.querySelector(q); // o resto da tela (ex.: #toast) continua o de mentira de sempre
  ctx.document = doc;
  return {
    vistas,
    fim: () => {
      ctx.document = orig;
    }
  };
}
/* fetch falso: rota(url, opções) devolve {status?, json} ou lança erro; anota as chamadas */
function redeFalsa(ctx, rota) {
  const orig = ctx.fetch,
    chamadas = [];
  ctx.fetch = async (url, o = {}) => {
    chamadas.push({ url: String(url), metodo: o.method || 'GET', corpo: o.body });
    const r = (await rota(String(url), o)) || {};
    const st = r.status || 200;
    return {
      ok: st < 400,
      status: st,
      headers: { get: () => null },
      json: async () => r.json,
      text: async () => r.text ?? JSON.stringify(r.json)
    };
  };
  return {
    chamadas,
    fim: () => {
      ctx.fetch = orig;
    }
  };
}
/* GitHub de mentira só com arquivos: arquivos = {caminho: texto}; o resto responde 404. Devolve a rede (chamadas anotadas) */
const arquivosNoGitHub = (ctx, arquivos) =>
  redeFalsa(ctx, url => {
    const m = /\/contents\/([^?]+)/.exec(url);
    const p = m && decodeURI(m[1]);
    return p in arquivos ? { text: arquivos[p] } : { status: 404, json: { message: 'Not Found' } };
  });
const lidosDe = rede =>
  rede.chamadas
    .map(c => (/\/contents\/([^?]+)/.exec(c.url) || [])[1])
    .filter(Boolean)
    .map(decodeURI);
const comGitHub = (ctx, f) => {
  vmApp('Object.assign(servidor,{ok:true,github:true,locked:false,ai:{}})', ctx);
  return Promise.resolve(f()).finally(() =>
    vmApp('Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})', ctx)
  );
};

test('mergePR: a confirmação avisa de arquivo sensível, avisa quando não deu para conferir e fica normal nos demais casos', async () => {
  const pr = {
    title: 'Mudança',
    head: { ref: 'ai/x', repo: { full_name: 'a/b' } },
    base: { ref: 'main' }
  };
  const perguntar = async arquivos => {
    const rede = redeFalsa(F, url =>
      /\/files/.test(url)
        ? arquivos === 'erro'
          ? { status: 500, json: { message: 'falhou' } }
          : { json: arquivos.map(filename => ({ filename })) }
        : { json: pr }
    );
    const jan = janelasAuto(F, () => false); // Cancelar: nada é aceito
    try {
      await vmApp('mergePR(7)', F);
    } finally {
      rede.fim();
      jan.fim();
    }
    assert.ok(!rede.chamadas.some(c => c.metodo === 'PUT'), 'cancelar não faz o merge');
    return jan.vistas.map(v => v.texto).join('|');
  };
  try {
    vmApp('repo="a/b"', F);
    await comGitHub(F, async () => {
      const a = await perguntar(['index.html', '.github/workflows/ci.yml']);
      assert.match(a, /ATENÇÃO/);
      assert.match(a, /\.github\/workflows\/ci\.yml/);
      assert.match(a, /Aceitar o PR #7/);
      assert.ok(!a.includes('index.html'));
      const b = await perguntar(['index.html', 'css/style.css']);
      assert.ok(!/ATENÇÃO|Não consegui/.test(b));
      assert.match(b, /^Aceitar o PR #7/);
      const c = await perguntar('erro');
      assert.match(c, /Não consegui conferir/);
      assert.match(c, /Aceitar o PR #7/);
    });
  } finally {
    vmApp('repo=""', F);
  }
});
test('commit direto: pede confirmação se o arquivo é sensível; PR e arquivo normal não pedem', async () => {
  const jan = janelasAuto(F, () => false); // recusa tudo: nada chega a ir ao GitHub
  const rede = redeFalsa(F, () => ({ json: {} }));
  try {
    vmApp(
      'repo="a/b";branch="main";cards.t1={path:".github/workflows/ci.yml",code:"x"};cards.t2={path:"index.html",code:"x"};cards.t3={files:[{path:"a/index.html",code:"x"},{path:"a/deploy.sh",code:"x"}]};cards.t4={files:[{path:"a/index.html",code:"x"}]}',
      F
    );
    for (const c of [
      'commitDoCard("t1","commit")',
      'commitDoCard("t1","pr")',
      'commitDoCard("t2","commit")',
      'applyProject("t3","commit")',
      'applyProject("t3","pr")',
      'applyProject("t4","commit")'
    ])
      await vmApp(c, F);
    const msgs = jan.vistas.filter(v => !v.campo).map(v => v.texto); // confirmações (as janelas com campo pedem a mensagem do commit)
    assert.equal(msgs.length, 2);
    assert.match(msgs[0], /ci\.yml/);
    assert.match(msgs[0], /commit direto/);
    assert.match(msgs[1], /deploy\.sh/);
    assert.ok(!msgs[1].includes('index.html'));
    assert.equal(
      jan.vistas.filter(v => v.campo).length,
      4,
      'os outros 4 pedem a mensagem do commit (e foram cancelados)'
    );
    assert.equal(rede.chamadas.length, 0);
  } finally {
    jan.fim();
    rede.fim();
    vmApp('repo="";branch="";delete cards.t1;delete cards.t2;delete cards.t3;delete cards.t4', F);
  }
});

/* ---------- Janelas próprias (dialogos.js) no lugar de confirm/prompt/alert ---------- */
test('dialogos: nenhum arquivo do app usa confirm(), prompt() ou alert() do navegador', () => {
  for (const f of fs.readdirSync(path.join(RAIZ, 'js'))) {
    const sem = ler('js/' + f).replace(/\/\*[\s\S]*?\*\//g, ''); // comentários podem citar os nomes
    assert.ok(!/(^|[^\w.$])(confirm|prompt|alert)\s*\(/.test(sem), f);
  }
});
/* DOM de mentira só com o que janela() usa: devolve a janela criada e o que foi colocado na tela */
function domFalso() {
  const abertas = [];
  const el = () => {
    const d = {
      dataset: {},
      attrs: {},
      isConnected: false,
      // como no navegador, o innerHTML guarda texto (o app manda HtmlSeguro, que vira texto aqui)
      _h: '',
      set innerHTML(v) {
        this._h = String(v);
      },
      get innerHTML() {
        return this._h;
      },
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
      remove() {
        this.isConnected = false;
        abertas.splice(abertas.indexOf(this), 1);
      }
    };
    d.form = { onsubmit: null, onclick: null };
    d.inp = { value: '', focus() {}, select() {} };
    d.querySelector = s =>
      s === 'form'
        ? d.form
        : s === '.dlg-i'
          ? d.innerHTML.includes('dlg-i')
            ? d.inp
            : null
          : { focus() {} };
    return d;
  };
  return {
    abertas,
    doc: {
      createElement: el,
      body: {
        appendChild: d => {
          d.isConnected = true;
          abertas.push(d);
        }
      },
      querySelector: () => null
    }
  };
}
const botao = (i, cancelar) => ({
  target: {
    closest: () => ({
      type: i === 0 && !cancelar ? 'submit' : 'button',
      dataset: { i: String(i) },
      classList: { contains: c => !!cancelar && c === 'dlg-c' }
    })
  }
});
test('dialogos: pergunta, pedeTexto, escolhe e avisa devolvem o mesmo que confirm/prompt (e cancelar = false/null)', async () => {
  const docOrig = F.document,
    { abertas, doc } = domFalso();
  F.document = doc;
  try {
    // pergunta: botão principal = true; Cancelar, toque fora = false; texto escapado; perigo pinta de vermelho
    let p = vmApp('pergunta("Apagar <b>x</b>?\\nTem certeza?",{sim:"Apagar",perigo:true})', F);
    let d = abertas[0];
    assert.equal(d.attrs.role, 'dialog');
    assert.equal(d.attrs['aria-modal'], 'true');
    assert.match(d.innerHTML, /Apagar &lt;b&gt;x&lt;\/b&gt;\?<br>Tem certeza\?/);
    assert.match(d.innerHTML, /class="btn dlg-p" type="submit" data-i="0">Apagar</);
    assert.match(d.innerHTML, /class="btn gh2 dlg-c"[^>]*>Cancelar</);
    d.form.onsubmit({ preventDefault() {} });
    assert.equal(await p, true);
    assert.equal(abertas.length, 0, 'a janela fecha');
    p = vmApp('pergunta("Sair?")', F);
    abertas[0].form.onclick(botao(0, true));
    assert.equal(await p, false);
    p = vmApp('pergunta("Sair?")', F);
    d = abertas[0];
    d.onclick({ target: d });
    assert.equal(await p, false);
    // pedeTexto: devolve o texto (até vazio) ou null
    p = vmApp('pedeTexto("Nome:","Chat 2",{sim:"Criar"})', F);
    d = abertas[0];
    assert.equal(d.inp.value, 'Chat 2');
    assert.match(d.innerHTML, /type="submit" data-i="0">Criar</);
    d.inp.value = 'Meu chat';
    d.form.onsubmit({ preventDefault() {} });
    assert.equal(await p, 'Meu chat');
    p = vmApp('pedeTexto("Nome:")', F);
    d = abertas[0];
    assert.equal(d.inp.value, '');
    d.form.onsubmit({ preventDefault() {} });
    assert.equal(await p, '');
    p = vmApp('pedeTexto("Nome:","x")', F);
    abertas[0].form.onclick(botao(0, true));
    assert.equal(await p, null);
    // escolhe: índice da opção ou null
    p = vmApp('escolhe("Visibilidade?",["Privado","Público"])', F);
    abertas[0].form.onclick(botao(1));
    assert.equal(await p, 1);
    p = vmApp('escolhe("Visibilidade?",["Privado","Público"])', F);
    abertas[0].form.onsubmit({ preventDefault() {} });
    assert.equal(await p, 0);
    p = vmApp('escolhe("Visibilidade?",["Privado","Público"])', F);
    abertas[0].form.onclick(botao(0, true));
    assert.equal(await p, null);
    // avisa: só um botão OK, que fecha
    p = vmApp('avisa("Pronto")', F);
    d = abertas[0];
    assert.ok(!/type="submit"/.test(d.innerHTML));
    assert.match(d.innerHTML, /dlg-c"[^>]*>OK</);
    d.form.onclick(botao(0, true));
    assert.equal(await p, undefined);
    // tocar duas vezes não resolve duas vezes nem quebra
    p = vmApp('pergunta("x")', F);
    d = abertas[0];
    d.form.onsubmit({ preventDefault() {} });
    d.onclick({ target: d });
    assert.equal(await p, true);
  } finally {
    F.document = docOrig;
  }
});
test('novo repositório: a escolha é Privado/Público, e cancelar não cria nada', async () => {
  const criar = async escolha => {
    const jan = janelasAuto(F, (t, campo) =>
      campo ? 'meu app' : /público ou privado/.test(t) ? escolha : false
    );
    const rede = redeFalsa(F, (url, o) => ({ status: 422, json: { message: 'parar aqui' } })); // o GitHub recusa: o app só mostra o erro
    try {
      await comGitHub(F, () => vmApp('newRepo()', F));
    } finally {
      jan.fim();
      rede.fim();
    }
    return rede.chamadas.filter(c => c.metodo === 'POST').map(c => JSON.parse(c.corpo));
  };
  assert.deepEqual(await criar(null), []);
  assert.deepEqual(JSON.parse(JSON.stringify(await criar(1))), [
    { name: 'meu-app', private: false, auto_init: true }
  ]);
  assert.equal((await criar(0))[0].private, true);
});

/* ---------- Chats no IndexedDB (armazem-chats.js) ---------- */
/* IndexedDB de mentira, só com o que o app usa. Como o de verdade: put() copia o valor na hora; os pedidos respondem depois (microtarefa)
   e a transação termina depois de todos eles. falha: 'abrir' (open lança erro) ou 'gravar' (transações de escrita falham). */
function idbFalso({ falha } = {}) {
  const dados = new Map();
  let criado = false;
  const depois = f => Promise.resolve().then(f);
  const pedido = fn => {
    const r = { onsuccess: null, onerror: null };
    depois(() => {
      try {
        r.result = fn();
        r.onsuccess && r.onsuccess();
      } catch (e) {
        r.error = e;
        r.onerror && r.onerror();
      }
    });
    return r;
  };
  const ordem = () => [...dados.keys()].sort();
  const db = {
    objectStoreNames: { contains: () => criado },
    createObjectStore() {
      criado = true;
    },
    transaction(nome, modo) {
      const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
      const escrita = modo === 'readwrite',
        quebra = escrita && falha === 'gravar';
      const ops = [];
      setTimeout(() => {
        if (quebra) {
          tx.error = new Error('QuotaExceededError');
          tx.onerror && tx.onerror();
          tx.onabort && tx.onabort();
          return;
        }
        for (const op of ops) op();
        tx.oncomplete && tx.oncomplete();
      }, 0);
      tx.objectStore = () => ({
        put(v, k) {
          const c = structuredClone(v);
          ops.push(() => dados.set(k, c));
          return {};
        },
        delete(k) {
          ops.push(() => dados.delete(k));
          return {};
        },
        getAllKeys: () => pedido(() => ordem()),
        getAll: () => pedido(() => ordem().map(k => structuredClone(dados.get(k))))
      });
      return tx;
    }
  };
  return {
    dados,
    open() {
      if (falha === 'abrir') throw new Error('SecurityError');
      const r = { result: db };
      depois(() => {
        if (!criado) r.onupgradeneeded && r.onupgradeneeded();
        r.onsuccess && r.onsuccess();
      });
      return r;
    }
  };
}
/* app "novo" (como abrir o app de novo): carrega todos os scripts, menos o iniciar.js, num contexto próprio */
async function appNovo({ ls = {}, idb, bc } = {}) {
  const ctx = novoFront();
  for (const [k, v] of Object.entries(ls))
    ctx.localStorage.setItem(k, v && v.cru ? v.cru : JSON.stringify(v)); // {cru:'...'} = texto gravado do jeito que está
  ctx.indexedDB = idb;
  if (bc) ctx.BroadcastChannel = bc;
  const f = await carregarApp(ctx);
  if (f.length) throw new Error(f.join('; '));
  return ctx;
}
const esperar = () => new Promise(r => setTimeout(r, 5));
const lsChaves = ctx => {
  const o = [];
  for (let i = 0; i < ctx.localStorage.length; i++) o.push(ctx.localStorage.key(i));
  return o.sort();
};
const MSG = t => [
  { role: 'user', content: t },
  { role: 'assistant', content: 'ok ' + t }
];

test('chats: na 1ª abertura os chats saem do localStorage e vão para o IndexedDB (o resto fica)', async () => {
  const idb = idbFalso();
  const A = await appNovo({
    idb,
    ls: {
      repo: 'eu/app',
      'chat:eu/app': MSG('um'),
      'chat:eu/app#c2': MSG('dois'),
      'chats:eu/app': {
        list: [
          { id: 'c1', name: 'Chat 1' },
          { id: 'c2', name: 'Chat 2' }
        ],
        cur: 'c1'
      },
      'chat:_livre': MSG('livre'),
      pf: { prov: 'gemini', models: {} },
      'chat:quebrado': { cru: '{nao é json' }
    }
  });
  assert.equal(run(A, 'chatGravar("chat:x",[])'), false, 'antes de carregar não grava nada');
  await vmApp('carregarChats()', A);
  assert.equal(run(A, 'CHATLS'), false);
  assert.deepEqual([...idb.dados.keys()].sort(), ['chat:_livre', 'chat:eu/app', 'chat:eu/app#c2']);
  assert.deepEqual(idb.dados.get('chat:eu/app#c2'), MSG('dois'));
  assert.deepEqual(
    lsChaves(A).filter(k => k !== 'errs'),
    ['chat:quebrado', 'chats:eu/app', 'pf', 'repo'],
    'só os chats copiados saem; listas, preferências e texto estragado ficam'
  );
  vmApp('chatInicial()', A);
  assert.deepEqual(run(A, 'chat'), MSG('um'), 'abre o chat atual');
  assert.deepEqual(run(A, 'chatChaves().sort()'), ['chat:_livre', 'chat:eu/app', 'chat:eu/app#c2']);
});

test('chats: gravar e apagar vão para o IndexedDB; ler devolve cópia; reabrir o app mostra o mesmo', async () => {
  const idb = idbFalso();
  const A = await appNovo({ idb, ls: { repo: 'eu/app' } });
  await vmApp('carregarChats()', A);
  vmApp('chatInicial()', A);
  assert.deepEqual(run(A, 'chat'), []);
  vmApp('chat.push({role:"user",content:"oi",f:()=>1,u:undefined});saveChat()', A);
  vmApp('chatLer(chatKey).push({role:"user",content:"não pode entrar"})', A); // mexer na cópia lida não muda o guardado
  await esperar();
  assert.deepEqual(
    idb.dados.get('chat:eu/app'),
    [{ role: 'user', content: 'oi' }],
    'grava como o JSON gravava (sem função e undefined)'
  );
  assert.equal(run(A, 'chatLer(chatKey).length'), 1);
  // 200 mensagens guardadas por chat (antes eram 60)
  vmApp('chat=[];for(let i=0;i<250;i++)chat.push({role:"user",content:"m"+i});saveChat()', A);
  await esperar();
  assert.equal(idb.dados.get('chat:eu/app').length, 200);
  assert.equal(idb.dados.get('chat:eu/app')[0].content, 'm50');
  vmApp('chatGravar("chat:eu/app#c9",[{role:"user",content:"x"}]);chatApagar("chat:eu/app#c9")', A);
  await esperar();
  assert.ok(!idb.dados.has('chat:eu/app#c9'));
  const B = await appNovo({ idb, ls: { repo: 'eu/app' } }); // abrir o app de novo
  await vmApp('carregarChats()', B);
  vmApp('chatInicial()', B);
  assert.equal(run(B, 'chat.length'), 200);
});

test('chats: sobra no localStorage não passa por cima do IndexedDB; chat só do localStorage é importado', async () => {
  const idb = idbFalso();
  idb.dados.set('chat:eu/app', MSG('novo'));
  const A = await appNovo({
    idb,
    ls: { repo: 'eu/app', 'chat:eu/app': MSG('velho'), 'chat:eu/app#c3': MSG('só aqui') }
  });
  await vmApp('carregarChats()', A);
  assert.deepEqual(idb.dados.get('chat:eu/app'), MSG('novo'));
  assert.deepEqual(idb.dados.get('chat:eu/app#c3'), MSG('só aqui'));
  assert.deepEqual(
    lsChaves(A).filter(k => !/^(errs|chats:)/.test(k)),
    ['repo']
  );
});

test('chats: se o IndexedDB não abre, tudo continua no localStorage como antes', async () => {
  const A = await appNovo({
    idb: idbFalso({ falha: 'abrir' }),
    ls: { repo: 'eu/app', 'chat:eu/app': MSG('um') }
  });
  await vmApp('carregarChats()', A);
  vmApp('chatInicial()', A);
  assert.equal(run(A, 'CHATLS'), true);
  assert.deepEqual(run(A, 'chat'), MSG('um'));
  vmApp('chat.push({role:"user",content:"dois"});saveChat()', A);
  assert.equal(JSON.parse(A.localStorage.getItem('chat:eu/app')).length, 3);
  vmApp('chatApagar("chat:eu/app")', A);
  assert.equal(A.localStorage.getItem('chat:eu/app'), null);
  assert.match(run(A, 'ERRS.map(e=>e.w).join()'), /IndexedDB/);
  // sem IndexedDB nenhum (navegador antigo) é igual
  const B = await appNovo({ idb: undefined, ls: { 'chat:a/b': MSG('x') } });
  await vmApp('carregarChats()', B);
  assert.equal(run(B, 'CHATLS'), true);
  assert.deepEqual(run(B, 'chatChaves()'), ['chat:a/b']);
});

test('chats: se a migração falha, nada sai do localStorage', async () => {
  const A = await appNovo({
    idb: idbFalso({ falha: 'gravar' }),
    ls: { repo: 'eu/app', 'chat:eu/app': MSG('um') }
  });
  await vmApp('carregarChats()', A);
  assert.equal(run(A, 'CHATLS'), true);
  assert.deepEqual(JSON.parse(A.localStorage.getItem('chat:eu/app')), MSG('um'));
});

test('chats: gravação recusada pelo navegador vira erro registrado (e o chat continua na tela)', async () => {
  const A = await appNovo({ idb: idbFalso({ falha: 'gravar' }), ls: { repo: 'eu/app' } }); // abre e lê normal; só gravar falha (ex.: disco cheio)
  await vmApp('carregarChats()', A);
  vmApp('chatInicial()', A);
  assert.equal(run(A, 'CHATLS'), false);
  await esperar(); // a 1ª gravação (chat vazio do chatInicial) também falha
  const antes = run(A, 'ERRS.filter(e=>/salvar o chat/.test(e.w)).length');
  const avisos = A.__toasts; // avisos (toast) que apareceram na tela (o aviso aparece no máximo a cada 20 s: vale o da 1ª falha)
  vmApp('chat.push({role:"user",content:"oi"});saveChat()', A);
  await esperar();
  const errs = run(A, 'ERRS.filter(e=>/salvar o chat/.test(e.w))');
  assert.equal(
    errs.length - antes,
    1,
    'um registro por gravação (onerror e onabort juntos contam uma vez)'
  );
  assert.match(errs.at(-1).m, /Quota/);
  assert.match(avisos.join(), /Exporte o backup/);
  assert.equal(run(A, 'chat.length'), 1);
});

test('chats: backup exporta os chats do IndexedDB e importa de volta', async () => {
  const idb = idbFalso();
  const A = await appNovo({
    idb,
    ls: {
      repo: 'eu/app',
      'chat:eu/app': MSG('um'),
      'chats:eu/app': { list: [{ id: 'c1', name: 'Chat 1' }], cur: 'c1' }
    }
  });
  await vmApp('carregarChats()', A);
  vmApp('chatInicial()', A);
  // o download do navegador: o app cria um Blob e um link; aqui o Blob é guardado
  const blobs = [],
    URLorig = A.URL;
  A.URL = class extends URL {
    static createObjectURL(b) {
      blobs.push(b);
      return 'blob:teste';
    }
    static revokeObjectURL() {}
  };
  try {
    vmApp('exportBackup()', A);
  } finally {
    A.URL = URLorig;
  }
  const arq = JSON.parse(await blobs[0].text());
  assert.deepEqual(Object.keys(arq.data).sort(), ['chat:eu/app', 'chats:eu/app']);
  assert.deepEqual(arq.data['chat:eu/app'], MSG('um'));
  assert.equal(run(A, 'bkChats()'), 1);
  // importar num app vazio
  const idb2 = idbFalso();
  const B = await appNovo({ idb: idb2, ls: { repo: 'eu/app' } });
  await vmApp('carregarChats()', B);
  vmApp('chatInicial()', B);
  // o seletor de arquivo do navegador: o app cria um <input type=file> e espera o onchange
  const jan = janelasAuto(B, () => true),
    ce = B.document.createElement;
  const input = {
    files: [{ text: async () => JSON.stringify(arq) }],
    click() {
      setTimeout(() => this.onchange(), 0);
    }
  };
  B.document.createElement = t => (t === 'input' ? input : ce(t));
  // espera o chat importado (não só a chave: ao abrir, o app já grava o chat vazio)
  try {
    vmApp('importBackup()', B);
    for (let i = 0; i < 400 && !(idb2.dados.get('chat:eu/app') || []).length; i++) await esperar();
  } finally {
    jan.fim();
  }
  assert.deepEqual(idb2.dados.get('chat:eu/app'), MSG('um'));
  assert.deepEqual(run(B, 'chat'), MSG('um'));
});

test('chats: a outra aba aberta recebe a mudança e redesenha o mesmo chat', async () => {
  const canais = [];
  class BC {
    constructor() {
      canais.push(this);
    }
    postMessage(m) {
      const c = structuredClone(m);
      for (const o of canais) if (o !== this && o.onmessage) o.onmessage({ data: c });
    }
  }
  const idb = idbFalso();
  const A = await appNovo({ idb, bc: BC, ls: { repo: 'eu/app' } }),
    B = await appNovo({ idb, bc: BC, ls: { repo: 'eu/app' } });
  for (const x of [A, B]) {
    await vmApp('carregarChats()', x);
    vmApp('chatInicial()', x);
  }
  const desenhos = () => B.__telas.length,
    d0 = desenhos();
  let desenhou = 0;
  const conta = () => {
    desenhou = desenhos() - d0;
  };
  vmApp('chat.push({role:"user",content:"da aba A"});saveChat()', A);
  conta();
  assert.deepEqual(run(B, 'chat'), [{ role: 'user', content: 'da aba A' }]);
  assert.equal(desenhou, 1);
  // B ocupada (IA respondendo): guarda a cópia, mas não troca o chat da tela
  vmApp('busy=true', B);
  vmApp('chat.push({role:"user",content:"mais"});saveChat()', A);
  conta();
  assert.equal(run(B, 'chat.length'), 1);
  assert.equal(run(B, 'chatLer(chatKey).length'), 2);
  assert.equal(desenhou, 1);
  vmApp('busy=false;chatApagar("chat:eu/app")', A);
  assert.equal(run(B, 'chatLer("chat:eu/app")'), null);
});

test('chats: antes de carregar, enviar, limpar e trocar de chat esperam (não apagam o chat guardado)', async () => {
  const idb = idbFalso();
  idb.dados.set('chat:eu/app', MSG('guardado'));
  const A = await appNovo({ idb, ls: { repo: 'eu/app' } });
  const avisos = A.__toasts;
  avisos.length = 0; // avisos (toast) que apareceram na tela
  assert.equal(run(A, 'saveChat()'), false);
  assert.equal(run(A, 'chatEsperando()'), true);
  assert.match(avisos[0], /Carregando os chats/);
  await vmApp('send("oi")', A);
  assert.equal(run(A, 'chat.length'), 0, 'send não roda antes de carregar');
  await vmApp('carregarChats()', A);
  vmApp('chatInicial()', A);
  assert.deepEqual(idb.dados.get('chat:eu/app'), MSG('guardado'));
  assert.deepEqual(run(A, 'chat'), MSG('guardado'));
  assert.equal(run(A, 'chatEsperando()'), false);
});

test('proteção dos chats (navigator.storage.persist): só pede quando há o que proteger; mostra o estado na aba APIs', async () => {
  const storage = ({ ja = false, aceita = true, quebra = false } = {}) => {
    const s = {
      pedidos: 0,
      persisted: async () => ja,
      persist: async () => {
        s.pedidos++;
        if (quebra) throw new Error('falhou');
        return aceita;
      }
    };
    return s;
  };
  const abrir = async (ls, st) => {
    const A = await appNovo({ idb: idbFalso(), ls });
    A.navigator = st === undefined ? {} : { storage: st };
    await vmApp('carregarChats()', A);
    return A;
  };
  // sem chat com mensagem: não pede (não incomoda à toa)
  let s = storage(),
    A = await abrir({ repo: 'eu/app' }, s);
  assert.equal(await vmApp('chatProteger()', A), 'nao');
  assert.equal(s.pedidos, 0);
  assert.match(run(A, 'chatProtHtml()'), /comum[\s\S]*data-a="proteger"/);
  // o botão da aba APIs pede mesmo assim
  assert.equal(await vmApp('chatProteger(true)', A), 'sim');
  assert.equal(s.pedidos, 1);
  assert.match(run(A, 'chatProtHtml()'), /ativa/);
  // com chat: pede; navegador aceita ou recusa
  s = storage();
  A = await abrir({ repo: 'eu/app', 'chat:eu/app': MSG('oi') }, s);
  assert.equal(await vmApp('chatProteger()', A), 'sim');
  assert.equal(s.pedidos, 1);
  s = storage({ aceita: false });
  A = await abrir({ repo: 'eu/app', 'chat:eu/app': MSG('oi') }, s);
  assert.equal(await vmApp('chatProteger()', A), 'nao');
  // já protegido: não pede de novo
  s = storage({ ja: true });
  A = await abrir({ repo: 'eu/app', 'chat:eu/app': MSG('oi') }, s);
  assert.equal(await vmApp('chatProteger()', A), 'sim');
  assert.equal(s.pedidos, 0);
  // navegador sem o recurso, ou erro: o app segue normal
  A = await abrir({ repo: 'eu/app' }, undefined);
  assert.equal(await vmApp('chatProteger(true)', A), 'sem');
  assert.match(run(A, 'chatProtHtml()'), /não oferece/);
  s = storage({ quebra: true });
  A = await abrir({ repo: 'eu/app', 'chat:eu/app': MSG('oi') }, s);
  assert.equal(await vmApp('chatProteger()', A), 'nao');
  assert.match(run(A, 'ERRS.map(e=>e.w).join()'), /persistente/);
  // antes de conferir, a aba APIs não mostra nada sobre isso
  A = await abrir({ repo: 'eu/app' }, storage());
  assert.equal(run(A, 'chatProtHtml()'), '');
});

/* ---------- Prévia completa: junta os .css/.js que faltam (previa.js) ---------- */
test('previaCompleta: busca no chat (versão mais recente + patches seguintes), depois na branch; avisa de onde veio', async () => {
  const B = s => '```' + s + '```';
  F.__chat = [
    { role: 'user', content: 'crie o jogo' },
    {
      role: 'assistant',
      content:
        'Pronto\n' +
        B(
          'file:jogo/index.html\n<link href="style.css" rel="stylesheet"><script src="./js/jogo.js"></script>\n'
        ) +
        B('file:jogo/js/jogo.js\nconst v=1;desenha();\n') +
        B('file:jogo/style.css\nbody{}\n')
    },
    { role: 'assistant', content: B('file:jogo/js/jogo.js\nconst v=2;desenha();\n') }, // versão mais nova
    {
      role: 'assistant',
      content:
        B(
          'patch:jogo/js/jogo.js\n<<<<<<< BUSCAR\nconst v=2;\n=======\nconst v=3;\n>>>>>>> TROCAR\n'
        ) + B('patch:jogo/js/jogo.js\n<<<<<<< BUSCAR\nnão existe\n=======\nx\n>>>>>>> TROCAR\n')
    }
  ];
  const rede = arquivosNoGitHub(F, { 'jogo/lib.js': 'const lib=1;' });
  vmApp('Object.assign(servidor,{ok:true,github:true,locked:false,ai:{}})', F);
  try {
    vmApp('chat=__chat;repo="eu/app";branch="main";tree=[{path:"jogo/lib.js",type:"blob"}]', F);
    // a resposta nova trouxe só o HTML e o CSS
    F.__f = [
      {
        path: 'jogo/index.html',
        code: '<link href="style.css" rel="stylesheet"><script src="./js/jogo.js"></script><script src="lib.js"></script><script src="https://cdn.x/y.js"></script><script src="/abs.js"></script><script src="falta.js"></script>'
      },
      { path: 'jogo/style.css', code: 'body{margin:0}' }
    ];
    const r = await vmApp('previaCompleta(__f)', F);
    const files = JSON.parse(JSON.stringify(r.files)),
      notas = [...r.notas];
    assert.deepEqual(
      files.map(f => f.path),
      ['jogo/index.html', 'jogo/style.css', 'jogo/js/jogo.js', 'jogo/lib.js']
    );
    assert.equal(
      files.find(f => f.path === 'jogo/style.css').code,
      'body{margin:0}',
      'o que veio na resposta tem prioridade'
    );
    assert.equal(
      files.find(f => f.path === 'jogo/js/jogo.js').code,
      'const v=3;desenha();',
      'versão mais nova do chat + patch seguinte; o patch que não encaixa é pulado'
    );
    assert.equal(files.find(f => f.path === 'jogo/lib.js').code, 'const lib=1;');
    assert.deepEqual(
      lidosDe(rede),
      ['jogo/lib.js'],
      'só vai à branch o que não está no chat; externos e absolutos ficam de fora'
    );
    assert.deepEqual(notas, [
      'jogo/js/jogo.js (de uma resposta anterior + 1 alteração(ões) do chat)',
      'jogo/lib.js (da branch main)',
      'jogo/falta.js (não encontrado)'
    ]);
    // sem HTML: devolve como veio
    F.__f = [{ path: 'a.css', code: 'x' }];
    assert.equal((await vmApp('previaCompleta(__f)', F)).files.length, 1);
    // patch do chat por cima da branch (arquivo nunca entregue inteiro no chat)
    F.__chat.push({
      role: 'assistant',
      content: B(
        'patch:jogo/lib.js\n<<<<<<< BUSCAR\nconst lib=1;\n=======\nconst lib=2;\n>>>>>>> TROCAR\n'
      )
    });
    F.__f = [{ path: 'jogo/index.html', code: '<script src="lib.js"></script>' }];
    const r2 = await vmApp('previaCompleta(__f)', F);
    assert.equal(r2.files[1].code, 'const lib=2;');
    assert.match(r2.notas[0], /da branch main \+ 1 alteração/);
  } finally {
    rede.fim();
    vmApp(
      'chat=[];repo="";branch="";tree=[];Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

test('resposta só com CSS/JS (sem HTML): prévia e autoverificação acham o index.html da pasta no chat; o da raiz, que não usa, é ignorado', async () => {
  const B = s => '```' + s + '```';
  F.__chat = [
    { role: 'user', content: 'Faça um app de arremesso de faca' },
    {
      role: 'assistant',
      content:
        B(
          'file:faca/index.html\n<link rel="stylesheet" href="style.css"><canvas></canvas><script src="game.js"></script><script src="ui.js"></script>\n'
        ) +
        B('file:faca/style.css\ncanvas{width:900px}\n') +
        B('file:faca/game.js\njogo(1);\n') +
        B('file:faca/ui.js\nui();\n')
    },
    { role: 'user', content: 'Faça caber na tela' },
    {
      role: 'assistant',
      content:
        'Aqui:\n' +
        B('file:faca/style.css\ncanvas{max-width:100%}\n') +
        B('file:faca/game.js\njogo(2);\n')
    }
  ];
  const rede = arquivosNoGitHub(F, {
    'index.html': '<h1>Página inicial</h1><a href="faca/">faca</a>'
  });
  vmApp('Object.assign(servidor,{ok:true,github:true,locked:false,ai:{}})', F);
  try {
    vmApp(
      'chat=__chat;repo="eu/meus-apps";branch="main";tree=[{path:"index.html",type:"blob"}]',
      F
    );
    const novos = [
      { path: 'faca/style.css', code: 'canvas{max-width:100%}' },
      { path: 'faca/game.js', code: 'jogo(2);' }
    ];
    // prévia do card da correção
    F.__f = novos;
    const r = await vmApp('previaCompleta(__f)', F);
    const fs_ = JSON.parse(JSON.stringify(r.files));
    assert.deepEqual(
      fs_.map(f => f.path),
      ['faca/index.html', 'faca/style.css', 'faca/game.js', 'faca/ui.js']
    );
    assert.equal(fs_[1].code, 'canvas{max-width:100%}');
    assert.equal(fs_[2].code, 'jogo(2);', 'o que veio na resposta vale');
    assert.deepEqual(
      [...r.notas],
      ['faca/index.html (de uma resposta anterior)', 'faca/ui.js (de uma resposta anterior)']
    );
    // autoverificação da mesma resposta
    F.__b = novos.map(f => ({ path: f.path, code: f.code }));
    const c = await vmApp('checkSet(__b)', F);
    assert.equal(c.main, 'faca/index.html');
    assert.deepEqual(
      JSON.parse(JSON.stringify(c.files)).map(f => f.path),
      ['faca/index.html', 'faca/style.css', 'faca/game.js', 'faca/ui.js']
    );
    // só a raiz na branch, sem o HTML no chat: a página inicial não usa esses arquivos, então não serve
    F.__chat = [{ role: 'assistant', content: B('file:faca/game.js\njogo(2);\n') }];
    vmApp('chat=__chat', F);
    assert.equal(
      (await vmApp('previaCompleta(__f)', F)).files.length,
      2,
      'sem HTML que use os arquivos: devolve como veio'
    );
    assert.match(
      (await vmApp('checkSet(__b)', F)).notes.join(),
      /não achei um index\.html que use esses arquivos/
    );
    assert.ok(lidosDe(rede).includes('index.html'), 'olhou a raiz na branch');
  } finally {
    rede.fim();
    vmApp(
      'chat=[];repo="";branch="";tree=[];Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

test('cards: o botão 👁 Ver prévia aparece também quando a resposta traz só CSS ou JS', () => {
  const B = s => '```' + s + '```';
  assert.match(md(B('file:faca/style.css\na{}\n'), false), /data-a="prev"/);
  assert.match(
    md(B('file:faca/style.css\na{}\n') + B('file:faca/game.js\nx\n'), false),
    /data-a="prev"/
  );
  assert.ok(
    !/data-a="prev"/.test(md(B('file:faca/README.md\noi\n'), false)),
    'Markdown não tem prévia'
  );
});

/* ---------- Tamanho dos apps (tamanhos.js, botão 📐) e ✕ do aviso ---------- */
test('tamanho dos apps: Celular é o padrão; cada opção manda sua regra à IA; Livre não manda nada', async () => {
  const pf0 = run(F, 'JSON.stringify(prefs)');
  try {
    vmApp('delete prefs.tam', F);
    assert.equal(run(F, 'tamAtual()'), 'cel');
    let t = run(F, 'tamTxt()');
    assert.match(t, /Celular/);
    assert.match(t, /box-sizing:border-box/);
    assert.match(t, /max-width:100%/);
    assert.match(t, /devicePixelRatio/);
    assert.match(t, /siga a mensagem/);
    vmApp('prefs.tam="cheia"', F);
    assert.match(run(F, 'tamTxt()'), /100dvh/);
    vmApp('prefs.tam="retrato"', F);
    assert.match(run(F, 'tamTxt()'), /9:16/);
    vmApp('prefs.tam="paisagem"', F);
    assert.match(run(F, 'tamTxt()'), /16:9/);
    vmApp('prefs.tam="livre"', F);
    assert.equal(run(F, 'tamTxt()'), '');
    vmApp('prefs.tam="inventado"', F);
    assert.equal(run(F, 'tamAtual()'), 'cel', 'valor desconhecido vira Celular');
    // vai junto no pedido (aqui, no Chat livre)
    vmApp('prefs.tam="retrato";free=true', F);
    const sys = await vmApp('buildSys(false,"faça um jogo")', F);
    assert.match(sys, /TAMANHO DOS APPS \(escolhido pelo usuário: Retrato 9:16\)/);
    vmApp('prefs.tam="livre"', F);
    assert.ok(!/TAMANHO DOS APPS/.test(await vmApp('buildSys(false,"faça um jogo")', F)));
  } finally {
    vmApp(
      'free=false;Object.keys(prefs).forEach(k=>delete prefs[k]);Object.assign(prefs,' + pf0 + ')',
      F
    );
  }
});
test('aviso rápido (toast) tem ✕ para fechar, com nome para leitor de tela', () => {
  const h = ler('index.html');
  assert.match(
    h,
    /<div id="toast"[^>]*><span id="toast-t"><\/span><button id="toast-acao" aria-label="Desfazer" hidden><\/button><button id="toast-x" aria-label="Fechar aviso">✕<\/button><\/div>/
  );
  assert.match(ler('js/base.js'), /closest\('#toast-x'\)/);
});
test('prévia tem ⛶ tela cheia (com ✕ para sair) e deixa o app gerado usar a tela cheia dele', () => {
  const h = ler('index.html');
  assert.match(h, /<button class="lk" id="pvfs" aria-label="Tela cheia"/);
  assert.match(h, /<button id="pvsair" aria-label="Sair da tela cheia">/);
  assert.match(
    h,
    /<iframe id="pvf" sandbox="allow-scripts allow-forms allow-modals allow-popups" allow="fullscreen"/
  );
  assert.ok(!/allow-same-origin/.test(h), 'a prévia continua isolada');
  const c = ler('css/style.css');
  assert.match(c, /#pvw:fullscreen \.pvb/);
  assert.match(c, /#pvw:fullscreen #pvsair/);
});

test('proxy: livre/pago pelo preço do provedor (OpenRouter)', () => {
  assert.equal(P.preco({ pricing: { prompt: '0', completion: '0' } }), 1);
  assert.equal(P.preco({ pricing: { prompt: '0.000001', completion: '0.000002' } }), 0);
  assert.equal(P.preco({ pricing: { prompt: '0' } }), null, 'faltando um preço: não se sabe');
  assert.equal(P.preco({}), null);
  assert.equal(P.preco(null), null);
  assert.deepEqual(P.infoDe('meta/llama:free', { pricing: { prompt: '0', completion: '0' } }), {
    g: 1
  });
  assert.deepEqual(P.infoDe('openai/gpt-x', { pricing: { prompt: '0.1', completion: '0.1' } }), {
    g: 0
  });
  assert.equal(P.infoDe('llama-3.3-70b', {}), null, 'sem preço e sem mídia: nada');
  const img = P.infoDe('google/gemini-x-image', {
    pricing: { prompt: '0', completion: '0' },
    architecture: { output_modalities: ['image'] }
  });
  assert.equal(img.i, 1);
  assert.equal(img.c, 0);
  assert.equal(img.g, 1);
});

test('menu de modelos: esconde os que não conversam, ordena (em uso, testados, livres…) e marca livre/pago/cota', () => {
  const pf0 = run(F, 'JSON.stringify(prefs)');
  try {
    vmApp('prefs.ok={gemini:["g-ok"]};prefs.cota={gemini:["g-sem"]}', F);
    const L = JSON.stringify([
      'g-a',
      'g-sem',
      'gemini-2.5-flash-preview-tts',
      'text-embedding-004',
      'g-ok',
      'gemini-2.0-flash-image',
      'g-atual',
      'imagen-4',
      'gemini-live-2.5',
      'g-pic'
    ]);
    const inf = JSON.stringify({ 'g-pic': { i: 1, c: 0 } });
    const r = run(F, `separa("gemini",${L},${inf},"g-atual")`);
    assert.deepEqual(
      r.vis,
      ['g-atual', 'g-ok', 'g-a', 'g-sem'],
      'em uso, testado, desconhecido, sem cota por último'
    );
    assert.deepEqual(
      r.esc.sort(),
      [
        'g-pic',
        'gemini-2.0-flash-image',
        'gemini-2.5-flash-preview-tts',
        'gemini-live-2.5',
        'imagen-4',
        'text-embedding-004'
      ].sort()
    );
    assert.ok(
      run(F, `separa("gemini",["imagen-4"],{},"imagen-4")`).vis.includes('imagen-4'),
      'o modelo em uso nunca some'
    );
    // livre/pago
    const ori = JSON.stringify({ 'a/pago': { g: 0 }, 'a/gratis': { g: 1 } });
    assert.equal(run(F, `custo("openrouter","a/pago",${ori})`), 'pago');
    assert.equal(run(F, `custo("openrouter","a/gratis",${ori})`), 'livre');
    assert.equal(run(F, `custo("openrouter","b/x:free",{})`), 'livre');
    assert.equal(run(F, `custo("groq","llama",{})`), 'limite');
    assert.equal(run(F, `custo("gemini","g-a",{})`), '');
    assert.deepEqual(run(F, `separa("openrouter",["a/pago","b/c","a/gratis"],${ori},"")`).vis, [
      'a/gratis',
      'b/c',
      'a/pago'
    ]);
    // etiquetas
    const tg = m => run(F, `etiquetas("gemini","${m}",{},"g-atual")`).map(x => x[0]);
    assert.deepEqual(tg('g-atual'), ['em uso']);
    assert.deepEqual(tg('g-ok'), ['✅ testado', 'cota média (estimada)']);
    assert.deepEqual(tg('g-sem'), ['sem cota no último teste']);
    assert.deepEqual(
      run(F, `etiquetas("groq","x",{},"")`).map(x => x[0]),
      ['cota média (estimada)', 'livre com limite']
    );
    // falhou por outro motivo: etiqueta com o motivo e vai para o fim (antes dos sem cota)
    vmApp('prefs.falha={gemini:{"g-a":"servidor"}}', F);
    assert.deepEqual(tg('g-a'), ['não respondeu: servidor']);
    assert.deepEqual(run(F, `separa("gemini",["g-sem","g-a","g-b"],{},"")`).vis, [
      'g-b',
      'g-a',
      'g-sem'
    ]);
    vmApp('anota("gemini","g-a","")', F);
    assert.deepEqual(tg('g-a'), ['cota média (estimada)'], 'respondeu depois: o motivo some');
    // Testar todos: onde há preço, só os livres; senão, todos os visíveis
    assert.deepEqual(
      run(F, `paraTestar("openrouter",["a/pago","b/c","a/gratis","x/embed-1"],${ori})`),
      ['a/gratis']
    );
    assert.deepEqual(run(F, `paraTestar("gemini",["g-a","text-embedding-004","g-b"],{})`), [
      'g-a',
      'g-b'
    ]);
  } finally {
    vmApp('Object.keys(prefs).forEach(k=>delete prefs[k]);Object.assign(prefs,' + pf0 + ')', F);
  }
});

test('proxy: janela de contexto de cada provedor vai em info.ctx (tokens)', () => {
  assert.equal(P.janela({ inputTokenLimit: 1048576 }), 1048576, 'Gemini');
  assert.equal(P.janela({ context_length: 131072 }), 131072, 'OpenRouter');
  assert.equal(P.janela({ context_window: 32768 }), 32768, 'Groq');
  assert.equal(P.janela({ max_context_length: 128000 }), 128000, 'Mistral');
  assert.equal(P.janela({ max_input_tokens: 200000 }), 200000, 'Anthropic');
  assert.equal(P.janela({ top_provider: { context_length: 65536 } }), 65536);
  assert.equal(P.janela({ context_length: 'x' }), 0);
  assert.equal(P.janela({ context_length: 5 }), 0, 'valor absurdo é ignorado');
  assert.equal(P.janela(null), 0);
  assert.deepEqual(P.infoDe('llama-3.3-70b', { context_window: 131072 }), { ctx: 131072 });
  assert.deepEqual(
    P.infoDe('a:free', { context_length: 8192, pricing: { prompt: '0', completion: '0' } }),
    { g: 1, ctx: 8192 }
  );
});

test('limite de contexto por modelo: usa a janela informada, com mínimo, máximo e teto do Groq', () => {
  const pf0 = run(F, 'JSON.stringify(prefs)');
  try {
    const lim = (prov, m, ctx) => {
      vmApp(
        `prefs.prov=${JSON.stringify(prov)};prefs.models[${JSON.stringify(prov)}]=${JSON.stringify(m)};prefs.ctx=${JSON.stringify(ctx || {})}`,
        F
      );
      return run(F, 'ctxLim()');
    };
    assert.equal(lim('gemini', 'g', {}), 120000, 'Gemini sem janela conhecida: como antes');
    assert.equal(lim('openrouter', 'x', {}), 40000, 'outro sem janela conhecida: como antes');
    assert.equal(
      lim('openrouter', 'x', { openrouter: { x: 131072 } }),
      Math.round(131072 * 3.5 * 0.35),
      '~35% da janela'
    );
    assert.equal(lim('openrouter', 'x', { openrouter: { x: 8192 } }), 12000, 'mínimo');
    assert.equal(lim('gemini', 'g', { gemini: { g: 1048576 } }), 240000, 'máximo');
    assert.equal(lim('groq', 'l', { groq: { l: 131072 } }), 40000, 'Groq grátis: no máximo 40.000');
    assert.equal(lim('groq', 'l', { groq: { l: 8192 } }), 12000);
    assert.equal(
      lim('openrouter', 'y', { openrouter: { x: 131072 } }),
      40000,
      'a janela é por modelo'
    );
    // limites derivados: os mesmos de antes com 40.000 e 120.000
    lim('openrouter', 'x', {});
    assert.deepEqual([run(F, 'ctxLista()'), run(F, 'ctxBusca()')], [4000, 15000]);
    lim('gemini', 'g', {});
    assert.deepEqual([run(F, 'ctxLista()'), run(F, 'ctxBusca()')], [20000, 60000]);
    // a lista de modelos guarda as janelas e a etiqueta aparece no menu
    vmApp('guardaCtx("openrouter",{"a/b":{ctx:65536,g:1},"c/d":{g:0}})', F);
    assert.deepEqual(run(F, 'prefs.ctx.openrouter'), { 'a/b': 65536 });
    assert.ok(run(F, 'prefs.ctxT.openrouter') > 0);
    assert.ok(
      run(F, 'etiquetas("openrouter","a/b",{"a/b":{ctx:65536}},"")').some(
        x => x[0] === 'janela 65,5 mil tokens'
      )
    );
  } finally {
    vmApp('Object.keys(prefs).forEach(k=>delete prefs[k]);Object.assign(prefs,' + pf0 + ')', F);
  }
});

test('janela de escolha mostra etiquetas e marca itens que não dá para escolher', () => {
  const h = run(
    F,
    'itemHtml({t:"m1",tg:[["livre","ok"],["<x>","ruim"]]},0)+itemHtml({t:"m2",s:"sub",nop:1},1)'
  );
  assert.match(h, /<span class="tg ok">livre<\/span>/);
  assert.match(h, /&lt;x&gt;/, 'etiqueta passa por esc()');
  assert.match(h, /class="it off" data-n="1" aria-disabled="true"/);
});

test('💭 raciocínio: <think> do começo sai da resposta e vai para o bloco Pensando', () => {
  assert.equal(
    run(F, 'tiraThink("<think>vou pensar\\nmais</think>\\n\\nResposta final")'),
    'Resposta final'
  );
  assert.equal(run(F, 'pensamentoIa'), 'vou pensar\nmais');
  assert.equal(run(F, 'tiraThink("sem raciocínio")'), 'sem raciocínio');
  assert.equal(
    run(F, 'tiraThink("texto <think>no meio</think>")'),
    'texto <think>no meio</think>',
    'só o do começo'
  );
  const h = run(F, 'markdownParaHtml("<think>a b c</think>Oi","3")');
  assert.match(h, /<details class="pens" data-w="th-3">/);
  assert.match(h, /3 palavras/);
  assert.match(h, /Oi/);
  assert.match(
    run(F, 'markdownParaHtml("<think>ainda pensando","live")'),
    /💭 Pensando…/,
    'sem </think>: ainda pensando'
  );
  assert.match(run(F, 'pensou("<b>x</b>",false,"w")'), /&lt;b&gt;/, 'raciocínio passa por esc()');
});

test('✍️ enquanto a resposta chega, o código vira uma linha que abre (e o último bloco mostra que está sendo escrito)', () => {
  const live = run(
    F,
    'markdownParaHtml("Vou criar:\\n```js\\nlet a=1\\nlet b=2\\n```\\nE agora:\\n```file:app/index.html\\n<h1>oi","live")'
  );
  assert.match(
    live,
    /<details class="esc" data-w="live-0">.*<b>js<\/b>.*2 linhas/s,
    'bloco já fechado: recolhido'
  );
  assert.match(
    live,
    /<details class="esc ativo" data-w="live-1">.*✍️ Escrevendo <b>app\/index.html<\/b>….*1 linha</s,
    'bloco aberto: escrevendo'
  );
  assert.doesNotMatch(live, /data-a="commit"/, 'nada de botões enquanto chega');
  const fim = run(F, 'markdownParaHtml("```js\\nlet a=1\\n```","5")');
  assert.doesNotMatch(fim, /class="esc/, 'resposta pronta: código normal, com Copiar');
  assert.match(fim, /data-a="copy"/);
});

/* ---------- Busca no código (bloco buscar) ---------- */
test('parseBuscar: um texto por linha, pasta com " @ ", aspas tiradas, repetidos e curtos ignorados; entrega na resposta cancela', () => {
  const B = s => '```' + s + '```';
  F.__t =
    'Vou procurar.\n' +
    B('buscar\nfunction pulo\n"gravidade" @ /js/\n`x`\nfunction pulo\n- Pulo\n');
  assert.deepEqual(run(F, 'parseBuscar(__t)'), [
    { q: 'function pulo', em: '' },
    { q: 'gravidade', em: 'js/' },
    { q: 'Pulo', em: '' }
  ]);
  F.__t = 'nada aqui';
  assert.equal(run(F, 'parseBuscar(__t)'), null);
  F.__t = B('buscar\npulo\n') + B('file:a.js\nx\n');
  assert.equal(run(F, 'parseBuscar(__t)'), null, 'com entrega não busca');
  F.__t = B('ler\na.js\n') + B('buscar\npulo\n');
  assert.equal(run(F, 'parseBuscar(__t)').length, 1, 'ler e buscar juntos');
});

test('buscaCodigo: acha as linhas com número, ignora maiúsculas, respeita a pasta, pula binários e reaproveita o que já leu', async () => {
  const arquivos = {
    'js/jogo.js': 'let y=0;\nfunction Pulo(){\n  y-=10; // pulo\n}',
    'js/ui.js': 'botao.onclick=pulo;',
    'css/a.css': 'body{}',
    'README.md': 'Toque para dar um pulo.'
  };
  const rede = arquivosNoGitHub(F, arquivos);
  vmApp('Object.assign(servidor,{ok:true,github:true,locked:false,ai:{}})', F);
  F.__tree = [
    ...Object.keys(arquivos).map((p, i) => ({
      path: p,
      type: 'blob',
      size: arquivos[p].length,
      sha: 's' + i
    })),
    { path: 'img/x.png', type: 'blob', size: 10, sha: 'p' },
    { path: 'node_modules/a/i.js', type: 'blob', size: 5, sha: 'n' }
  ];
  try {
    vmApp('repo="eu/app";branch="main";tree=__tree;busCache.clear()', F);
    F.__q = [
      { q: 'pulo', em: '' },
      { q: 'gravidade', em: '' }
    ];
    const r = await vmApp('buscaCodigo(__q)', F);
    assert.match(r.out, /### Busca: "pulo" — 4 linha\(s\) em 3 arquivo\(s\)/);
    assert.match(r.out, /js\/jogo\.js\n  2: function Pulo\(\)\{\n  3: y-=10; \/\/ pulo/);
    assert.match(r.out, /js\/ui\.js\n  1: botao\.onclick=pulo;/);
    assert.match(r.out, /### Busca: "gravidade" — nada encontrado/);
    assert.deepEqual([...r.resumo], ['"pulo" (4)', '"gravidade" (0)']);
    assert.ok(
      !lidosDe(rede).some(p => /png|node_modules/.test(p)),
      'não lê binário nem node_modules'
    );
    assert.equal(lidosDe(rede).length, 4);
    // só numa pasta
    F.__q = [{ q: 'pulo', em: 'js/' }];
    const r2 = await vmApp('buscaCodigo(__q)', F);
    assert.match(r2.out, /\(só em js\/\) — 3 linha\(s\) em 2 arquivo\(s\)/);
    assert.doesNotMatch(r2.out, /README/);
    assert.equal(lidosDe(rede).length, 4, 'a segunda busca usa o que já foi lido (mesmo sha)');
  } finally {
    rede.fim();
    vmApp(
      'chat=[];repo="";branch="";tree=[];busCache.clear();Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

test('buscar: o card mostra o pedido e o prompt ensina o bloco', () => {
  const h = md('Procurando\n```buscar\nfunction pulo\n```', false);
  assert.match(h, /🔍 A IA pediu para buscar \(1\)/);
  assert.match(h, /function pulo/);
  run(F, 'free=false;repo="eu/app";branch="main";tree=[{path:"a.js",type:"blob"}]');
  assert.match(run(F, 'lerTxt()'), /```buscar/);
  run(F, 'repo="";branch="";tree=[]');
});

test('lerLoop: a IA pede buscar, o app busca na branch e chama a IA de novo com as linhas encontradas', async () => {
  const pedidos = [];
  const rede = redeFalsa(F, (url, o) => {
    if (url.startsWith('/api/chat')) {
      pedidos.push(JSON.parse(o.body));
      return { json: { text: 'A função de pulo está em js/jogo.js, linha 2.' } };
    }
    const m = /\/contents\/([^?]+)/.exec(url);
    return m && decodeURI(m[1]) === 'js/jogo.js'
      ? { text: 'let y=0;\nfunction pulo(){}' }
      : { status: 404, json: { message: 'Not Found' } };
  });
  F.AbortController = AbortController;
  F.TextDecoder = TextDecoder;
  vmApp(
    'Object.assign(servidor,{ok:true,github:true,locked:false,ai:{gemini:true}});prefs.prov="gemini";prefs.ler=true',
    F
  );
  try {
    vmApp(
      'free=false;stopReq=false;chat=[];repo="eu/app";branch="main";tree=[{path:"js/jogo.js",type:"blob",size:30,sha:"z1"}];busCache.clear()',
      F
    );
    await vmApp('lerLoop("Vou procurar.\\n```buscar\\nfunction pulo\\n```","SYS")', F);
    const chat = run(F, 'chat');
    assert.equal(pedidos.length, 1, 'uma chamada a mais da IA');
    const ult = pedidos[0].messages.at(-1).content;
    assert.match(ult, /Resultado da busca \(rodada 1 de 3\)/);
    assert.match(ult, /js\/jogo\.js\n  2: function pulo\(\)\{\}/);
    assert.match(chat[0].show, /^🔍 App enviou à IA \(1\/3\): busca "function pulo" \(1\)/);
    assert.equal(chat.at(-1).content, 'A função de pulo está em js/jogo.js, linha 2.');
  } finally {
    rede.fim();
    vmApp(
      'chat=[];repo="";branch="";tree=[];busCache.clear();Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

test('ghAll: pede página por página (100 por vez) até vir uma incompleta, e para no máximo', async () => {
  const urls = [];
  const rede = redeFalsa(F, url => {
    urls.push(url);
    const pg = +/[?&]page=(\d+)/.exec(url)[1];
    const n = pg < 3 ? 100 : 7;
    return { json: Array.from({ length: n }, (_, i) => ({ name: 'b' + ((pg - 1) * 100 + i) })) };
  });
  vmApp('Object.assign(servidor,{ok:true,github:true,locked:false})', F);
  try {
    const a = await vmApp('ghAll("/repos/eu/app/branches")', F);
    assert.equal(a.length, 207);
    assert.equal(a.at(-1).name, 'b206');
    assert.deepEqual(
      urls.map(u => u.replace('/api/github', '')),
      [
        '/repos/eu/app/branches?per_page=100&page=1',
        '/repos/eu/app/branches?per_page=100&page=2',
        '/repos/eu/app/branches?per_page=100&page=3'
      ]
    );
    urls.length = 0;
    assert.equal(
      (await vmApp('ghAll("/repos/eu/app/pulls?state=open",150)', F)).length,
      150,
      'para no máximo pedido'
    );
    assert.equal(urls.length, 2);
    assert.match(urls[0], /pulls\?state=open&per_page=100&page=1$/);
  } finally {
    rede.fim();
    vmApp('Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})', F);
  }
});

test('repositório grande: lista incompleta (truncated) avisa, e o ler lê pasta e arquivo fora da lista direto do GitHub', async () => {
  const rede = redeFalsa(F, url => {
    if (url.includes('/git/trees/'))
      return {
        json: {
          truncated: true,
          tree: [
            { path: 'a.js', type: 'blob', size: 5 },
            { path: 'src', type: 'tree' }
          ]
        }
      };
    if (/\/contents\/src\?ref=main$/.test(url))
      return {
        json: [
          { path: 'src/x.js', type: 'file' },
          { path: 'src/lib', type: 'dir' },
          { path: 'src/foto.png', type: 'file' }
        ]
      };
    if (/\/contents\/src\/x\.js\?/.test(url)) return { text: 'const x=1' };
    return { status: 404, json: { message: 'Not Found' } };
  });
  vmApp('Object.assign(servidor,{ok:true,github:true,locked:false})', F);
  try {
    vmApp(
      'free=false;repo="eu/app";branch="main";ctx=[];stopReq=false;__toasts.length=0;__rf=ganchos.desenhaArquivos;ganchos.desenhaArquivos=()=>{}',
      F
    );
    await vmApp('loadTree()', F);
    assert.equal(run(F, 'treeCut'), true);
    assert.deepEqual(run(F, 'tree.map(f=>f.path)'), ['a.js']);
    assert.ok(run(F, '__toasts').some(t => /lista de arquivos incompleta/.test(t)));
    assert.match(run(F, 'lerTxt()'), /lista INCOMPLETA/);
    const r = await vmApp('lerFetch(["src/","src/x.js","nao/existe.js"],new Set())', F);
    assert.match(
      r.out,
      /### Lista da pasta src\/ \(2 arquivos\)\nsrc\/x\.js\nsrc\/lib\//,
      'pasta pela API de conteúdo, sem binário'
    );
    assert.match(r.out, /### src\/x\.js\n```\nconst x=1/);
    assert.deepEqual([...r.skip], ['nao/existe.js (não existe na branch)']);
    // lista completa: arquivo fora da lista continua recusado sem ir ao GitHub
    vmApp('treeCut=false', F);
    assert.deepEqual(
      [...(await vmApp('lerFetch(["src/x.js"],new Set())', F)).skip],
      ['src/x.js (não existe na lista)']
    );
  } finally {
    rede.fim();
    vmApp(
      'ganchos.desenhaArquivos=__rf;repo="";branch="";tree=[];treeCut=false;Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

/* ---------- 🔁 Até terminar + lista de tarefas ---------- */
test('tarefas: lê [x] [>] [ ], mostra o card (também ao vivo) e não vira "Escrevendo"', () => {
  F.__t = '```tarefas\n[x] Ler os arquivos\n[>] Criar a tela\n- [ ] Testar\n```\nok';
  assert.deepEqual(run(F, 'parseTarefas(__t)'), [
    { s: 'ok', t: 'Ler os arquivos' },
    { s: 'faz', t: 'Criar a tela' },
    { s: '', t: 'Testar' }
  ]);
  const h = md(F.__t, false);
  assert.match(h, /📋 Tarefas · 1 de 3/);
  assert.match(h, /✅ Ler os arquivos/);
  assert.match(h, /⏳ Criar a tela/);
  assert.match(h, /⬜ Testar/);
  F.__t = '```tarefas\n[x] Ler\n[>] Cri';
  const vivo = run(F, 'free=false;markdownParaHtml(__t,"live")');
  assert.match(vivo, /📋 Tarefas · 1 de 2/);
  assert.doesNotMatch(vivo, /Escrevendo/);
  assert.equal(run(F, 'parseTarefas("sem lista")'), null);
});

test('entregas/resolver: file + patch por cima, patch na branch, arquivo sensível e patch quebrado não vão', async () => {
  const B = s => '```' + s + '```';
  F.__t =
    B('file:app/a.js\nlet a=1;\n') +
    B('patch:app/a.js\n<<<<<<< BUSCAR\nlet a=1;\n=======\nlet a=2;\n>>>>>>> TROCAR\n') +
    B('patch:app/b.js\n<<<<<<< BUSCAR\nx=1\n=======\nx=2\n>>>>>>> TROCAR\n') +
    B('file:.github/workflows/x.yml\non: push\n') +
    B('patch:app/c.js\nlixo\n') +
    B('file:../fora.js\nx\n');
  const es = run(F, 'entregas(__t)');
  assert.deepEqual(
    es.map(e => e.path),
    ['app/a.js', 'app/b.js', '.github/workflows/x.yml', 'app/c.js'],
    'caminho com .. é ignorado'
  );
  const rede = arquivosNoGitHub(F, { 'app/b.js': 'y=0\nx=1\n' });
  vmApp(
    'Object.assign(servidor,{ok:true,github:true,locked:false,ai:{}});repo="eu/app";branch="main"',
    F
  );
  try {
    const r = await vmApp('resolver(entregas(__t))', F);
    assert.deepEqual(JSON.parse(JSON.stringify(r.ok)), [
      { path: 'app/a.js', code: 'let a=2;' },
      { path: 'app/b.js', code: 'y=0\nx=2\n' }
    ]);
    assert.deepEqual([...r.sens], ['.github/workflows/x.yml']);
    assert.match(r.prob.join('|'), /x\.yml: arquivo sensível/);
    assert.match(r.prob.join('|'), /app\/c\.js: bloco patch incompleto/);
  } finally {
    rede.fim();
    vmApp(
      'repo="";branch="";Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

/* GitHub + IA de mentira para o ciclo do modo: respostas = textos da IA, em ordem */
function githubComIA(ctx, respostas, arquivos = {}) {
  const pedidos = [],
    refs = {},
    prs = [];
  let n = 0;
  const rede = redeFalsa(ctx, (url, o) => {
    const met = o.method || 'GET',
      corpo = o.body ? JSON.parse(o.body) : null;
    if (url.startsWith('/api/chat')) {
      pedidos.push(corpo);
      return { json: { text: respostas.shift() ?? 'fim\n✅ TAREFA CONCLUÍDA' } };
    }
    const p = url.replace(/^\/api\/github\/repos\/eu\/app/, '');
    if (/^\/git\/ref\/heads\//.test(p)) return { json: { object: { sha: 'base0' } } };
    if (/^\/git\/commits\//.test(p) && met === 'GET')
      return { json: { tree: { sha: 'arv-' + p.split('/').pop() } } };
    if (p === '/git/trees' && met === 'POST') return { json: { sha: 'arvnova' + ++n } };
    if (p === '/git/commits' && met === 'POST') return { json: { sha: 'c' + n } };
    if (p === '/git/refs' && met === 'POST') {
      refs[corpo.ref] = corpo.sha;
      return { json: {} };
    }
    if (/^\/git\/refs\/heads\//.test(p) && met === 'PATCH') {
      refs['refs/heads/' + decodeURI(p.slice(16))] = corpo.sha;
      return { json: {} };
    }
    if (/^\/git\/trees\//.test(p)) return { json: { tree: [] } };
    if (p === '/pulls' && met === 'POST') {
      prs.push(corpo);
      return { json: { number: 7, html_url: 'https://github.com/eu/app/pull/7' } };
    }
    const m = /\/contents\/([^?]+)/.exec(p);
    if (m && decodeURI(m[1]) in arquivos) return { text: arquivos[decodeURI(m[1])] };
    return { status: 404, json: { message: 'Not Found' } };
  });
  return { rede, pedidos, refs, prs };
}
const prepAte = () => {
  F.AbortController = AbortController;
  F.TextDecoder = TextDecoder;
  vmApp(
    'Object.assign(servidor,{ok:true,github:true,locked:false,ai:{gemini:true}});prefs.prov="gemini";prefs.ler=true;prefs.chk=false;free=false;stopReq=false;repo="eu/app";branch="main";tree=[];ctx=[]',
    F
  );
};
const fimAte = g => {
  g.rede.fim();
  vmApp(
    'chat=[];repo="";branch="";tree=[];prefs.chk=true;Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
    F
  );
};

test('ateLoop: entrega → commit na branch própria → a IA continua → conclui → abre o PR e volta para a branch original', async () => {
  const B = s => '```' + s + '```';
  const r1 = B('tarefas\n[>] Criar o jogo\n[ ] Pontuação\n') + B('file:jogo/README.md\n# Jogo\n');
  const r2 =
    B('tarefas\n[x] Criar o jogo\n[>] Pontuação\n') +
    B('patch:jogo/README.md\n<<<<<<< BUSCAR\n# Jogo\n=======\n# Jogo com pontos\n>>>>>>> TROCAR\n');
  const r3 = B('tarefas\n[x] Criar o jogo\n[x] Pontuação\n') + 'Feito.\n✅ TAREFA CONCLUÍDA';
  const g = githubComIA(F, [r2, r3], { 'jogo/README.md': '# Jogo\n' });
  prepAte();
  try {
    F.__chat = [
      { role: 'user', content: 'Crie um jogo de pulo' },
      { role: 'assistant', content: r1 }
    ];
    vmApp('chat=__chat', F);
    await vmApp('ateLoop("Crie um jogo de pulo",0)', F);
    const chat = run(F, 'chat');
    assert.equal(g.pedidos.length, 2, 'duas rodadas a mais');
    const w = Object.keys(g.refs)[0];
    assert.match(w, /^refs\/heads\/ai\/tarefa-crie-jogo-pulo-/);
    assert.equal(g.refs[w], 'c2', 'dois commits na branch de trabalho');
    const cont = g.pedidos[0].messages.at(-1).content;
    assert.match(cont, /Resultado da rodada 1 \(agora: rodada 2 de 8\)/);
    assert.match(cont, /commit de jogo\/README\.md na branch ai\/tarefa-/);
    assert.match(cont, /Pedido original do usuário[\s\S]*Crie um jogo de pulo/);
    assert.match(cont, /⏳ Criar o jogo\n⬜ Pontuação/);
    assert.match(g.pedidos[0].system, /MODO "ATÉ TERMINAR" LIGADO/);
    assert.equal(g.prs.length, 1);
    assert.equal(g.prs[0].base, 'main');
    assert.equal(g.prs[0].head, w.slice(11));
    assert.match(g.prs[0].title, /^🔁 Crie um jogo de pulo/);
    assert.match(g.prs[0].body, /✅ Pontuação/);
    assert.equal(run(F, 'branch'), 'main', 'voltou para a branch original');
    const info = chat.find(m => m.role === 'info');
    assert.match(info.content, /a IA concluiu em 3 rodada\(s\)/);
    assert.match(info.content, /Tarefas: 2 de 2/);
    assert.match(info.content, /2 commit\(s\)/);
    assert.equal(info.pr.n, 7);
    assert.ok(
      chat.filter(m => m.role === 'assistant').every(m => m.ate),
      'respostas marcadas: os cards não mostram botões de commit'
    );
    F.__i = chat.indexOf(info);
    vmApp('chat=__chat2', Object.assign(F, { __chat2: chat }));
    const tela = run(F, 'msgHtml(chat[__i],__i,-1)');
    assert.match(tela, /PR #7/);
    assert.match(tela, /data-a="mergepr" data-n="7"/);
    const card = run(F, 'markdownParaHtml(chat[1].content,1)');
    assert.match(card, /O modo Até terminar envia estes arquivos sozinho/);
    assert.doesNotMatch(card, /data-a="commit"/);
  } finally {
    fimAte(g);
  }
});

test('ateLoop: resposta sem arquivos na 1ª rodada fica como resposta normal; sensível não vai; limite de rodadas abre PR do que foi feito', async () => {
  const B = s => '```' + s + '```';
  let g = githubComIA(F, []);
  prepAte();
  try {
    vmApp(
      'chat=[{role:"user",content:"o que faz o app?"},{role:"assistant",content:"Ele mostra um jogo."}]',
      F
    );
    await vmApp('ateLoop("o que faz o app?",0)', F);
    assert.equal(g.pedidos.length, 0);
    assert.equal(g.rede.chamadas.length, 0, 'nada no GitHub');
    assert.ok(!run(F, 'chat').some(m => m.role === 'info'), 'sem mensagem do modo');
  } finally {
    fimAte(g);
  }
  const entrega = i =>
    B('tarefas\n[>] etapa\n') +
    B('file:a/' + i + '.txt\n' + i + '\n') +
    B('file:.github/workflows/ci.yml\non: push\n');
  g = githubComIA(F, [2, 3, 4, 5, 6, 7, 8].map(entrega));
  prepAte();
  try {
    vmApp(
      'chat=[{role:"user",content:"faça tudo"},{role:"assistant",content:__e}]',
      Object.assign(F, { __e: entrega(1) })
    );
    await vmApp('ateLoop("faça tudo",0)', F);
    assert.equal(g.pedidos.length, 7, 'para na 8ª rodada');
    assert.match(g.pedidos.at(-1).messages.at(-1).content, /ÚLTIMA rodada/);
    assert.ok(
      g.rede.chamadas
        .filter(c => c.url.startsWith('/api/github'))
        .every(c => !(c.corpo || '').includes('.github/workflows')),
      'o workflow nunca foi enviado ao GitHub'
    );
    const info = run(F, 'chat').find(m => m.role === 'info');
    assert.match(info.content, /limite de 8 rodadas/);
    assert.match(info.content, /Não enviados por serem sensíveis: \.github\/workflows\/ci\.yml/);
    assert.equal(g.prs.length, 1);
    assert.equal(info.pr.n, 7);
  } finally {
    fimAte(g);
  }
});

/* ---------- ⚡ Comandos seus ---------- */
test('comandos: /nome vira o texto do comando (+ o resto); nome é normalizado; desconhecido fica como está', () => {
  vmApp(
    'prefs.cmds=[{n:"deploy",t:"Publique o app e confira o site."},{n:"revisar-jogo",t:"Revise o jogo."}]',
    F
  );
  assert.equal(run(F, 'expande("/deploy")'), 'Publique o app e confira o site.');
  assert.equal(
    run(F, 'expande("/Deploy  na pasta x\\ne y")'),
    'Publique o app e confira o site.\n\nna pasta x\ne y'
  );
  assert.equal(run(F, 'expande("/revisar-jogo")'), 'Revise o jogo.');
  assert.equal(run(F, 'expande("/outro")'), null);
  assert.equal(run(F, 'expande("faça /deploy")'), null);
  assert.equal(run(F, 'nomeOk("/Revisão Jogo!")'), 'revisao-jogo');
  vmApp('prefs.cmds=undefined', F);
  assert.equal(run(F, 'expande("/deploy")'), null);
});

test('comandos: a lista fica em ordem alfabética e os favoritos vêm na frente (também em ordem alfabética)', () => {
  vmApp(
    'prefs.cmds=[{n:"zeta",t:"z"},{n:"beta",t:"b",f:true},{n:"alfa",t:"a"},{n:"omega",t:"o",f:true},{n:"Árvore",t:"x"}]',
    F
  );
  assert.equal(
    run(F, 'ordenados().map(c => c.n).join(",")'),
    'beta,omega,alfa,Árvore,zeta',
    'favoritos (beta, omega) primeiro; depois alfa, Árvore, zeta sem tropeçar no acento'
  );
  vmApp('prefs.cmds=[{n:"b",t:"1"},{n:"a",t:"2"}]', F);
  assert.equal(run(F, 'ordenados().map(c => c.n).join(",")'), 'a,b', 'sem favoritos: só alfabética');
  vmApp('prefs.cmds=undefined', F);
  assert.equal(run(F, 'ordenados().length'), 0);
});

/* ---------- 🧠 Resumo automático ---------- */
test('resumo automático: passa de 20 mensagens → resume o que ficou de fora (com folga), manda no prompt e soma ao resumo seguinte', async () => {
  const pedidos = [];
  F.AbortController = AbortController;
  F.TextDecoder = TextDecoder;
  const rede = redeFalsa(F, (url, o) => {
    if (url.startsWith('/api/chat')) {
      const c = JSON.parse(o.body);
      pedidos.push(c);
      return { json: { text: '- resumo ' + pedidos.length } };
    }
    return { status: 404, json: {} };
  });
  vmApp(
    'Object.assign(servidor,{ok:true,github:true,locked:false,ai:{gemini:true}});prefs.prov="gemini";free=false;repo="";chatKey="chat:teste-res"',
    F
  );
  const conversa = n =>
    Array.from({ length: n }, (_, i) =>
      i % 2
        ? { role: 'assistant', content: 'resposta ' + i }
        : { role: 'user', content: 'pedido ' + i }
    );
  try {
    F.__c = conversa(20);
    vmApp('chat=__c', F);
    assert.equal(await vmApp('resumoAuto()', F), false, 'cabe inteira: nada a fazer');
    assert.equal(pedidos.length, 0);
    F.__c = [...conversa(22), { role: 'info', content: 'x' }, { role: 'err', content: 'y' }];
    vmApp('chat=__c', F);
    assert.equal(await vmApp('resumoAuto()', F), true);
    const r1 = run(F, 'resLer()');
    assert.equal(r1.n, 8, '2 de fora + folga de 6');
    assert.equal(r1.t, '- resumo 1');
    const c1 = pedidos[0].messages[0].content;
    assert.match(c1, /USUÁRIO: pedido 0[\s\S]*AGENTE: resposta 7/);
    assert.doesNotMatch(c1, /pedido 8/);
    assert.match(pedidos[0].system, /Você resume conversas/);
    assert.match(run(F, 'resumoTxt()'), /RESUMO AUTOMÁTICO[\s\S]*- resumo 1/);
    // ainda dentro da folga: não chama a IA
    F.__c = conversa(26);
    vmApp('chat=__c', F);
    assert.equal(await vmApp('resumoAuto()', F), false);
    assert.equal(pedidos.length, 1);
    // passou da folga: soma ao resumo anterior
    F.__c = conversa(30);
    vmApp('chat=__c', F);
    assert.equal(await vmApp('resumoAuto()', F), true);
    const c2 = pedidos[1].messages[0].content;
    assert.match(c2, /Resumo que já existia[\s\S]*- resumo 1/);
    assert.match(c2, /USUÁRIO: pedido 8/);
    assert.doesNotMatch(c2, /pedido 0\n/);
    assert.equal(run(F, 'resLer()').n, 16);
    // desligado: não resume nem manda
    vmApp('prefs.res=false', F);
    assert.equal(run(F, 'resumoTxt()'), '');
    vmApp('prefs.res=undefined', F);
    // chat limpo: o resumo velho não vale
    vmApp('chat=[]', F);
    assert.equal(run(F, 'resLer()'), null);
  } finally {
    rede.fim();
    vmApp(
      'resApagar("chat:teste-res");chat=[];Object.assign(servidor,{github:false,protected:false,ai:{},ok:null})',
      F
    );
  }
});

test('ateLoop: entregar e dizer "concluída" na mesma resposta não encerra; vem uma rodada de revisão', async () => {
  const B = s => '```' + s + '```';
  const r1 =
    B('tarefas\n[x] Controles\n[x] Testar\n') +
    '\n[x] Controles\n[x] Testar\n' +
    B('file:abelha/README.md\n# Abelha\n') +
    '\n✅ TAREFA CONCLUÍDA';
  const r2 =
    B('tarefas\n[x] Controles\n[x] Testar\n') +
    'Conferi os controles: o toque e o teclado usam a mesma função.\n✅ TAREFA CONCLUÍDA';
  const g = githubComIA(F, [r2]);
  prepAte();
  try {
    vmApp(
      'chat=[{role:"user",content:"refaça a abelha"},{role:"assistant",content:__r}]',
      Object.assign(F, { __r: r1 })
    );
    await vmApp('ateLoop("refaça a abelha",0)', F);
    assert.equal(g.pedidos.length, 1, 'uma rodada de revisão');
    const rev = g.pedidos[0].messages.at(-1).content;
    assert.match(rev, /declarou a tarefa concluída na mesma resposta/);
    assert.match(rev, /REVISÃO: antes de seguir/);
    assert.match(g.pedidos[0].system, /NÃO testa controles/);
    const chat = run(F, 'chat');
    assert.match(chat.find(m => m.auto).show, /a IA revisa o que entregou/);
    assert.match(chat.find(m => m.role === 'info').content, /concluiu em 2 rodada\(s\)/);
    // a lista repetida fora do bloco não aparece duas vezes
    const h = run(F, 'markdownParaHtml(chat[1].content,1)');
    assert.equal((h.match(/Controles/g) || []).length, 1, 'só no card');
  } finally {
    fimAte(g);
  }
});

test('raciocínio sem <think> de abertura vai para o 💭; resposta vazia explica o motivo', () => {
  assert.equal(run(F, 'tiraThink("pensando aqui</think>\\n\\nResposta")'), 'Resposta');
  assert.equal(run(F, 'tiraThink("<think>a</think>B")'), 'B');
  assert.equal(
    run(F, 'tiraThink("a tag <think> abre e </think> fecha")'),
    'a tag <think> abre e </think> fecha',
    'com <think> antes (no meio do texto), não mexe'
  );
  const h = md('vou pensar</think>\nOlá', false);
  assert.match(h, /💭/);
  assert.doesNotMatch(h, /vou pensar<\/p>/);
  assert.match(h, /Olá/);
  assert.match(run(F, 'vazia("SAFETY")'), /bloqueou a resposta \(motivo: SAFETY\)/);
  assert.match(run(F, 'vazia("MAX_TOKENS")'), /gastou todo o limite raciocinando/);
  assert.match(run(F, 'vazia("")'), /^A IA terminou sem escrever nada\. Tente de novo/);
  assert.match(run(F, 'vazia("", 50000)'), /gastou todo o limite raciocinando/);
  assert.match(run(F, 'vazia("", 50000)'), /50 mil caracteres só de pensamento/);
  assert.doesNotMatch(run(F, 'vazia("")'), /conversa pode estar longa/);
  assert.match(run(F, 'vazia("interrompido", 10, true)'), /caiu no meio do pensamento/);
  assert.equal(run(F, 'textoResposta("<think>mil linhas</think>")'), '');
  assert.equal(run(F, 'textoResposta("<think>pensando")'), '');
  assert.equal(run(F, 'textoResposta("pensando</think>Resposta")'), 'Resposta');
});

test('blocos: tolera bloco esquecido aberto, README com código, fechamento colado e resposta cortada', () => {
  const B = '```';
  const k = t =>
    run(F, 'blocos(__t).map(k=>({i:k.info,c:k.code,ok:k.ok}))'.replace('__t', JSON.stringify(t)));
  assert.deepEqual(k(`${B}file:a.html\n<p>\n${B}file:b.js\nx\n${B}`), [
    { i: 'file:a.html', c: '<p>', ok: true },
    { i: 'file:b.js', c: 'x', ok: true }
  ]);
  assert.deepEqual(k(`${B}file:R.md\n# T\n${B}bash\nnpm i\n${B}\nfim\n${B}\ndepois`), [
    { i: 'file:R.md', c: `# T\n${B}bash\nnpm i\n${B}\nfim`, ok: true }
  ]);
  assert.deepEqual(k(`${B}file:d.js\nlet s="${B}";\n${B}`), [
    { i: 'file:d.js', c: `let s="${B}";`, ok: true }
  ]);
  assert.deepEqual(k(`${B}file:e.js\nlet x`), [{ i: 'file:e.js', c: 'let x', ok: false }]);
  // a tela: o README inteiro num card só; resposta cortada vira código marcado como incompleto, sem botão de commit
  const h = md(
    `Pronto\n${B}file:app/README.md\n# App\n${B}bash\nnpm i\n${B}\n${B}\nFim do texto`,
    false
  );
  assert.match(h, /app\/README\.md/);
  assert.match(h, /<p>Fim do texto<\/p>/);
  assert.doesNotMatch(h, /<p>npm i<\/p>/);
  F.__t = `Aqui\n${B}file:app/game.js\nconst a=1;`;
  vmApp('chat=[{role:"assistant",content:__t,cut:1}]', F);
  const c = run(F, 'free=false;markdownParaHtml(chat[0].content,0)');
  assert.match(c, /✂️ incompleto/);
  assert.doesNotMatch(c, /data-a="commit"/);
  assert.doesNotMatch(c, /<p>const a=1;<\/p>/);
  vmApp('chat=[]', F);
});

test('ateLoop: resposta cortada no meio de um arquivo → envia os fechados, diz qual faltou, lista o que já está na branch', async () => {
  const B = s => '```' + s + '```';
  const r1 =
    B('tarefas\n[>] Jogo\n') + '\n' + B('file:j/a.txt\nA\n') + '\n```file:j/game.js\nconst g=1;';
  const r2 = B('tarefas\n[>] Jogo\n') + '\n' + B('file:j/game.js\nconst g=1;\n');
  const r3 = B('tarefas\n[x] Jogo\n') + 'Conferi.\n✅ TAREFA CONCLUÍDA';
  const g = githubComIA(F, [r2, r3]);
  prepAte();
  try {
    vmApp(
      'chat=[{role:"user",content:"faça o jogo"},{role:"assistant",content:__r,cut:1}]',
      Object.assign(F, { __r: r1 })
    );
    await vmApp('ateLoop("faça o jogo",0)', F);
    const p1 = g.pedidos[0].messages.at(-1).content;
    assert.match(p1, /commit de j\/a\.txt/);
    assert.match(
      p1,
      /CORTADA pelo limite de tamanho no meio de j\/game\.js: esse arquivo NÃO foi enviado/
    );
    assert.match(p1, /JÁ estão na branch de trabalho \(enviados pelo app\): j\/a\.txt\./);
    assert.match(g.pedidos[0].system, /NO MÁXIMO 3 arquivos/);
    assert.match(
      g.pedidos[1].messages.at(-1).content,
      /JÁ estão na branch[^\n]*j\/a\.txt, j\/game\.js/
    );
    assert.match(run(F, 'chat').find(m => m.role === 'info').content, /concluiu em 3 rodada/);
  } finally {
    fimAte(g);
  }
});

test('app só no chat (não enviado): ler devolve a versão do chat; Até terminar leva o app inteiro para a branch; JS novo sem <script> é problema', async () => {
  const B = s => '```' + s + '```';
  const app =
    'Pronto\n' +
    B('file:nave/index.html\n<canvas></canvas><script src="game.js"></script>\n') +
    '\n' +
    B('file:nave/game.js\njogo();\n') +
    '\n' +
    B('file:nave/style.css\nbody{}\n');
  const r1 =
    B('tarefas\n[>] Som\n') +
    '\n' +
    B('file:nave/audio.js\nconst Som={};\n') +
    '\n' +
    B(
      'patch:nave/index.html\n<<<<<<< BUSCAR\n<script src="game.js"></script>\n=======\n<script src="audio.js"></script><script src="game.js"></script>\n>>>>>>> TROCAR\n'
    );
  const r2 =
    B('tarefas\n[x] Som\n') +
    'Conferi: o index.html carrega o audio.js antes do game.js.\n✅ TAREFA CONCLUÍDA';
  const g = githubComIA(F, [r2]);
  prepAte();
  try {
    F.__c = [
      { role: 'user', content: 'Crie um app de nave' },
      { role: 'assistant', content: app },
      { role: 'user', content: 'Adicione som' },
      { role: 'assistant', content: r1 }
    ];
    vmApp('chat=__c', F);
    // a IA vê a lista do que só está no chat e consegue ler
    assert.match(
      run(F, 'lerTxt()'),
      /AINDA NÃO estão no GitHub[^]*nave\/index\.html\nnave\/game\.js\nnave\/style\.css/
    );
    const lido = await vmApp('lerFetch(["nave/game.js","nave/"],new Set())', F);
    assert.match(
      lido.out,
      /### nave\/game\.js \(versão do chat: de uma resposta anterior; ainda NÃO está no GitHub\)\n```\njogo\(\);/
    );
    assert.match(lido.out, /nave\/style\.css \(só no chat\)/);
    assert.equal(lido.skip.length, 0);
    // a verificação: audio.js sem HTML que o carregue, num app web, é problema
    vmApp('prefs.chk=true', F);
    F.__f = [{ path: 'nave/audio.js', code: 'x' }];
    vmApp('chat=__c.slice(0,2)', F);
    const v = await vmApp('verificar(__f,__f)', F);
    vmApp('chat=__c', F);
    assert.equal(v.ok, false);
    assert.match(v.txt, /não é carregado por nenhum HTML: inclua o <script>/);
    vmApp('prefs.chk=false', F);
    // o ciclo: a branch recebe o app inteiro (patch aplicado na versão do chat)
    await vmApp('ateLoop("Adicione som",2)', F);
    const enviados = g.rede.chamadas
      .filter(c => c.url.endsWith('/git/trees') && c.metodo === 'POST')
      .flatMap(c => JSON.parse(c.corpo).tree);
    assert.deepEqual(enviados.map(f => f.path).sort(), [
      'nave/audio.js',
      'nave/game.js',
      'nave/index.html',
      'nave/style.css'
    ]);
    assert.equal(
      enviados.find(f => f.path === 'nave/index.html').content,
      '<canvas></canvas><script src="audio.js"></script><script src="game.js"></script>'
    );
    assert.match(
      g.pedidos[0].messages.at(-1).content,
      /Também enviei os arquivos desse app que estavam só no chat[^\n]*nave\/game\.js, nave\/style\.css/
    );
  } finally {
    fimAte(g);
  }
});

test('Até terminar: app na raiz de um repositório de vários apps é recusado (a IA refaz numa pasta); repositório de um app só pode usar a raiz', async () => {
  const B = s => '```' + s + '```';
  const raiz =
    B('tarefas\n[>] Nave\n') +
    '\n' +
    B('file:index.html\n<script src="game.js"></script>\n') +
    '\n' +
    B('file:game.js\njogo();\n');
  const pasta =
    B('tarefas\n[>] Nave\n') +
    '\n' +
    B('file:nave/index.html\n<script src="game.js"></script>\n') +
    '\n' +
    B('file:nave/game.js\njogo();\n');
  const fim = B('tarefas\n[x] Nave\n') + 'Conferi.\n✅ TAREFA CONCLUÍDA';
  const g = githubComIA(F, [pasta, fim], {
    'index.html': '<meta name="generator" content="pocketcode-home"><h1>Meus apps</h1>'
  });
  prepAte();
  try {
    vmApp(
      'tree=[{path:"index.html",type:"blob"},{path:"README.md",type:"blob"}];chat=[{role:"user",content:"crie um app de nave"},{role:"assistant",content:__r}]',
      Object.assign(F, { __r: raiz })
    );
    F.__f = [
      { path: 'index.html', code: 'x' },
      { path: 'game.js', code: 'y' },
      { path: 'nave/game.js', code: 'z' }
    ];
    assert.deepEqual(
      run(F, 'tree.length') && (await vmApp('raizRecusada(__f)', F)).map(x => x.path),
      ['index.html', 'game.js']
    );
    await vmApp('ateLoop("crie um app de nave",0)', F);
    const p1 = g.pedidos[0].messages.at(-1).content;
    assert.match(
      p1,
      /NÃO enviados, porque estão na RAIZ do repositório: index\.html \(é a página inicial do repositório[^;]*; game\.js/
    );
    assert.match(g.pedidos[0].system, /Cada app novo vai numa pasta própria/);
    const enviados = g.rede.chamadas
      .filter(c => c.url.endsWith('/git/trees') && c.metodo === 'POST')
      .flatMap(c => JSON.parse(c.corpo).tree.map(f => f.path));
    assert.deepEqual(
      enviados.sort(),
      ['nave/game.js', 'nave/index.html'],
      'a raiz nunca foi enviada'
    );
    const info = run(F, 'chat').find(m => m.role === 'info');
    assert.match(
      info.content,
      /Recusados por estarem na raiz do repositório[^\n]*index\.html, game\.js/
    );
    assert.match(
      run(
        F,
        'msgHtml(chat[chat.findIndex(m=>m.role==="info")],chat.findIndex(m=>m.role==="info"),-1)'
      ),
      /data-a="ateprev" data-n="7" data-br="ai\/tarefa-/
    );
  } finally {
    fimAte(g);
  }
  // um app só (sem página inicial nem pastas de apps): a raiz vale
  vmApp('tree=[{path:"index.html",type:"blob"}]', F);
  const g2 = arquivosNoGitHub(F, { 'index.html': '<h1>Meu site</h1>' });
  vmApp('Object.assign(servidor,{ok:true,github:true});repo="eu/app";branch="main"', F);
  try {
    assert.equal(
      (await vmApp('raizRecusada([{path:"index.html",code:"x"},{path:"app.js",code:"y"}])', F))
        .length,
      0
    );
  } finally {
    g2.fim();
    vmApp('tree=[];repo="";branch="";Object.assign(servidor,{github:false,ok:null})', F);
  }
});

/* ---------- 1.6.0: fáceis da lista de pendências ---------- */
test('vídeo: ordinais, séculos e décadas não são conferidos como dado; o resto continua', () => {
  for (const t of [
    'no século 19',
    'nos séculos 18 e 19',
    'o 1º lugar e a 2ª vez',
    'nos anos 90',
    'nos anos 1990 e 2000',
    'na década de 80'
  ]) {
    F.__m = t;
    assert.equal(run(F, 'numerosDoTexto(__m).length'), 0, t);
  }
  for (const t of ['tinha 90 anos', 'fez 30°C', 'em 1904', 'anos 90 mil']) {
    F.__m = t;
    assert.equal(run(F, 'numerosDoTexto(__m).length'), 1, t);
  }
});
test('vídeo: "dados" da cena com objeto vira id (completa) e a regra dá erro claro', () => {
  F.__m = {
    titulo: 'x',
    dados: [],
    cenas: [
      { tipo: 'barras', dados: [{ id: 'a' }, 'b'], narracao: 'oi' },
      { tipo: 'numero', dado: { id: 'c' } }
    ]
  };
  const p = run(F, 'completa(__m,{formato:"vertical",voz:"v"})');
  assert.deepEqual(p.cenas[0].dados, ['a', 'b']);
  assert.equal(p.cenas[1].dado, 'c');
  const erros = run(
    F,
    'validaPedido({titulo:"t",formato:"vertical",dados:[],cenas:[{tipo:"barras",dados:[{id:"a"},{id:"b"}],narracao:"x"}]}).erros.join("\\n")'
  );
  assert.match(erros, /só o id do dado/);
  assert.doesNotMatch(erros, /object Object/);
});
test('vídeo: sem conferência não preenche "Sem fonte conferida" nem "sem data" (completa)', () => {
  F.__m = {
    titulo: 'T',
    dados: [{ id: 'a', rotulo: 'A', valor: 7 }],
    cenas: [{ tipo: 'texto', texto: 'x', narracao: 'x' }]
  };
  const p = run(F, 'completa(__m,{formato:"vertical",voz:"v",livre:true,semConf:true})');
  assert.equal(p.semConferencia, true);
  assert.equal(p.dados[0].fonte, undefined, 'a fonte não é preenchida com padrão');
  assert.equal(p.dados[0].data, undefined, 'a data não é preenchida com padrão');
  // com fonte e data da IA, continua como veio (só o padrão não é preenchido)
  F.__m = {
    titulo: 'T',
    dados: [
      {
        id: 'a',
        rotulo: 'A',
        valor: 7,
        fonte: 'Wikipédia',
        url: 'https://pt.wikipedia.org/wiki/X',
        data: '2024'
      }
    ],
    cenas: [{ tipo: 'texto', texto: 'x', narracao: 'x' }]
  };
  const p2 = run(F, 'completa(__m,{formato:"vertical",voz:"v",livre:true,semConf:true})');
  assert.equal(p2.dados[0].fonte, 'Wikipédia');
  assert.equal(p2.dados[0].data, '2024');
});
test('vídeo: revisão sem conferência mostra só o valor, sem selo nem fonte (linhaDado)', () => {
  // V é trocado só neste teste e restaurado no fim (os testes dividem o mesmo F)
  vmApp('globalThis._vsalvo = _video.get()', F);
  try {
    vmApp('globalThis._dado = {id:"a", rotulo:"Sacas", valor:12000, unidade:"sacas"}', F);
    vmApp('_video.set({pedido:{semConferencia:true, dados:[], cenas:[]}, ok:{}})', F);
    const semConf = run(F, 'linhaDado(_dado)');
    assert.match(semConf, /Sacas/);
    assert.match(semConf, /12\.000 sacas/);
    assert.doesNotMatch(semConf, /vdf|não achei na fonte|sem data|Fonte/);
    // com fonte e data da IA, continua só o valor
    vmApp(
      'globalThis._dado = {id:"a", rotulo:"Sacas", valor:12000, unidade:"sacas", fonte:"Wikipédia", url:"https://pt.wikipedia.org/wiki/X", data:"2024"}',
      F
    );
    const semConfComFonte = run(F, 'linhaDado(_dado)');
    assert.doesNotMatch(semConfComFonte, /vdf|não achei na fonte|Wikipédia|2024/);
    // com conferência, o selo e a fonte continuam aparecendo
    vmApp('_video.set({pedido:{dados:[], cenas:[]}, ok:{a:true}})', F);
    const ok = run(F, 'linhaDado(_dado)');
    assert.match(ok, /✓ conferido na Wikipédia/);
    assert.match(ok, /Wikipédia/);
    assert.match(ok, /2024/);
    vmApp('_video.set({pedido:{dados:[], cenas:[]}, ok:{}})', F);
    const mal = run(F, 'linhaDado(_dado)');
    assert.match(mal, /⚠ sem fonte — confira ou remova/);
  } finally {
    vmApp('_video.set(_vsalvo)', F);
  }
});
test('vídeo: ganchos — só os 3 primeiros bem formados', () => {
  F.__m = [
    { titulo: 'A?', narracao: 'Você sabia?' },
    'lixo',
    { titulo: 'sem narração' },
    { titulo: 'B', subtitulo: 's', narracao: 'Dois' },
    { titulo: 'C', narracao: 'Três' },
    { titulo: 'D', narracao: 'Quatro' }
  ];
  const g = run(F, 'limpaGanchos(__m)');
  assert.deepEqual(
    g.map(x => x.titulo),
    ['A?', 'B', 'C']
  );
  assert.equal(g[1].subtitulo, 's');
  assert.deepEqual(run(F, 'limpaGanchos(null)'), []);
});
test('mídia: indicações entre colchetes saem do texto da narração', () => {
  F.__m = '[raivoso] Eu não vou  parar [grita] de beber!\n[pausa] Fim.';
  assert.equal(run(F, 'semColchetes(__m)'), 'Eu não vou parar de beber!\nFim.');
  assert.equal(run(F, 'semColchetes("[só isso]")'), '');
});
test('chat: bloco de código longo aparece recolhido; Baixar só no Chat livre; Prévia no pé do bloco', () => {
  const longo = Array.from({ length: 12 }, (_, i) => 'linha' + i).join('\n');
  F.__m = 'Veja:\n```html\n<!doctype html>\n' + longo + '\n```';
  let h = run(F, 'free=false;markdownParaHtml(__m,77)');
  assert.match(h, /<pre class="rec">/);
  assert.match(h, /data-a="cbtog"[^>]*data-l="13"/);
  assert.match(h, /Mostrar tudo \(13 linhas\)/);
  assert.doesNotMatch(h, /data-a="cbdl"/);
  assert.ok(
    h.indexOf('data-a="cprev"') > h.indexOf('data-a="cbtog"'),
    'Prévia fica no pé do bloco, depois do código e do Mostrar tudo'
  );
  h = run(F, 'free=true;markdownParaHtml(__m,77)');
  assert.match(h, /data-a="cbdl"[^>]*data-f="codigo-\d+\.html"/);
  vmApp('free=false', F);
  F.__m = 'x\n```js\nlet a=1\n```';
  assert.doesNotMatch(run(F, 'markdownParaHtml(__m,78)'), /class="rec"|cbtog/);
});
test('chat: nome do arquivo baixado', () => {
  assert.equal(run(F, 'nomeDoBloco("python","print(1)",0)'), 'codigo-1.py');
  assert.equal(run(F, 'nomeDoBloco("html:jogo.html","<p>",2)'), 'jogo.html');
  assert.equal(run(F, 'nomeDoBloco("","<!DOCTYPE html><p>",4)'), 'codigo-5.html');
  assert.equal(run(F, 'nomeDoBloco("abc","oi",0)'), 'codigo-1.txt');
});
test('chat: 📋 Copiar em toda mensagem; ✏️ Editar só nas que eu escrevi', () => {
  F.__m = { role: 'user', content: 'oi' };
  let h = run(F, 'msgHtml(__m,3,-1)');
  assert.match(h, /data-a="msgcopy" data-i="3"/);
  assert.match(h, /data-a="msgedit" data-i="3"/);
  F.__m = { role: 'user', content: 'prompt enorme', show: '🔧 GitHub Actions falhou' };
  assert.doesNotMatch(run(F, 'msgHtml(__m,3,-1)'), /msgedit/);
  F.__m = { role: 'user', content: 'texto do comando', show: '/teste' };
  assert.match(run(F, 'msgHtml(__m,3,-1)'), /msgedit/);
  F.__m = { role: 'user', content: 'x', auto: 1 };
  assert.doesNotMatch(run(F, 'msgHtml(__m,3,-1)'), /msgedit/);
  F.__m = { role: 'assistant', content: 'resposta' };
  h = run(F, 'msgHtml(__m,4,4)');
  assert.match(h, /msgcopy/);
  assert.doesNotMatch(h, /msgedit/);
  /* resposta que é quase só código: só o Copiar do bloco (sem dois botões de copiar) */
  F.__m = { role: 'assistant', content: 'Aqui está:\n```html\n<p>oi</p>\n```' };
  assert.doesNotMatch(run(F, 'msgHtml(__m,5,5)'), /msgcopy/);
  F.__m = { role: 'assistant', content: 'x'.repeat(400) + '\n```js\nlet a=1\n```' };
  assert.match(run(F, 'msgHtml(__m,5,5)'), /msgcopy/);
  F.__m = { role: 'assistant', content: '<think>hmm</think>\n**Oi**' };
  assert.equal(run(F, 'textoDaMensagem(__m)'), '**Oi**');
  F.__m = { role: 'user', content: 'expandido', show: '/cmd' };
  assert.equal(run(F, 'textoDaMensagem(__m)'), '/cmd');
});
test('modelos: tempo do teste — ⚡ nos 3 mais rápidos e o mais rápido primeiro', () => {
  vmApp(
    'prefs.ok={zz:["a","b","c","d","e"]};prefs.ms={zz:{a:3000,b:900,c:1500,d:5000,e:1200}};prefs.cota={};prefs.falha={};prefs.zero={}',
    F
  );
  try {
    assert.deepEqual(run(F, 'rapidos("zz")'), ['b', 'e', 'c']);
    assert.match(JSON.stringify(run(F, 'etiquetas("zz","b",{},"")')), /⚡ rápido · 0,9 s/);
    assert.match(JSON.stringify(run(F, 'etiquetas("zz","d",{},"")')), /respondeu em 5 s/);
    assert.deepEqual(run(F, 'separa("zz",["a","b","c","d","e"],{},"").vis'), [
      'b',
      'e',
      'c',
      'a',
      'd'
    ]);
    // com menos de 4 testados não marca ⚡ (não dá para comparar)
    vmApp('prefs.ok={zz:["a","b"]}', F);
    assert.deepEqual(run(F, 'rapidos("zz")'), []);
  } finally {
    vmApp('delete prefs.ok.zz;delete prefs.ms.zz', F);
  }
});

/* ---------- 1.7.0: pastas no repositório dos vídeos e 🗑 excluir ---------- */
test('proxy: apaga Release e tag só no repositório dos vídeos e só se for vídeo/narração do app', async () => {
  const pedir = await sessaoGitHub();
  const orig = globalThis.fetch,
    chamadas = [];
  let tagDoRelease = 'video-selic-3';
  globalThis.fetch = async (u, o = {}) => {
    const url = String(u),
      metodo = o.method || 'GET';
    chamadas.push(metodo + ' ' + url.replace('https://api.github.com/', ''));
    if (/\/releases\/\d+$/.test(url) && metodo === 'GET')
      return tagDoRelease === null
        ? new Response('{"message":"Not Found"}', { status: 404 })
        : Response.json({ id: 9, tag_name: tagDoRelease });
    return new Response(null, { status: 204 });
  };
  try {
    const del = c => pedir('DELETE', c);
    assert.equal((await del('repos/eu/meus-videos/releases/9')).status, 204);
    assert.ok(chamadas.includes('DELETE repos/eu/meus-videos/releases/9'));
    tagDoRelease = 'cinematic-abc123';
    assert.equal((await del('repos/cslucas106/meus-cinematic/releases/9')).status, 204);
    assert.ok(chamadas.includes('DELETE repos/cslucas106/meus-cinematic/releases/9'));
    assert.equal((await del('repos/cslucas106/meus-cinematic/git/refs/tags/cinematic-abc123')).status, 204);
    assert.equal((await del('repos/cslucas106/meus-cinematic/git/refs/tags/video-foreign-1')).status, 403);
    tagDoRelease = 'video-foreign-1';
    assert.equal((await del('repos/cslucas106/meus-cinematic/releases/9')).status, 403);
    tagDoRelease = 'video-selic-3';
    assert.equal((await del('repos/eu/meus-videos/git/refs/tags/video-selic-3')).status, 204);
    chamadas.length = 0;
    // outro repositório: recusado sem perguntar nada ao GitHub
    assert.equal((await del('repos/eu/app/releases/9')).status, 403);
    assert.equal((await del('repos/eu/app/git/refs/tags/video-selic-3')).status, 403);
    assert.equal(chamadas.length, 0);
    // Release que não é do app (ex.: v1.0): recusado depois de conferir a tag
    tagDoRelease = 'v1.0';
    assert.equal((await del('repos/eu/meus-videos/releases/9')).status, 403);
    tagDoRelease = null;
    assert.equal((await del('repos/eu/meus-videos/releases/9')).status, 404);
    assert.ok(!chamadas.some(c => c.startsWith('DELETE')), 'nada recusado chega ao GitHub');
  } finally {
    globalThis.fetch = orig;
  }
  assert.equal(P.repoDosVideos('eu/meus-videos', {}), true);
  assert.equal(P.repoDosVideos('eu/videos', {}), false);
  assert.equal(P.repoDosVideos('eu/videos', { VIDEOS_REPO: 'Eu/Videos' }), true);
  assert.equal(P.repoDosVideos('eu/meus-videos', { VIDEOS_REPO: 'eu/videos' }), false);
});
test('vídeos: pasta de cada item, nome a partir da tag do Release e linha tirada do LEIAME', () => {
  assert.equal(run(F, 'pastaDoItem("video","selic-20261123-2010")'), 'videos/selic-20261123-2010');
  assert.equal(run(F, 'pastaDoItem("voz","oi")'), 'audios/oi');
  assert.equal(run(F, 'pastaDoItem("imagem","gato")'), 'imagens/gato');
  assert.deepEqual(run(F, 'itemDoRelease("video-selic-hoje-20261123-2010-12")'), {
    tipo: 'video',
    nome: 'selic-hoje-20261123-2010',
    numero: 12
  });
  assert.deepEqual(run(F, 'itemDoRelease("voz-oi-3")'), { tipo: 'voz', nome: 'oi', numero: 3 });
  assert.equal(run(F, 'itemDoRelease("v1.0")'), null);
  F.__m =
    '# T\n\n- [video-a-1](https://github.com/e/m/releases/tag/video-a-1) · x\n- [video-a-12](https://github.com/e/m/releases/tag/video-a-12) · y\n';
  assert.equal(
    run(F, 'semVersao(__m, "video-a-1")'),
    '# T\n\n- [video-a-12](https://github.com/e/m/releases/tag/video-a-12) · y\n'
  );
});
test('vídeo/voz: erro de rede (app minimizado, sem internet) é diferente de erro do GitHub', () => {
  assert.equal(run(F, 'ehRede(new TypeError("Failed to fetch"))'), true);
  assert.equal(run(F, 'ehRede(new Error("Load failed"))'), true);
  assert.equal(run(F, 'ehRede(Object.assign(new Error("GitHub: Not Found"), {st: 404}))'), false);
  assert.equal(run(F, 'ehRede(new Error("O repositório não existe"))'), false);
});

/* ---------- 1.8.0: roteiro livre, linha do tempo, kit para postar, modelos e fontes extras ---------- */
test('proxy /api/dados: domínios extras do segredo DADOS_HOSTS (só domínios de verdade)', () => {
  const env = {
    DADOS_HOSTS: 'api.exemplo.gov.br, *.dados.sp.gov.br 127.0.0.1;localhost http://x.com'
  };
  assert.deepEqual(P.dadosExtras(env), ['api.exemplo.gov.br', '*.dados.sp.gov.br']);
  assert.ok(P.urlLiberada('https://api.exemplo.gov.br/v1/x', env));
  assert.ok(P.urlLiberada('https://a.dados.sp.gov.br/x', env));
  assert.equal(P.urlLiberada('https://dados.sp.gov.br.evil.com/x', env), null);
  assert.equal(
    P.urlLiberada('https://api.exemplo.gov.br/v1/x', {}),
    null,
    'sem o segredo continua fechado'
  );
  assert.equal(P.urlLiberada('http://api.exemplo.gov.br/v1/x', env), null, 'só https');
});
test('fontes extras: domínio, link da Wikipédia legível e liberação pelo /api/config', () => {
  assert.equal(
    run(F, 'dominioDe("https://Dados.Recife.pe.gov.br/dataset?x=1")'),
    'dados.recife.pe.gov.br'
  );
  assert.equal(run(F, 'dominioDe("dados.recife.pe.gov.br/abc")'), 'dados.recife.pe.gov.br');
  assert.equal(run(F, 'dominioDe("127.0.0.1")'), '');
  assert.equal(run(F, 'dominioDe("nada")'), '');
  assert.equal(
    run(F, 'urlBonita(urlWiki("Aleister Crowley"))'),
    'https://pt.wikipedia.org/wiki/Aleister%20Crowley'
  );
  assert.equal(run(F, 'urlBonita("https://api.bcb.gov.br/x")'), 'https://api.bcb.gov.br/x');
  vmApp('servidor.dadosHosts=["*.recife.pe.gov.br"]', F);
  try {
    assert.equal(run(F, 'hostLiberado("dados.recife.pe.gov.br")'), true);
    assert.equal(run(F, 'hostLiberado("api.bcb.gov.br")'), true);
    assert.equal(run(F, 'hostLiberado("evil.com")'), false);
  } finally {
    vmApp('delete servidor.dadosHosts', F);
  }
});
test('vídeo: post limpo, roteiro livre marcado e eventos da linha do tempo só com ids', () => {
  assert.deepEqual(run(F, 'limpaPost({texto:" Oi ",hashtags:["#a b","sem","#ok","#ok",3]})'), {
    texto: 'Oi',
    hashtags: ['#ab', '#sem', '#ok']
  });
  assert.equal(run(F, 'limpaPost({hashtags:["#x"]})'), null);
  F.__m = {
    titulo: 'T',
    post: { texto: 'p', hashtags: ['#tt'] },
    dados: [],
    cenas: [{ tipo: 'linhaTempo', eventos: [{ dado: { id: 'a1904' }, texto: 'x' }] }]
  };
  const p = run(F, 'completa(__m,{formato:"vertical",voz:"v",livre:true})');
  assert.equal(p.livre, true);
  assert.deepEqual(p.post, { texto: 'p', hashtags: ['#tt'] });
  assert.equal(p.cenas[0].eventos[0].dado, 'a1904');
  assert.equal(run(F, 'completa(__m,{formato:"vertical",voz:"v"}).livre'), undefined);
});
test('vídeo: artigo da Wikipédia vai inteiro para a IA (os anos ficam no meio do texto)', () => {
  F.__m = JSON.stringify({
    query: { pages: [{ title: 'Thelema', extract: 'x'.repeat(500) + ' Em 1904 ele escreveu.' }] }
  });
  const t = run(F, 'compacta(__m)');
  assert.match(t, /^# Thelema\n/);
  assert.match(t, /Em 1904 ele escreveu\./);
});
test('vídeo: modelos prontos entram no prompt e ano não é valor de gráfico', () => {
  assert.deepEqual(run(F, 'MODELOS.map(m => m.id)'), [
    '',
    'top5',
    'antesDepois',
    'voceSabia',
    'linhaTempo'
  ]);
  assert.equal(run(F, 'ehAno({unidade:"ano"})'), true);
  assert.equal(run(F, 'ehAno({unidade:"habitantes"})'), false);
  F.__m = {
    titulo: 'T',
    formato: 'vertical',
    dados: [
      {
        id: 'a',
        rotulo: 'a',
        valor: 1900,
        unidade: 'ano',
        fonte: 'f',
        url: 'https://x.org',
        data: 'd'
      },
      {
        id: 'b',
        rotulo: 'b',
        valor: 1950,
        unidade: 'ano',
        fonte: 'f',
        url: 'https://x.org',
        data: 'd'
      }
    ],
    cenas: [{ tipo: 'linha', dados: ['a', 'b'], narracao: 'x' }]
  };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /ano não entra em linha/);
});

/* ---------- 1.9.0: fotos do Commons, temas e efeitos ---------- */
const COMMONS = pags => JSON.stringify({ query: { pages: pags } });
const pagCommons = (n, o = {}) => ({
  title: 'File:Foto' + n + '.jpg',
  index: n,
  imageinfo: [
    {
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a${n}/Foto${n}.jpg/1280px-Foto${n}.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:Foto${n}.jpg`,
      width: 3000,
      height: 2000,
      mime: 'image/jpeg',
      extmetadata: {
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Fulano">Fulano &amp; Cia</a>' }
      },
      ...o
    }
  ]
});
test('fotos do Commons: só licença livre, com autor, JPEG/PNG e grandes; na ordem da busca', () => {
  F.__m = COMMONS([
    pagCommons(3),
    pagCommons(1),
    pagCommons(2, {
      extmetadata: { LicenseShortName: { value: 'Fair use' }, Artist: { value: 'X' } }
    }),
    pagCommons(4, { width: 400 }),
    pagCommons(5, { mime: 'image/svg+xml' }),
    pagCommons(6, { extmetadata: { LicenseShortName: { value: 'Public domain' } } })
  ]);
  const l = run(F, 'fotosDaResposta(__m)');
  assert.deepEqual(
    l.map(f => f.pagina.slice(-9)),
    ['Foto1.jpg', 'Foto3.jpg']
  );
  assert.equal(l[0].autor, 'Fulano & Cia');
  assert.equal(l[0].licenca, 'CC BY-SA 4.0');
  assert.match(l[0].url, /^https:\/\/upload\.wikimedia\.org\//);
  assert.equal(run(F, 'fotosDaResposta("não é json").length'), 0);
  assert.match(
    run(F, 'urlBuscaCommons("coffee beans")'),
    /^https:\/\/commons\.wikimedia\.org\/w\/api\.php\?.*gsrsearch=coffee\+beans\+filetype%3Abitmap/
  );
  assert.ok(P.urlLiberada(run(F, 'urlBuscaCommons("x")')), 'o proxy deixa buscar no Commons');
});
test('vídeo: termo de foto da IA vira fotoBusca (só no modo fotos), tema e efeitos no pedido', () => {
  F.__m = {
    titulo: 'T',
    dados: [],
    cenas: [{ tipo: 'texto', texto: 'a', narracao: 'a', foto: ' coffee beans ' }]
  };
  let p = run(F, 'completa(__m,{formato:"vertical",voz:"v",imagens:"fotos",tema:"neon"})');
  assert.equal(p.cenas[0].fotoBusca, 'coffee beans');
  assert.equal(p.cenas[0].foto, undefined);
  assert.equal(p.tema, 'neon');
  assert.equal(p.efeitos, false, 'sem escolher: sem efeitos (o padrão da gaveta)');
  p = run(F, 'completa(__m,{formato:"vertical",voz:"v",imagens:"flux",tema:"rosa",efeitos:false})');
  assert.equal(p.cenas[0].fotoBusca, undefined);
  assert.equal(p.tema, 'escuro');
  assert.equal(p.efeitos, false);
  assert.match(run(F, 'estiloDoTema("neon")'), /neon/);
});
test('vídeo: "IA decide" no tema e nos efeitos usa o que a IA escreveu (se existir); legenda, volume, fim e post', () => {
  F.__m = {
    titulo: 'T',
    tema: 'jornal',
    efeitos: 'arcade',
    dados: [],
    cenas: [],
    post: { texto: 'Veja', hashtags: ['#a1'] }
  };
  let p = run(
    F,
    'completa(__m,{formato:"vertical",voz:"v",tema:"ia",efeitos:"ia",legenda:"grande",musica:"lofi",musicaVolume:70,falarFontes:true,mostrarFontes:false})'
  );
  assert.equal(p.tema, 'jornal');
  assert.equal(p.efeitos, 'arcade');
  assert.equal(p.legenda, 'grande');
  assert.equal(p.musica, 'lofi');
  assert.equal(p.musicaVolume, 70);
  assert.equal(p.falarFontes, true);
  assert.equal(p.mostrarFontes, false);
  assert.equal(p.post.texto, 'Veja');
  assert.equal(p.avisoIA, undefined, 'aviso de IA só no roteiro livre');
  F.__m = {
    titulo: 'T',
    tema: 'roxo',
    efeitos: 'trovão',
    dados: [],
    cenas: [],
    post: { texto: 'Veja' }
  };
  p = run(
    F,
    'completa(__m,{formato:"vertical",voz:"v",tema:"ia",efeitos:"ia",post:false,livre:true,avisoIA:false})'
  );
  assert.equal(p.tema, 'escuro');
  assert.equal(p.efeitos, 'completo');
  assert.equal(p.post, undefined, 'post desligado');
  assert.equal(p.avisoIA, false);
  assert.equal(p.musica, 'nenhuma');
  assert.equal(p.musicaVolume, undefined);
  assert.equal(p.legenda, 'animada');
  assert.equal(run(F, 'efeitosFinal(true,"x")'), 'completo');
  assert.equal(run(F, 'temaFinal("pop","neon")'), 'pop');
});
test('vídeo: transição escolhida na gaveta vale para todas as cenas; "IA decide" deixa a da IA e pede para variar', () => {
  F.__m = {
    titulo: 'T',
    dados: [],
    cenas: [
      { tipo: 'texto', texto: 'a', narracao: 'a', transicao: 'zoom' },
      { tipo: 'texto', texto: 'b', narracao: 'b', transicao: 'subir' }
    ]
  };
  let p = run(F, 'completa(__m,{formato:"vertical",voz:"v",transicao:"corte"})');
  assert.deepEqual(
    p.cenas.map(c => c.transicao),
    ['corte', 'corte'],
    'a escolha da gaveta passa por cima da IA em todas as cenas'
  );
  p = run(F, 'completa(__m,{formato:"vertical",voz:"v",transicao:"ia"})');
  assert.deepEqual(
    p.cenas.map(c => c.transicao),
    ['zoom', 'subir'],
    'com "IA decide", cada cena fica com a transição que a IA escreveu'
  );
  p = run(F, 'completa(__m,{formato:"vertical",voz:"v"})');
  assert.deepEqual(
    p.cenas.map(c => c.transicao),
    ['zoom', 'subir'],
    'sem escolher: a da IA'
  );
  assert.equal(run(F, 'transicaoFinal("zoom","corte")'), 'zoom');
  assert.equal(run(F, 'transicaoFinal("ia","corte")'), 'corte');
  assert.equal(run(F, 'transicaoFinal("explosao","corte")'), 'corte', 'escolha inválida não apaga a da IA');
  assert.match(
    run(F, 'direcaoTxt({duracao:60, transicao:"corte"}).join("\\n")'),
    /"transicao" em TODAS as cenas: "corte"/
  );
  assert.doesNotMatch(
    run(F, 'direcaoTxt({duracao:60, transicao:"corte"}).join("\\n")'),
    /Varie/
  );
  assert.match(run(F, 'direcaoTxt({duracao:60}).join("\\n")'), /"transicao" em cada cena.*Varie/);
});

test('vídeo: voz Fish na gaveta vira provedorVoz/vozFish no pedido (completa)', () => {
  F.__m = { titulo: 'T', dados: [], cenas: [{ tipo: 'texto', texto: 'x', narracao: 'x' }] };
  let p = run(
    F,
    'completa(__m,{formato:"vertical",voz:"pt-BR-AntonioNeural",provedorVoz:"fish",vozFish:"0ba1afd27db44eb2b4cb27fd331b93aa"})'
  );
  assert.equal(p.voz, 'pt-BR-AntonioNeural', 'o voz continua sendo o nome Edge de fallback');
  assert.equal(p.provedorVoz, 'fish');
  assert.equal(p.vozFish, '0ba1afd27db44eb2b4cb27fd331b93aa');
  // Fish padrão (sem reference_id): vozFish null
  p = run(F, 'completa(__m,{formato:"vertical",voz:"pt-BR-AntonioNeural",provedorVoz:"fish"})');
  assert.equal(p.provedorVoz, 'fish');
  assert.equal(p.vozFish, null);
  // sem escolha: Edge, sem os campos novos
  p = run(F, 'completa(__m,{formato:"vertical",voz:"pt-BR-AntonioNeural"})');
  assert.equal(p.voz, 'pt-BR-AntonioNeural');
  assert.equal(p.provedorVoz, undefined);
  assert.equal(p.vozFish, undefined);
});

test('vídeo: voz do Fish é validada (validaPedido)', () => {
  const base = {
    titulo: 't',
    formato: 'vertical',
    voz: 'pt-BR-AntonioNeural',
    dados: [],
    cenas: [{ tipo: 'texto', texto: 'x', narracao: 'x' }]
  };
  F.__m = { ...base, provedorVoz: 'fish', vozFish: '0ba1afd27db44eb2b4cb27fd331b93aa' };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'Fish com id válido');
  F.__m = { ...base, provedorVoz: 'fish' };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'Fish sem vozFish (padrão do Fish) vale');
  F.__m = { ...base };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'pedido antigo sem os campos continua válido');
  F.__m = { ...base, provedorVoz: 'fish', vozFish: 'id curto' };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /vozFish deve ser um id de voz do Fish/);
  F.__m = { ...base, vozFish: '0ba1afd27db44eb2b4cb27fd331b93aa' };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /vozFish só vale com provedorVoz "fish"/);
  F.__m = { ...base, provedorVoz: 'outro' };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /provedorVoz deve ser "fish" ou "edge"/);
});

test('vídeo: opcoes deriva provedorVoz/vozFish da voz escolhida', () => {
  // V e prefs.vVoz são trocados só neste teste e restaurados no fim (os testes dividem o mesmo F)
  vmApp('globalThis._vsalvo = _video.get(); globalThis._vvoz = prefs.vVoz', F);
  try {
    vmApp('delete prefs.vVoz', F);
    // sem escolha: Edge/Antonio (o padrão da v1 não muda)
    vmApp('_video.set({o:{}, fase:"pedido"})', F);
    let o = run(F, 'opcoes()');
    assert.equal(o.voz, 'pt-BR-AntonioNeural');
    assert.equal(o.vozEscolhida, 'pt-BR-AntonioNeural');
    assert.equal(o.provedorVoz, 'edge');
    assert.equal(o.vozFish, null);
    // voz Fish com id
    vmApp('_video.set({o:{voz:"fish:0ba1afd27db44eb2b4cb27fd331b93aa"}, fase:"pedido"})', F);
    o = run(F, 'opcoes()');
    assert.equal(o.provedorVoz, 'fish');
    assert.equal(o.vozFish, '0ba1afd27db44eb2b4cb27fd331b93aa');
    assert.equal(o.voz, 'pt-BR-AntonioNeural', 'o voz continua sendo o Edge de fallback');
    assert.equal(o.vozEscolhida, 'fish:0ba1afd27db44eb2b4cb27fd331b93aa');
    // Fish padrão (sem id)
    vmApp('_video.set({o:{voz:"fish:"}, fase:"pedido"})', F);
    o = run(F, 'opcoes()');
    assert.equal(o.provedorVoz, 'fish');
    assert.equal(o.vozFish, null);
    // o fallback Edge é a Edge salva nos ajustes, quando há uma
    vmApp('prefs.vVoz="pt-BR-FranciscaNeural"', F);
    o = run(F, 'opcoes()');
    assert.equal(o.voz, 'pt-BR-FranciscaNeural');
    // Edge escolhida na gaveta continua Edge
    vmApp('_video.set({o:{voz:"pt-BR-FranciscaNeural"}, fase:"pedido"})', F);
    o = run(F, 'opcoes()');
    assert.equal(o.voz, 'pt-BR-FranciscaNeural');
    assert.equal(o.provedorVoz, 'edge');
    assert.equal(o.vozFish, null);
    // vozFishDe é pura
    assert.deepEqual(run(F, 'vozFishDe("fish:abc12345")'), { provedorVoz: 'fish', vozFish: 'abc12345' });
    assert.deepEqual(run(F, 'vozFishDe("fish:")'), { provedorVoz: 'fish', vozFish: null });
    assert.deepEqual(run(F, 'vozFishDe("pt-BR-AntonioNeural")'), { provedorVoz: 'edge', vozFish: null });
    assert.deepEqual(run(F, 'vozFishDe(undefined)'), { provedorVoz: 'edge', vozFish: null });
  } finally {
    vmApp(
      '_video.set(globalThis._vsalvo); if (globalThis._vvoz === undefined) delete prefs.vVoz; else prefs.vVoz = globalThis._vvoz',
      F
    );
  }
});

test('vídeo: menu Voz lista o Fish primeiro e as Edge depois, todas com nome (VOZES_TELA)', () => {
  const lista = run(F, 'VOZES_TELA');
  assert.equal(lista[0].v, 'fish:', 'a primeira é a padrão do Fish');
  assert.equal(
    run(F, 'VOZES_TELA.filter(x => x.v.startsWith("fish:")).length'),
    7,
    '7 vozes Fish (padrão + 6)'
  );
  assert.deepEqual(
    run(F, 'VOZES_TELA.filter(x => !x.v.startsWith("fish:")).map(x => x.v)'),
    [
      'pt-BR-AntonioNeural',
      'pt-BR-FranciscaNeural',
      'pt-BR-ThalitaMultilingualNeural',
      'pt-PT-RaquelNeural',
      'pt-PT-DuarteNeural'
    ],
    'as Edge continuam, com Antonio primeiro'
  );
  assert.equal(
    run(F, 'VOZES_TELA.every(x => x.v in NOMES_VOZ)'),
    true,
    'toda voz da lista tem nome (o título da seção não mostra o id cru)'
  );
  assert.equal(run(F, 'NOMES_VOZ["fish:"]'), 'Padrão do Fish');
});

test('vídeo: provedor por extenso na voz (AV-053) e provedores do seletor em dois níveis', () => {
  assert.equal(run(F, 'provedorDe("fish:eb81775a43bc469dafda02de59d13cb7")'), 'fish');
  assert.equal(run(F, 'provedorDe("fish:")'), 'fish');
  assert.equal(run(F, 'provedorDe("pt-BR-AntonioNeural")'), 'edge');
  assert.equal(run(F, 'provedorDe(undefined)'), 'edge');
  assert.equal(run(F, 'seloVoz("fish:")'), 'Fish');
  assert.equal(run(F, 'seloVoz("pt-BR-AntonioNeural")'), 'Microsoft');
  assert.equal(run(F, 'rotuloVoz("fish:eb81775a43bc469dafda02de59d13cb7")'), 'Fish · Júlia');
  assert.equal(run(F, 'rotuloVoz("pt-BR-AntonioNeural")'), 'Microsoft · Antonio');
  assert.equal(run(F, 'rotuloVoz("fish:")'), 'Fish · Padrão do Fish');
  assert.equal(run(F, 'rotuloVoz(VOZ_PADRAO)'), 'Microsoft · Antonio', 'a voz por omissão é Microsoft (Antonio)');
  assert.deepEqual(run(F, 'PROVEDORES_VOZ.map(p => p.id)'), ['fish', 'edge']);
  assert.equal(run(F, 'vozesDoProvedor("fish").length'), 7, '7 vozes Fish, na ordem atual');
  assert.deepEqual(
    run(F, 'vozesDoProvedor("fish").map(x => x.v)'),
    run(F, 'VOZES_TELA.filter(x => x.v.startsWith("fish:")).map(x => x.v)')
  );
  assert.deepEqual(run(F, 'vozesDoProvedor("edge").map(x => x.v)'), [
    'pt-BR-AntonioNeural',
    'pt-BR-FranciscaNeural',
    'pt-BR-ThalitaMultilingualNeural',
    'pt-PT-RaquelNeural',
    'pt-PT-DuarteNeural'
  ]);
});

test('vídeo: escolhaVoz em dois níveis — provedores primeiro, depois só as vozes dele', () => {
  // V é trocado só neste teste e restaurado no fim (os testes dividem o mesmo F)
  vmApp('globalThis._vsalvo = _video.get()', F);
  try {
    vmApp('_video.set({o:{}, fase:"pedido", mais:"voz"})', F);
    const nivel1 = run(F, 'escolhaVoz("pt-BR-AntonioNeural")');
    assert.match(nivel1, /Fish Audio/, 'primeiro nível mostra o provedor Fish');
    assert.match(nivel1, /Microsoft/, 'primeiro nível mostra o provedor Microsoft');
    assert.match(nivel1, /7 vozes/, 'o cartão do Fish diz quantas vozes tem');
    assert.match(nivel1, /Microsoft · Antonio/, 'a voz atual leva o provedor por extenso');
    assert.doesNotMatch(nivel1, /Júlia/, 'nenhuma voz no primeiro nível');
    assert.doesNotMatch(nivel1, /Francisca/, 'nenhuma voz no primeiro nível');
    vmApp('_video.set({..._video.get(), maisVoz:"fish"})', F);
    const nivel2 = run(F, 'escolhaVoz("pt-BR-AntonioNeural")');
    assert.match(nivel2, /Fish · Júlia/, 'segundo nível mostra as vozes do Fish com provedor');
    assert.match(nivel2, /Fish · Curiosidades/, 'segundo nível mostra as vozes do Fish com provedor');
    assert.match(nivel2, /Provedores/, 'botão de voltar aos provedores');
    assert.doesNotMatch(nivel2, /Francisca/, 'nenhuma voz do Edge no nível do Fish');
    assert.doesNotMatch(nivel2, /Thalita/, 'nenhuma voz do Edge no nível do Fish');
    vmApp('_video.set({..._video.get(), maisVoz:"edge"})', F);
    const nivel2e = run(F, 'escolhaVoz("fish:eb81775a43bc469dafda02de59d13cb7")');
    assert.match(nivel2e, /Microsoft · Antonio/, 'nível da Microsoft mostra as vozes do Edge com provedor');
    assert.match(nivel2e, /Microsoft · Francisca/, 'nível da Microsoft mostra as vozes do Edge com provedor');
    assert.doesNotMatch(nivel2e, /Curiosidades/, 'nenhuma voz do Fish no nível da Microsoft');
    assert.doesNotMatch(nivel2e, /Adam/, 'nenhuma voz do Fish no nível da Microsoft');
  } finally {
    vmApp('_video.set(globalThis._vsalvo)', F);
  }
});

test('vídeo: escolher a voz recolhe o menu — fica só o chip da voz escolhida', () => {
  // O clique na voz (handler 'op', g='voz') zera V.maisVoz e fecha V.mais; aqui confere-se o
  // desenho nesse estado: só o chip com o selo, sem cartões de provedor nem lista de vozes.
  vmApp('globalThis._vsalvo = _video.get()', F);
  try {
    vmApp('_video.set({o:{voz:"fish:eb81775a43bc469dafda02de59d13cb7"}, fase:"pedido", mais:"voz", maisVoz:"fish"})', F);
    const aberto = run(F, 'escolhaVoz("fish:eb81775a43bc469dafda02de59d13cb7")');
    assert.match(aberto, /Fish · Júlia/, 'menu aberto no Fish mostra a Júlia');
    assert.match(aberto, /Provedores/, 'menu aberto mostra o botão de voltar');
    vmApp('_video.set({..._video.get(), mais:null, maisVoz:null})', F);
    const recolhido = run(F, 'escolhaVoz("fish:eb81775a43bc469dafda02de59d13cb7")');
    assert.match(recolhido, /Fish · Júlia/, 'recolhido mostra só a voz escolhida, com o provedor');
    assert.doesNotMatch(recolhido, /Provedores/, 'recolhido não mostra o botão de voltar');
    assert.doesNotMatch(recolhido, /data-v="vozprov"/, 'recolhido não mostra o cartão de provedor');
    assert.doesNotMatch(recolhido, /Curiosidades/, 'recolhido não mostra as outras vozes');
    assert.doesNotMatch(recolhido, /Francisca/, 'recolhido não mostra vozes do outro provedor');
  } finally {
    vmApp('_video.set(globalThis._vsalvo)', F);
  }
});

test('mídia: escolher a voz recolhe o seletor — fica só o chip da voz escolhida', () => {
  // V é trocado só neste teste e restaurado no fim (os testes dividem o mesmo F)
  vmApp('globalThis._mvoz = _midia.get()', F);
  try {
    vmApp('_midia.set({voz:"pt-BR-AntonioNeural", aberto:true, prov:"fish"})', F);
    const aberto = run(F, '_midia.telaVoz()');
    assert.match(aberto, /Fish · Júlia/, 'aberto no Fish mostra as vozes dele');
    assert.match(aberto, /Provedores/, 'aberto mostra o botão de voltar');
    // depois do clique na voz: voz trocada, prov zerado e menu fechado
    vmApp('_midia.set({voz:"fish:eb81775a43bc469dafda02de59d13cb7", aberto:false, prov:null})', F);
    const recolhido = run(F, '_midia.telaVoz()');
    assert.match(recolhido, /Fish · Júlia/, 'recolhido mostra só a voz escolhida, com o provedor');
    assert.doesNotMatch(recolhido, /Provedores/, 'recolhido não mostra o botão de voltar');
    assert.doesNotMatch(recolhido, /data-m="vozprov"/, 'recolhido não mostra o cartão de provedor');
    assert.doesNotMatch(recolhido, /Curiosidades/, 'recolhido não mostra as outras vozes');
    assert.doesNotMatch(recolhido, /Francisca/, 'recolhido não mostra vozes do outro provedor');
    // reabrir volta ao nível dos provedores, com o provedor da voz corrente marcado como atual
    vmApp('_midia.set({voz:"fish:eb81775a43bc469dafda02de59d13cb7", aberto:true, prov:null})', F);
    const nivel1 = run(F, '_midia.telaVoz()');
    assert.match(nivel1, /Fish Audio/, 'reaberto mostra o provedor Fish');
    assert.match(nivel1, /Microsoft/, 'reaberto mostra o provedor Microsoft');
    assert.match(nivel1, /atual: Fish · Júlia/, 'o provedor da voz corrente leva a voz atual');
    assert.doesNotMatch(nivel1, /Curiosidades/, 'nenhuma voz no primeiro nível');
    assert.doesNotMatch(nivel1, /Francisca/, 'nenhuma voz no primeiro nível');
  } finally {
    vmApp('_midia.set(globalThis._mvoz)', F);
  }
});

test('vídeo: "som" da IA vira somBusca (só com Sons de ambiente ligado, até 3); som válido volta numa correção', () => {
  const som = {
    url: 'https://cdn.freesound.org/previews/1/1_2-hq.mp3',
    pagina: 'https://freesound.org/people/j/sounds/1/',
    autor: 'j',
    licenca: 'CC0'
  };
  F.__m = {
    titulo: 'T',
    dados: [],
    cenas: [
      { tipo: 'texto', texto: 'a', narracao: 'a', som: ' heavy rain ' },
      { tipo: 'texto', texto: 'b', narracao: 'b', som },
      { tipo: 'texto', texto: 'c', narracao: 'c', som: 'x', somArquivo: 'som-9.mp3' },
      { tipo: 'texto', texto: 'd', narracao: 'd', som: 'y' },
      { tipo: 'texto', texto: 'e', narracao: 'e', som: 'z' }
    ]
  };
  let p = run(F, 'completa(__m,{formato:"vertical",voz:"v",sons:"ia"})');
  assert.equal(p.cenas[0].somBusca, 'heavy rain');
  assert.deepEqual(p.cenas[1].som, som);
  assert.equal(p.cenas[2].somBusca, 'x');
  assert.equal(p.cenas[2].somArquivo, undefined, 'o nome do arquivo é o app que põe');
  assert.equal(p.cenas[3].somBusca, 'y');
  assert.equal(p.cenas[4].somBusca, undefined, 'no máximo 3 termos');
  p = run(F, 'completa(__m,{formato:"vertical",voz:"v"})');
  assert.ok(
    p.cenas.every(c => c.somBusca === undefined && c.som === undefined),
    'sem a opção, sem sons'
  );
});

/* ---------- 1.10.0: storyboard e mapa de municípios ---------- */
test('storyboard: lê os tempos do texto do Release e liga cada foto ao arquivo; o proxy deixa apagar storyboard-*', () => {
  const url = n => 'https://github.com/eu/meus-videos/releases/download/storyboard-a-3/' + n;
  F.__m = {
    tag_name: 'storyboard-a-3',
    body:
      'Storyboard de **A**.\n\n<!-- storyboard:' +
      JSON.stringify([
        { n: 1, tipo: 'titulo', arquivo: 'cena-01.jpg', inicio: 0, fim: 3.2 },
        { n: 2, tipo: 'numero', arquivo: 'cena-02.jpg', inicio: 3.2, fim: 7 },
        { n: 3, tipo: 'fontes', arquivo: 'fontes.jpg', inicio: 7, fim: 12 }
      ]) +
      ' -->\n',
    assets: ['cena-01.jpg', 'fontes.jpg', 'narracao.mp3'].map(n => ({
      name: n,
      browser_download_url: url(n)
    }))
  };
  const l = run(F, 'storyboardDoRelease(__m)');
  assert.deepEqual(
    l.map(q => [q.n, q.tipo, q.inicio, q.fim, q.url]),
    [
      [1, 'titulo', 0, 3.2, url('cena-01.jpg')],
      [3, 'fontes', 7, 12, url('fontes.jpg')]
    ],
    'a foto que não veio (cena 2) fica de fora'
  );
  assert.equal(run(F, 'storyboardDoRelease({body:"<!-- storyboard:[x -->",assets:[]}).length'), 0);
  assert.ok(P.ghPermitido('DELETE', 'repos/eu/meus-videos/git/refs/tags/storyboard-a-3'));
});
test('mapa de municípios: código IBGE de 7 dígitos, um estado só (mesma regra do meus-videos)', () => {
  assert.equal(run(F, 'ufDoMunicipio(2304400)'), 'CE');
  assert.equal(run(F, 'ufDoMunicipio("9904400")'), null);
  const d = (id, mun) => ({
    id,
    rotulo: id,
    mun,
    valor: 1000,
    unidade: 'habitantes',
    fonte: 'IBGE',
    url: 'https://servicodados.ibge.gov.br/x',
    data: '2022'
  });
  F.__m = dados => ({
    versao: 1,
    formato: 'vertical',
    titulo: 'T',
    dados,
    cenas: [{ tipo: 'mapa', titulo: 'M', dados: dados.map(x => x.id), narracao: 'As cidades.' }]
  });
  assert.deepEqual(
    run(F, 'validaPedido(__m(' + JSON.stringify([d('a', 2304400), d('b', 2303709)]) + ')).erros'),
    []
  );
  assert.match(
    run(
      F,
      'validaPedido(__m(' + JSON.stringify([d('a', 2304400), d('b', 3550308)]) + ')).erros'
    ).join(' '),
    /um estado só/
  );
});

/* ---------- 1.11.0: minhas skills (repositório central) ---------- */
test('minhas skills: pedido de leitura (```skill), caminho area/nome.md e card de skill nova em qualquer modo', () => {
  assert.deepEqual(
    run(
      F,
      'parseSkillLer("Vou ler.\\n```skill\\njogos/threejs-3d.md\\n- skill:design/paleta.md\\n```")'
    ),
    ['jogos/threejs-3d.md', 'design/paleta.md']
  );
  assert.equal(
    run(F, 'parseSkillLer("```skill-nova:jogos/a.md\\nx\\n```\\n```skill\\njogos/b.md\\n```")'),
    null
  );
  assert.equal(run(F, 'parseSkillLer("sem pedido")'), null);
  assert.ok(run(F, 'caminhoValido("jogos/plataforma-2d.md")'));
  for (const p of ['Jogos/a.md', 'jogos/sub/a.md', '../a.md', 'jogos/a.txt', 'a.md'])
    assert.ok(!run(F, `caminhoValido(${JSON.stringify(p)})`), p);
  for (const livre of [false, true]) {
    run(F, 'free=' + livre);
    F.__m =
      'Pronto:\n```skill-nova:jogos/plataforma.md\n---\nnome: plataforma\ndescricao: jogos de plataforma\n---\n1. Pulo com gravidade.\n```\n```skill\njogos/threejs-3d.md\n```';
    const h = run(F, 'markdownParaHtml(__m,"9")');
    assert.match(h, /data-a="skillsalva" data-k="9_0"/, 'livre=' + livre);
    assert.match(h, /A IA pediu para ler 1 skill/);
    assert.equal(run(F, 'cards["9_0"].skill'), 'jogos/plataforma.md');
    assert.match(run(F, 'cards["9_0"].code'), /^---\nnome: plataforma/);
  }
  run(F, 'free=false');
  F.__m = '```skill-nova:Jogos/../x.md\nabc\n```';
  assert.doesNotMatch(
    run(F, 'markdownParaHtml(__m,"8")'),
    /skillsalva/,
    'caminho inválido não tem botão de salvar'
  );
});
test('estilo de direção: o texto da skill vai no fim das regras de direção do roteiro', () => {
  const t = run(
    F,
    'direcaoTxt({duracao:60, estiloTxt:"Ritmo rápido e gancho forte."}).join("\\n")'
  );
  assert.match(t, /ESTILO DE DIREÇÃO escolhido pelo usuário[\s\S]*Ritmo rápido e gancho forte\./);
  assert.doesNotMatch(run(F, 'direcaoTxt({duracao:60}).join("\\n")'), /ESTILO DE DIREÇÃO/);
});

/* ---------- 1.12.0: cena animação (código da IA) ---------- */
test('animação: as regras do código são as mesmas do meus-videos; a instrução só vai com a opção ligada', () => {
  assert.deepEqual(
    run(
      F,
      'checaCodigo("const k = mola(5); return h(\\"svg\\", {width: L}, ...faixa(3).map(i => h(\\"circle\\", {r: 10 * k, fill: pega(cor.barras, i)})))")'
    ),
    []
  );
  for (const [c, re] of [
    ['for (;;) {} return h("div")', /laços/],
    ['return (x => 1).constructor', /constructor/],
    ['return lista[0]', /colchetes/],
    ['return fetch("x")', /fetch/]
  ])
    assert.match(run(F, 'checaCodigo(' + JSON.stringify(c) + ').join(" ")'), re, c);
  assert.match(
    run(F, 'direcaoTxt({duracao:60, animacoes:true}).join("\\n")'),
    /CENA ANIMAÇÃO[\s\S]*PROIBIDO/
  );
  assert.doesNotMatch(run(F, 'direcaoTxt({duracao:60}).join("\\n")'), /CENA ANIMAÇÃO/);
  F.__m = {
    tag_name: 'storyboard-a-1',
    body: '<!-- storyboard:[{"n":1,"tipo":"texto","arquivo":"cena-01.jpg","inicio":0,"fim":3,"aviso":"não devolveu um desenho"}] -->',
    assets: [{ name: 'cena-01.jpg', browser_download_url: 'https://github.com/x/cena-01.jpg' }]
  };
  assert.equal(run(F, 'storyboardDoRelease(__m)[0].aviso'), 'não devolveu um desenho');
});

test('IA personalizada: endereço do site (openai.com, claude.ai…) vira o endereço da API; sem https ganha https', () => {
  assert.equal(
    run(F, 'fixAddr("openai","openai.com")'),
    'https://api.openai.com/v1/chat/completions'
  );
  assert.equal(
    run(F, 'fixAddr("openai","https://www.openai.com/")'),
    'https://api.openai.com/v1/chat/completions'
  );
  assert.equal(run(F, 'fixAddr("anthropic","claude.ai")'), 'https://api.anthropic.com/v1/messages');
  assert.equal(
    run(F, 'fixAddr("openai","api.deepseek.com")'),
    'https://api.deepseek.com/chat/completions'
  );
  assert.equal(
    run(F, 'fixAddr("openai","https://api.groq.com/openai/v1")'),
    'https://api.groq.com/openai/v1/chat/completions'
  );
});

test('GitHub: os erros mais comuns ganham uma explicação em português (token errado, sem permissão, limite)', () => {
  assert.match(
    run(F, 'dicaGitHub(401,"Bad credentials")'),
    /token do GitHub está errado.*GITHUB_TOKEN/
  );
  assert.match(
    run(F, 'dicaGitHub(403,"Resource not accessible by personal access token")'),
    /não tem permissão/
  );
  assert.match(run(F, 'dicaGitHub(403,"API rate limit exceeded for user")'), /limite de pedidos/);
  assert.equal(run(F, 'dicaGitHub(404,"Not Found")'), '');
  assert.equal(run(F, 'dicaGitHub(422,"Reference already exists")'), '');
});

test('refsDe: resolve dependências relativas, ../, query strings e ignora endereços externos', () => {
  assert.deepEqual(
    run(F, `refsDe('<link href="./css/app.css?v=2"><script src="../shared/game.js"></script><script src="https://cdn.test/x.js"></script><script src="/root.js"></script>', 'jogos/space/index.html')`),
    ['jogos/space/css/app.css', 'jogos/shared/game.js']
  );
});

/* ---------- Jogo Phaser: a prévia avisa e o teste de verdade é no GitHub Pages (previa.js, entrega-projeto.js) ---------- */
test('usaPhaser: reconhece Phaser por CDN, import e código; não confunde com outros jogos', () => {
  const sim = [
    '<script src="https://cdn.jsdelivr.net/npm/phaser@4.2.1/dist/phaser.min.js"></script>',
    '<script src="https://unpkg.com/phaser@4/dist/phaser.js"></script>',
    'import Phaser from "phaser";',
    'const jogo = new Phaser.Game({ type: Phaser.AUTO });',
    'class Fase extends Phaser.Scene {}'
  ];
  const nao = [
    '<script src="https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js"></script>',
    'const c = canvas.getContext("2d"); // jogo de nave, sem phaser',
    'body{}'
  ];
  for (const c of sim)
    assert.equal(run(F, `usaPhaser([{path:"a.js",code:${JSON.stringify(c)}}])`), true, c);
  for (const c of nao)
    assert.equal(run(F, `usaPhaser([{path:"a.js",code:${JSON.stringify(c)}}])`), false, c);
  assert.equal(run(F, 'usaPhaser([{path:"a.png"}])'), false);
});
test('Phaser: identifica recursos locais de imagem, áudio, mapas e CSS relativos à pasta do jogo', () => {
  const arquivos = [
    { path: 'jogo/index.html', code: '<img src="assets/logo.png">' },
    { path: 'jogo/css/style.css', code: 'body{background:url("../assets/fundo.webp")}' },
    { path: 'jogo/game.js', code: "this.load.image('hero','assets/hero.png');this.load.audio('bgm',['assets/bgm.ogg']);this.load.tilemapTiledJSON('map','maps/level.json');" }
  ];
  assert.deepEqual(
    run(F, `refsAssetsDe(${JSON.stringify(arquivos)}, 'jogo/index.html')`),
    ['jogo/assets/logo.png', 'jogo/assets/fundo.webp', 'jogo/assets/hero.png', 'jogo/assets/bgm.ogg', 'jogo/maps/level.json']
  );
});
test('Phaser: a prévia mantém o mapa de recursos dentro do iframe e não usa srcdoc', () => {
  const doc = run(F, 'previewDoc([{path:"jogo/index.html",code:"<html><head></head><body></body></html>"}],"jogo/index.html")');
  assert.match(doc, /<!--PC_ASSETS-->/);
  assert.match(doc, /XMLHttpRequest\.prototype\.open/);
  assert.match(doc, /pocketcode\.invalid/);
  assert.doesNotMatch(doc, /srcdoc\s*=/);
});
test('Phaser: a prévia tem o aviso com o link do GitHub Pages e o envio chama phaserNoSite (commit, PR e projeto)', () => {
  assert.match(ler('index.html'), /id="pvph"[^]*id="pvphu"/);
  assert.match(ler('js/previa.js'), /\$\('#pvph'\)\.classList\.toggle\('on', ph\)/);
  const cp = ler('js/commit-pr.js'),
    ep = ler('js/entrega-projeto.js');
  assert.equal((cp.match(/phaserNoSite\(/g) || []).length, 2);
  assert.equal((ep.match(/phaserNoSite\(files, k, \{/g) || []).length, 2);
  // a pergunta de ativar o Pages nunca aparece no envio automático (modo Até terminar)
  assert.match(ep, /!op\.auto &&\s*!phaserPerguntou\.has\(repo\)/);
  assert.match(ep, /verificaDependenciasPublicacao/);
  assert.match(ep, /refsAssetsDe/);
  assert.match(ep, /refsDe/);
  assert.match(ep, /Caminhos montados dinamicamente precisam de conferência manual/);
});

/* ---------- Cabeçalho das skills em YAML válido (o GitHub mostra "Error in user YAML" com ": " sem aspas) ---------- */
test('skills: descrição com ": " vai entre aspas ao salvar e volta sem aspas ao ler', () => {
  assert.equal(run(F, 'yamlTexto("Jogos 2D simples")'), 'Jogos 2D simples');
  assert.equal(
    run(F, 'yamlTexto("Estilo (TikTok): gancho forte")'),
    '"Estilo (TikTok): gancho forte"'
  );
  assert.equal(run(F, `yamlTexto('Diz "oi": sempre')`), '"Diz \\"oi\\": sempre"');
  assert.equal(run(F, 'yamlTexto("- começa com traço")'), '"- começa com traço"');
  assert.equal(run(F, `desaspa('"Diz \\\\"oi\\\\": sempre"')`), 'Diz "oi": sempre');
  assert.equal(run(F, `desaspa("'it''s'")`), "it's");
  const h = run(
    F,
    'cabecalhoSkill(".pocketcode/skills/x.md", "---\\nnome: x\\ndescricao: \\"Ritmo: rápido\\"\\n---\\ntexto")'
  );
  assert.equal(h.descricao, 'Ritmo: rápido');
});
test('skills: consertaCabecalho põe aspas só onde precisa e não mexe no resto do arquivo', () => {
  const antes =
    '---\nnome: tiktok\ndescricao: Estilo viral: gancho forte\n---\n\nPasso 1: abrir com pergunta\n';
  assert.equal(
    run(F, `consertaCabecalho(${JSON.stringify(antes)})`),
    '---\nnome: tiktok\ndescricao: "Estilo viral: gancho forte"\n---\n\nPasso 1: abrir com pergunta\n'
  );
  const ok = '---\nnome: a\ndescricao: "já: com aspas"\n---\nx';
  assert.equal(run(F, `consertaCabecalho(${JSON.stringify(ok)})`), ok);
  // as skills que vêm com o app já estão certas
  for (const [p, t] of Object.entries(run(F, 'SKILLS_INICIAIS')))
    assert.equal(run(F, `consertaCabecalho(${JSON.stringify(t)})`), t, p);
});

test('modelos: estimativa de cota pelo nome e ordem (menos cota primeiro, depois não responderam, por último pago/sem cota)', () => {
  const pf0 = run(F, 'JSON.stringify(prefs)');
  try {
    vmApp('prefs.ok={zz:["@cf/openai/gpt-oss-120b","@cf/qwen/qwen3-30b-a3b-fp8","x/modelo-mini","@cf/meta/llama-3.3-70b-instruct-fp8-fast"]};prefs.ms={};prefs.cota={zz:["x/sem-cota"]};prefs.falha={zz:{"x/quebrado":"servidor"}};prefs.zero={};delete prefs.ordemModelos', F);
    const peso = m => run(F, `pesoCota(${JSON.stringify(m)})`);
    assert.equal(peso('@cf/meta/llama-3.1-8b-instruct'), 8);
    assert.equal(peso('@cf/qwen/qwen3-30b-a3b-fp8'), 3, 'MoE: conta só os parâmetros ativos (a3b)');
    assert.equal(peso('@cf/meta/llama-4-scout-17b-16e-instruct'), 17);
    assert.equal(peso('@cf/openai/gpt-oss-120b'), 180, 'modelo que pensa: x1,5');
    assert.equal(peso('gemini-2.5-flash-lite'), 2);
    assert.equal(peso('gemini-2.5-flash'), 8);
    assert.equal(peso('claude-opus'), 100);
    assert.equal(peso('qualquer-coisa'), 30);
    assert.equal(run(F, 'classeCota("x/modelo-mini")'), 'leve');
    assert.equal(run(F, 'classeCota("@cf/qwen/qwen2.5-coder-32b-instruct")'), 'média');
    assert.equal(run(F, 'classeCota("@cf/meta/llama-3.3-70b-instruct-fp8-fast")'), 'alta');
    const L = JSON.stringify(['x/sem-cota', '@cf/openai/gpt-oss-120b', 'x/quebrado', 'x/novo-70b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'x/modelo-mini', '@cf/qwen/qwen3-30b-a3b-fp8', 'x/pago-8b']);
    const inf = JSON.stringify({ 'x/pago-8b': { g: 0 } });
    assert.deepEqual(run(F, `separa("zz",${L},${inf},"").vis`), [
      '@cf/qwen/qwen3-30b-a3b-fp8',
      'x/modelo-mini',
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/openai/gpt-oss-120b',
      'x/novo-70b',
      'x/quebrado',
      'x/sem-cota',
      'x/pago-8b'
    ]);
    vmApp('prefs.ordemModelos="mais"', F);
    assert.deepEqual(run(F, `separa("zz",${L},${inf},"").vis`).slice(0, 4), [
      '@cf/openai/gpt-oss-120b',
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      'x/modelo-mini',
      '@cf/qwen/qwen3-30b-a3b-fp8'
    ]);
    assert.equal(run(F, 'proximaOrdem()'), 'rapido');
  } finally {
    vmApp('Object.keys(prefs).forEach(k=>delete prefs[k]);Object.assign(prefs,' + pf0 + ')', F);
  }
});


/* ---------- Publicação segura de jogos em meus-apps ---------- */
test('jogos: reconhece Phaser e jogos Canvas/Three, sem classificar páginas comuns', () => {
  assert.equal(run(F, 'ehJogo([{path:"jogo.js",code:"const game = new Phaser.Game({});"}])'), true);
  assert.equal(run(F, 'ehJogo([{path:"game.js",code:"const c=canvas.getContext(\'2d\'); const player={}; let score=0;"}])'), true);
  assert.equal(run(F, 'ehJogo([{path:"main.js",code:"const scene = new THREE.Scene(); const player = {}; let score=0;"}])'), true);
  assert.equal(run(F, 'ehJogo([{path:"index.html",code:"<h1>Meu site</h1><p>Bem-vindo</p>"}])'), false);
  assert.equal(run(F, 'pastaSugeridaProjeto([{path:"corrida-neon/index.html",code:"<title>Corrida Neon</title>"}])'), 'corrida-neon');
  assert.equal(run(F, 'pastaSugeridaProjeto([{path:"index.html",code:"<title>Corrida Neon</title>"}])'), 'corrida-neon');
});
test('proxy GitHub: permite leitura de blobs para copiar recursos do jogo entre repositórios', () => {
  assert.equal(P.ghPermitido('GET', 'repos/eu/app/git/blobs/0123456789abcdef0123456789abcdef01234567'), true);
  assert.equal(P.ghPermitido('POST', 'repos/eu/app/git/blobs/0123456789abcdef0123456789abcdef01234567'), false);
});

/* ---------- Central de conectores: aprovações por projeto e gateway público controlado ---------- */
const kvConectoresFalso = () => {
  const dados = new Map();
  return {
    dados,
    async get(k) { return dados.get(k) ?? null; },
    async put(k, v) { dados.set(k, String(v)); },
    async delete(k) { dados.delete(k); },
    async list({ prefix = '' } = {}) {
      return { keys: [...dados.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) };
    }
  };
};
const reqCon = (path, method = 'GET', body, headers = {}) => new Request('https://pocket.test/api/' + path, {
  method,
  headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
test('conectores: catálogo é fechado e valida projeto, origem HTTPS e entrada do adaptador', () => {
  assert.deepEqual(Object.keys(CATALOGO), ['open-meteo', 'wikipedia', 'freesound']);
  assert.equal(CATALOGO.freesound.operacoes.buscar.publico, false);
  assert.equal(CATALOGO.wikipedia.operacoes.resumo.publico, true);
  assert.equal(slugOk('meu-jogo-2026'), true);
  assert.equal(slugOk('../outro'), false);
  assert.equal(slugOk('x'), false);
  assert.equal(origemOk('https://meu-jogo.pages.dev'), true);
  for (const o of ['http://meu-jogo.pages.dev', 'https://meu-jogo.pages.dev/', 'https://user:pass@meu-jogo.pages.dev', 'https://meu-jogo.pages.dev.evil.test/path'])
    assert.equal(origemOk(o), false, o);
  assert.deepEqual(validaEntrada('open-meteo', 'previsao', { latitude: -3.7, longitude: -38.5, dias: 2 }), { latitude: -3.7, longitude: -38.5, dias: 2 });
  assert.equal(validaEntrada('open-meteo', 'previsao', { latitude: 91, longitude: 0 }), null);
  assert.equal(validaEntrada('outro', 'previsao', { latitude: 0, longitude: 0 }), null);
  assert.equal(validaEntrada('open-meteo', 'previsao', { latitude: 0, longitude: 0, dias: 8 }), null);
  assert.deepEqual(validaEntrada('freesound', 'buscar', { q: ' chuva ', pagina: 2 }), { q: 'chuva', pagina: 2 });
  assert.deepEqual(validaEntrada('freesound', 'buscar', { q: 'mar' }), { q: 'mar', pagina: 1 });
  assert.equal(validaEntrada('freesound', 'buscar', { q: '' }), null);
  assert.equal(validaEntrada('freesound', 'buscar', { q: 'x'.repeat(101) }), null);
  assert.equal(validaEntrada('freesound', 'buscar', { q: 'mar', pagina: 0 }), null);
  assert.equal(validaEntrada('freesound', 'buscar', { q: 'mar', pagina: 21 }), null);
  assert.equal(validaEntrada('freesound', 'buscar', { q: 'mar', extra: 1 }), null);
  assert.equal(validaEntrada('freesound', 'previsao', { q: 'mar' }), null);
  assert.equal(validaEntrada('open-meteo', 'buscar', { q: 'mar' }), null);
  assert.deepEqual(validaEntrada('wikipedia', 'resumo', { titulo: ' São Paulo ' }), { titulo: 'São Paulo' });
  assert.equal(validaEntrada('wikipedia', 'resumo', { titulo: '' }), null);
  assert.equal(validaEntrada('wikipedia', 'resumo', { titulo: 'x'.repeat(201) }), null);
  assert.equal(validaEntrada('wikipedia', 'resumo', { titulo: 'Brasil', extra: 1 }), null);
  assert.equal(validaEntrada('wikipedia', 'buscar', { titulo: 'Brasil' }), null);
  assert.equal(validaEntrada('open-meteo', 'resumo', { titulo: 'Brasil' }), null);
});
test('conectores: sem KV não aprova nem executa; aprovação é explícita e pode ser revogada', async () => {
  assert.equal((await rotaConectores('conectores', reqCon('conectores'), {})).status, 503);
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
  let r = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: ['https://meu-jogo.pages.dev']
  }), env);
  assert.equal(r.status, 200);
  let j = await r.json();
  assert.equal(j.grant.publico, true);
  r = await rotaConectores('conectores', reqCon('conectores'), env);
  j = await r.json();
  assert.equal(j.grants.length, 1);
  assert.equal(j.grants[0].projeto, 'meu-jogo');
  r = await rotaConectores('conectores/revogar', reqCon('conectores/revogar', 'POST', { projeto: 'meu-jogo', conector: 'open-meteo' }), env);
  assert.equal(r.status, 200);
  assert.equal(await kv.get('grant:meu-jogo:open-meteo'), null);
});
test('conectores: uso público exige aprovação, origem exata e não aceita parâmetros fora do contrato', async () => {
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
  const origin = 'https://meu-jogo.pages.dev';
  const aprovacao = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: [origin]
  }), env);
  const token = (await aprovacao.json()).token;
  let r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar?projeto=meu-jogo&conector=open-meteo', 'OPTIONS', undefined, { Origin: 'https://outro.pages.dev' }), env);
  assert.equal(r.status, 403);
  r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar?projeto=meu-jogo&conector=open-meteo', 'OPTIONS', undefined, { Origin: origin }), env);
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), origin);
  r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao', entrada: { latitude: 91, longitude: 0 }
  }, { Origin: origin, 'CF-Connecting-IP': '192.0.2.10', 'X-PocketCode-Token': token }), env);
  assert.equal(r.status, 400);
  r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao', entrada: { latitude: 0, longitude: 0 }
  }, { Origin: 'https://outro.pages.dev', 'CF-Connecting-IP': '192.0.2.10', 'X-PocketCode-Token': token }), env);
  assert.equal(r.status, 403);
});
test('conectores: adaptador Open-Meteo usa host fixo, GET, timeout e não segue redirecionamento', async () => {
  const original = globalThis.fetch;
  let chamada;
  globalThis.fetch = async (url, options) => {
    chamada = { url: String(url), options };
    return new Response(JSON.stringify({
      latitude: -3.7, longitude: -38.5, timezone: 'America/Fortaleza',
      current: { temperature_2m: 28 }, current_units: { temperature_2m: '°C' },
      daily: { time: ['2026-12-04'], temperature_2m_max: [30] }, daily_units: { temperature_2m_max: '°C' }
    }), { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const kv = kvConectoresFalso(), env = { CONNECTORS: kv }, origin = 'https://meu-jogo.pages.dev';
    const aprovacao = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: [origin]
    }), env);
    const token = (await aprovacao.json()).token;
    const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao', entrada: { latitude: -3.7, longitude: -38.5, dias: 1 }
    }, { Origin: origin, 'CF-Connecting-IP': '192.0.2.10', 'X-PocketCode-Token': token }), env);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.metadados.conector, 'open-meteo');
    assert.ok(chamada.url.startsWith('https://api.open-meteo.com/v1/forecast?'));
    assert.equal(chamada.options.method, 'GET');
    assert.equal(chamada.options.redirect, 'manual');
    assert.ok(chamada.options.signal);
    assert.equal(JSON.stringify(j).includes('api.open-meteo.com'), false);
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: Freesound é somente privado — aprovação pública é recusada e a rota pública recusa', async () => {
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv, FREESOUND_API_KEY: 'fs-teste' };
  let r = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'freesound', operacoes: ['buscar'], publico: true, origens: ['https://meu-jogo.pages.dev']
  }), env);
  assert.equal(r.status, 403);
  r = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'freesound', operacoes: ['buscar'], publico: false, origens: []
  }), env);
  assert.equal(r.status, 200);
  r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto: 'meu-jogo', conector: 'freesound', operacao: 'buscar', entrada: { q: 'chuva' }
  }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': '192.0.2.10' }), env);
  assert.equal(r.status, 403);
  assert.notEqual(await kv.get('grant:meu-jogo:freesound'), null);
});

test('conectores: adaptador Freesound usa host fixo, chave no servidor e normaliza a resposta', async () => {
  const original = globalThis.fetch;
  let chamada;
  globalThis.fetch = async (url, options) => {
    chamada = { url: String(url), options };
    return new Response(JSON.stringify({
      count: 3, next: 'https://freesound.org/apiv2/search/text/?page=2',
      results: [
        { id: 1, name: 'Chuva leve', username: 'autor1', license: 'https://creativecommons.org/publicdomain/zero/1.0/', duration: 5, previews: { 'preview-hq-mp3': 'https://cdn.freesound.org/previews/1/123_456-hq.mp3' }, url: 'https://freesound.org/people/autor1/sounds/1/' },
        { id: 2, name: 'Som comercial', username: 'autor2', license: 'https://creativecommons.org/licenses/by-nc/4.0/', duration: 5, previews: { 'preview-hq-mp3': 'https://cdn.freesound.org/previews/2/789_012-hq.mp3' }, url: 'https://freesound.org/people/autor2/sounds/2/' },
        { id: 3, name: 'Som longo', username: 'autor3', license: 'https://creativecommons.org/publicdomain/zero/1.0/', duration: 60, previews: { 'preview-hq-mp3': 'https://cdn.freesound.org/previews/3/345_678-hq.mp3' }, url: 'https://freesound.org/people/autor3/sounds/3/' }
      ]
    }), { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const kv = kvConectoresFalso(), env = { CONNECTORS: kv, FREESOUND_API_KEY: 'fs-teste' };
    await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
      projeto: 'meu-jogo', conector: 'freesound', operacoes: ['buscar'], publico: false, origens: []
    }), env);
    const r = await rotaConectores('conectores/executar', reqCon('conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'freesound', operacao: 'buscar', entrada: { q: 'chuva' }
    }), env);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.metadados.conector, 'freesound');
    assert.equal(j.dados.sons.length, 1);
    assert.equal(j.dados.sons[0].titulo, 'Chuva leve');
    assert.equal(j.dados.sons[0].licenca, 'CC0');
    assert.equal(j.dados.pagina, 1);
    assert.equal(j.dados.mais, true);
    assert.ok(chamada.url.startsWith('https://freesound.org/apiv2/search/text/?'));
    assert.equal(chamada.options.method, 'GET');
    assert.equal(chamada.options.redirect, 'manual');
    assert.ok(chamada.options.signal);
    assert.doesNotMatch(JSON.stringify(j), /fs-teste/);
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: Freesound sem segredo no servidor responde 501 sem executar nada', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('não deveria chamar o Freesound'); };
    const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
    await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
      projeto: 'meu-jogo', conector: 'freesound', operacoes: ['buscar'], publico: false, origens: []
    }), env);
    const r = await rotaConectores('conectores/executar', reqCon('conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'freesound', operacao: 'buscar', entrada: { q: 'chuva' }
    }), env);
    assert.equal(r.status, 501);
    assert.match(await r.text(), /FREESOUND_API_KEY/);
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: adaptador Wikipédia usa host fixo, GET e normaliza o resumo sem vazar campos', async () => {
  const original = globalThis.fetch;
  let chamada;
  globalThis.fetch = async (url, options) => {
    chamada = { url: String(url), options };
    return new Response(JSON.stringify({
      type: 'standard', title: 'Brasil', description: 'país na América do Sul',
      extract: 'O Brasil é o maior país da América do Sul.',
      content_urls: {
        desktop: { page: 'https://pt.wikipedia.org/wiki/Brasil' },
        mobile: { page: 'https://pt.m.wikipedia.org/wiki/Brasil' }
      },
      thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/brasil.jpg' },
      api_urls: { summary: 'https://pt.wikipedia.org/api/rest_v1/page/summary/Brasil' },
      extract_html: '<p>O Brasil é o maior país.</p>'
    }), { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const kv = kvConectoresFalso(), env = { CONNECTORS: kv }, origin = 'https://meu-jogo.pages.dev';
    const aprovacao = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
      projeto: 'meu-jogo', conector: 'wikipedia', operacoes: ['resumo'], publico: true, origens: [origin]
    }), env);
    assert.equal(aprovacao.status, 200);
    const token = (await aprovacao.json()).token;
    assert.match(token, /^pk_/);
    const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'wikipedia', operacao: 'resumo', entrada: { titulo: ' Brasil ' }
    }, { Origin: origin, 'CF-Connecting-IP': '192.0.2.10', 'X-PocketCode-Token': token }), env);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.metadados.conector, 'wikipedia');
    assert.deepEqual(j.dados, {
      titulo: 'Brasil',
      descricao: 'país na América do Sul',
      resumo: 'O Brasil é o maior país da América do Sul.',
      url: 'https://pt.wikipedia.org/wiki/Brasil',
      miniatura: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/brasil.jpg',
      desambiguacao: false
    });
    assert.ok(chamada.url.startsWith('https://pt.wikipedia.org/api/rest_v1/page/summary/Brasil'));
    assert.equal(chamada.options.method, 'GET');
    assert.equal(chamada.options.redirect, 'manual');
    assert.ok(chamada.options.signal);
    assert.doesNotMatch(JSON.stringify(j), /extract_html|api_urls|m\.wikipedia\.org/);
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: Wikipédia recusa redirecionamento externo, 404, limite e JSON inválido', async () => {
  const original = globalThis.fetch;
  const casos = [
    [new Response(null, { status: 302, headers: { Location: 'https://evil.test/' } }), 'redirecionamento_recusado', 502],
    [new Response('não existe', { status: 404, headers: { 'Content-Type': 'application/json' } }), 'nao_encontrado', 404],
    [new Response('limite', { status: 429, headers: { 'Content-Type': 'application/json' } }), 'limite_do_servico', 502],
    [new Response('falha', { status: 503, headers: { 'Content-Type': 'application/json' } }), 'servico_indisponivel', 502],
    [new Response('texto', { status: 200, headers: { 'Content-Type': 'text/plain' } }), 'resposta_invalida', 502],
    [new Response('{quebrado', { status: 200, headers: { 'Content-Type': 'application/json' } }), 'resposta_invalida', 502],
    [new Response('{"sem":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }), 'resposta_invalida', 502]
  ];
  try {
    for (const [resposta, erro, status] of casos) {
      globalThis.fetch = async () => resposta;
      const r = await executarWikipedia({ titulo: 'Brasil' });
      assert.equal(r.erro, erro);
      assert.equal(r.status, status);
    }
    /* Um redirecionamento para o mesmo host e caminho fixo (forma canônica do
       título) é seguido uma vez; o segundo redirecionamento é recusado. */
    let chamadas = 0;
    globalThis.fetch = async url => {
      chamadas++;
      if (chamadas === 1) return new Response(null, { status: 301, headers: { Location: 'https://pt.wikipedia.org/api/rest_v1/page/summary/Brasil' } });
      return new Response(JSON.stringify({ type: 'standard', title: 'Brasil', extract: 'Resumo.' }), { headers: { 'Content-Type': 'application/json' } });
    };
    const ok = await executarWikipedia({ titulo: 'brasil' });
    assert.equal(ok.dados.titulo, 'Brasil');
    assert.equal(ok.dados.resumo, 'Resumo.');
    assert.equal(chamadas, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: Freesound recusa redirecionamento, chave recusada, limite e JSON inválido', async () => {
  const original = globalThis.fetch;
  const env = { FREESOUND_API_KEY: 'fs-teste' };
  const casos = [
    [new Response(null, { status: 302, headers: { Location: 'https://evil.test/' } }), 'redirecionamento_recusado'],
    [new Response('nao', { status: 401, headers: { 'Content-Type': 'application/json' } }), 'chave_recusada'],
    [new Response('limite', { status: 429, headers: { 'Content-Type': 'application/json' } }), 'limite_do_servico'],
    [new Response('falha', { status: 503, headers: { 'Content-Type': 'application/json' } }), 'servico_indisponivel'],
    [new Response('texto', { status: 200, headers: { 'Content-Type': 'text/plain' } }), 'resposta_invalida'],
    [new Response('{quebrado', { status: 200, headers: { 'Content-Type': 'application/json' } }), 'resposta_invalida'],
    [new Response('{"sem":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }), 'resposta_invalida']
  ];
  try {
    for (const [resposta, erro] of casos) {
      globalThis.fetch = async () => resposta;
      const r = await executarFreesound({ q: 'chuva', pagina: 1 }, env);
      assert.equal(r.erro, erro);
      assert.equal(r.status, 502);
    }
    assert.deepEqual(await executarFreesound({ q: 'chuva', pagina: 1 }, {}), { erro: 'segredo_ausente', status: 501 });
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: painel de Ajustes oferece gestão e delega as ações ao módulo dedicado', () => {
  assert.match(ler('js/painel-apis.js'), /data-a="conectores"/);
  assert.match(ler('js/cliques.js'), /gerenciarConectores\(\)/);
  assert.match(ler('js/conectores-ui.js'), /Aprovar conector/);
  assert.match(ler('js/conectores-ui.js'), /Revogar conector/);
});


/* ---------- Projeto 2, Parte 4: testes de segurança, falhas externas e limites ---------- */
const grantConectorTeste = async (kv, extras = {}) => {
  const b = {
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'],
    publico: false, origens: [], ...extras
  };
  return rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', b), { CONNECTORS: kv });
};
const respostaMeteoTeste = () => new Response(JSON.stringify({
  latitude: -3.7, longitude: -38.5, timezone: 'America/Fortaleza',
  current: { temperature_2m: 28, campo_interno: 'nao-deve-sair' },
  current_units: { temperature_2m: '°C' },
  daily: { time: ['2026-12-04'], temperature_2m_max: [30] },
  daily_units: { temperature_2m_max: '°C' },
  segredo_interno: 'nao-deve-sair'
}), { headers: { 'Content-Type': 'application/json' } });
const executaPublicoTeste = (projeto, ip, entrada = { latitude: -3.7, longitude: -38.5 }) =>
  rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto, conector: 'open-meteo', operacao: 'previsao', entrada
  }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': ip, 'X-PocketCode-Token': tokenAtualTeste }), { CONNECTORS: kvAtualTeste });
let kvAtualTeste;
/* Passo 3: a aprovação pública gera o token de visitante; os testes guardam o token
   da concessão atual aqui e o enviam no cabeçalho, como um projeto publicado. */
let tokenAtualTeste = null;
const aprovaPublicoTokenTeste = async kv => {
  const r = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'],
    publico: true, origens: ['https://meu-jogo.pages.dev']
  }), { CONNECTORS: kv });
  assert.equal(r.status, 200);
  tokenAtualTeste = (await r.json()).token;
  assert.match(tokenAtualTeste, /^pk_/);
  return tokenAtualTeste;
};

test('Parte 4: aprovação rejeita campos extras, operações desconhecidas e origens inseguras', async () => {
  const kv = kvConectoresFalso();
  const casos = [
    { projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao', 'apagar'], publico: false, origens: [] },
    { projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: ['http://meu-jogo.pages.dev'] },
    { projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: [], extra: 'nao' },
    { projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: ['https://meu-jogo.pages.dev'], segredo: 'nao-guardar' }
  ];
  for (const body of casos) {
    const r = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', body), { CONNECTORS: kv });
    assert.equal(r.status, 400);
  }
  assert.equal(kv.dados.size, 0);
});

test('Parte 4: corpo JSON inválido ou acima de 8 KB é recusado sem gravar concessão', async () => {
  const kv = kvConectoresFalso();
  const invalido = new Request('https://pocket.test/api/conectores/aprovar', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{invalido'
  });
  assert.equal((await rotaConectores('conectores/aprovar', invalido, { CONNECTORS: kv })).status, 400);
  const grande = new Request('https://pocket.test/api/conectores/aprovar', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(9000)
  });
  assert.equal((await rotaConectores('conectores/aprovar', grande, { CONNECTORS: kv })).status, 400);
  assert.equal(kv.dados.size, 0);
});

test('Parte 4: adaptador recusa redirecionamento, erro HTTP, MIME incorreto e JSON inválido', async () => {
  const original = globalThis.fetch;
  const casos = [
    [new Response(null, { status: 302, headers: { Location: 'https://evil.test/' } }), 'redirecionamento_recusado'],
    [new Response('limite', { status: 429, headers: { 'Content-Type': 'application/json' } }), 'limite_do_servico'],
    [new Response('falha', { status: 503, headers: { 'Content-Type': 'application/json' } }), 'servico_indisponivel'],
    [new Response('texto', { status: 200, headers: { 'Content-Type': 'text/plain' } }), 'resposta_invalida'],
    [new Response('{quebrado', { status: 200, headers: { 'Content-Type': 'application/json' } }), 'resposta_invalida'],
    [new Response('{"unexpected":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }), 'resposta_invalida']
  ];
  try {
    for (const [resposta, erro] of casos) {
      globalThis.fetch = async () => resposta;
      const r = await executarOpenMeteo({ latitude: 0, longitude: 0, dias: 1 });
      assert.equal(r.erro, erro);
      assert.equal(r.status, 502);
    }
  } finally {
    globalThis.fetch = original;
  }
});

test('Parte 4: resposta externa acima de 100 KB é interrompida durante a leitura', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(' '.repeat(100001), {
      status: 200, headers: { 'Content-Type': 'application/json' }
    });
    const r = await executarOpenMeteo({ latitude: 0, longitude: 0, dias: 1 });
    assert.deepEqual(r, { erro: 'resposta_muito_grande', status: 502 });
  } finally {
    globalThis.fetch = original;
  }
});

test('Parte 4: falha de rede/timeout vira erro controlado e não vaza detalhes', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('segredo-do-servidor e stack interno'); };
    const kv = kvConectoresFalso();
    await grantConectorTeste(kv, { publico: false });
    const r = await rotaConectores('conectores/executar', reqCon('conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
      entrada: { latitude: 0, longitude: 0, dias: 1 }
    }), { CONNECTORS: kv });
    assert.equal(r.status, 502);
    const texto = await r.text();
    assert.match(texto, /não respondeu no tempo esperado/i);
    assert.doesNotMatch(texto, /segredo-do-servidor|stack interno/);
  } finally {
    globalThis.fetch = original;
  }
});

test('Parte 4: execução privada exige concessão e respeita a operação aprovada', async () => {
  const original = globalThis.fetch;
  const kv = kvConectoresFalso();
  await grantConectorTeste(kv, { publico: false });
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    const negada = await rotaConectores('conectores/executar', reqCon('conectores/executar', 'POST', {
      projeto: 'outro-projeto', conector: 'open-meteo', operacao: 'previsao',
      entrada: { latitude: 0, longitude: 0 }
    }), { CONNECTORS: kv });
    assert.equal(negada.status, 403);
    const operacao = await rotaConectores('conectores/executar', reqCon('conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'excluir',
      entrada: { latitude: 0, longitude: 0 }
    }), { CONNECTORS: kv });
    assert.equal(operacao.status, 403);
    const ok = await rotaConectores('conectores/executar', reqCon('conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
      entrada: { latitude: -3.7, longitude: -38.5, dias: 1 }
    }), { CONNECTORS: kv });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.ok, true);
    assert.doesNotMatch(JSON.stringify(body), /nao-deve-sair|segredo_interno/);
  } finally {
    globalThis.fetch = original;
  }
});

test('Parte 4: rota privada não autenticada é bloqueada pelo roteador real', async () => {
  const r = await onRequest({
    request: new Request('https://pocket.test/api/conectores'),
    env: { APP_PASSWORD: 'senha-de-teste', CONNECTORS: kvConectoresFalso() },
    params: { path: ['conectores'] }
  });
  assert.equal(r.status, 401);
});

test('Parte 4: endpoint público continua separado da autenticação do PocketCode e exige origem aprovada', async () => {
  const original = globalThis.fetch;
  const kv = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kv);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    const r = await onRequest({
      request: new Request('https://pocket.test/api/publico/conectores/executar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', Origin: 'https://meu-jogo.pages.dev',
          'CF-Connecting-IP': '192.0.2.30', 'X-PocketCode-Token': tokenAtualTeste
        },
        body: JSON.stringify({
          projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
          entrada: { latitude: 0, longitude: 0 }
        })
      }),
      env: { CONNECTORS: kv },
      params: { path: ['publico', 'conectores', 'executar'] }
    });
    assert.equal(r.status, 200);
    const negada = await onRequest({
      request: new Request('https://pocket.test/api/publico/conectores/executar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://falso.pages.dev' },
        body: JSON.stringify({
          projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
          entrada: { latitude: 0, longitude: 0 }
        })
      }),
      env: { CONNECTORS: kv },
      params: { path: ['publico', 'conectores', 'executar'] }
    });
    assert.equal(negada.status, 403);
  } finally {
    globalThis.fetch = original;
  }
});

test('Parte 4: cota de 10 chamadas por IP/hora é aplicada', async () => {
  const original = globalThis.fetch;
  kvAtualTeste = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kvAtualTeste);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    for (let i = 0; i < 10; i++) assert.equal((await executaPublicoTeste('meu-jogo', '192.0.2.40')).status, 200);
    assert.equal((await executaPublicoTeste('meu-jogo', '192.0.2.40')).status, 429);
  } finally {
    globalThis.fetch = original;
    tokenAtualTeste = null;
  }
});

test('Parte 4: cota de 20 chamadas por projeto/hora é aplicada entre IPs', async () => {
  const original = globalThis.fetch;
  kvAtualTeste = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kvAtualTeste);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    for (let i = 0; i < 20; i++) {
      const ip = '192.0.2.' + (50 + Math.floor(i / 7));
      assert.equal((await executaPublicoTeste('meu-jogo', ip)).status, 200);
    }
    assert.equal((await executaPublicoTeste('meu-jogo', '192.0.2.60')).status, 429);
  } finally {
    globalThis.fetch = original;
    kvAtualTeste = null;
    tokenAtualTeste = null;
  }
});

test('Parte 4: cota esgotada não consome o contador da outra dimensão', async () => {
  const kv = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kv);
  kv.dados.set('rate:project:meu-jogo', '20');
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('não deveria chamar a API'); };
    const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
      entrada: { latitude: 0, longitude: 0 }
    }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': '192.0.2.61', 'X-PocketCode-Token': tokenAtualTeste }), { CONNECTORS: kv });
    assert.equal(r.status, 429);
    assert.equal([...kv.dados.keys()].some(k => k.startsWith('rate:ip:meu-jogo:')), false);
  } finally {
    globalThis.fetch = original;
    tokenAtualTeste = null;
  }
});

test('Parte 4: falha no KV durante a verificação de cotas falha fechada com 503', async () => {
  const kv = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kv);
  const get = kv.get.bind(kv);
  kv.get = async key => {
    if (key.startsWith('rate:')) throw new Error('falha interna');
    return get(key);
  };
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('não deveria chamar a API'); };
    const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
      entrada: { latitude: 0, longitude: 0 }
    }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': '192.0.2.62', 'X-PocketCode-Token': tokenAtualTeste }), { CONNECTORS: kv });
    assert.equal(r.status, 503);
  } finally {
    globalThis.fetch = original;
    tokenAtualTeste = null;
  }
});

/* ---------- Central de conectores: limite público atômico (Durable Object, Passo 2) ---------- */
const armazenamentoDoFalso = estado => ({
  async get(k) { return estado[k] ?? undefined; },
  async put(k, v) { estado[k] = v; },
  async delete(k) { delete estado[k]; }
});
// Namespace falso que imita o runtime: um objeto por nome, um pedido por vez.
const doLimiteFalso = () => {
  const objetos = new Map();
  return {
    objetos,
    idFromName(nome) { return nome; },
    get(id) {
      if (!objetos.has(id)) objetos.set(id, { estado: {}, vez: Promise.resolve() });
      const obj = objetos.get(id);
      return {
        fetch: request => {
          const trabalho = obj.vez.then(() =>
            new LimiteConectores({ storage: armazenamentoDoFalso(obj.estado) }).fetch(request));
          obj.vez = trabalho.then(() => undefined, () => undefined);
          return trabalho;
        }
      };
    }
  };
};
const doLimiteFalha = () => ({
  idFromName(nome) { return nome; },
  get() { return { fetch: async () => { throw new Error('DO fora do ar'); } }; }
});
let doAtualTeste;
const executaPublicoDoTeste = (projeto, ip, entrada = { latitude: -3.7, longitude: -38.5 }) =>
  rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto, conector: 'open-meteo', operacao: 'previsao', entrada
  }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': ip, 'X-PocketCode-Token': tokenAtualTeste }), { CONNECTORS: kvAtualTeste, LIMITE_CONECTORES: doAtualTeste });

test('conectores: classe LimiteConectores aplica as duas cotas e reseta a janela de 1 h', async () => {
  const estado = {};
  const ctx = () => ({ storage: armazenamentoDoFalso(estado) });
  const consumir = async ipHash =>
    (await new LimiteConectores(ctx()).fetch(new Request('https://limite/consumir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ipHash })
    }))).json();
  const ip = 'a'.repeat(24);
  for (let i = 0; i < 10; i++) assert.equal((await consumir(ip)).permitido, true);
  assert.equal((await consumir(ip)).permitido, false);
  assert.equal((await consumir('b'.repeat(24))).permitido, true);
  const erro = await new LimiteConectores(ctx()).fetch(new Request('https://limite/consumir', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ipHash: 'curto' })
  }));
  assert.equal(erro.status, 400);
  estado.janela.inicio = Date.now() - 3600_001;
  const depois = await consumir(ip);
  assert.equal(depois.permitido, true);
  assert.equal(depois.totalProjeto, 1);
  assert.equal(depois.totalIp, 1);
});

test('conectores: gateway público usa o DO quando o binding existe (cotas 20/projeto e 10/IP)', async () => {
  const original = globalThis.fetch;
  kvAtualTeste = kvConectoresFalso();
  doAtualTeste = doLimiteFalso();
  await aprovaPublicoTokenTeste(kvAtualTeste);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    for (let i = 0; i < 10; i++) assert.equal((await executaPublicoDoTeste('meu-jogo', '192.0.2.40')).status, 200);
    assert.equal((await executaPublicoDoTeste('meu-jogo', '192.0.2.40')).status, 429);
    for (let i = 0; i < 10; i++) {
      const ip = '192.0.2.' + (50 + i);
      assert.equal((await executaPublicoDoTeste('meu-jogo', ip)).status, 200);
    }
    assert.equal((await executaPublicoDoTeste('meu-jogo', '192.0.2.60')).status, 429);
    assert.equal(kvAtualTeste.dados.size, 1, 'o DO não deve gravar cotas no KV');
  } finally {
    globalThis.fetch = original;
    kvAtualTeste = null;
    doAtualTeste = null;
    tokenAtualTeste = null;
  }
});

test('conectores: cota esgotada no DO não consome o contador da outra dimensão', async () => {
  const original = globalThis.fetch;
  kvAtualTeste = kvConectoresFalso();
  doAtualTeste = doLimiteFalso();
  await aprovaPublicoTokenTeste(kvAtualTeste);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    for (let i = 0; i < 20; i++) assert.equal((await executaPublicoDoTeste('meu-jogo', '192.0.2.' + (70 + i))).status, 200);
    assert.equal((await executaPublicoDoTeste('meu-jogo', '192.0.2.99')).status, 429);
    const janela = doAtualTeste.objetos.get('projeto:meu-jogo').estado.janela;
    assert.equal(janela.totalProjeto, 20);
    assert.equal(Object.keys(janela.porIp).length, 20, 'o IP recusado não ganha contador');
  } finally {
    globalThis.fetch = original;
    kvAtualTeste = null;
    doAtualTeste = null;
    tokenAtualTeste = null;
  }
});

test('conectores: rajada concorrente no DO não passa da cota do projeto', async () => {
  const original = globalThis.fetch;
  kvAtualTeste = kvConectoresFalso();
  doAtualTeste = doLimiteFalso();
  await aprovaPublicoTokenTeste(kvAtualTeste);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    const resultados = await Promise.all(Array.from({ length: 30 }, (_, i) =>
      executaPublicoDoTeste('meu-jogo', '192.0.2.' + (100 + i))));
    assert.equal(resultados.filter(r => r.status === 200).length, 20);
    assert.equal(resultados.filter(r => r.status === 429).length, 10);
  } finally {
    globalThis.fetch = original;
    kvAtualTeste = null;
    doAtualTeste = null;
    tokenAtualTeste = null;
  }
});

test('conectores: falha do Durable Object falha fechada com 503', async () => {
  const kv = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kv);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('não deveria chamar a API'); };
    const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao',
      entrada: { latitude: 0, longitude: 0 }
    }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': '192.0.2.62', 'X-PocketCode-Token': tokenAtualTeste }), { CONNECTORS: kv, LIMITE_CONECTORES: doLimiteFalha() });
    assert.equal(r.status, 503);
  } finally {
    globalThis.fetch = original;
    tokenAtualTeste = null;
  }
});

test('conectores: sem o binding DO o gateway continua no limite por KV', async () => {
  const original = globalThis.fetch;
  kvAtualTeste = kvConectoresFalso();
  await aprovaPublicoTokenTeste(kvAtualTeste);
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    for (let i = 0; i < 10; i++) assert.equal((await executaPublicoTeste('meu-jogo', '192.0.2.40')).status, 200);
    assert.equal((await executaPublicoTeste('meu-jogo', '192.0.2.40')).status, 429);
  } finally {
    globalThis.fetch = original;
    kvAtualTeste = null;
    tokenAtualTeste = null;
  }
});


/* ---------- Central de conectores: identidade de visitante (token por projeto, Passo 3) ---------- */
test('conectores: token de visitante tem formato próprio, é único e só o hash é conferido', async () => {
  const a = await gerarToken(), b = await gerarToken();
  assert.match(a, /^pk_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
  const hash = await hashToken(a);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hash, a);
  assert.equal(await tokenConfere(a, hash), true);
  assert.equal(await tokenConfere(b, hash), false);
  assert.equal(await tokenConfere('', hash), false);
  assert.equal(await tokenConfere(a, ''), false);
  assert.equal(await tokenConfere(a, null), false);
});

test('conectores: aprovação pública gera o token e o devolve uma só vez; a lista não vaza o hash', async () => {
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
  const r = await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: true, origens: ['https://meu-jogo.pages.dev']
  }), env);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.match(j.token, /^pk_/);
  assert.equal(j.grant.temToken, true);
  assert.ok(j.grant.tokenCriadoEm);
  assert.equal('tokenHash' in j.grant, false);
  const guardado = JSON.parse(await kv.get('grant:meu-jogo:open-meteo'));
  assert.match(guardado.tokenHash, /^[0-9a-f]{64}$/);
  assert.equal(JSON.stringify(guardado).includes(j.token), false, 'o token bruto nunca fica no KV');
  const lista = await (await rotaConectores('conectores', reqCon('conectores'), env)).json();
  assert.equal(lista.grants.length, 1);
  assert.equal(lista.grants[0].temToken, true);
  assert.equal(lista.grants[0].tokenCriadoEm, j.grant.tokenCriadoEm);
  assert.equal('tokenHash' in lista.grants[0], false);
  assert.equal('token' in lista.grants[0], false);
  assert.doesNotMatch(JSON.stringify(lista), new RegExp(j.token.slice(3, 13)));
});

test('conectores: aprovação privada não cria token; reaprovar pública preserva e reaprovar privada limpa', async () => {
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
  const aprovar = (publico) => rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico, origens: publico ? ['https://meu-jogo.pages.dev'] : []
  }), env);
  let j = await (await aprovar(false)).json();
  assert.equal(j.token, undefined);
  assert.equal(j.grant.temToken, false);
  assert.equal(j.grant.tokenCriadoEm, null);
  j = await (await aprovar(true)).json();
  assert.match(j.token, /^pk_/);
  const hash1 = JSON.parse(await kv.get('grant:meu-jogo:open-meteo')).tokenHash;
  j = await (await aprovar(true)).json();
  assert.equal(j.token, undefined, 'reaprovar não mostra o token de novo');
  assert.equal(j.grant.temToken, true);
  assert.equal(JSON.parse(await kv.get('grant:meu-jogo:open-meteo')).tokenHash, hash1, 'reaprovar preserva o token');
  j = await (await aprovar(false)).json();
  assert.equal(j.token, undefined);
  assert.equal(j.grant.temToken, false);
  assert.equal('tokenHash' in JSON.parse(await kv.get('grant:meu-jogo:open-meteo')), false);
});

test('conectores: gateway público exige o token da concessão e recusa sem consumir cota', async () => {
  const original = globalThis.fetch;
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv }, origin = 'https://meu-jogo.pages.dev';
  const token = await aprovaPublicoTokenTeste(kv);
  const chama = (headers = {}) => rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao', entrada: { latitude: 0, longitude: 0 }
  }, { Origin: origin, 'CF-Connecting-IP': '192.0.2.70', ...headers }), env);
  try {
    globalThis.fetch = async () => { throw new Error('não deveria chamar a API'); };
    let r = await chama();
    assert.equal(r.status, 403);
    assert.match(await r.text(), /Token de visitante inválido/);
    r = await chama({ 'X-PocketCode-Token': 'pk_token-errado' });
    assert.equal(r.status, 403);
    assert.equal([...kv.dados.keys()].some(k => k.startsWith('rate:')), false, 'token inválido não consome cota');
    globalThis.fetch = async () => respostaMeteoTeste();
    r = await chama({ 'X-PocketCode-Token': token });
    assert.equal(r.status, 200);
    assert.equal(await kv.get('rate:project:meu-jogo'), '1');
  } finally {
    globalThis.fetch = original;
    tokenAtualTeste = null;
  }
});

test('conectores: concessão pública antiga sem token continua valendo só com origem e cota', async () => {
  const original = globalThis.fetch;
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
  /* Concessão como era antes do Passo 3: sem tokenHash no KV. */
  await kv.put('grant:meu-jogo:open-meteo', JSON.stringify({
    projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'],
    publico: true, origens: ['https://meu-jogo.pages.dev'], aprovadoEm: '2026-12-05T06:00:00.000Z'
  }));
  try {
    globalThis.fetch = async () => respostaMeteoTeste();
    const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao', entrada: { latitude: 0, longitude: 0 }
    }, { Origin: 'https://meu-jogo.pages.dev', 'CF-Connecting-IP': '192.0.2.71' }), env);
    assert.equal(r.status, 200);
    const lista = await (await rotaConectores('conectores', reqCon('conectores'), env)).json();
    assert.equal(lista.grants[0].temToken, false);
  } finally {
    globalThis.fetch = original;
  }
});

test('conectores: rotação invalida o token antigo e o novo funciona; rota exige concessão pública', async () => {
  const original = globalThis.fetch;
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv }, origin = 'https://meu-jogo.pages.dev';
  const antigo = await aprovaPublicoTokenTeste(kv);
  const gira = (body) => rotaConectores('conectores/token', reqCon('conectores/token', 'POST', body), env);
  const chama = token => rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar', 'POST', {
    projeto: 'meu-jogo', conector: 'open-meteo', operacao: 'previsao', entrada: { latitude: 0, longitude: 0 }
  }, { Origin: origin, 'CF-Connecting-IP': '192.0.2.72', 'X-PocketCode-Token': token }), env);
  try {
    let r = await gira({ projeto: 'projeto-inexistente', conector: 'open-meteo' });
    assert.equal(r.status, 404);
    r = await gira({ projeto: 'meu-jogo', conector: 'open-meteo', extra: 1 });
    assert.equal(r.status, 400);
    r = await gira({ projeto: 'meu-jogo', conector: 'open-meteo' });
    assert.equal(r.status, 200);
    const novo = (await r.json()).token;
    assert.match(novo, /^pk_/);
    assert.notEqual(novo, antigo);
    assert.equal(await hashToken(novo), JSON.parse(await kv.get('grant:meu-jogo:open-meteo')).tokenHash);
    globalThis.fetch = async () => respostaMeteoTeste();
    assert.equal((await chama(antigo)).status, 403, 'o token antigo deixa de valer');
    assert.equal((await chama(novo)).status, 200);
    await rotaConectores('conectores/aprovar', reqCon('conectores/aprovar', 'POST', {
      projeto: 'meu-jogo', conector: 'open-meteo', operacoes: ['previsao'], publico: false, origens: []
    }), env);
    r = await gira({ projeto: 'meu-jogo', conector: 'open-meteo' });
    assert.equal(r.status, 403, 'concessão privada não tem token para girar');
  } finally {
    globalThis.fetch = original;
    tokenAtualTeste = null;
  }
});

test('conectores: preflight libera o cabeçalho do token de visitante', async () => {
  const kv = kvConectoresFalso(), env = { CONNECTORS: kv };
  await aprovaPublicoTokenTeste(kv);
  const r = await rotaConectores('publico/conectores/executar', reqCon('publico/conectores/executar?projeto=meu-jogo&conector=open-meteo', 'OPTIONS', undefined, { Origin: 'https://meu-jogo.pages.dev' }), env);
  assert.equal(r.status, 204);
  assert.match(r.headers.get('Access-Control-Allow-Headers'), /X-PocketCode-Token/);
  tokenAtualTeste = null;
});

test('conectores: tela de gestão oferece gerar e rotacionar o token e mostra o aviso de uso único', () => {
  const ui = ler('js/conectores-ui.js');
  assert.match(ui, /Gerar ou rotacionar token/);
  assert.match(ui, /pedido\('\/token'/);
  assert.match(ui, /X-PocketCode-Token/);
  assert.match(ui, /não será mostrado de novo/);
  assert.match(ui, /temToken/);
  assert.match(ler('js/painel-apis.js'), /token de visitante por projeto/);
});

test('Passo 3: guias documentam o token de visitante e a decisão contra o Turnstile', () => {
  const api = ler('docs/apis-conectores.md');
  const proxy = ler('docs/proxy.md');
  const continuar = ler('docs/continuar.md');
  assert.match(api, /Passo 3/);
  assert.match(api, /token de visitante/);
  assert.match(api, /Turnstile/);
  assert.match(api, /X-PocketCode-Token/);
  assert.match(api, /POST \/api\/conectores\/token/);
  assert.match(proxy, /POST \/api\/conectores\/token/);
  assert.match(proxy, /X-PocketCode-Token/);
  assert.match(continuar, /token de visitante/);
});


test('Projeto 2 Parte 5: índice, guias e contratos documentam o estado real da Central de APIs', () => {
  const indice = ler('docs/README.md');
  const uso = ler('docs/guia-de-uso.md');
  const api = ler('docs/apis-conectores.md');
  const proxy = ler('docs/proxy.md');
  const arquitetura = ler('ARQUITETURA.md');
  const guia = ler('GUIA-COMPLETO.md');
  const changelog = ler('CHANGELOG.md');
  const leiame = ler('CHATGPT-LEIAME.md');
  const base = ler('js/base.js');
  assert.match(indice, /apis-conectores\.md/);
  assert.match(indice, /Estado atual da Central de APIs/);
  assert.match(uso, /Ajustes → Central de APIs/);
  assert.match(api, /Parte 4 \(concluída\)/);
  assert.doesNotMatch(api, /Parte 4 \(em andamento\)/);
  assert.match(api, /204 testes automatizados passaram/);
  assert.match(api, /Open-Meteo/);
  assert.match(api, /10 por IP\/hora/);
  assert.match(proxy, /POST \/api\/conectores\/revogar/);
  assert.match(proxy, /\{projeto, conector\}/);
  assert.match(proxy, /CONNECTORS/);
  assert.match(arquitetura, /conectores\.js/);
  assert.match(guia, /binding `CONNECTORS`/);
  assert.match(changelog, /## 1\.37\.0/);
  assert.match(changelog, /## 1\.38\.0/);
  assert.match(changelog, /## 1\.39\.0/);
  assert.match(changelog, /## 1\.40\.0/);
  assert.match(leiame, /Projeto 2 — Central inteligente de APIs[\s\S]*5\. \*\*Documentação e acabamento — concluída\*\*/);
  assert.match(base, /const VERSAO = '1\.41\.1'/);
});

test('modelos favoritos: ficam no topo do menu, mesmo sem vir na lista do provedor', () => {
  F.__fav = { list: ['glm-4.5', 'glm-4.5-air', 'glm-4.6'], inf: {}, atual: 'glm-4.5' };
  run(
    F,
    'prefs.fav = { zai: ["glm-4.5-flash"] }; prefs.ok = {}; prefs.cota = {}; prefs.zero = {}; prefs.falha = {}; prefs.ms = {}; prefs.ordemModelos = "menos";'
  );
  const r = run(F, 'separa("zai", __fav.list, __fav.inf, __fav.atual)');
  // em uso primeiro, favorito logo depois (mesmo sem estar na lista), resto na ordem de menos cota
  assert.deepEqual(r.vis, ['glm-4.5', 'glm-4.5-flash', 'glm-4.5-air', 'glm-4.6']);
  assert.deepEqual(r.esc, []);
  run(F, 'prefs.fav = {};');
});
test('modelos favoritos: favorito escondido (antigo) continua visível', () => {
  run(
    F,
    'prefs.fav = { gemini: ["gemini-1.5-pro"] }; prefs.ok = {}; prefs.cota = {}; prefs.zero = {}; prefs.falha = {}; prefs.ms = {}; prefs.ordemModelos = "menos";'
  );
  const r = run(F, 'separa("gemini", ["gemini-2.5-flash"], {}, "gemini-2.5-flash")');
  assert.deepEqual(r.vis, ['gemini-2.5-flash', 'gemini-1.5-pro']);
  assert.deepEqual(r.esc, []);
  run(F, 'prefs.fav = {};');
});
test('modelos favoritos: etiqueta ⭐ e alternaFav marca/desmarca', () => {
  run(
    F,
    'prefs.fav = {}; prefs.ok = {}; prefs.cota = {}; prefs.zero = {}; prefs.falha = {}; prefs.ms = {};'
  );
  assert.equal(run(F, 'ehFavorito("zai", "glm-4.5-flash")'), false);
  assert.equal(run(F, 'alternaFav("zai", "glm-4.5-flash")'), true);
  assert.equal(run(F, 'ehFavorito("zai", "glm-4.5-flash")'), true);
  assert.deepEqual(run(F, 'prefs.fav'), { zai: ['glm-4.5-flash'] });
  const tg = run(F, 'etiquetas("zai", "glm-4.5-flash", {}, "outro")');
  assert.ok(tg.some(t => t[0] === '⭐ favorito'));
  assert.equal(run(F, 'alternaFav("zai", "glm-4.5-flash")'), false);
  assert.equal(run(F, 'ehFavorito("zai", "glm-4.5-flash")'), false);
  run(F, 'prefs.fav = {};');
});


test('vídeo: vozAtualDe/pedidoComVoz derivam a voz atual e o pedido com a voz nova', () => {
  // o fallback Edge é o padrão (sem voz salva nos ajustes); restaurado no fim
  vmApp('globalThis._vvoz3 = prefs.vVoz', F);
  try {
    vmApp('delete prefs.vVoz', F);
    // voz atual: Fish usa provedorVoz/vozFish do pedido enviado
    assert.equal(run(F, 'vozAtualDe({provedorVoz:"fish",vozFish:"abc12345"}, "pt-BR-AntonioNeural")'), 'fish:abc12345');
    assert.equal(run(F, 'vozAtualDe({provedorVoz:"fish"}, "pt-BR-AntonioNeural")'), 'fish:');
    assert.equal(run(F, 'vozAtualDe({provedorVoz:"fish",vozFish:null}, "pt-BR-AntonioNeural")'), 'fish:');
    // Edge: o voz do pedido; sem voz, a escolha da gaveta
    assert.equal(run(F, 'vozAtualDe({voz:"pt-BR-FranciscaNeural"}, "pt-BR-AntonioNeural")'), 'pt-BR-FranciscaNeural');
    assert.equal(run(F, 'vozAtualDe({}, "pt-BR-ThalitaMultilingualNeural")'), 'pt-BR-ThalitaMultilingualNeural');
    assert.equal(run(F, 'vozAtualDe(null, "pt-BR-AntonioNeural")'), 'pt-BR-AntonioNeural');
    // pedido com a voz nova
    F.__m = { titulo: 't', voz: 'pt-BR-AntonioNeural' };
    let p = run(F, 'pedidoComVoz(__m, "fish:0ba1afd27db44eb2b4cb27fd331b93aa")');
    assert.equal(p.voz, 'pt-BR-AntonioNeural', 'Fish: o voz continua sendo o Edge de fallback');
    assert.equal(p.provedorVoz, 'fish');
    assert.equal(p.vozFish, '0ba1afd27db44eb2b4cb27fd331b93aa');
    // Fish padrão (sem id): vozFish null, sem mudar o resto
    p = run(F, 'pedidoComVoz(__m, "fish:")');
    assert.equal(p.voz, 'pt-BR-AntonioNeural');
    assert.equal(p.provedorVoz, 'fish');
    assert.equal(p.vozFish, null);
    // Edge: só o voz muda, sem os campos do Fish
    p = run(F, 'pedidoComVoz(__m, "pt-BR-FranciscaNeural")');
    assert.equal(p.voz, 'pt-BR-FranciscaNeural');
    assert.equal(p.provedorVoz, undefined);
    assert.equal(p.vozFish, undefined);
    // Edge quando o pedido tinha Fish antes: os campos do Fish somem e o original não muda
    F.__m = { titulo: 't', voz: 'pt-BR-AntonioNeural', provedorVoz: 'fish', vozFish: '0ba1afd27db44eb2b4cb27fd331b93aa' };
    p = run(F, 'pedidoComVoz(__m, "pt-BR-FranciscaNeural")');
    assert.equal(p.voz, 'pt-BR-FranciscaNeural');
    assert.ok(!('provedorVoz' in p), 'provedorVoz do Fish some ao voltar para Edge');
    assert.ok(!('vozFish' in p), 'vozFish some ao voltar para Edge');
    assert.equal(run(F, '__m.provedorVoz'), 'fish', 'o pedido original não muda');
    assert.equal(run(F, '__m.vozFish'), '0ba1afd27db44eb2b4cb27fd331b93aa');
  } finally {
    vmApp('if (globalThis._vvoz3 === undefined) delete prefs.vVoz; else prefs.vVoz = globalThis._vvoz3', F);
  }
});

test('vídeo: validaPedido aceita trocar-narracao válido e recusa pedido de troca incompleto', () => {
  const base = {
    titulo: 't',
    formato: 'vertical',
    voz: 'pt-BR-AntonioNeural',
    dados: [],
    cenas: [{ tipo: 'texto', texto: 'x', narracao: 'x' }]
  };
  const troca = { ...base, tipo: 'trocar-narracao', duracoes: [10], origem: 'video-teste-12', fontesSeg: 5 };
  F.__m = { ...troca };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'troca válida passa');
  // limites: duração mínima/máxima e fontesSeg 0 e 60 passam
  F.__m = { ...troca, duracoes: [2], fontesSeg: 0 };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'duração 2 e fontesSeg 0 passam');
  F.__m = { ...troca, duracoes: [180], fontesSeg: 60 };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'duração 180 e fontesSeg 60 passam');
  // sem duracoes, ou com tamanho diferente do número de cenas
  F.__m = { ...troca, duracoes: undefined };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: duracoes precisa ter uma duração por cena/);
  F.__m = { ...troca, duracoes: [10, 20] };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: duracoes precisa ter uma duração por cena/);
  // duração inválida (curta e longa demais)
  F.__m = { ...troca, duracoes: [1] };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: duração da cena 1 inválida \(1\)/);
  F.__m = { ...troca, duracoes: [200] };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: duração da cena 1 inválida \(200\)/);
  // origem mal formada ou em falta
  F.__m = { ...troca, origem: 'video-teste' };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: falta a origem/);
  F.__m = { ...troca, origem: undefined };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: falta a origem/);
  // fontesSeg em falta ou fora do intervalo
  F.__m = { ...troca, fontesSeg: undefined };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: fontesSeg precisa ser um número de 0 a 60 segundos/);
  F.__m = { ...troca, fontesSeg: 61 };
  assert.match(run(F, 'validaPedido(__m).erros.join("\\n")'), /trocar-narracao: fontesSeg precisa ser um número de 0 a 60 segundos/);
  // pedido normal (sem tipo) continua a passar
  F.__m = { ...base };
  assert.deepEqual(run(F, 'validaPedido(__m).erros'), [], 'pedido normal sem tipo continua válido');
});

test('chats: fixados vêm primeiro (na ordem em que foram fixados); os demais mantêm a ordem', () => {
  assert.equal(
    run(
      F,
      `ordenaChats([{id:'a',name:'A'},{id:'b',name:'B',pin:2},{id:'c',name:'C',pin:1},{id:'d',name:'D'}]).map(c => c.id).join(',')`
    ),
    'c,b,a,d',
    'fixados (c, depois b) primeiro; depois a, d na ordem da lista'
  );
  assert.equal(
    run(F, `ordenaChats([{id:'a',name:'A'},{id:'b',name:'B'}]).map(c => c.id).join(',')`),
    'a,b',
    'sem fixado: só a ordem da lista'
  );
  assert.equal(run(F, 'ordenaChats([]).length'), 0);
  assert.equal(run(F, 'ordenaChats().length'), 0);
});
