/* Servidor dos testes no navegador: entrega os arquivos do app (com os cabeçalhos do _headers, inclusive o CSP) e responde /api/*
   com o PROXY DE VERDADE (functions/api/[[path]].js), como o Cloudflare faria. Só o que está atrás do proxy é falso:
   o GitHub (github-falso.mjs) e o Gemini (iaFalsa abaixo), que o proxy alcança pelo fetch global deste processo.
   alvo = {github, ia, dados?}: cada teste troca alvo.github e alvo.ia por novos, e o servidor usa sempre os atuais. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SENHA = 'senha-de-teste-bem-longa';

/* Gemini de mentira. ia.fila recebe as próximas respostas: texto (vai em pedaços de PEDACO caracteres) ou {erro, status}.
   ia.pedidos guarda o corpo de cada pedido (system, mensagens). ia.espera = ms entre um pedaço e outro (para ver a resposta chegando). */
export function iaFalsa() {
  // Respostas rápidas por padrão; o teste que verifica streaming define atraso explícito.
  const ia = { fila: [], pedidos: [], espera: 0, PEDACO: 12 };
  ia.responder = async (url, o = {}) => {
    const u = new URL(url);
    if (/\/models$/.test(u.pathname))
      return Response.json({
        models: [
          {
            name: 'models/gemini-2.5-flash',
            supportedGenerationMethods: ['generateContent'],
            inputTokenLimit: 1048576
          }
        ]
      });
    const corpo = JSON.parse(o.body || '{}');
    ia.pedidos.push(corpo);
    const r = ia.fila.length ? ia.fila.shift() : 'ok';
    if (r && r.erro)
      return Response.json({ error: { message: r.erro } }, { status: r.status || 500 });
    const ev = t => JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] });
    if (!/stream/i.test(u.pathname))
      return new Response(ev(r), { headers: { 'Content-Type': 'application/json' } });
    const enc = new TextEncoder(),
      pedacos = [];
    for (let i = 0; i < r.length; i += ia.PEDACO) pedacos.push(r.slice(i, i + ia.PEDACO));
    const corpoSSE = new ReadableStream({
      async start(c) {
        for (const p of pedacos) {
          c.enqueue(enc.encode('data: ' + ev(p) + '\r\n\r\n'));
          await new Promise(f => setTimeout(f, ia.espera));
        }
        c.enqueue(
          enc.encode(
            'data: ' +
              JSON.stringify({
                candidates: [{ content: { parts: [{ text: '' }] }, finishReason: 'STOP' }]
              }) +
              '\r\n\r\n'
          )
        );
        c.close();
      }
    });
    return new Response(corpoSSE, { headers: { 'Content-Type': 'text/event-stream' } });
  };
  return ia;
}

/* _headers do Cloudflare: blocos "caminho" + linhas "  Nome: valor". Vale o caminho exato e o "/*" (tudo). */
function lerHeaders() {
  const regras = [];
  let atual = null;
  for (const l of fs.readFileSync(path.join(RAIZ, '_headers'), 'utf8').split('\n')) {
    if (!l.trim() || l.trim().startsWith('#')) continue;
    if (!/^\s/.test(l)) {
      atual = { caminho: l.trim(), h: {} };
      regras.push(atual);
      continue;
    }
    const i = l.indexOf(':');
    if (atual && i > 0) atual.h[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  }
  return p =>
    Object.assign(
      {},
      ...regras
        .filter(
          r => r.caminho === p || (r.caminho.endsWith('*') && p.startsWith(r.caminho.slice(0, -1)))
        )
        .map(r => r.h)
    );
}
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json'
};

export async function iniciaServidor(alvo) {
  /* o proxy de verdade: o roteador importa os módulos de functions/_proxy/ (o Node 22 reconhece o import/export sozinho) */
  const { onRequest } = await import(
    pathToFileURL(path.join(RAIZ, 'functions/api/[[path]].js')).href
  );
  /* KV de mentira (o LOCK do Cloudflare): limite de tentativas e aparelhos conectados */
  const kv = new Map();
  const LOCK = {
    get: async k => (kv.has(k) ? kv.get(k) : null),
    put: async (k, v) => void kv.set(k, String(v)),
    delete: async k => void kv.delete(k),
    list: async ({ prefix = '' } = {}) => ({
      keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name }))
    })
  };
  const env = {
    APP_PASSWORD: SENHA,
    SESSION_SECRET: 'x'.repeat(40),
    GITHUB_TOKEN: 'ghp_teste',
    GEMINI_API_KEY: 'chave-teste',
    FREESOUND_API_KEY: 'fs-teste',
    BRAVE_API_KEY: 'brave-teste',
    LOCK
  };

  const fetchOrig = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.startsWith('https://api.github.com/')) return alvo.github.responder(u, o);
    if (u.startsWith('https://generativelanguage.googleapis.com/')) return alvo.ia.responder(u, o);
    /* fontes de dados públicos do modo Vídeo: alvo.dados(url) responde no lugar do IBGE, Banco Central... */
    if (
      alvo.dados &&
      /^https:\/\/(servicodados\.ibge\.gov\.br|api\.bcb\.gov\.br|pt\.wikipedia\.org|commons\.wikimedia\.org|upload\.wikimedia\.org|images-api\.nasa\.gov|images-assets\.nasa\.gov|freesound\.org|cdn\.freesound\.org|api\.search\.brave\.com|imgs\.search\.brave\.com|cdn\.exemplo\.com)\//.test(
        u
      )
    )
      return alvo.dados(u, o);
    throw new Error('Teste no navegador: o proxy tentou acessar ' + u);
  };
  const cabecalhos = lerHeaders();

  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        const partes = [];
        for await (const p of req) partes.push(p);
        const corpo = Buffer.concat(partes);
        const h = new Headers();
        for (const [k, v] of Object.entries(req.headers))
          h.set(k, Array.isArray(v) ? v.join(', ') : v);
        const request = new Request('http://localhost' + req.url, {
          method: req.method,
          headers: h,
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : corpo
        });
        const resp = await onRequest({
          request,
          env,
          params: { path: url.pathname.slice(5).split('/').filter(Boolean) }
        });
        const out = {};
        resp.headers.forEach((v, k) => {
          if (k !== 'set-cookie') out[k] = v;
        });
        const ck = resp.headers.getSetCookie();
        if (ck.length) out['set-cookie'] = ck;
        res.writeHead(resp.status, out);
        if (resp.body) Readable.fromWeb(resp.body).pipe(res);
        else res.end();
        return;
      }
      let p = decodeURIComponent(url.pathname);
      const arq = path.join(RAIZ, p === '/' ? 'index.html' : p);
      if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) {
        res.writeHead(404);
        return res.end('não existe');
      }
      res.writeHead(200, {
        'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream',
        ...cabecalhos(p)
      });
      res.end(fs.readFileSync(arq));
    } catch (e) {
      res.writeHead(500);
      res.end(String((e && e.stack) || e));
    }
  });
  await new Promise(r => srv.listen(0, r));
  return {
    url: 'http://localhost:' + srv.address().port + '/',
    fecha: async () => {
      globalThis.fetch = fetchOrig;
      await new Promise(r => srv.close(r));
      srv.closeAllConnections?.();
    }
  };
}
