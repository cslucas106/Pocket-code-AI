/* Modo "🔁 Até terminar" e lista de tarefas ao vivo (bloco ```tarefas).
   Ligado (prefs.ate, chip 🔁 acima da caixa de texto), a IA trabalha em rodadas: entrega os arquivos → o app faz o commit sozinho numa branch
   de trabalho (ai/tarefa-…) → autoverificação → o app manda o resultado de volta e a IA continua, até escrever ✅ TAREFA CONCLUÍDA ou chegar a
   ATEMAX rodadas. No fim o app abre um Pull Request (nada entra na branch principal sem você aceitar). Arquivos sensíveis (avisos-sensiveis.js)
   nunca são enviados sozinhos. Durante o modo, a branch ativa passa a ser a de trabalho (leitura, busca e patch veem o que já foi enviado);
   no fim volta para a original. */
import {
  servidor,
  salvar,
  blocos,
  esc,
  estado,
  ganchos,
  gh,
  historicoParaIa,
  loadTree,
  prefs,
  readFile,
  toast
} from './base.js';
import { sensivel } from './avisos-sensiveis.js';
import { pedeIa } from './chamada-ia.js';
import { onLive } from './chat-envio.js';
import { desenhaChat } from './chat-render.js';
import { actBtn } from './github-actions.js';
import { mensagemIa, lerLoop, stopped } from './leitura-auto.js';
import { applyPairs, parsePatch } from './patch.js';
import { TESTRE, WEB, arquivoParaPrevia, checkSet, hiddenRun, soNoChat } from './previa.js';
import { buildSys } from './prompts.js';
const ATEMAX = 8,
  CORTEMAX = 3,
  PEDMAX = 1500;
const ateOn = () =>
  !estado.free && !!estado.repo && !!estado.branch && !!servidor.github && prefs.ate === true;
const FIMRE = /^[ \t*_]*✅?[ \t]*TAREFA CONCLU[IÍ]DA[ \t.!*_]*$/im;
const ATETXT =
  [
    ' MODO "ATÉ TERMINAR" LIGADO: você trabalha sozinho, em rodadas, até a tarefa ficar pronta. ',
    'Em TODA resposta, comece com um bloco cercado cuja linha de abertura seja exatamente ```tarefas, com as etapas da tarefa, uma por linha, marcadas assim: ',
    '[x] feita, [>] fazendo agora, [ ] a fazer (de 2 a 8 etapas curtas; ',
    'mantenha as mesmas etapas entre as rodadas e mude só as marcas, a não ser que descubra algo novo). ',
    'Depois faça a próxima etapa e entregue os arquivos com ```file: ou ```patch:, como sempre (```ler e ```buscar continuam valendo). ',
    'O app envia sozinho o que você entregar para uma branch de trabalho (commit), roda a autoverificação e manda o resultado de volta para você continuar. ',
    'Você tem até '
  ].join('') +
  ATEMAX +
  [
    ' rodadas: ',
    'em cada resposta entregue NO MÁXIMO 3 arquivos (ou cerca de 400 linhas no total), para a resposta não ser cortada pelo limite de tamanho; ',
    'o resto vai nas rodadas seguintes. Arquivo grande demais: divida em arquivos menores. Não pergunte nada ao usuário nem peça confirmação: ',
    'decida o mais razoável e siga. Cada app novo vai numa pasta própria (ex.: nave-espacial/): ',
    'nunca crie arquivos de app na raiz nem substitua o index.html da raiz quando ele é a página inicial do repositório; ',
    'o app recusa. ',
    'Neste modo o app NÃO envia arquivos sensíveis (.github/, package.json e outros de dependências, Dockerfile, functions/, scripts .sh, .env); ',
    'se a tarefa precisar deles, diga isso no resumo final. A autoverificação do app só confere se a página abre sem erro de JavaScript: ',
    'ela NÃO testa controles, toque, lógica, física nem aparência. ',
    'Por isso, não marque [x] numa etapa de teste ou revisão só porque escreveu o código: ',
    'depois de cada entrega o app pede uma rodada de revisão, em que você relê o pedido e o código entregue e procura problemas de verdade. ',
    'Só conclua numa resposta SEM arquivos, depois de revisar a última entrega: ',
    'lista toda marcada [x], um resumo curto do que foi feito e de como você conferiu cada ponto e, na última linha, exatamente: ',
    '✅ TAREFA CONCLUÍDA. No fim o app abre um Pull Request para o usuário revisar.'
  ].join('');

/* ---------- Lista de tarefas ---------- */
/* [{s:'ok'|'faz'|'', t}] do bloco ```tarefas (aceita a lista ainda sendo escrita); null se não há */
function parseTarefas(t) {
  const m = /```tarefas[ \t]*\n([\s\S]*?)(```|$)/i.exec(String(t || ''));
  if (!m) return null;
  const a = m[1]
    .split('\n')
    .map(l => {
      const x = /^\s*(?:[-*]\s*|\d+[.)]\s*)?\[([^\]]?)\]\s*(.+)$/.exec(l);
      if (x)
        return { s: /[xX✓✔]/.test(x[1]) ? 'ok' : /[>~]/.test(x[1]) ? 'faz' : '', t: x[2].trim() };
      const y = l.trim().replace(/^(?:[-*]\s*|\d+[.)]\s*)/, '');
      return y ? { s: '', t: y } : null;
    })
    .filter(Boolean);
  return a.length ? a : null;
}
const ICO = { ok: '✅', faz: '⏳', '': '⬜' };
function tarefasCard(code) {
  const a = parseTarefas('```tarefas\n' + code + '\n```') || [],
    ok = a.filter(x => x.s === 'ok').length;
  return (
    `<div class="card tarefas"><div class="cp">📋 Tarefas · ${ok} de ${a.length}</div><div class="tl">` +
    a
      .slice(0, 20)
      .map(x => `<div class="${x.s || 'nao'}">${ICO[x.s]} ${esc(x.t)}</div>`)
      .join('') +
    '</div></div>'
  );
}
const tarefasTxt = a => (a ? a.map(x => ICO[x.s] + ' ' + x.t).join('\n') : '');

/* ---------- Entregas da resposta ---------- */
const norm = p => {
  const c = String(p || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  return c && !c.split('/').some(x => x === '..' || x === '.' || !x) ? c : '';
};
/* blocos file:/patch: fechados de uma resposta, por arquivo (patch depois de file no mesmo arquivo vale por cima dele) */
function entregas(t) {
  const map = new Map();
  let f;
  for (const k of blocos(t)) {
    if (!k.ok) continue;
    const info = k.info,
      code = k.code.replace(/\n$/, '');
    if ((f = /^file:\s*(.+)$/i.exec(info))) {
      const p = norm(f[1]);
      if (p) map.set(p, { path: p, code, pairs: [] });
    } else if ((f = /^patch:\s*(.+)$/i.exec(info))) {
      const p = norm(f[1]);
      if (!p) continue;
      const pr = parsePatch(code),
        e = map.get(p) || { path: p, pairs: [] };
      if (!pr || !pr.length) e.bad = 1;
      else e.pairs.push(...pr);
      map.set(p, e);
    }
  }
  return [...map.values()];
}
/* conteúdo final de cada arquivo (patch aplicado sobre a branch de trabalho); o que não dá para enviar vira problema para a IA */
async function resolver(es, ate) {
  const ok = [],
    prob = [],
    sens = [];
  for (const e of es) {
    const w = sensivel(e.path);
    if (w) {
      sens.push(e.path);
      prob.push(
        e.path +
          ': arquivo sensível (' +
          w +
          '); o modo Até terminar não envia esse tipo de arquivo'
      );
      continue;
    }
    if (e.bad) {
      prob.push(
        e.path +
          ': bloco patch incompleto ou fora do formato. Entregue o arquivo completo com file:'
      );
      continue;
    }
    let c = e.code;
    if (e.pairs.length) {
      if (c == null && !estado.tree.some(x => x.path === e.path)) {
        const v = await arquivoParaPrevia(e.path, ate);
        if (v) c = v.code;
      } /* só no chat: patch por cima da versão do chat */
      if (c == null) {
        try {
          c = await readFile(e.path);
        } catch (x) {
          prob.push(
            e.path +
              ': ' +
              (/not found/i.test(x.message)
                ? 'o arquivo não existe na branch; entregue-o completo com file:'
                : x.message)
          );
          continue;
        }
      }
      const r = applyPairs(c, e.pairs);
      if (r.err) {
        prob.push(e.path + ': ' + r.err + ' Entregue o arquivo completo com file:');
        continue;
      }
      c = r.code;
    }
    ok.push({ path: e.path, code: c });
  }
  return { ok, prob, sens };
}

/* ---------- Raiz do repositório ---------- */
/* Repositório de vários apps (cada um numa pasta, com a página inicial do PocketCode na raiz): arquivo de app na raiz é erro da IA.
   Recusa: index.html/README.md da raiz quando a raiz é a página inicial (meta generator pocketcode-home), e arquivo NOVO de app
   (html/css/js/md) na raiz quando o repositório tem a página inicial ou apps em pastas. Devolve [{path, w}]. */
const RAIZAPP = /^[^\/]+\.(html?|css|m?js|md)$/i;
async function raizRecusada(files) {
  const raiz = files.filter(f => RAIZAPP.test(f.path));
  if (!raiz.length) return [];
  const tem = p => estado.tree.some(x => x.path === p),
    pastas = estado.tree.some(x => /^[^\/]+\/index\.html?$/i.test(x.path));
  let home = false;
  if (tem('index.html')) {
    try {
      home = /pocketcode-home/.test(await readFile('index.html'));
    } catch {}
  }
  if (!home && !pastas) return []; /* repositório de um app só (ou vazio): a raiz é o lugar certo */
  return raiz
    .filter(f => (home && /^(index\.html?|README\.md)$/i.test(f.path)) || !tem(f.path))
    .map(f => ({
      path: f.path,
      w:
        home && /^index\.html?$/i.test(f.path)
          ? 'é a página inicial do repositório (lista dos apps)'
          : 'arquivo de app na raiz de um repositório de vários apps'
    }));
}

/* ---------- GitHub ---------- */
const slug = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(w => w.length > 2)
    .slice(0, 3)
    .join('-')
    .slice(0, 24) || 'tarefa';
/* um commit com todos os arquivos na branch de trabalho (cria a branch no 1º); devolve false se nada mudou */
async function commitar(files, st, rd) {
  const R = '/repos/' + estado.repo;
  if (!st.head)
    st.head = (await (await gh(`${R}/git/ref/heads/${encodeURI(st.base)}`)).json()).object.sha;
  const pai = await (await gh(`${R}/git/commits/${st.head}`)).json();
  const tr = await (
    await gh(`${R}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({
        base_tree: pai.tree.sha,
        tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', content: f.code }))
      })
    })
  ).json();
  if (tr.sha === pai.tree.sha) return false;
  const nm = files.map(f => f.path.split('/').pop()).join(', ');
  const cm = await (
    await gh(`${R}/git/commits`, {
      method: 'POST',
      body: JSON.stringify({
        message:
          'AI (até terminar) rodada ' + rd + ': ' + (nm.length > 60 ? nm.slice(0, 60) + '…' : nm),
        tree: tr.sha,
        parents: [st.head]
      })
    })
  ).json();
  if (!st.work) {
    const w = 'ai/tarefa-' + slug(st.pedido) + '-' + Date.now().toString(36);
    await gh(`${R}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: 'refs/heads/' + w, sha: cm.sha })
    });
    st.work = w;
    estado.branch = w;
    ganchos.desenhaCabecalho(); /* não grava: se o app fechar no meio, volta para a branch original */
  } else
    await gh(`${R}/git/refs/heads/${encodeURI(st.work)}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: cm.sha })
    });
  st.head = cm.sha;
  st.commits++;
  files.forEach(f => st.arqs.add(f.path));
  await loadTree();
  return true;
}
/* autoverificação do que acabou de ir para a branch (a mesma prévia escondida do checkLoop) */
async function verificar(files, todos) {
  if (prefs.chk === false) return { ok: true, txt: 'desligada nos Ajustes' };
  const bl = files.filter(f => WEB.test(f.path) && !TESTRE.test(f.path));
  if (!bl.length)
    return { ok: true, txt: 'nada para verificar nesta rodada (sem HTML, CSS ou JS)' };
  let set;
  try {
    set = await checkSet(bl);
  } catch (e) {
    return { ok: true, txt: 'não rodou: ' + e.message };
  }
  if (!set.files) {
    /* arquivo novo de um app web que nenhum HTML carrega: quase sempre a IA esqueceu o <script>/<link> */
    const sem = set.notes.some(n => /não achei um index\.html que use/.test(n)),
      web = bl.some(f => {
        const d = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '';
        return [
          ...estado.tree.map(x => x.path),
          ...(todos || []).map(x => x.path),
          ...soNoChat()
        ].includes(d + 'index.html');
      });
    if (sem && web)
      return {
        ok: false,
        txt:
          '⚠️ ' +
          bl.map(f => f.path).join(', ') +
          ' não é carregado por nenhum HTML: inclua o <script> (ou <link>) no index.html do app, senão isso não funciona'
      };
    return { ok: true, txt: 'não rodou: ' + set.notes.join('; ') };
  }
  if (estado.stopReq) throw stopped();
  const errs = await hiddenRun(set.files, set.main);
  if (!errs.length)
    return { ok: true, txt: '✅ a prévia de ' + set.main + ' abriu sem erros de JavaScript' };
  return {
    ok: false,
    txt:
      '⚠️ erro ao abrir ' +
      set.main +
      ':\n' +
      errs
        .slice(0, 8)
        .map(x => '  ' + x.m + (x.l ? ' (linha ' + x.l + ')' : ''))
        .join('\n')
  };
}

/* ---------- O ciclo ---------- */
const marcar = i0 => {
  for (let i = i0; i < estado.chat.length; i++)
    if (estado.chat[i].role === 'assistant') estado.chat[i].ate = 1;
};
const ultimaIA = () => [...estado.chat].reverse().find(m => m.role === 'assistant');
/* roda depois da 1ª resposta (e do lerLoop dela). i0 = índice da mensagem do usuário que começou */
async function ateLoop(pedido, i0) {
  const st = {
    pedido,
    base: estado.branch,
    work: '',
    head: '',
    commits: 0,
    arqs: new Set(),
    sens: new Set(),
    raiz: new Set(),
    verif: '',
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
      const sys = (await buildSys(pedido)) + ATETXT;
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
    d = estado.busy ? ' disabled' : '';
  const link = p.url
    ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">PR #${p.n}</a>`
    : 'PR #' + p.n;
  const padrao =
    `<div>${link} · <code>${esc(p.br)}</code></div>` +
    `<button class="btn ai" data-a="ateprev" data-n="${p.n}" data-br="${esc(p.br)}"${d}>👁 Ver prévia</button>` +
    `<button class="btn gh" data-a="mergepr" data-n="${p.n}"${d}>Aceitar (merge) e apagar branch</button>` +
    `<button class="btn gh2" data-a="closepr" data-n="${p.n}"${d}>✖ Fechar sem aceitar</button>` +
    actBtn(p.br, p.ps);
  return `<div class="st" id="s-${k}">${estado.statusCards[k] || padrao}</div>`;
}
/* chip 🔁 acima da caixa de texto */
function rAte() {
  const b = document.getElementById('ateb');
  if (!b) return;
  const on = prefs.ate === true;
  b.textContent = '🔁 Até terminar' + (on ? ': ligado' : '');
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function ateToggle() {
  prefs.ate = prefs.ate !== true;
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
