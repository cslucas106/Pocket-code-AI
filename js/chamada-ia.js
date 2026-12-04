/* Chamada à IA: medição (pedeIaMedindo), rede (pedeIaNaRede) e troca automática de provedor (pedeIa). */
/* IA */
/* invólucro que mede cada tentativa (painel de teste das IAs, telAdd no app1). meta: só o chat passa (meta.k = tipo); sem meta = teste de modelo */
import {
  $,
  cabecalhosApp,
  PROV,
  servidor,
  estado,
  logErr,
  model,
  offMsg,
  corpoProvedor,
  prefs,
  telAdd,
  telErr,
  toast
} from './base.js';
import { somaGasto, tamanhoPedido } from './gasto.js';
import { candidatosReserva } from './central-ia.js';
async function pedeIaMedindo(prov, msgs, sys, mdl, onT, meta) {
  const t0 = Date.now();
  const rec = er => {
    try {
      const id = telAdd({
        k: (meta && meta.k) || 'teste',
        p: (PROV[prov] || {}).n || String(prov),
        m: String(mdl || ''),
        t1: onT && primeiroTextoEm ? primeiroTextoEm - t0 : null,
        tt: Date.now() - t0,
        e: er ? telErr(er) : '',
        c: !er && lastCut ? 1 : 0
      });
      if (meta) meta.tid = id;
    } catch (e) {
      logErr('painel de teste das IAs', e);
    }
  };
  try {
    const t = await pedeIaNaRede(prov, msgs, sys, mdl, onT);
    rec(null);
    if (meta && meta.k !== 'teste')
      try {
        somaGasto(
          estado.chatKey,
          tamanhoPedido(msgs, sys),
          String(t || '').length + pensamentoIa.length
        );
      } catch (e) {
        logErr('gasto do chat', e);
      }
    return t;
  } catch (e) {
    rec(e);
    throw e;
  }
}
/* Raciocínio ("💭 Pensando"): vem em j.rt (provedor que manda separado) ou no começo do texto entre <think>…</think> (DeepSeek R1, Qwen…).
   tiraThink passa o <think> do começo para pensamentoIa e devolve só a resposta (é ela que vai para o histórico, os cards e a leitura de arquivos). */
function tiraThink(s) {
  const m = /^\s*<think>([\s\S]*?)(?:<\/think>\s*|$)/i.exec(String(s || '')) || semAbertura(s);
  if (!m) return s;
  pensamentoIa += (pensamentoIa ? '\n' : '') + m[1].trim();
  return String(s).slice(m[0].length);
}
async function pedeIaNaRede(prov, msgs, sys, mdl, onT0) {
  /* sempre em streaming: uma resposta inteira (sem stream) cairia no limite de 55 s do proxy e nos 100 s da Cloudflare em modelos que pensam */
  const onT = onT0 || (() => {});
  primeiroTextoEm = 0;
  pensamentoIa = '';
  const ac = new AbortController();
  let tm,
    acc = '';
  aiAbort = ac;
  if (estado.stopReq) ac.abort();
  /* Sem limite de tempo para pensar: o pedido só é cancelado se ficar SILÊNCIO TOTAL (nenhum byte, nem o "ping" que o proxy manda
     a cada 15 s) por SILENCIO_MAX. Texto, raciocínio e ping reiniciam o relógio; só uma conexão morta de verdade chega a esse ponto. */
  const arm = () => {
    clearTimeout(tm);
    tm = setTimeout(() => ac.abort(), SILENCIO_MAX);
  };
  arm();
  if (onT) {
    inicioTentativa = Date.now();
    ultimoSinalRaciocinio = 0;
  }
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      signal: ac.signal,
      headers: { 'Content-Type': 'application/json', ...cabecalhosApp() },
      body: JSON.stringify({
        ...corpoProvedor(prov),
        model: mdl,
        system: sys,
        messages: msgs,
        ...(onT ? { stream: true } : {})
      })
    });
    if (onT && r.ok && r.body) {
      const rd = r.body.getReader(),
        dc = new TextDecoder();
      let buf = '',
        fin = false,
        fr = '';
      const ev = l => {
        if (!l.startsWith('data:')) return;
        let j;
        try {
          j = JSON.parse(l.slice(5));
        } catch {
          return;
        }
        if (j.error) throw Error(j.error);
        if (j.r) ultimoSinalRaciocinio = Date.now();
        if (j.rt) {
          pensamentoIa += j.rt;
          ultimoSinalRaciocinio = Date.now();
          onT(acc);
        }
        if (j.t) {
          if (!primeiroTextoEm) primeiroTextoEm = Date.now();
          acc += j.t;
          onT(acc);
        }
        if (j.done) {
          fin = true;
          lastCut = !!j.cut;
          fr = j.fr || '';
        }
      };
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        arm();
        buf += dc.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          ev(buf.slice(0, i).replace(/\r$/, ''));
          buf = buf.slice(i + 1);
        }
      }
      ev(buf);
      acc = tiraThink(acc);
      /* resposta vazia: vira erro (e tenta uma IA reserva) em vez de aparecer "(sem resposta)" no chat */
      if (!acc) {
        const er = Error(vazia(fr));
        er.status = 502;
        throw er;
      }
      if (!fin) lastCut = true;
      return acc;
    }
    const j = await r
      .json()
      .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
    if (!r.ok) {
      const er = Error(j.error || r.status);
      er.status = r.status;
      throw er;
    }
    lastCut = !!j.cut;
    return tiraThink(j.text);
  } catch (e) {
    ac.abort();
    if (e.name === 'AbortError' && estado.stopReq)
      throw Object.assign(Error('Parado por você.'), { stopped: 1 });
    if (e.name === 'AbortError')
      throw Error('O modelo demorou: a conexão ficou 10 minutos sem nenhum sinal e foi encerrada. Tente de novo.');
    throw e;
  } finally {
    clearTimeout(tm);
  }
}
/** tempo máximo SEM NENHUM byte vindo do proxy (o proxy manda um ping a cada 15 s, então só conexão morta chega a isso) */
const SILENCIO_MAX = 10 * 60000;
let pensamentoIa = '',
  lastCut = false,
  inicioTentativa = 0,
  primeiroTextoEm = 0,
  ultimoSinalRaciocinio = 0,
  aiAbort = null;
estado.stopReq = false; /* aiAbort: pedido em andamento; stopReq: o usuário tocou em ⏹ (app5) */ /* inicioTentativa: início da tentativa atual; ultimoSinalRaciocinio: último sinal de "raciocinando" do proxy (o app5 mostra os segundos) */
/* alguns modelos (NVIDIA, Qwen…) mandam o raciocínio sem o <think> de abertura, só com o </think> no fim: o que vem antes dele é raciocínio */
function semAbertura(s) {
  s = String(s || '');
  const i = s.indexOf('</think>');
  if (i < 0 || s.slice(0, i).includes('<think>')) return null;
  return [s.slice(0, i + 8) + (/^\s*/.exec(s.slice(i + 8)) || [''])[0], s.slice(0, i)];
}
/* resposta vazia: o motivo que o provedor deu (fr) vira uma explicação */
function vazia(fr) {
  const f = String(fr || '').toUpperCase();
  if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION|IMAGE_SAFETY|OTHER_BLOCK|^BLOCK/.test(f))
    return (
      'O provedor bloqueou a resposta (motivo: ' +
      fr +
      '). Reformule o pedido ou tente outro modelo.'
    );
  if (/MAX_TOKENS|LENGTH/.test(f))
    return (
      'A IA gastou todo o limite raciocinando e não escreveu a resposta (motivo: ' +
      fr +
      '). Em conversa longa isso piora: limpe o chat ou abra um novo, ou tente outro modelo.'
    );
  return (
    'A IA terminou sem escrever nada' +
    (f && f !== 'STOP' ? ' (motivo: ' + fr + ')' : '') +
    '. Tente de novo; se repetir, a conversa pode estar longa demais: abra um chat novo ou tente outro modelo.'
  );
}
const transient = e =>
  e.status >= 500 ||
  e.status === 429 ||
  /quota|rate|overload|exhaust|unavailable|demorou|high demand|limit/i.test(e.message || '');
/* meta: só o chat passa; com ele, erros temporários tentam UM outro provedor, e só se nenhum texto chegou ainda.
   Se já chegou texto, o erro sobe e o app guarda o que veio (botão ▶ Continuar resposta), em vez de recomeçar em outra IA. */
/**
 * pede uma resposta à IA em uso (com streaming quando onT é dado). Tenta de novo nos erros passageiros.
 * @param {{role: string, content: string, images?: any[]}[]} msgs histórico
 * @param {string} sys prompt de sistema
 * @param {string} [mdl] modelo (padrão: o escolhido)
 * @param {{k?: string, [x: string]: any}} [meta] dados para o painel de teste (k = tipo do pedido)
 * @param {(t: string) => void} [onT] recebe o texto acumulado enquanto chega
 * @returns {Promise<string>} a resposta, sem o raciocínio
 */
async function pedeIa(msgs, sys, mdl, meta, onT) {
  if (servidor.ok === false || servidor.locked) throw Error(offMsg());
  let got = false;
  const onT2 =
    onT &&
    (a => {
      got = true;
      onT(a);
    });
  const img = msgs.some(m => m.images && m.images.length);
  const prov = prefs.prov,
    m0 = mdl || model();
  try {
    return await pedeIaMedindo(prov, msgs, sys, m0, onT2, meta);
  } catch (e) {
    if (got || !meta || prefs.auto === false || mdl || img || !transient(e)) throw e;
    const reservas = candidatosReserva({
      provedores: PROV, disponiveis: servidor.ai, atual: prov,
      prefs, telemetria: estado.telemetria, imagem: img
    });
    for (const reserva of reservas) {
      toast(
        (PROV[prov] || { n: 'O provedor' }).n + ' falhou. Tentando ' +
          reserva.nome + ' · ' + reserva.modelo + '…',
        60000
      );
      try {
        const t = await pedeIaMedindo(reserva.k, msgs, sys, reserva.modelo, onT2, meta);
        meta.via = reserva.nome + ' · ' + reserva.modelo;
        $('#toast').style.display = 'none';
        return t;
      } catch (e2) {
        if (got || e2.stopped || estado.stopReq) throw e2;
        /* Uma alternativa pode estar sem cota, com modelo removido ou chave inválida.
           Continua para a próxima opção sem reiniciar se qualquer texto já tiver chegado. */
      }
    }
    if (reservas.length) toast('As alternativas também falharam. Confira Ajustes → Teste das IAs.', 6500);
    throw e;
  }
}
export {
  pensamentoIa,
  tiraThink,
  semAbertura,
  vazia,
  pedeIaMedindo,
  pedeIaNaRede,
  lastCut,
  inicioTentativa,
  primeiroTextoEm,
  ultimoSinalRaciocinio,
  aiAbort,
  transient,
  pedeIa
};
