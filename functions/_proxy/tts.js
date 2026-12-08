/* 🎙️ Narração com o Fish Audio (s3-pro-free, voz pt-BR com tempos por palavra).
     POST /api/tts  { text, reference_id?, speed?, language? }  →  { ok, provider, model, audio_base64, segments, duration_s }
   Quem pode chamar: sessão do app por cookie OU o cabeçalho X-Video-Token igual ao segredo TTS_CALLER_KEY
   (o GitHub Actions do meus-videos chama com o token; o navegador usa a sessão, como no resto do /api).
   Precisa do segredo FISH_KEY no Cloudflare (a chave nunca vai para o app nem para o Actions).
   Sem FISH_KEY responde 501 e o narrar.py cai no Edge. Não faz fallback: só diz "não consegui".
   O Fish devolve um stream SSE com áudio e tempos numa só chamada; o proxy concatena os audio_base64 em ordem
   de chunk_seq e fica com o último alignment não nulo. Sem latency, sem temperature/top_p (padrões do Fish).
   Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';
import { chaveSessao, eq, sessaoDoPedido } from './sessao.js';

const MODEL_FISH = 's3-pro-free',
  TEMPO_TTS = 60000,
  TEXTO_MAX = 3000,
  REF_RE = /^[A-Za-z0-9_-]{8,64}$/;

/* Vozes pt-BR liberadas (seção 5 do design da integração; ids públicos da biblioteca do Fish).
   Sem reference_id o Fish usa a voz padrão dele. Voz fora desta lista → 400, sem chamar o Fish. */
const VOZES_FISH = [
  '0ba1afd27db44eb2b4cb27fd331b93aa', // Narrador de Histórias e Ciências
  '84c748173dc14017a29c99ff7feb4d32', // Adam
  '7344de0f70a84483975a5163f2a21837', // Curiosidades
  '1144e96e33694aae97cee8860f367897', // Narrador Profissional
  '56055dafca844129890b00ec763b60a0', // Voz Profissional Clara
  'eb81775a43bc469dafda02de59d13cb7' // Júlia
];

function base64ParaBytes(/** @type {string} */ s) {
  try {
    const bin = atob(s);
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  } catch {
    return null;
  }
}

function base64De(/** @type {Uint8Array} */ b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* Erro do Fish sem vazar o corpo da resposta dele: só o código. */
function erroFish(/** @type {number} */ status) {
  if (status === 400) return 'O Fish recusou o pedido (400: voz inválida ou texto fora do limite).';
  if (status === 401 || status === 403)
    return 'O Fish recusou a chave (' + status + ': confira o FISH_KEY).';
  if (status === 429) return 'O Fish recusou por limite de uso (429). Tente de novo mais tarde.';
  return 'O Fish respondeu ' + status + '.';
}

/* Linha "data: {...}" do stream SSE do Fish → evento, ou null (linha de outro tipo, [DONE] ou inválida). */
function eventoSse(/** @type {string} */ linha) {
  if (!linha.startsWith('data:')) return null;
  const texto = linha.slice(5).trim();
  if (!texto || texto === '[DONE]') return null;
  try {
    const ev = JSON.parse(texto);
    return ev && typeof ev === 'object' ? ev : null;
  } catch {
    return null;
  }
}

/* Eventos do stream → { audio (bytes do MP3), segments, duration_s }.
   Os pedaços de áudio vêm em ordem de chunk_seq; o alignment é acumulado, então vale o último não nulo. */
function montaResposta(/** @type {string} */ sse) {
  const partes = [];
  let alinhamento = null;
  for (const linha of sse.split('\n')) {
    const ev = eventoSse(linha.trim());
    if (!ev) continue;
    if (typeof ev.audio_base64 === 'string' && ev.audio_base64) {
      const bytes = base64ParaBytes(ev.audio_base64);
      if (bytes) partes.push({ seq: Number(ev.chunk_seq) || 0, bytes });
    }
    if (ev.alignment) alinhamento = ev.alignment;
  }
  partes.sort((a, b) => a.seq - b.seq);
  let n = 0;
  for (const p of partes) n += p.bytes.length;
  const audio = new Uint8Array(n);
  let o = 0;
  for (const p of partes) {
    audio.set(p.bytes, o);
    o += p.bytes.length;
  }
  const segmentos = ((alinhamento && alinhamento.segments) || []).map((/** @type {any} */ s) => ({
    text: String((s && s.text) || ''),
    start: Number((s && s.start) || 0),
    end: Number((s && s.end) || 0)
  }));
  const duracao =
    alinhamento && typeof alinhamento.duration === 'number'
      ? alinhamento.duration
      : segmentos.length
        ? segmentos[segmentos.length - 1].end
        : 0;
  return { audio, segmentos, duracao };
}

async function rotaTts(request, env) {
  if (request.method !== 'POST') return J({ error: 'Use POST.' }, 405);
  // Sessão por cookie (navegador) OU token de chamada (Actions): sem nenhum dos dois, 401.
  const pw = String((env && env.APP_PASSWORD) || '').trim();
  const sessao = pw ? await sessaoDoPedido(env, request, chaveSessao(env, pw)) : null;
  const token = String(request.headers.get('X-Video-Token') || '');
  const caller = String((env && env.TTS_CALLER_KEY) || '').trim();
  if (!sessao && !(caller && eq(token, caller))) return J({ error: 'Não autorizado' }, 401);
  const chave = String((env && env.FISH_KEY) || '').trim();
  if (!chave)
    return J(
      { error: 'Falta o segredo FISH_KEY no Cloudflare (Settings > Variables and Secrets).' },
      501
    );
  let corpo = {};
  try {
    corpo = await request.json();
  } catch {}
  const texto = String((corpo && corpo.text) || '').trim();
  if (!texto || texto.length > TEXTO_MAX)
    return J({ error: 'Escreva o texto da narração (1 a ' + TEXTO_MAX + ' letras).' }, 400);
  const ref = corpo && corpo.reference_id != null ? String(corpo.reference_id) : '';
  if (ref && !REF_RE.test(ref)) return J({ error: 'Voz inválida.' }, 400);
  if (ref && !VOZES_FISH.includes(ref)) return J({ error: 'Voz não liberada.' }, 400);
  const vel = corpo && corpo.speed != null ? corpo.speed : 1;
  if (typeof vel !== 'number' || !Number.isFinite(vel) || vel < 0.5 || vel > 2)
    return J({ error: 'A velocidade tem de ser de 0,5 a 2.' }, 400);
  const lingua = corpo && corpo.language != null ? String(corpo.language) : 'pt-BR';
  if (lingua !== 'pt-BR') return J({ error: 'Só pt-BR é aceito.' }, 400);
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), TEMPO_TTS);
  try {
    const corpoFish = {
      text: texto,
      format: 'mp3',
      mp3_bitrate: 128,
      language: 'pt-BR',
      prosody: { speed: vel },
      ...(ref ? { reference_id: ref } : {})
    };
    const r = await fetch('https://api.fish.audio/v1/tts/stream/with-timestamp', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + chave,
        'Content-Type': 'application/json',
        model: MODEL_FISH
      },
      body: JSON.stringify(corpoFish),
      redirect: 'manual',
      signal: ac.signal
    });
    if (!r.ok) return J({ error: erroFish(r.status) }, 502);
    const { audio, segmentos, duracao } = montaResposta(await r.text());
    if (!audio.length) return J({ error: 'O Fish não devolveu áudio.' }, 502);
    return J({
      ok: true,
      provider: 'fish',
      model: MODEL_FISH,
      audio_base64: base64De(audio),
      segments: segmentos,
      duration_s: duracao
    });
  } catch (e) {
    return J(
      {
        error:
          e && e.name === 'AbortError'
            ? 'O Fish demorou demais. Tente de novo.'
            : 'Não consegui falar com o Fish: ' + ((e && e.message) || e)
      },
      502
    );
  } finally {
    clearTimeout(tm);
  }
}

export { MODEL_FISH, VOZES_FISH, montaResposta, rotaTts };
