/* /api/dados?url=...: busca dados públicos para o modo Vídeo (GET, sem chave, só nos endereços da lista FONTES_HOSTS).
   Não leva nenhum segredo: a lista fechada existe para o proxy não virar um "buscador de qualquer site" (SSRF).
   Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';

// Só https, só estes domínios exatos (nada de subdomínio solto). Para liberar uma fonte nova sem mexer no código, use o segredo
// DADOS_HOSTS no Cloudflare (domínios separados por vírgula; "*.exemplo.gov.br" vale para os subdomínios) e cadastre a fonte na
// aba Fontes do app. Para uma fonte para todos, acrescente aqui e em js/video-fontes.js.
const FONTES_HOSTS = [
  'servicodados.ibge.gov.br',
  'apisidra.ibge.gov.br',
  'api.bcb.gov.br',
  'olinda.bcb.gov.br',
  'brasilapi.com.br',
  'dadosabertos.camara.leg.br',
  'legis.senado.leg.br',
  'api.worldbank.org',
  'api.open-meteo.com',
  'archive-api.open-meteo.com',
  'geocoding-api.open-meteo.com',
  'pt.wikipedia.org',
  'commons.wikimedia.org'
];
const DADOS_MAX = 2 * 1024 * 1024, // lê até 2 MB da fonte
  DADOS_DEVOLVE = 400 * 1024, // e devolve no máximo 400 KB ao app
  DADOS_TEMPO = 20000,
  DADOS_SALTOS = 2;

/** Domínios extras do segredo DADOS_HOSTS (só domínios de verdade: nada de IP, localhost ou porta) */
function dadosExtras(env) {
  return String((env && env.DADOS_HOSTS) || '')
    .split(/[\s,;]+/)
    .map(x => x.trim().toLowerCase().replace(/\.$/, ''))
    .filter(x => /^(\*\.)?(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(x))
    .filter((x, i, a) => a.indexOf(x) === i);
}
/** O domínio está liberado (lista fixa ou DADOS_HOSTS)? */
function hostLiberado(host, env) {
  const h = String(host || '').toLowerCase();
  if (FONTES_HOSTS.includes(h)) return true;
  return dadosExtras(env).some(x => (x.startsWith('*.') ? h.endsWith(x.slice(1)) : h === x));
}

/** Endereço liberado? Devolve o URL normalizado ou null. */
function urlLiberada(txt, env) {
  let u;
  try {
    u = new URL(String(txt || ''));
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443'))
    return null;
  if (!hostLiberado(u.hostname, env)) return null;
  u.hash = '';
  return u;
}

/* Lê o corpo até o limite, sem estourar a memória com respostas enormes */
async function leAte(r, max) {
  const leitor = r.body && r.body.getReader();
  if (!leitor) return { texto: '', cortado: false };
  const partes = [];
  let n = 0,
    cortado = false;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    if (n + value.length > max) {
      partes.push(value.slice(0, max - n));
      cortado = true;
      try {
        await leitor.cancel();
      } catch {}
      break;
    }
    partes.push(value);
    n += value.length;
  }
  const tudo = new Uint8Array(partes.reduce((t, p) => t + p.length, 0));
  let o = 0;
  for (const p of partes) {
    tudo.set(p, o);
    o += p.length;
  }
  return { texto: new TextDecoder('utf-8', { fatal: false }).decode(tudo), cortado };
}

async function rotaDados(request, env, url) {
  if (request.method !== 'GET') return J({ error: 'Use GET.' }, 405);
  let alvo = urlLiberada(url.searchParams.get('url'), env);
  if (!alvo)
    return J(
      {
        error:
          'Fonte não liberada. Só: ' +
          [...FONTES_HOSTS, ...dadosExtras(env)].join(', ') +
          ' (https). Para outra, acrescente o domínio ao segredo DADOS_HOSTS no Cloudflare.'
      },
      403
    );
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), DADOS_TEMPO);
  try {
    let r;
    for (let n = 0; ; n++) {
      r = await fetch(alvo.href, {
        headers: {
          Accept: 'application/json, text/plain;q=0.8, */*;q=0.5',
          'User-Agent': 'pocketcode-ai (dados publicos)'
        },
        redirect: 'manual',
        signal: ac.signal
      });
      const onde = r.headers.get('Location');
      if (r.status < 300 || r.status > 399 || !onde) break;
      const prox = urlLiberada(new URL(onde, alvo).href, env);
      if (!prox || n >= DADOS_SALTOS)
        return J({ error: 'A fonte redirecionou para fora da lista liberada.' }, 502);
      alvo = prox;
    }
    const { texto, cortado } = await leAte(r, DADOS_MAX);
    const longo = texto.length > DADOS_DEVOLVE;
    return J({
      ok: r.ok,
      status: r.status,
      url: alvo.href,
      tipo: r.headers.get('Content-Type') || '',
      cortado: cortado || longo,
      corpo: longo ? texto.slice(0, DADOS_DEVOLVE) : texto,
      em: new Date().toISOString()
    });
  } catch (e) {
    return J(
      {
        error:
          e && e.name === 'AbortError'
            ? 'A fonte demorou mais de ' + DADOS_TEMPO / 1000 + 's para responder.'
            : 'Não consegui falar com a fonte: ' + ((e && e.message) || e)
      },
      502
    );
  } finally {
    clearTimeout(tm);
  }
}

/* /api/foto?url=...: baixa a foto escolhida para uma cena (Wikimedia Commons, Pixabay ou NASA) para o app gravar junto com o pedido
   do vídeo. O GitHub Actions baixando direto recebe 429 (a Wikimedia limita os servidores do GitHub) e o Pixabay não deixa usar o
   endereço deles direto, então quem baixa é o Cloudflare. Só os domínios de FOTO_HOSTS, só JPEG/PNG, até FOTO_MAX.
   Devolve { image (base64), mime }, como o /api/image. Foto da NASA: tenta a versão ~large e, se não houver, ~medium e ~small. */
const FOTO_HOSTS = [
  'upload.wikimedia.org',
  'pixabay.com',
  'cdn.pixabay.com',
  'images-assets.nasa.gov'
];
const FOTO_MAX = 6 * 1024 * 1024;
/** Endereço de foto do Commons aceito (https://upload.wikimedia.org/...), ou null */
function urlFotoLiberada(txt) {
  let u;
  try {
    u = new URL(String(txt || ''));
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !FOTO_HOSTS.includes(u.hostname) || u.username || u.password)
    return null;
  if (u.port && u.port !== '443') return null;
  u.hash = '';
  return u;
}
function base64De(/** @type {Uint8Array} */ b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
async function rotaFoto(request, url) {
  if (request.method !== 'GET') return J({ error: 'Use GET.' }, 405);
  const alvo = urlFotoLiberada(url.searchParams.get('url'));
  if (!alvo) return J({ error: 'Só fotos de ' + FOTO_HOSTS.join(', ') + ' (https).' }, 403);
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), DADOS_TEMPO);
  try {
    const tentativas =
      alvo.hostname === 'images-assets.nasa.gov' && /~large\.jpg$/.test(alvo.pathname)
        ? ['~large.jpg', '~medium.jpg', '~small.jpg'].map(v => alvo.href.replace(/~large\.jpg$/, v))
        : [alvo.href];
    let r;
    for (const t of tentativas) {
      r = await fetch(t, {
        headers: {
          Accept: 'image/jpeg, image/png',
          'User-Agent': 'pocketcode-ai/1.0 (fotos para video; github.com/cslucas106)'
        },
        redirect: 'error',
        signal: ac.signal
      });
      if (r.status !== 404 && r.status !== 403) break;
    }
    if (!r) return J({ error: 'Foto não encontrada.' }, 502);
    const mime = (r.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!r.ok) return J({ error: 'O Commons respondeu ' + r.status + '.' }, 502);
    if (!/^image\/(jpeg|png)$/.test(mime)) return J({ error: 'Não é JPEG nem PNG.' }, 502);
    const leitor = r.body && r.body.getReader();
    if (!leitor) return J({ error: 'Resposta vazia.' }, 502);
    const partes = [];
    let n = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      n += value.length;
      if (n > FOTO_MAX) {
        try {
          await leitor.cancel();
        } catch {}
        return J({ error: 'Foto grande demais.' }, 413);
      }
      partes.push(value);
    }
    const tudo = new Uint8Array(n);
    let o = 0;
    for (const p of partes) {
      tudo.set(p, o);
      o += p.length;
    }
    return J({ image: base64De(tudo), mime });
  } catch (e) {
    return J(
      {
        error:
          e && e.name === 'AbortError'
            ? 'O Commons demorou demais para mandar a foto.'
            : 'Não consegui baixar a foto: ' + ((e && e.message) || e)
      },
      502
    );
  } finally {
    clearTimeout(tm);
  }
}

export {
  FONTES_HOSTS,
  dadosExtras,
  hostLiberado as hostDadosLiberado,
  urlLiberada,
  urlFotoLiberada,
  FOTO_HOSTS,
  rotaDados,
  rotaFoto
};
