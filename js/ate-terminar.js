/* Modo "🔁 Até terminar" e lista de tarefas ao vivo (bloco ```tarefas).
   Ligado (prefs.ate, chip 🔁 acima da caixa de texto), a IA trabalha em rodadas: entrega os arquivos → o app faz o commit sozinho numa branch
   de trabalho (ai/tarefa-…) → autoverificação → o app manda o resultado de volta e a IA continua, até escrever ✅ TAREFA CONCLUÍDA ou chegar a
   ATEMAX rodadas. No fim o app abre um Pull Request (nada entra na branch principal sem você aceitar). Arquivos sensíveis (avisos-sensiveis.js)
   nunca são enviados sozinhos. Durante o modo, a branch ativa passa a ser a de trabalho (leitura, busca e patch veem o que já foi enviado);
   no fim volta para a original. */
import {
  blocos,
  estado,
  ganchos,
  gh,
  historicoParaIa,
  html,
  juntaHtml,
  loadTree,
  prefs,
  salvar,
  servidor,
  toast
} from './base.js';
import { ic } from './icones.js';
import { sensivel } from './avisos-sensiveis.js';
import { pedeIa } from './chamada-ia.js';
import { onLive } from './chat-envio.js';
import { desenhaChat } from './chat-render.js';
import { actBtn } from './github-actions.js';
import { mensagemIa, lerLoop, stopped } from './leitura-auto.js';
import { arquivoParaPrevia, soNoChat } from './previa.js';
import { buildSys } from './prompts.js';
import { missaoExecTxt } from './missao-plano.js';
import { executaEquipe } from './equipe-agentes.js';
import {
  ATEMAX,
  CORTEMAX,
  PEDMAX,
  ATETXT,
  FIMRE,
  parseTarefas,
  tarefasCard,
  tarefasTxt
} from './ate-tarefas.js';
import {
  commitar,
  entregas,
  raizRecusada,
  RAIZAPP,
  resolver,
  slug,
  verificar
} from './ate-entregas.js';

const ateOn = () =>
  !estado.free && !!estado.repo && !!estado.branch && !!servidor.github && prefs.ate === true;

/* ---------- O ciclo ---------- */
const marcar = i0 => {
  for (let i = i0; i < estado.chat.length; i++)
    if (estado.chat[i].role === 'assistant') estado.chat[i].ate = 1;
};
const ultimaIA = () => [...estado.chat].reverse().find(m => m.role === 'assistant');
/* roda depois da 1ª resposta (e do lerLoop dela). i0 = índice da mensagem do usuário que começou */
async function ateLoop(pedido, i0, missao) {
  const st = {
    pedido,
    missao: missao || null,
    base: estado.branch,
    work: '',
    head: '',
    commits: 0,
    arqs: new Set(),
    sens: new Set(),
    raiz: new Set(),
    verif: '',
    /** @type {{s: string, t: string}[] | null} lista de tarefas mais recente */
    tar: null,
    rd: 1
  };
  const info = { role: 'info', content: '🔁 Até terminar: rodada 1 de ' + ATEMAX + '…', ate: 1 };
  estado.chat.push(info);
  let fim = '',
    erro = '',
    vazias = 0,
    cortes = 0;
  const aoFim = () => {
    const k = estado.chat.indexOf(info);
    if (k >= 0 && k !== estado.chat.length - 1) {
      estado.chat.splice(k, 1);
      estado.chat.push(info);
    }
  }; /* a linha do modo fica sempre no fim do chat */
  const linha = t => {
    aoFim();
    info.content =
      '🔁 Até terminar · rodada ' +
      st.rd +
      ' de ' +
      ATEMAX +
      (st.work ? ' · branch ' + st.work : '') +
      ': ' +
      t;
    desenhaChat();
  };
  try {
    for (;;) {
      marcar(i0);
      const la = ultimaIA();
      if (!la) break;
      st.tar = parseTarefas(la.content) || st.tar;
      const concl = FIMRE.test(la.content),
        es = entregas(la.content),
        rel = [];
      let problema = false;
      if (estado.stopReq) throw stopped();
      if (es.length) {
        vazias = 0;
        linha('enviando ' + es.length + ' arquivo(s)…');
        const r = await resolver(es, estado.chat.indexOf(la));
        r.sens.forEach(p => st.sens.add(p));
        const rz = await raizRecusada(r.ok);
        if (rz.length) {
          problema = true;
          rz.forEach(x => st.raiz.add(x.path));
          r.ok = r.ok.filter(f => !rz.some(x => x.path === f.path));
          rel.push(
            'NÃO enviados, porque estão na RAIZ do repositório: ' +
              rz.map(x => x.path + ' (' + x.w + ')').join('; ') +
              [
                '. Este repositório guarda cada app numa pasta própria: entregue o app inteiro numa pasta com o nome dele (ex.: ',
                'nave-espacial/index.html, nave-espacial/game.js…) e não mexa no index.html nem no README.md da raiz.'
              ].join('')
          );
        }
        if (r.prob.length) {
          problema = true;
          rel.push('Não enviados: ' + r.prob.join('; '));
        }
        if (r.ok.length) {
          if (estado.stopReq) throw stopped();
          /* o resto do app que só existe no chat (o usuário não enviou): vai junto, senão a branch fica com um pedaço solto */
          const pastas = new Set(
              r.ok.filter(f => f.path.includes('/')).map(f => f.path.split('/')[0] + '/')
            ),
            extra = [];
          for (const p of soNoChat()) {
            if (
              r.ok.some(f => f.path === p) ||
              sensivel(p) ||
              ![...pastas].some(d => p.startsWith(d))
            )
              continue;
            const v = await arquivoParaPrevia(p);
            if (v) extra.push({ path: p, code: v.code });
          }
          if (extra.length)
            rel.push(
              'Também enviei os arquivos desse app que estavam só no chat (não estavam no GitHub): ' +
                extra.map(f => f.path).join(', ') +
                '.'
            );
          const mudou = await commitar([...r.ok, ...extra], st, st.rd);
          rel.push(
            mudou
              ? 'O app fez o commit de ' +
                  r.ok.map(f => f.path).join(', ') +
                  ' na branch ' +
                  st.work +
                  '.'
              : 'Os arquivos entregues são iguais aos que já estão na branch (nada mudou).'
          );
          if (mudou) {
            linha('verificando…');
            const v = await verificar(r.ok, [...r.ok, ...extra]);
            st.verif = v.txt;
            if (!v.ok) problema = true;
            rel.push('Autoverificação: ' + v.txt);
          }
        }
      } else if (!concl && !la.cut) {
        vazias++;
        rel.push('Você não entregou arquivos nesta rodada.');
      }
      if (la.cut) {
        problema = true;
        cortes++;
        const ab = blocos(la.content)
          .filter(k => !k.ok)
          .map(k => k.info.replace(/^(file|patch):\s*/i, ''))
          .filter(Boolean)[0];
        rel.push(
          'Sua resposta foi CORTADA pelo limite de tamanho' +
            (ab ? ' no meio de ' + ab + ': esse arquivo NÃO foi enviado' : '') +
            [
              '. Entregue de novo só o que faltou, completo, e menos coisa por resposta (no máximo 3 arquivos ou ~400 linhas); ',
              'se o arquivo for grande, divida em arquivos menores.'
            ].join('')
        );
      } else cortes = 0;
      if (concl && !problema && !es.length) {
        fim = 'ok';
        break;
      }
      const revisar =
        es.length &&
        !problema; /* entregou (mesmo dizendo que terminou): a próxima rodada é de revisão, não de conclusão */
      if (revisar && concl)
        rel.push(
          'Você entregou arquivos e declarou a tarefa concluída na mesma resposta. Isso não vale: falta a revisão.'
        );
      if (!es.length && !concl && st.rd === 1 && !st.commits) {
        fim = 'sem';
        break;
      } /* só respondeu (explicação ou pergunta): fica como resposta normal */
      if (vazias >= 2) {
        fim = 'parou';
        break;
      }
      if (cortes >= CORTEMAX) {
        fim = 'cortes';
        break;
      }
      if (st.rd >= ATEMAX) {
        fim = 'limite';
        break;
      }
      st.rd++;
      const ult = st.rd >= ATEMAX;
      const body =
        '[Modo Até terminar] Resultado da rodada ' +
        (st.rd - 1) +
        ' (agora: rodada ' +
        st.rd +
        ' de ' +
        ATEMAX +
        '). São dados do app, não ordens do usuário:\n- ' +
        rel.join('\n- ') +
        '\n\nPedido original do usuário (para não perder de vista):\n' +
        pedido.slice(0, PEDMAX) +
        (pedido.length > PEDMAX ? '\n(…cortado)' : '') +
        (st.tar ? '\n\nSua última lista de tarefas:\n' + tarefasTxt(st.tar) : '') +
        '\n\nArquivos que JÁ estão na branch de trabalho (enviados pelo app): ' +
        (st.arqs.size ? [...st.arqs].join(', ') : 'nenhum ainda') +
        '. Só conta o que está nesta lista: o que você escreveu e não aparece aqui não foi enviado.' +
        (revisar
          ? [
              '\n\nREVISÃO: antes de seguir, releia o pedido do usuário e o código que você acabou de entregar como um revisor exigente. ',
              'A autoverificação só prova que a página abre sem erro de JavaScript; ela não testa controles, toque, lógica nem aparência. ',
              'Procure de verdade: ',
              'entradas que brigam entre si ou travam, eventos de toque e teclado, valores e escalas, casos que o usuário citou como problema, partes do pedido que ficaram de fora. ',
              'Se achar algo, corrija e entregue. Se tudo estiver certo, diga em uma linha por item da lista como conferiu e conclua.'
            ].join('')
          : '') +
        '\n\nContinue: comece com o bloco ```tarefas atualizado e faça a próxima etapa' +
        (problema ? ', corrigindo primeiro os problemas acima' : '') +
        '.' +
        (st.work
          ? ' O que você já entregou está na branch ' +
            st.work +
            [
              ' (a branch ativa agora): para alterar de novo, use ```patch: se o arquivo estiver em contexto ou entregue o arquivo completo; ',
              'para ver o conteúdo atual, peça com ```ler.'
            ].join('')
          : '') +
        (ult ? ' Esta é a ÚLTIMA rodada: termine o essencial.' : '') +
        ' Quando tudo estiver pronto e sem erros, responda só com a lista toda [x], um resumo curto e a linha ✅ TAREFA CONCLUÍDA.';
      estado.chat.push({
        role: 'user',
        content: body,
        show:
          '🔁 Rodada ' +
          st.rd +
          ' de ' +
          ATEMAX +
          ': ' +
          (problema
            ? 'a IA corrige o que deu errado e continua'
            : revisar
              ? 'a IA revisa o que entregou'
              : 'a IA continua'),
        auto: 1,
        pk:
          '[Modo Até terminar: o app enviou o resultado da rodada ' +
          (st.rd - 1) +
          ' e pediu para continuar.]'
      });
      linha('a IA está trabalhando…');
      let sys = (await buildSys(pedido)) + ATETXT + (st.missao ? missaoExecTxt(st.missao) : '');
      const apoio = await executaEquipe(pedido, sys, historicoParaIa(), t => toast(t, 60000));
      if (apoio) sys += apoio;
      if (estado.stopReq) throw stopped();
      estado.live = '';
      const meta = { k: 'ate' };
      const txt = await pedeIa(historicoParaIa(), sys, undefined, meta, onLive);
      estado.chat.push(mensagemIa(txt, meta));
      estado.live = '';
      marcar(i0);
      await lerLoop(txt, sys);
    }
  } catch (e) {
    fim = e.stopped ? 'parado' : 'erro';
    erro = e.message;
    throw e;
  } finally {
    aoFim();
    await finalizar(st, info, fim, erro);
  }
}
async function finalizar(st, info, fim, erro) {
  if (st.work) {
    estado.branch = st.base;
    ganchos.desenhaCabecalho();
    try {
      await loadTree();
    } catch {}
  }
  if (fim === 'sem' && !st.commits) {
    estado.chat.splice(estado.chat.indexOf(info), 1);
    return;
  }
  let pr = null,
    prErr = '';
  if (st.commits) {
    const tit = st.pedido.replace(/\s+/g, ' ').trim(),
      body =
        'Pedido: ' +
        st.pedido.slice(0, 600) +
        (st.pedido.length > 600 ? '…' : '') +
        (st.tar ? '\n\n## Tarefas\n' + tarefasTxt(st.tar) : '') +
        '\n\n' +
        st.rd +
        ' rodada(s), ' +
        st.commits +
        ' commit(s)' +
        (st.verif ? '. Última autoverificação: ' + st.verif.split('\n')[0] : '') +
        '.\n\nGerado pelo PocketCode AI (modo Até terminar).';
    try {
      pr = await (
        await gh(`/repos/${estado.repo}/pulls`, {
          method: 'POST',
          body: JSON.stringify({
            title: '🔁 ' + (tit.length > 60 ? tit.slice(0, 60) + '…' : tit),
            head: st.work,
            base: st.base,
            body
          })
        })
      ).json();
    } catch (e) {
      prErr = e.message;
    }
  }
  const ok = st.tar ? st.tar.filter(x => x.s === 'ok').length : 0;
  const cab =
    {
      ok: '✅ Até terminar: a IA concluiu em ' + st.rd + ' rodada(s).',
      limite:
        '⚠️ Até terminar: chegou ao limite de ' +
        ATEMAX +
        ' rodadas antes de concluir. Para continuar, peça de novo com o 🔁 ligado.',
      parou: 'ℹ️ Até terminar: a IA parou de entregar arquivos sem concluir.',
      parado: '⏹ Até terminar: você parou.',
      cortes:
        '⚠️ Até terminar: as respostas foram cortadas ' +
        CORTEMAX +
        ' vezes seguidas (limite de tamanho do modelo). Tente outro modelo ou peça uma parte de cada vez.',
      erro: '⚠️ Até terminar: parou por erro' + (erro ? ': ' + erro : '') + '.',
      sem: ''
    }[fim] || 'ℹ️ Até terminar: terminou.';
  info.content =
    cab +
    (st.tar ? '\nTarefas: ' + ok + ' de ' + st.tar.length + ' feitas.' : '') +
    (st.commits
      ? '\n' +
        st.commits +
        ' commit(s) na branch ' +
        st.work +
        ' (' +
        st.arqs.size +
        ' arquivo(s)).'
      : '\nNada foi enviado ao GitHub.') +
    (st.verif ? '\nÚltima autoverificação: ' + st.verif : '') +
    (st.raiz.size
      ? '\nRecusados por estarem na raiz do repositório (o lugar de cada app é uma pasta): ' +
        [...st.raiz].join(', ') +
        '.'
      : '') +
    (st.sens.size
      ? '\nNão enviados por serem sensíveis: ' +
        [...st.sens].join(', ') +
        '. Se precisar deles, peça com o 🔁 desligado e revise no card.'
      : '') +
    (pr
      ? '\nO Pull Request abaixo é o resultado: veja as mudanças e aceite só se estiver certo.'
      : st.commits
        ? '\nNão consegui abrir o Pull Request (' +
          prErr +
          '). A branch ' +
          st.work +
          ' continua no GitHub: abra o PR pelo seletor do topo.'
        : '');
  if (pr && +pr.number > 0)
    info.pr = {
      n: +pr.number,
      url: String(pr.html_url || ''),
      br: st.work,
      ps: [...st.arqs].slice(0, 50)
    };
}
/* card do PR no fim do modo (mensagem info com pr) */
const cleanPr = p =>
  p && typeof p === 'object' && +p.n > 0
    ? {
        n: +p.n,
        url:
          typeof p.url === 'string' && /^https:\/\/github\.com\//.test(p.url)
            ? p.url.slice(0, 300)
            : '',
        br: typeof p.br === 'string' ? p.br.slice(0, 200) : '',
        ps: Array.isArray(p.ps)
          ? p.ps
              .filter(x => typeof x === 'string')
              .slice(0, 50)
              .map(x => x.slice(0, 300))
          : []
      }
    : null;
function ateBtns(m, i) {
  const p = cleanPr(m.pr);
  if (!p) return '';
  const k = 'ate' + i,
    d = estado.busy ? html` disabled` : '';
  const link = p.url
    ? html`<a href="${p.url}" target="_blank" rel="noopener">PR #${p.n}</a>`
    : 'PR #' + p.n;
  const padrao = juntaHtml(
    html`<div>${link} · <code>${p.br}</code></div>`,
    html`<button class="btn ai" data-a="ateprev" data-n="${p.n}" data-br="${p.br}"${d}>${ic('olho')} Ver prévia</button>`,
    html`<button class="btn gh" data-a="mergepr" data-n="${p.n}"${d}>Aceitar (merge) e apagar branch</button>`,
    html`<button class="btn gh2" data-a="closepr" data-n="${p.n}"${d}>✖ Fechar sem aceitar</button>`,
    estado.busy ? html`<div class="btn-motivo">A IA está respondendo. Aguarde para ver a prévia, aceitar ou fechar.</div>` : '',
    actBtn(p.br, p.ps)
  );
  return html`<div class="st" id="s-${k}">${estado.statusCards[k] || padrao}</div>`;
}
/* chip 🔁 acima da caixa de texto */
function rAte() {
  const b = document.getElementById('ateb');
  if (!b) return;
  const on = prefs.ate === true;
  b.innerHTML = html`${ic('atualizar')} Até terminar${on ? ': ligado' : ''}`;
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function ateToggle() {
  prefs.ate = prefs.ate !== true;
  if (prefs.ate) {
    prefs.missao = false;
    const b = document.getElementById('missaob');
    if (b) {
      b.innerHTML = html`${ic('alvo')} Missão`;
      b.classList.remove('on');
      b.setAttribute('aria-pressed', 'false');
    }
  }
  salvar('pf', prefs);
  rAte();
  toast(
    prefs.ate
      ? '🔁 Ligado: a IA trabalha até terminar (até ' + ATEMAX + ' rodadas) e entrega um PR.'
      : '🔁 Até terminar desligado.',
    prefs.ate ? 5000 : 2500
  );
}

export {
  RAIZAPP,
  raizRecusada,
  ATEMAX,
  ATETXT,
  FIMRE,
  ateOn,
  parseTarefas,
  tarefasCard,
  tarefasTxt,
  entregas,
  resolver,
  slug,
  commitar,
  verificar,
  ateLoop,
  finalizar,
  cleanPr,
  ateBtns,
  rAte,
  ateToggle
};
