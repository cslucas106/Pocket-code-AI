/* Modo 🔁 Até terminar, parte 2: o que a IA entregou numa rodada (entregas, resolver), a proteção da raiz de repositórios de
   vários apps (raizRecusada), o commit na branch de trabalho (commitar) e a verificação (verificar). O ciclo fica em ate-terminar.js. */
import { blocos, estado, ganchos, gh, loadTree, prefs, readFile } from './base.js';
import { sensivel } from './avisos-sensiveis.js';
import { stopped } from './leitura-auto.js';
import { applyPairs, parsePatch } from './patch.js';
import { TESTRE, WEB, arquivoParaPrevia, checkSet, hiddenRun, soNoChat } from './previa.js';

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

export { norm, entregas, resolver, RAIZAPP, raizRecusada, slug, commitar, verificar };
