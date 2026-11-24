/* 🔊 Sons de ambiente das cenas do vídeo (Freesound). Com "Sons de ambiente: 🤖 IA escolhe", a IA escreve "som" (termo em inglês)
   em até 3 cenas, que vira "somBusca"; o app procura pelo /api/sons (a chave FREESOUND_API_KEY fica no Cloudflare) e põe o primeiro
   em cena.som = { url (prévia MP3), pagina, autor, licenca, titulo, duracao, fonte }. Só CC0 e CC BY, de 1 a 30 s.
   Ao gravar o pedido, o app baixa cada som pelo /api/som e grava em videos/<nome>/sons/som-N.mp3 (cena.somArquivo); o juntar.py
   do meus-videos mistura baixinho na cena, e o crédito aparece no fim do vídeo, nas notas e no post. */
import { cabecalhosApp, offMsg, servidor } from './base.js';
import { MAX_SONS, somValido } from './video-regras.js';

/** Procura sons para um termo (página começa em 1). erro = true: erro vira exceção; senão, lista vazia. Devolve { sons, mais } */
async function buscaSons(/** @type {string} */ termo, pagina = 1, erro = false) {
  if (!termo || servidor.ok === false || servidor.locked) {
    if (servidor.locked) throw Error(offMsg());
    return { sons: [], mais: false };
  }
  try {
    const q = new URLSearchParams({ q: termo, pagina: String(pagina) });
    const r = await fetch('/api/sons?' + q.toString(), { headers: cabecalhosApp() });
    const j = await r
      .json()
      .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
    if (!r.ok) throw Error(j.error || String(r.status));
    return {
      sons: (j.sons || []).filter((/** @type {any} */ s) => somValido(s)),
      mais: !!j.mais
    };
  } catch (e) {
    if (erro) throw e;
    return { sons: [], mais: false };
  }
}

/** Baixa a prévia escolhida pelo proxy: { audio (base64), mime } */
async function baixaSom(/** @type {string} */ url) {
  const ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), 30000);
  try {
    const r = await fetch('/api/som?url=' + encodeURIComponent(url), {
      headers: cabecalhosApp(),
      signal: ac.signal
    });
    const j = await r
      .json()
      .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
    if (!r.ok || !j.audio) throw Error(j.error || String(r.status));
    return j;
  } finally {
    clearTimeout(tm);
  }
}

/** Para cada cena com "somBusca" (até MAX_SONS), procura no Freesound e põe o primeiro som bom em cena.som. */
async function poeSons(
  /** @type {any} */ pedido,
  /** @type {(t:string)=>void} */ aviso = () => {}
) {
  const cenas = [...(pedido.cenas || [])];
  const alvo = cenas
    .map((c, i) => [c, i])
    .filter(([c]) => c && typeof c.somBusca === 'string' && c.somBusca.trim() && !somValido(c.som))
    .slice(0, MAX_SONS);
  for (const [k, [c, i]] of alvo.entries()) {
    aviso(`Procurando sons (${k + 1} de ${alvo.length}): ${c.somBusca}`);
    const { sons } = await buscaSons(c.somBusca);
    const { som, ...resto } = c;
    cenas[i] = sons.length ? { ...resto, som: sons[0] } : resto;
  }
  return { ...pedido, cenas };
}

export { buscaSons, baixaSom, poeSons };
