/* Chamada à IA: medição (pedeIaMedindo), rede (pedeIaNaRede) e troca automática de provedor (pedeIa). */
/* IA */
/* invólucro que mede cada tentativa (painel de teste das IAs, telAdd no app1). meta: só o chat passa (meta.k = tipo); sem meta = teste de modelo.
   nivel = pensamento desta tentativa ('auto' | 'off' | 'low' | 'medium' | 'high', pensamento.js). */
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
import {
  aplicaPensamento,
  nomePensamento,
  pensamentoAtual,
  sequenciaDescida
} from './pensamento.js';
async function pedeIaMedindo(prov, msgs, sys, mdl, onT, meta, nivel = 'auto') {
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
        c: !er && lastCut ? 1 : 0,
        /* pensamento: nível da tentativa, teto final do proxy, tamanho do raciocínio,
           motivo do fim e se o provedor recusou/ignorou o parâmetro de pensamento */
        pn: nivel,
        mt: ultimoMt,
        pc: pensamentoIa.length,
        fr: ultimoFr,
        pi: ultimoIgnorado ? 1 : 0
      });
      if (meta) meta.tid = id;
    } catch (e) {
      logErr('painel de teste das IAs', e);
    }
  };
  try {
    const t = await pedeIaNaRede(prov, msgs, sys, mdl, onT, nivel);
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
/* só a resposta, sem guardar o raciocínio: raciocínio sozinho não conta como "já chegou texto" */
function textoResposta(s) {
  const t = String(s || '');
  const m = /^\s*<think>[\s\S]*?(?:<\/think>\s*|$)/i.exec(t) || semAbertura(t);
  return m ? t.slice(m[0].length) : t;
}
/* erro de resposta vazia, marcado para a descida de nível e para a telemetria */
function erroVazia(fr, interrompido) {
  const er = /** @type {any} */ (Error(vazia(fr, pensamentoIa.length, interrompido)));
  er.status = 502;
  er.vazia = 1;
  er.pensamentoChars = pensamentoIa.length;
  er.fr = fr || '';
  er.interrompido = !!interrompido;
  return er;
}
async function pedeIaNaRede(prov, msgs, sys, mdl, onT0, nivel = 'auto') {
  /* sempre em streaming: uma resposta inteira (sem stream) cairia no limite de 55 s do proxy e nos 100 s da Cloudflare em modelos que pensam */
  const onT = onT0 || (() => {});
  primeiroTextoEm = 0;
  pensamentoIa = '';
  ultimoMt = null;
  ultimoFr = '';
  ultimoIgnorado = false;
  const ac = new AbortController();
  let tm,
    acc = '',
    fin = false,
    fr = '';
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
        ...(nivel && nivel !== 'auto' ? { pensamento: nivel } : {}),
        ...(onT ? { stream: true } : {})
      })
    });
    if (onT && r.ok && r.body) {
      const rd = r.body.getReader(),
        dc = new TextDecoder();
      let buf = '';
      const ev = l => {
        if (!l.startsWith('data:')) return;
        let j;
        try {
          j = JSON.parse(l.slice(5));
        } catch {
          return;
        }
        if (j.error) {
          const er = /** @type {any} */ (Error(j.error));
          er.status = 502;
          er.doProxy = 1;
          throw er;
        }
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
          ultimoMt = j.mt || null;
          ultimoFr = fr;
          ultimoIgnorado = !!j.ignorado;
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
      const resposta = tiraThink(acc);
      /* resposta vazia: vira erro (descida de nível / IA reserva) em vez de "(sem resposta)" no chat.
         Sem o evento done, o stream foi cortado no caminho: marca como interrupção, não término normal. */
      if (!String(resposta || '').trim()) throw erroVazia(fr || (fin ? '' : 'interrompido'), !fin);
      if (!fin) {
        lastCut = true;
        ultimoFr = fr || 'interrompido';
      }
      return resposta;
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
    ultimoMt = j.mt || null;
    ultimoFr = j.fr || '';
    ultimoIgnorado = !!j.ignorado;
    if (j.pensamento) pensamentoIa += j.pensamento;
    const resposta = tiraThink(j.text === '(sem resposta)' ? '' : j.text);
    if (!String(resposta || '').trim()) throw erroVazia(j.fr || '', false);
    return resposta;
  } catch (e) {
    ac.abort();
    if (e.name === 'AbortError' && estado.stopReq)
      throw Object.assign(Error('Parado por você.'), { stopped: 1 });
    if (e.name === 'AbortError')
      throw Error(
        'O modelo demorou: a conexão ficou 10 minutos sem nenhum sinal e foi encerrada. Tente de novo.'
      );
    /* a conexão caiu depois de pensar, sem resposta: é interrupção (descida/reserva), não erro seco */
    if (!e.vazia && !e.doProxy && !e.status && (pensamentoIa || acc) && !textoResposta(acc).trim())
      throw erroVazia('interrompido', true);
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
  ultimoMt = null,
  ultimoFr = '',
  ultimoIgnorado = false,
  aiAbort = null;
estado.stopReq = false; /* aiAbort: pedido em andamento; stopReq: o usuário tocou em ⏹ (app5) */ /* inicioTentativa: início da tentativa atual; ultimoSinalRaciocinio: último sinal de "raciocinando" do proxy (o app5 mostra os segundos) */
/* alguns modelos (NVIDIA, Qwen…) mandam o raciocínio sem o <think> de abertura, só com o </think> no fim: o que vem antes dele é raciocínio */
function semAbertura(s) {
  s = String(s || '');
  const i = s.indexOf('</think>');
  if (i < 0 || s.slice(0, i).includes('<think>')) return null;
  return [s.slice(0, i + 8) + (/^\s*/.exec(s.slice(i + 8)) || [''])[0], s.slice(0, i)];
}
/* resposta vazia: o motivo que o provedor deu (fr) e o tamanho do pensamento viram uma explicação honesta.
   Pensamento e resposta dividem o mesmo limite de tokens: pensamento grande + zero de resposta é limite
   esgotado pensando, mesmo quando o provedor não manda o motivo length. Nada de culpar conversa longa. */
const PENSAMENTO_GRANDE = 4000; /* caracteres de raciocínio a partir dos quais o vazio é limite gasto pensando */
function vazia(fr, pensamentoChars = 0, interrompido = false) {
  const f = String(fr || '').toUpperCase();
  if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION|IMAGE_SAFETY|OTHER_BLOCK|^BLOCK/.test(f))
    return (
      'O provedor bloqueou a resposta (motivo: ' +
      fr +
      '). Reformule o pedido ou tente outro modelo.'
    );
  if (/MAX_TOKENS|LENGTH/.test(f) || pensamentoChars >= PENSAMENTO_GRANDE)
    return (
      'A IA gastou todo o limite raciocinando e não escreveu a resposta' +
      (/MAX_TOKENS|LENGTH/.test(f)
        ? ' (motivo: ' + fr + ')'
        : ' (' + Math.round(pensamentoChars / 1000) + ' mil caracteres só de pensamento)') +
      '. Tente de novo com menos pensamento (chip Pensamento: Low ou Desligado) ou outro modelo.'
    );
  if (interrompido || f === 'INTERROMPIDO')
    return 'A conexão com a IA caiu no meio do pensamento e a resposta não chegou. Tente de novo ou tente outro modelo.';
  return (
    'A IA terminou sem escrever nada' +
    (f && f !== 'STOP' ? ' (motivo: ' + fr + ')' : '') +
    '. Tente de novo ou tente outro modelo.'
  );
}
const transient = e =>
  e.status >= 500 ||
  e.status === 429 ||
  /quota|rate|overload|exhaust|unavailable|demorou|high demand|limit/i.test(e.message || '');
/* meta: só o chat passa; com ele, erros temporários tentam UM outro provedor, e só se nenhum texto de resposta
   chegou ainda (raciocínio sozinho não bloqueia). Se já chegou texto, o erro sobe e o app guarda o que veio
   (botão ▶ Continuar resposta), em vez de recomeçar em outra IA. Resposta vazia após pensar desce o nível
   de pensamento na mesma IA antes da reserva. */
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
      if (textoResposta(a).trim()) got = true;
      onT(a);
    });
  const img = msgs.some(m => m.images && m.images.length);
  const prov = prefs.prov,
    m0 = mdl || model();
  const escolhido = aplicaPensamento(meta) ? pensamentoAtual(prefs) : 'auto';
  let ultimoErro = null;
  try {
    return await pedeIaMedindo(prov, msgs, sys, m0, onT2, meta, escolhido);
  } catch (e) {
    ultimoErro = e;
    if (got || e.stopped || estado.stopReq) throw e;
    /* descida de nível na mesma IA: só resposta vazia em conversa (não teste, não modelo fixo) */
    if (e.vazia && aplicaPensamento(meta) && !mdl) {
      for (const nivel of sequenciaDescida(escolhido)) {
        toast(
          (ultimoErro.pensamentoChars >= PENSAMENTO_GRANDE ||
          /MAX_TOKENS|LENGTH/i.test(ultimoErro.fr || '')
            ? 'O pensamento estourou o limite. '
            : 'A IA terminou sem responder. ') +
            'Tentando de novo com pensamento ' +
            nomePensamento(nivel) +
            '…',
          60000
        );
        try {
          const t = await pedeIaMedindo(prov, msgs, sys, m0, onT2, meta, nivel);
          $('#toast').style.display = 'none';
          return t;
        } catch (e2) {
          ultimoErro = e2;
          if (got || e2.stopped || estado.stopReq) throw e2;
          /* a segunda descida só se esta tentativa também veio vazia depois de pensar */
          if (!e2.vazia || !(e2.pensamentoChars > 0 || /MAX_TOKENS|LENGTH/i.test(e2.fr || '')))
            break;
        }
      }
    }
    if (!meta || prefs.auto === false || mdl || img || !transient(ultimoErro)) throw ultimoErro;
    const reservas = candidatosReserva({
      provedores: PROV,
      disponiveis: servidor.ai,
      atual: prov,
      prefs,
      telemetria: estado.telemetria,
      imagem: img
    });
    for (const reserva of reservas) {
      toast(
        (PROV[prov] || { n: 'O provedor' }).n +
          ' falhou. Tentando ' +
          reserva.nome +
          ' · ' +
          reserva.modelo +
          '…',
        60000
      );
      try {
        const t = await pedeIaMedindo(reserva.k, msgs, sys, reserva.modelo, onT2, meta, escolhido);
        meta.via = reserva.nome + ' · ' + reserva.modelo;
        $('#toast').style.display = 'none';
        return t;
      } catch (e2) {
        ultimoErro = e2;
        if (got || e2.stopped || estado.stopReq) throw e2;
        /* Uma alternativa pode estar sem cota, com modelo removido ou chave inválida.
           Continua para a próxima opção sem reiniciar se qualquer texto já tiver chegado. */
      }
    }
    if (reservas.length)
      toast('As alternativas também falharam. Confira Ajustes → Teste das IAs.', 6500);
    throw ultimoErro;
  }
}
export {
  pensamentoIa,
  tiraThink,
  textoResposta,
  semAbertura,
  vazia,
  PENSAMENTO_GRANDE,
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
