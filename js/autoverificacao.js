/* Autoverificação do código entregue (checkLoop). */
/* Etapa 3: autoverificação (ciclo automático: roda a prévia escondida; com erro, pede correção à IA, no máximo CHKMAX vezes; ⏹ interrompe).
   O progresso aparece no chat como mensagens de status (role 'info': fora do histórico enviado à IA). */
import { estado, historicoParaIa, prefs, telMark } from './base.js';
import { pedeIa } from './chamada-ia.js';
import { mensagemIa, stopped } from './leitura-auto.js';
import { checkSet, hiddenRun, webBlocks } from './previa.js';
import { desenhaChat } from './chat-render.js';
import { onLive } from './chat-envio.js';
import { extraiTestes } from './testes-funcionais.js';
const CHKMAX = 2;
const chkOn = () => !estado.free && !!estado.repo && !!estado.branch && prefs.chk !== false;
const lastAsst = () => [...estado.chat].reverse().find(m => m.role === 'assistant');
async function checkLoop(sys) {
  if (!chkOn()) return;
  let k = 0,
    tid0 = null,
    testesContrato = [];
  for (;;) {
    const la = lastAsst();
    if (!la || la.cut) return;
    const bl = webBlocks(la.content);
    if (!bl.length) return;
    const contrato = extraiTestes(la.content);
    if (contrato.presente) {
      if (!contrato.ok) {
        telMark(la.tid || null, { ver: 'nao', cor: k });
        estado.chat.push({ role: 'info', content: 'ℹ️ Testes funcionais não executados: contrato inválido — ' + contrato.erros.join('; ') + '.' });
        desenhaChat();
        return;
      }
      testesContrato = contrato.testes;
    }
    if (!k)
      tid0 =
        la.tid ||
        null; /* painel de teste: o resultado fica no registro da 1ª resposta verificada */
    if (estado.stopReq) throw stopped();
    const st = {
      role: 'info',
      content:
        '🔎 Autoverificação: rodando o app numa prévia escondida…' +
        (k ? ' (depois da correção ' + k + ' de ' + CHKMAX + ')' : '')
    };
    estado.chat.push(st);
    desenhaChat();
    let set, errs;
    try {
      set = await checkSet(bl);
      if (estado.stopReq) throw stopped();
      if (set.files) {
        errs = await hiddenRun(set.files, set.main, 3500, testesContrato);
        if (testesContrato.length) {
          if (!Array.isArray(errs.testes)) errs.push({ m: 'Tempo esgotado ou não foi possível receber o resultado dos testes funcionais.', l: 0 });
          else if (errs.testes.length !== testesContrato.length) errs.push({ m: 'A quantidade de resultados dos testes não corresponde à quantidade de cenários enviados.', l: 0 });
          else for (const r of errs.testes.filter(x => !x.ok)) errs.push({ m: 'Teste funcional "' + r.nome + '": ' + (r.erro || 'resultado diferente do esperado'), l: 0 });
        }
      }
    } catch (e) {
      if (e.stopped) throw e;
      telMark(tid0, { ver: 'nao', cor: k });
      st.content = 'ℹ️ Autoverificação não rodou: ' + e.message;
      desenhaChat();
      return;
    }
    if (estado.stopReq) throw stopped();
    const nt = set.notes.length ? ' Não verificado: ' + set.notes.join('; ') + '.' : '';
    if (!set.files) {
      telMark(tid0, { ver: 'nao', cor: k });
      st.content = 'ℹ️ Autoverificação não rodou: ' + set.notes.join('; ').replace(/\.$/, '') + '.';
      desenhaChat();
      return;
    }
    if (!errs.length) {
      telMark(tid0, { ver: testesContrato.length ? 'ok' : 'nao', cor: k });
      st.content =
        '✅ Autoverificação: a prévia de ' +
        set.main +
        ' abriu sem erros de JavaScript' +
        (k ? ' (depois de ' + k + ' correção(ões))' : '') +
        (testesContrato.length ? '; ' + testesContrato.length + ' teste(s) funcional(is) aprovado(s).' : '. Não verificado: a resposta não incluiu contrato de testes funcionais.') +
        nt;
      desenhaChat();
      return;
    }
    const er = errs.map(x => '- ' + x.m + (x.l ? ' (linha ' + x.l + ')' : '')).join('\n');
    if (k >= CHKMAX) {
      telMark(tid0, { ver: 'erro', cor: k });
      st.content =
        '⚠️ Autoverificação: ainda há erro depois de ' +
        CHKMAX +
        ' correções:\n' +
        er +
        '\nAbra 👁 Ver prévia no card e use "Pedir à IA para corrigir" se quiser tentar de novo.' +
        nt;
      desenhaChat();
      return;
    }
    k++;
    st.content =
      '⚠️ Autoverificação: falha na verificação de ' +
      set.main +
      ':\n' +
      er +
      '\n🔧 Pedindo correção à IA (tentativa ' +
      k +
      ' de ' +
      CHKMAX +
      ')…';
    desenhaChat();
    let cod = '',
      n = 0;
    for (const f of set.changed.filter(c => bl.some(b => b.path === c.path && b.pairs))) {
      const c = '\n\n### ' + f.path + '\n```\n' + f.code + '\n```';
      if (n + c.length > 30000) {
        cod += '\n\n(código de ' + f.path + ' omitido: limite de tamanho)';
        continue;
      }
      cod += c;
      n += c.length;
    }
    const body =
      'A autoverificação rodou o app numa prévia escondida e/ou executou testes funcionais (tentativa ' +
      k +
      ' de ' +
      CHKMAX +
      ') e encontrou erro(s):\n' +
      er +
      [
        '\n\nCorrija e entregue de novo os arquivos COMPLETOS e corrigidos, cada um em um bloco ```file:caminho. ',
        'Não use ```patch: nem ```ler nesta resposta, porque a versão anterior ainda não foi enviada ao GitHub. ',
        'Se o erro estiver em outro arquivo do projeto, entregue-o também.'
      ].join('') +
      (cod
        ? '\n\nCódigo atual dos arquivos que você alterou por patch (já com a sua alteração aplicada):' +
          cod
        : '');
    const e1 = errs[0].m.slice(0, 120);
    estado.chat.push({
      role: 'user',
      content: body,
      show: '🔧 Autoverificação (' + k + '/' + CHKMAX + '): ' + e1,
      auto: 1,
      pk: '[Autoverificação: a prévia deu erro (' + e1 + ') e o app pediu a correção.]'
    });
    estado.live = '';
    desenhaChat();
    const meta = { k: 'corr' };
    const t = await pedeIa(historicoParaIa(), sys, undefined, meta, onLive);
    estado.chat.push(mensagemIa(t, meta));
    estado.live = '';
  }
}
export { CHKMAX, chkOn, lastAsst, checkLoop };
