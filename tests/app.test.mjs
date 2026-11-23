// Testes automáticos do PocketCode AI. Rodam com `node --test` (Node 20+), sem instalar nada.
// Parte 1: funções puras do proxy. Parte 2: funções do front, carregando os scripts do index.html num Node "de mentira" (sem navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = p => fs.readFileSync(path.join(RAIZ, p), 'utf8');

/* ---------- Proxy: copia o arquivo para um .mjs temporário que exporta as funções internas ---------- */
const tmp = path.join(RAIZ, 'tests', '.proxy-tmp.mjs');
fs.writeFileSync(tmp, ler('functions/api/[[path]].js') + '\nexport { pickProv, buildReq, evText, fullText, hostOk, ghPermitido, ghCaminho, assina, novaSessao, sessaoOk, cookieDe };\n');
const P = await import(pathToFileURL(tmp).href);
fs.rmSync(tmp, { force: true });

test('pickProv: provedores fixos', () => {
  assert.equal(P.pickProv('gemini', {}, {}).p.f, 'gemini');
  assert.equal(P.pickProv('groq', {}, {}).p.f, 'openai');
  assert.ok(P.pickProv('xyz', {}, {}).error);
});

const cu = (o = {}) => ({ u: 'https://api.deepseek.com/v1/chat/completions', k: 'CUSTOM_DEEP_KEY', ...o });
test('pickProv: IA personalizada válida usa o formato e a autenticação padrão', () => {
  const r = P.pickProv('custom', cu(), {});
  assert.equal(r.p.f, 'openai'); assert.equal(r.p.a, 'bearer'); assert.equal(r.p.k, 'CUSTOM_DEEP_KEY');
  assert.equal(P.pickProv('custom', cu({ u: 'https://api.anthropic.com/v1/messages', f: 'anthropic' }), {}).p.a, 'x-api-key');
});
test('pickProv: recusa endereços e segredos perigosos', () => {
  const ruim = [
    cu({ u: 'http://api.deepseek.com/x' }),            // sem https
    cu({ u: 'https://127.0.0.1/x' }),                  // IP
    cu({ u: 'https://localhost/x' }),                  // sem ponto
    cu({ u: 'https://api.openai.com.evil.com/x' }),    // domínio parecido
    cu({ u: 'https://evil.com/x' }),                   // fora da lista
    cu({ u: 'nao é endereço' }),
    cu({ k: 'GITHUB_TOKEN' }), cu({ k: 'APP_PASSWORD' }), cu({ k: 'custom_x_key' }),
    cu({ f: 'inventado' }), cu({ a: 'x-qualquer' })
  ];
  for (const c of ruim) assert.ok(P.pickProv('custom', c, {}).error, JSON.stringify(c));
});
test('hostOk: lista padrão, CUSTOM_HOSTS e subdomínios', () => {
  assert.ok(P.hostOk('api.openai.com', {}));
  assert.ok(P.hostOk('meu.openai.azure.com', {}));
  assert.ok(!P.hostOk('openai.azure.com', {}));          // o ponto inicial exige subdomínio
  assert.ok(!P.hostOk('api.minhaia.com', {}));
  assert.ok(P.hostOk('api.minhaia.com', { CUSTOM_HOSTS: 'api.minhaia.com' }));
  assert.ok(P.hostOk('x.minhaia.com', { CUSTOM_HOSTS: 'https://*.minhaia.com/v1, outro.com' }));
  assert.ok(P.hostOk('outro.com', { CUSTOM_HOSTS: 'https://*.minhaia.com/v1, outro.com' }));
});

const msgs = [{ role: 'assistant', content: 'oi' }, { role: 'user', content: 'faça' }, { role: 'assistant', content: '' }, { role: 'user', content: 'ok', images: [{ mime: 'image/png', data: 'AAA' }] }];
test('buildReq: Gemini', () => {
  const g = P.pickProv('gemini', {}, {}).p;
  const s = P.buildReq(g, 'gemini 2.5/flash', 'SYS', msgs, true, 100), n = P.buildReq(g, 'm', 'SYS', msgs, false, 100);
  assert.match(s.url, /models\/gemini%202\.5%2Fflash:streamGenerateContent\?alt=sse$/);
  assert.match(n.url, /models\/m:generateContent$/);
  assert.equal(s.body.systemInstruction.parts[0].text, 'SYS');
  assert.equal(s.body.contents[0].role, 'model');
  assert.deepEqual(s.body.contents[3].parts[1], { inlineData: { mimeType: 'image/png', data: 'AAA' } });
});
test('buildReq: Anthropic começa pelo usuário, tira vazios e põe imagem antes do texto', () => {
  const a = { f: 'anthropic', u: 'https://api.anthropic.com/v1/messages' };
  const r = P.buildReq(a, 'claude', 'SYS', msgs, true, 777);
  assert.equal(r.body.messages[0].role, 'user');
  assert.equal(r.body.messages.length, 2);                // o assistant do começo e o vazio saíram
  assert.equal(r.body.max_tokens, 777); assert.equal(r.body.stream, true); assert.equal(r.body.system, 'SYS');
  assert.equal(r.body.messages[1].content[0].type, 'image');
  assert.equal(P.buildReq(a, 'c', '', msgs, false, 5).body.system, undefined);
  assert.equal(P.buildReq(a, 'c', '', msgs, false, 5).body.stream, undefined);
});
test('buildReq: OpenAI e Cohere', () => {
  const o = { f: 'openai', u: 'https://x.com/v1/chat/completions' };
  const r = P.buildReq(o, 'm', 'SYS', msgs, true, 50);
  assert.deepEqual(r.body.messages[0], { role: 'system', content: 'SYS' });
  assert.equal(r.body.stream, true); assert.equal(r.body.max_tokens, 50);
  assert.match(r.body.messages[4].content[1].image_url.url, /^data:image\/png;base64,AAA$/);
  assert.equal(P.buildReq(o, 'm', 'S', msgs, false, 50).body.stream, undefined);
  const c = P.buildReq({ f: 'cohere', u: 'https://x.com/v2/chat' }, 'm', '', msgs, true, 50);
  assert.equal(c.body.messages[0].role, 'assistant');     // sem system, a conversa vai como veio
  assert.equal(c.body.stream, true);
});

test('evText: cada formato lê texto, raciocínio e corte', () => {
  assert.deepEqual(P.evText('gemini', { candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] }, finishReason: 'MAX_TOKENS' }] }), { t: 'ab', cut: true });
  assert.deepEqual(P.evText('gemini', {}), { t: '', cut: false });
  assert.deepEqual(P.evText('openai', { choices: [{ delta: { content: 'oi' }, finish_reason: 'length' }] }), { t: 'oi', r: false, cut: true });
  assert.equal(P.evText('openai', { choices: [{ delta: { reasoning_content: 'pensando' } }] }).r, true);
  assert.deepEqual(P.evText('anthropic', { type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } }), { t: 'x', r: false, cut: false });
  assert.equal(P.evText('anthropic', { type: 'content_block_delta', delta: { type: 'thinking_delta' } }).r, true);
  assert.equal(P.evText('anthropic', { type: 'message_delta', delta: { stop_reason: 'max_tokens' } }).cut, true);
  assert.equal(P.evText('cohere', { type: 'content-delta', delta: { message: { content: { text: 'c' } } } }).t, 'c');
  assert.equal(P.evText('cohere', { type: 'message-end', delta: { finish_reason: 'MAX_TOKENS' } }).cut, true);
});
test('fullText: resposta inteira em cada formato', () => {
  assert.deepEqual(P.fullText('openai', { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }), { t: 'ok', cut: false });
  assert.deepEqual(P.fullText('anthropic', { content: [{ type: 'thinking' }, { type: 'text', text: 'a' }], stop_reason: 'max_tokens' }), { t: 'a', cut: true });
  assert.equal(P.fullText('cohere', { message: { content: [{ text: 'z' }] } }).t, 'z');
  assert.equal(P.fullText('gemini', { candidates: [{ content: { parts: [{ text: 'g' }] } }] }).t, 'g');
});

test('ghPermitido: só as rotas da lista', () => {
  const ok = [['GET', 'user'], ['GET', 'repos/a/b/contents/js/x.js'], ['PUT', 'repos/a/b/contents/x.md'], ['POST', 'repos/a/b/pulls'], ['PUT', 'repos/a/b/pulls/12/merge'],
    ['DELETE', 'repos/a/b/git/refs/heads/ai/minha-branch'], ['POST', 'repos/a/b/actions/workflows/pocketcode.yml/dispatches'], ['HEAD', 'user']];
  const no = [['DELETE', 'repos/a/b'], ['DELETE', 'repos/a/b/git/refs/heads/main'], ['DELETE', 'repos/a/b/git/refs/heads/master'], ['DELETE', 'repos/a/b/contents/x.js'],
    ['PATCH', 'repos/a/b'], ['GET', 'repos/a/b/collaborators'], ['GET', 'repos/a/b/actions/secrets'], ['PUT', 'repos/a/b/collaborators/fulano'], ['POST', 'repos/a/b/hooks'], ['GET', 'user/keys'], ['TRACE', 'user']];
  for (const [m, s] of ok) assert.ok(P.ghPermitido(m, s), m + ' ' + s);
  for (const [m, s] of no) assert.ok(!P.ghPermitido(m, s), m + ' ' + s);
  assert.ok(P.ghPermitido('DELETE', 'repos/a/b/git/refs/heads/main-novo'));  // só "main" e "master" exatos ficam protegidos
});
test('ghCaminho: recusa caminhos disfarçados', () => {
  assert.equal(P.ghCaminho('/api/github/user'), 'user');
  assert.equal(P.ghCaminho('/api/github/repos/a/b/contents/a%20b.js'), 'repos/a/b/contents/a%20b.js');
  for (const x of ['/api/github/', '/api/github/repos/../x', '/api/github/repos/%2e%2e/x', '/api/github/repos/a%2Fb', '/api/github/a//b', '/api/github/a/%5Cb', '/api/github/a/%00', '/api/github/%E0%A4%A', '/api/outra'])
    assert.equal(P.ghCaminho(x), null, x);
});

test('sessão por cookie: vale, expira, falha com senha errada ou cookie alterado', async () => {
  const c = await P.novaSessao('senha-longa');
  assert.ok(await P.sessaoOk(c, 'senha-longa'));
  assert.ok(!await P.sessaoOk(c, 'outra-senha'));
  const [exp, sig] = c.split('.');
  assert.ok(!await P.sessaoOk((+exp + 1) + '.' + sig, 'senha-longa'));
  assert.ok(!await P.sessaoOk(exp + '.' + sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a'), 'senha-longa'));
  const velho = Date.now() - 1000;
  assert.ok(!await P.sessaoOk(velho + '.' + await P.assina('senha-longa', 'pc1.' + velho), 'senha-longa'));
  assert.ok(!await P.sessaoOk('', 'x') && !await P.sessaoOk(undefined, 'x') && !await P.sessaoOk('lixo', 'x'));
});
test('cookieDe: acha o cookie certo', () => {
  const rq = h => ({ headers: { get: () => h } });
  assert.equal(P.cookieDe(rq('a=1; pc_session=abc.def; b=2'), 'pc_session'), 'abc.def');
  assert.equal(P.cookieDe(rq('xpc_session=1'), 'pc_session'), '');
  assert.equal(P.cookieDe(rq(null), 'pc_session'), '');
});

/* ---------- Front: carrega os scripts na ordem do index.html, num Node sem navegador ---------- */
const dummy = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : dummy(), apply: () => dummy(), construct: () => dummy(), set: () => true });
function novoFront() {
  const store = new Map();
  const ctx = {
    console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},   /* timers falsos: o app cria alguns ao carregar e o Node não terminaria */
    URL, Blob, btoa, atob, encodeURIComponent, decodeURIComponent, encodeURI, escape, unescape, Date, JSON, Math,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i] ?? null, get length() { return store.size } },
    document: dummy(), navigator: {}, location: { href: 'http://x/', hash: '' }, addEventListener() {}, indexedDB: dummy(),
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '', headers: { get: () => null } })
  };
  ctx.window = ctx; vm.createContext(ctx);
  return ctx;
}
const scripts = [...ler('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
/* devolve cópia simples (JSON) dos objetos, porque objetos criados dentro do vm têm outro "protótipo" e o assert.deepEqual reclamaria */
const run = (ctx, code) => { const v = vm.runInContext(code, ctx); return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; };
const F = novoFront();
const falhas = [];
for (const s of scripts) {
  if (s === 'js/iniciar.js') continue;                         // liga o app: não roda nos testes
  try { vm.runInContext(ler(s), F, { filename: s }); } catch (e) { falhas.push(s + ': ' + e.message); }
}

test('front: todos os scripts do index.html existem e carregam na ordem, sem erro', () => {
  assert.ok(scripts.length > 30);
  assert.ok(scripts.at(-1) === 'js/iniciar.js', 'iniciar.js deve ser o último');
  assert.deepEqual(falhas, []);
});
test('front: todo arquivo de js/ está no index.html (e vice-versa)', () => {
  const emDisco = fs.readdirSync(path.join(RAIZ, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f).sort();
  assert.deepEqual([...scripts].sort(), emDisco);
});

const pp = t => { F.__t = t; return run(F, 'parsePatch(__t)'); };
test('parsePatch: lê trechos, aceita qualquer rótulo e CRLF', () => {
  assert.deepEqual(pp('<<<<<<< BUSCAR\na\nb\n=======\nc\n>>>>>>> TROCAR'), [{ a: 'a\nb', n: 'c' }]);
  assert.deepEqual(pp('<<<<<<< SEARCH\r\nx\r\n=======\r\ny\r\n>>>>>>> REPLACE\r\n'), [{ a: 'x', n: 'y' }]);
  assert.equal(pp('<<<<<<< A\n1\n=======\n2\n>>>>>>> B\ntexto solto\n<<<<<<< A\n3\n=======\n4\n>>>>>>> B').length, 2);
  assert.deepEqual(pp('<<<<<<< A\n1\n=======\n>>>>>>> B'), [{ a: '1', n: '' }]);
});
test('parsePatch: resposta cortada devolve null; sem trechos devolve lista vazia', () => {
  assert.equal(pp('<<<<<<< A\n1\n=======\n2'), null);
  assert.equal(pp('<<<<<<< A\n1'), null);
  assert.deepEqual(pp('nada aqui'), []);
});

const ap = (src, pairs) => { F.__s = src; F.__p = pairs; return run(F, 'applyPairs(__s,__p)'); };
test('applyPairs: troca exata, em sequência e sem interpretar $', () => {
  assert.equal(ap('a\nb\nc', [{ a: 'b', n: 'X' }]).code, 'a\nX\nc');
  assert.equal(ap('um dois', [{ a: 'um', n: 'UM' }, { a: 'dois', n: 'DOIS' }]).code, 'UM DOIS');
  assert.equal(ap('preço', [{ a: 'preço', n: 'US$& $1 $$' }]).code, 'US$& $1 $$');
});
test('applyPairs: apagar trecho leva junto a quebra de linha', () => {
  assert.equal(ap('a\nb\nc', [{ a: 'b', n: '' }]).code, 'a\nc');
  assert.equal(ap('a\nb', [{ a: 'a', n: '' }]).code, 'b');
});
test('applyPairs: aceita diferença de espaços/indentação (busca aproximada)', () => {
  const r = ap('function f(){\n    return 1;\n}\n', [{ a: 'return 1;', n: 'return 2;' }]);   // trecho exato dentro da linha: mantém a indentação
  assert.equal(r.code, 'function f(){\n    return 2;\n}\n');
  const r2 = ap('if(x){\n    a();\n    b();\n}', [{ a: '  a();\n  b();', n: 'c();' }]);
  assert.equal(r2.code, 'if(x){\nc();\n}');
});
test('applyPairs: erros claros (vazio, repetido, não achou)', () => {
  assert.equal(ap('abc', [{ a: '  ', n: 'x' }]).kind, 'vazio');
  assert.equal(ap('x x', [{ a: 'x', n: 'y' }]).kind, 'varias');
  assert.equal(ap('  x\nx', [{ a: 'x', n: 'y' }]).kind, 'varias');
  const r = ap('abc', [{ a: 'zzz', n: 'y' }]); assert.equal(r.kind, 'nao'); assert.match(r.err, /não achei/);
  assert.equal(ap('a b', [{ a: 'a', n: '1' }, { a: 'inexistente', n: '2' }]).i, 1);   // diz qual alteração falhou
});
test('findFuzzy: ignora espaços nas pontas e linhas vazias nas bordas', () => {
  F.__sl = ['x', '  a  ', 'b', 'y', 'a', 'b']; F.__a = '\n a\nb \n';
  assert.deepEqual(run(F, 'findFuzzy(__sl,__a)'), [[1, 2], [4, 2]]);
  F.__a = '   '; assert.deepEqual(run(F, 'findFuzzy(__sl,__a)'), []);
});

const md = (t, free = true) => { F.__m = t; run(F, 'free=' + free + ';CB.length=0'); return run(F, 'md(__m,0)'); };
test('md: nunca deixa HTML da IA virar HTML da página', () => {
  const h = md('<script>alert(1)</script> e <img src=x onerror=alert(1)>');
  assert.ok(!/<script|<img/i.test(h)); assert.match(h, /&lt;script&gt;/);
  const c = md('```html\n<script>x()</script>\n```');
  assert.ok(!/<script>x/.test(c)); assert.match(c, /&lt;script&gt;x\(\)&lt;\/script&gt;/);
  assert.ok(!/ onerror=/.test(md('[a](https://x.com" onclick="y)')));
  assert.ok(!/<a /.test(md('[clique](javascript:alert(1))')));
});
test('md: negrito, código, links, títulos e listas', () => {
  assert.equal(md('**oi** `x<y`'), '<p><b>oi</b> <code>x&lt;y</code></p>');
  assert.match(md('[site](https://a.com/x?y=1)'), /<a href="https:\/\/a\.com\/x\?y=1" target="_blank" rel="noopener">site<\/a>/);
  assert.equal(md('## Título'), '<h4>Título</h4>');
  assert.equal(md('- item\n* outro'), '<div>• item</div><div>• outro</div>');
});
test('md: bloco de código tem Copiar, guarda o texto original e (HTML) prévia', () => {
  const h = md('antes\n```js\nlet a=1<2\n```\ndepois');
  assert.match(h, /data-a="copy"/); assert.match(h, /let a=1&lt;2/);
  assert.equal(run(F, 'CB[0]'), 'let a=1<2');
  assert.ok(!/data-a="cprev"/.test(h));
  assert.match(md('```html\n<!DOCTYPE html><p>oi</p>\n```'), /data-a="cprev"/);
});
test('md: no Chat livre um bloco file: vira código comum; no repositório vira card', () => {
  assert.ok(!/data-a="diff"/.test(md('```file: a/b.txt\nconteudo\n```', true)));
  const c = md('```file: pasta/a.txt\nconteudo\n```', false);
  assert.match(c, /class="card"/); assert.match(c, /pasta\/a\.txt/); assert.match(c, /data-a="diff"/);
  assert.match(md('```file: <b>.txt\nx\n```', false), /&lt;b&gt;\.txt/);   // o caminho também é escapado
});
test('esc: escapa & < > "', () => {
  F.__e = '<a href="x">&</a>'; assert.equal(run(F, 'esc(__e)'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});

/* ---------- Acessibilidade: todo botão só com ícone e todo campo do index.html tem nome ---------- */
test('index.html: botões sem texto e campos de texto têm aria-label; janelas têm role="dialog"', () => {
  const h = ler('index.html'), semNome = [];
  for (const m of h.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const texto = m[2].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, '');
    if (!/[A-Za-zÀ-ÿ]/.test(texto) && !/aria-label=/.test(m[1])) semNome.push(m[0].slice(0, 80));
  }
  for (const m of h.matchAll(/<(input|textarea)\b([^>]*)>/g)) if (!/aria-label=/.test(m[2])) semNome.push(m[0].slice(0, 80));
  assert.deepEqual(semNome, []);
  for (const id of ['shb', 'pvw', 'edw']) assert.match(h, new RegExp('id="' + id + '"[^>]*role="dialog"'));
});

/* ---------- CSP: a página principal tem política; a prévia não usa srcdoc (herdaria a política) ---------- */
test('CSP: _headers protege / e index.html; prévia usa o quadro sem CSP e com sandbox', () => {
  const h = ler('_headers');
  assert.match(h, /\n\/\n  Content-Security-Policy: default-src 'none'; script-src 'self'/);
  assert.match(h, /\n\/index\.html\n  Content-Security-Policy: /);
  assert.match(h, /\/previa-quadro\.html\n  Content-Security-Policy: sandbox allow-scripts/);
  assert.ok(fs.existsSync(path.join(RAIZ, 'previa-quadro.html')) && fs.existsSync(path.join(RAIZ, 'previa-quadro.js')));
  assert.ok(!/srcdoc\s*=\s*previewDoc/.test(ler('js/previa.js')), 'o app gerado não pode usar srcdoc');
  assert.ok(!/<script>/i.test(ler('index.html').replace(/<!--[\s\S]*?-->/g, '')), 'index.html sem script inline (o CSP bloquearia)');
  assert.ok(!/\son[a-z]+=["']/i.test(ler('index.html')), 'index.html sem onclick= e parecidos');
});
