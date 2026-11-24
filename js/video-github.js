/* Modo Vídeo e Mídia, parte do GitHub: grava o pedido no repositório público dos vídeos (meus-videos),
   dispara o workflow, acompanha e acha o Release com os arquivos. Tudo pelo proxy (gh), com o token do Cloudflare. */
import { b64, estado, gh, prefs, salvar } from './base.js';

const pausa = (/** @type {number} */ ms) => new Promise(ok => setTimeout(ok, ms));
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
  ramoGuardado = '';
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

/* Um item por pasta no repositório dos vídeos: videos/<nome>/ (pedido.json, fundos/, LEIAME.md), audios/<nome>/ e imagens/<nome>/ */
const PASTAS = /** @type {Record<string, string>} */ ({
  video: 'videos',
  voz: 'audios',
  imagem: 'imagens'
});
const pastaDoItem = (/** @type {string} */ tipo, /** @type {string} */ nome) =>
  `${PASTAS[tipo] || 'videos'}/${nome}`;

/** Grava audios/<nome>/pedido.json (narração) ou videos/<nome>/pedido.json no ramo principal (cria ou atualiza). */
async function enviaPedido(nome, pedido, ramo) {
  const r = await repoVideos(),
    path = `${pastaDoItem(pedido.tipo === 'voz' ? 'voz' : 'video', nome)}/pedido.json`;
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
 * arquivos: [{ path, base64 }] para criar/trocar ou [{ path, apaga: true }] para apagar.
 * Usa só chamadas da lista GH_ROTAS (ref, commit, blobs, trees, commits, PATCH ref). Se outro commit chegou no meio
 * (o LEIAME.md que o Actions grava, por exemplo), o GitHub recusa o PATCH (422) e ele monta o commit de novo em cima (até 3 vezes).
 */
async function enviaArquivos(ramo, arquivos, msg) {
  const r = await repoVideos();
  const j = async (/** @type {string} */ c, /** @type {any} */ o = {}) =>
    (await gh(`/repos/${r}${c}`, o)).json();
  const blobs = [];
  for (const a of arquivos) {
    if (a.apaga) {
      blobs.push({ path: a.path, mode: '100644', type: 'blob', sha: null });
      continue;
    }
    const blob = await j('/git/blobs', {
      method: 'POST',
      body: JSON.stringify({ content: a.base64, encoding: 'base64' })
    });
    blobs.push({ path: a.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  for (let tentativa = 1; ; tentativa++) {
    const ref = await j(`/git/ref/heads/${encodeURIComponent(ramo)}`);
    const pai = ref.object.sha;
    const base = (await j(`/git/commits/${pai}`)).tree.sha;
    const arvore = await j('/git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: base, tree: blobs })
    });
    const commit = await j('/git/commits', {
      method: 'POST',
      body: JSON.stringify({ message: msg, tree: arvore.sha, parents: [pai] })
    });
    try {
      await gh(`/repos/${r}/git/refs/heads/${encodeURIComponent(ramo)}`, {
        method: 'PATCH',
        body: JSON.stringify({ sha: commit.sha })
      });
      return commit.sha;
    } catch (e) {
      if (e.st !== 422 || tentativa >= 3) throw e;
      await pausa(1500 * tentativa);
    }
  }
}

/** Ramo principal do repositório dos vídeos (guardado depois da primeira consulta) */
let ramoGuardado = '';
async function ramoVideos() {
  if (ramoGuardado) return ramoGuardado;
  const r = await repoVideos();
  ramoGuardado = (await (await gh(`/repos/${r}`)).json()).default_branch || 'main';
  return ramoGuardado;
}

/** Todos os arquivos do ramo (caminhos), numa chamada só */
async function arquivosDoRepo(ramo) {
  const r = await repoVideos();
  const t = await (
    await gh(`/repos/${r}/git/trees/${encodeURIComponent(ramo)}?recursive=1`)
  ).json();
  return ((t && t.tree) || [])
    .filter((/** @type {any} */ x) => x.type === 'blob')
    .map((/** @type {any} */ x) => String(x.path));
}

/** Apaga as pastas (e arquivos soltos) num commit só. Devolve quantos arquivos saíram (0 = nada para apagar). */
async function apagaCaminhos(ramo, caminhos, msg) {
  const todos = await arquivosDoRepo(ramo);
  const sai = todos.filter(p => caminhos.some(c => p === c || p.startsWith(c + '/')));
  if (sai.length)
    await enviaArquivos(
      ramo,
      sai.map(path => ({ path, apaga: true })),
      msg
    );
  return sai.length;
}

/** Tag de Release do app → { tipo: 'video'|'voz', nome, numero } (video-<nome>-<execução>); null se não for do app */
function itemDoRelease(tag) {
  const m = /^(video|voz)-([a-z0-9][a-z0-9-]*)-(\d+)$/.exec(String(tag || ''));
  return m ? { tipo: m[1], nome: m[2], numero: Number(m[3]) } : null;
}

/** Tira do LEIAME.md a linha da versão apagada (as linhas apontam para /releases/tag/<tag>) */
const semVersao = (/** @type {string} */ texto, /** @type {string} */ tag) =>
  String(texto || '')
    .split('\n')
    .filter(l => !l.includes(`/releases/tag/${tag})`))
    .join('\n');

/**
 * Apaga um vídeo ou uma narração: o Release (com os arquivos), a tag e a pasta do item (videos/<nome> ou audios/<nome>).
 * Se ainda existe outra versão do mesmo item (gerado de novo com outra voz), a pasta fica e só sai a linha dele do LEIAME.md.
 * Devolve { pasta: 'apagada'|'mantida'|'sem pasta', outras }.
 */
async function apagaItem(rel) {
  const r = await repoVideos(),
    it = itemDoRelease(rel && rel.tag_name);
  if (!it) throw Error('Esse Release não é de um vídeo nem de uma narração feitos pelo app.');
  await gh(`/repos/${r}/releases/${rel.id}`, { method: 'DELETE' });
  try {
    await gh(`/repos/${r}/git/refs/tags/${rel.tag_name}`, { method: 'DELETE' });
  } catch (e) {
    if (e.st !== 404 && e.st !== 422) throw e; // tag que já não existia
  }
  const outras = (await listaReleases(100)).filter((/** @type {any} */ x) => {
    const o = itemDoRelease(x.tag_name);
    return x.id !== rel.id && o && o.tipo === it.tipo && o.nome === it.nome;
  }).length;
  const ramo = await ramoVideos(),
    pasta = pastaDoItem(it.tipo, it.nome),
    rotulo = (it.tipo === 'voz' ? '🗑 Narração: ' : '🗑 Vídeo: ') + it.nome;
  if (outras) {
    try {
      const j = await (
        await gh(`/repos/${r}/contents/${pasta}/LEIAME.md?ref=${encodeURIComponent(ramo)}`)
      ).json();
      const antes = decodeURIComponent(escape(atob(String(j.content || '').replace(/\s/g, ''))));
      const depois = semVersao(antes, rel.tag_name);
      if (depois !== antes)
        await enviaArquivos(ramo, [{ path: `${pasta}/LEIAME.md`, base64: b64(depois) }], rotulo);
    } catch (e) {
      if (e.st !== 404) throw e;
    }
    return { pasta: 'mantida', outras };
  }
  // o app antes da 1.7.0 gravava em pedidos/<nome>.json e pedidos/<nome>/
  const n = await apagaCaminhos(
    ramo,
    [pasta, `pedidos/${it.nome}.json`, `pedidos/${it.nome}`],
    rotulo
  );
  return { pasta: n ? 'apagada' : 'sem pasta', outras: 0 };
}

/** Salva uma imagem da Galeria em imagens/<nome>/ (imagem.jpg|png + LEIAME.md com a descrição). Devolve { nome, ramo, url }. */
async function salvaImagemNoGitHub(g) {
  const r = await repoVideos(),
    ramo = await ramoVideos(),
    nome = nomePedido(g.p || 'imagem'),
    pasta = pastaDoItem('imagem', nome),
    ext = g.mime === 'image/png' ? 'png' : 'jpg';
  const leiame = [
    `# 🖼️ ${String(g.p || 'Imagem').slice(0, 80)}`,
    '',
    `Imagem gerada pelo modo Mídia do PocketCode AI em ${new Date(g.t || Date.now()).toLocaleString('pt-BR')}.`,
    '',
    '## Descrição usada',
    '',
    ...String(g.p || '')
      .split('\n')
      .map(l => '> ' + l),
    ''
  ].join('\n');
  await enviaArquivos(
    ramo,
    [
      { path: `${pasta}/imagem.${ext}`, base64: g.data },
      { path: `${pasta}/LEIAME.md`, base64: b64(leiame) }
    ],
    '🖼️ Imagem: ' + String(g.p || nome).slice(0, 60)
  );
  return { nome, ramo, url: `https://github.com/${r}/tree/${ramo}/${pasta}` };
}

/** Imagens salvas no GitHub (as pastas imagens/<nome>/): [{ nome, url }] */
async function imagensNoGitHub() {
  const r = await repoVideos(),
    ramo = await ramoVideos();
  const nomes = new Set();
  for (const p of await arquivosDoRepo(ramo)) {
    const m = /^imagens\/([^/]+)\/imagem\.(jpg|png)$/.exec(p);
    if (m) nomes.add(m[1]);
  }
  return [...nomes]
    .sort()
    .reverse()
    .map(nome => ({ nome, url: `https://github.com/${r}/tree/${ramo}/imagens/${nome}` }));
}

/** Apaga imagens/<nome>/ do GitHub */
async function apagaImagemNoGitHub(nome) {
  return apagaCaminhos(await ramoVideos(), [pastaDoItem('imagem', nome)], '🗑 Imagem: ' + nome);
}

/** Dispara o workflow e espera a execução aparecer. extra = outras entradas do workflow (ex.: { modo: 'storyboard' }). Devolve a execução (id, run_number, html_url…). */
async function dispara(nome, ramo, wf = WF_VIDEO, extra = {}) {
  const r = await repoVideos(),
    base = `/repos/${r}/actions/workflows/${wf}`,
    lista = `${base}/runs?event=workflow_dispatch&per_page=10`;
  const antes = new Set(
    ((await (await gh(lista)).json()).workflow_runs || []).map((/** @type {any} */ x) => x.id)
  );
  await gh(`${base}/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: ramo, inputs: { ...extra, pedido: nome } })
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

/* Com o app minimizado o celular congela a página e a internet some ("Failed to fetch"). O GitHub continua trabalhando do lado
   de lá; aqui o acompanhamento espera o app voltar à tela e tenta de novo, em vez de dar erro. */
const FALHAS_REDE_MAX = 30; // ~3 minutos seguidos sem conseguir falar com o proxy (com o app aberto)
const esperaTela = (/** @type {() => boolean} */ parar) =>
  new Promise(ok => {
    if (!document.hidden || parar()) return ok(undefined);
    const fim = () => {
      if (document.hidden && !parar()) return;
      document.removeEventListener('visibilitychange', fim);
      clearInterval(t);
      ok(undefined);
    };
    const t = setInterval(fim, 1000);
    document.addEventListener('visibilitychange', fim);
  });
/** Erro de rede (sem resposta do proxy), diferente de um erro que o GitHub respondeu (e.st) */
const ehRede = (/** @type {any} */ e) =>
  !!e &&
  !e.st &&
  (e.name === 'TypeError' || /fetch|network|rede|Load failed/i.test(String(e.message)));

/** Acompanha até terminar. aviso({run, passos}) a cada olhada; parar() = true interrompe o acompanhamento (a execução segue).
    Sem internet (ou com o app minimizado) ele espera e tenta de novo; só desiste depois de FALHAS_REDE_MAX tentativas seguidas. */
async function acompanha(id, aviso, parar) {
  const t0 = Date.now();
  let falhas = 0;
  for (;;) {
    await esperaTela(parar);
    if (parar()) return null;
    let v;
    try {
      v = await olhaExecucao(id);
      falhas = 0;
    } catch (e) {
      if (!ehRede(e) || ++falhas >= FALHAS_REDE_MAX) throw e;
      for (let i = 0; i < 6; i++) {
        await pausa(1000);
        if (parar()) return null;
      }
      continue;
    }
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
async function listaReleases(quantos = 40) {
  const r = await repoVideos();
  return (await (await gh(`/repos/${r}/releases?per_page=${quantos}`)).json()) || [];
}

/** Arquivo de um Release pelo nome */
const arquivo = (/** @type {any} */ rel, /** @type {string} */ n) =>
  ((rel && rel.assets) || []).find((/** @type {any} */ a) => a.name === n) || null;

/** Storyboard (Release storyboard-<nome>-<número>): [{ n, tipo, inicio, fim, url }] na ordem das cenas. Os tempos (segundos na
    narracao.mp3) vêm do comentário <!-- storyboard:[…] --> que o workflow põe no texto do Release; foto que não veio fica de fora. */
function storyboardDoRelease(rel) {
  const m = /<!-- storyboard:(\[[\s\S]*?\]) -->/.exec(String((rel && rel.body) || ''));
  let l = [];
  try {
    l = m ? JSON.parse(m[1]) : [];
  } catch {}
  return (Array.isArray(l) ? l : [])
    .map((/** @type {any} */ q) => {
      const a = q && typeof q.arquivo === 'string' && arquivo(rel, q.arquivo);
      return a
        ? {
            n: Number(q.n) || 0,
            tipo: String(q.tipo || ''),
            inicio: Math.max(0, Number(q.inicio) || 0),
            fim: Math.max(0, Number(q.fim) || 0),
            url: String(a.browser_download_url || ''),
            aviso: typeof q.aviso === 'string' ? q.aviso.slice(0, 300) : ''
          }
        : null;
    })
    .filter(Boolean);
}

/** Apaga um storyboard que não virou vídeo: o Release, a tag e (pasta = true) a pasta videos/<nome>/, se nenhum vídeo usa ela */
async function apagaStoryboard(rel, nome, pasta = false) {
  const r = await repoVideos();
  if (rel && /^storyboard-/.test(String(rel.tag_name || ''))) {
    try {
      await gh(`/repos/${r}/releases/${rel.id}`, { method: 'DELETE' });
    } catch (e) {
      if (e.st !== 404) throw e;
    }
    try {
      await gh(`/repos/${r}/git/refs/tags/${rel.tag_name}`, { method: 'DELETE' });
    } catch (e) {
      if (e.st !== 404 && e.st !== 422) throw e;
    }
  }
  if (!pasta || !nome) return;
  const usada = (await listaReleases(100)).some((/** @type {any} */ x) => {
    const o = itemDoRelease(x.tag_name);
    return o && o.tipo === 'video' && o.nome === nome;
  });
  if (!usada)
    await apagaCaminhos(await ramoVideos(), [pastaDoItem('video', nome)], '🗑 Storyboard: ' + nome);
}

/** Lê o pedido gravado (para o kit de postar de um vídeo aberto pela lista) */
async function lePedido(nome, ramo) {
  const r = await repoVideos();
  ramo = ramo || (await ramoVideos());
  const j = await (
    await gh(`/repos/${r}/contents/videos/${nome}/pedido.json?ref=${encodeURIComponent(ramo)}`)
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
  ehRede,
  acompanha,
  cancela,
  releaseDe,
  listaReleases,
  arquivo,
  lePedido,
  storyboardDoRelease,
  apagaStoryboard,
  PASTAS,
  pastaDoItem,
  ramoVideos,
  arquivosDoRepo,
  apagaCaminhos,
  itemDoRelease,
  semVersao,
  apagaItem,
  salvaImagemNoGitHub,
  imagensNoGitHub,
  apagaImagemNoGitHub
};
