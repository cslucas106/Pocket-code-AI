/* Modo Vídeo e Mídia, parte do GitHub: grava o pedido no repositório público dos vídeos (meus-videos),
   dispara o workflow, acompanha e acha o Release com os arquivos. Tudo pelo proxy (gh), com o token do Cloudflare. */
import { b64, estado, gh, prefs, salvar } from './base.js';

const WF_VIDEO = 'video.yml',
  WF_VOZ = 'voz.yml',
  ESPERA_INICIO = 90000, // o GitHub às vezes demora para criar a execução
  ESPERA_TOTAL = 40 * 60000;

let login = '';
/** "dono/meus-videos": o que está em Ajustes, ou meus-videos na conta do token */
async function repoVideos() {
  if (prefs.vRepo) return prefs.vRepo;
  if (!login) {
    try {
      login = (await (await gh('/user')).json()).login || '';
    } catch {
      login = (estado.repo || '').split('/')[0];
    }
  }
  return login ? login + '/meus-videos' : '';
}
function trocaRepoVideos(r) {
  prefs.vRepo = r;
  salvar('pf', prefs);
}

/** Confere se o repositório existe e tem os workflows. Devolve { ok, msg, publico, ramo }. */
async function confereRepo() {
  const r = await repoVideos();
  if (!r)
    return {
      ok: false,
      msg: 'Não sei qual é a sua conta do GitHub. Escreva o repositório em Ajustes do Vídeo.'
    };
  let info;
  try {
    info = await (await gh(`/repos/${r}`)).json();
  } catch (e) {
    return {
      ok: false,
      msg:
        e.st === 404
          ? `O repositório ${r} não existe (ou o token não enxerga). Crie-o público no GitHub.`
          : String(e.message || e)
    };
  }
  try {
    await gh(`/repos/${r}/actions/workflows/${WF_VIDEO}`);
  } catch (e) {
    return {
      ok: false,
      msg: `O repositório ${r} existe, mas ainda não tem o workflow ${WF_VIDEO}. Copie os arquivos do modelo meus-videos.`,
      publico: !info.private,
      ramo: info.default_branch
    };
  }
  return {
    ok: true,
    msg: `${r} pronto${info.private ? ' (privado: gasta minutos do seu plano)' : ''}.`,
    publico: !info.private,
    ramo: info.default_branch || 'main'
  };
}

/** Nome do pedido: título em minúsculas sem acento + data, ex. quantos-somos-20261123-1530 */
function nomePedido(titulo) {
  const base =
    String(titulo || 'video')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'video';
  const d = new Date(),
    z = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${base}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;
}

/** Grava pedidos/<nome>.json no ramo principal (cria ou atualiza). */
async function enviaPedido(nome, pedido, ramo) {
  const r = await repoVideos(),
    path = `pedidos/${nome}.json`;
  let sha;
  try {
    sha = (await (await gh(`/repos/${r}/contents/${path}?ref=${encodeURIComponent(ramo)}`)).json())
      .sha;
  } catch (e) {
    if (e.st !== 404) throw e;
  }
  await gh(`/repos/${r}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({
      message:
        (pedido.tipo === 'voz' ? '🎙️ Narração: ' : '🎬 Vídeo: ') +
        String(pedido.titulo || nome).slice(0, 60),
      content: b64(JSON.stringify(pedido, null, 2) + '\n'),
      branch: ramo,
      ...(sha ? { sha } : {})
    })
  });
}

/**
 * Grava vários arquivos num commit só (o pedido + as imagens de fundo), pela API de dados do Git.
 * arquivos: [{ path, base64 }]. Usa só chamadas da lista GH_ROTAS (ref, commit, blobs, trees, commits, PATCH ref).
 */
async function enviaArquivos(ramo, arquivos, msg) {
  const r = await repoVideos();
  const j = async (/** @type {string} */ c, /** @type {any} */ o = {}) =>
    (await gh(`/repos/${r}${c}`, o)).json();
  const ref = await j(`/git/ref/heads/${encodeURIComponent(ramo)}`);
  const pai = ref.object.sha;
  const base = (await j(`/git/commits/${pai}`)).tree.sha;
  const tree = [];
  for (const a of arquivos) {
    const blob = await j('/git/blobs', {
      method: 'POST',
      body: JSON.stringify({ content: a.base64, encoding: 'base64' })
    });
    tree.push({ path: a.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const arvore = await j('/git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: base, tree })
  });
  const commit = await j('/git/commits', {
    method: 'POST',
    body: JSON.stringify({ message: msg, tree: arvore.sha, parents: [pai] })
  });
  await gh(`/repos/${r}/git/refs/heads/${encodeURIComponent(ramo)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha })
  });
}

const pausa = (/** @type {number} */ ms) => new Promise(ok => setTimeout(ok, ms));

/** Dispara o workflow e espera a execução aparecer. Devolve a execução (id, run_number, html_url…). */
async function dispara(nome, ramo, wf = WF_VIDEO) {
  const r = await repoVideos(),
    base = `/repos/${r}/actions/workflows/${wf}`,
    lista = `${base}/runs?event=workflow_dispatch&per_page=10`;
  const antes = new Set(
    ((await (await gh(lista)).json()).workflow_runs || []).map((/** @type {any} */ x) => x.id)
  );
  await gh(`${base}/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: ramo, inputs: { pedido: nome } })
  });
  const t0 = Date.now();
  for (;;) {
    await pausa(4000);
    const nova = ((await (await gh(lista)).json()).workflow_runs || []).find(
      (/** @type {any} */ x) => !antes.has(x.id)
    );
    if (nova) return nova;
    if (Date.now() - t0 > ESPERA_INICIO)
      throw Error(
        'O GitHub não começou a execução em 90 segundos. Veja a aba Actions do repositório.'
      );
  }
}

/** Uma olhada na execução: { run, passos: [{nome, status, conclusao}] } */
async function olhaExecucao(id) {
  const r = await repoVideos();
  const run = await (await gh(`/repos/${r}/actions/runs/${id}`)).json();
  let passos = [];
  try {
    const jobs = (await (await gh(`/repos/${r}/actions/runs/${id}/jobs`)).json()).jobs || [];
    passos = ((jobs[0] && jobs[0].steps) || []).map((/** @type {any} */ s) => ({
      nome: s.name,
      status: s.status,
      conclusao: s.conclusion
    }));
  } catch {}
  return { run, passos };
}

/** Acompanha até terminar. aviso({run, passos}) a cada olhada; parar() = true interrompe o acompanhamento (a execução segue). */
async function acompanha(id, aviso, parar) {
  const t0 = Date.now();
  for (;;) {
    const v = await olhaExecucao(id);
    aviso(v);
    if (v.run.status === 'completed') return v;
    if (Date.now() - t0 > ESPERA_TOTAL)
      throw Error('Passou de 40 minutos. A execução continua no GitHub.');
    for (let i = 0; i < 6; i++) {
      await pausa(1000);
      if (parar()) return null;
    }
  }
}

async function cancela(id) {
  const r = await repoVideos();
  await gh(`/repos/${r}/actions/runs/${id}/cancel`, { method: 'POST', body: '{}' });
}

/** Release da execução (tag video-<nome>-<número> ou voz-<nome>-<número>), ou null se ainda não existe */
async function releaseDe(prefixo, nome, numero) {
  const r = await repoVideos();
  try {
    return await (await gh(`/repos/${r}/releases/tags/${prefixo}-${nome}-${numero}`)).json();
  } catch (e) {
    if (e.st === 404) return null;
    throw e;
  }
}

/** Últimos Releases (vídeos e narrações) */
async function listaReleases() {
  const r = await repoVideos();
  return (await (await gh(`/repos/${r}/releases?per_page=40`)).json()) || [];
}

/** Arquivo de um Release pelo nome */
const arquivo = (/** @type {any} */ rel, /** @type {string} */ n) =>
  ((rel && rel.assets) || []).find((/** @type {any} */ a) => a.name === n) || null;

/** Lê o pedido gravado (para refazer com outra voz) */
async function lePedido(nome, ramo) {
  const r = await repoVideos();
  const j = await (
    await gh(`/repos/${r}/contents/pedidos/${nome}.json?ref=${encodeURIComponent(ramo)}`)
  ).json();
  return JSON.parse(decodeURIComponent(escape(atob(String(j.content || '').replace(/\s/g, '')))));
}

export {
  WF_VIDEO,
  WF_VOZ,
  repoVideos,
  trocaRepoVideos,
  confereRepo,
  nomePedido,
  enviaPedido,
  enviaArquivos,
  dispara,
  olhaExecucao,
  acompanha,
  cancela,
  releaseDe,
  listaReleases,
  arquivo,
  lePedido
};
