/* Proxy do GitHub: lista fechada de chamadas (GH_ROTAS), bloqueios (force, branch principal) e redirecionamentos sem vazar o token.
   Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';

// O proxy usa o seu token, então só repassa as chamadas que o app realmente usa (método + caminho). Todo o resto (mudar configurações,
// colaboradores, segredos, webhooks...) é recusado com 403. Se criar uma função nova que chame outra rota, acrescente-a aqui.
// Apagar repositório (DELETE repos/dono/nome) é a exceção vigiada: só com confirmação no corpo igual ao dono/nome,
// só do próprio dono do token e nunca dos repositórios protegidos (REPOS_PROTEGIDOS_PROXY, abaixo).
const GHR = 'repos/[\\w.-]+/[\\w.-]+';
const GH_ROTAS = Object.fromEntries(
  Object.entries({
    GET: [
      'user',
      'user/repos',
      GHR,
      GHR + '/branches',
      GHR + '/git/trees/.+',
      GHR + '/git/blobs/[0-9a-f]{7,40}',
      GHR + '/contents/.+',
      GHR + '/git/ref/heads/.+',
      GHR + '/git/commits/[0-9a-f]{7,40}',
      GHR + '/commits',
      GHR + '/compare/[0-9a-f]{7,40}\\.\\.\\.[0-9a-f]{7,40}',
      GHR + '/pulls',
      GHR + '/pulls/\\d+',
      GHR + '/pulls/\\d+/files',
      GHR + '/pages',
      GHR + '/actions/runs/\\d+',
      GHR + '/actions/runs/\\d+/jobs',
      GHR + '/actions/jobs/\\d+/logs',
      GHR + '/actions/workflows/[\\w.-]+',
      GHR + '/actions/workflows/[\\w.-]+/runs',
      GHR + '/releases',
      GHR + '/releases/tags/[\\w.-]+',
      GHR + '/releases/assets/\\d+'
    ],
    POST: [
      'user/repos',
      GHR + '/git/trees',
      GHR + '/git/commits',
      GHR + '/git/refs',
      GHR + '/git/blobs',
      GHR + '/pulls',
      GHR + '/pages',
      GHR + '/actions/workflows/[\\w.-]+/dispatches',
      GHR + '/actions/runs/\\d+/cancel'
    ],
    PUT: [GHR + '/contents/.+', GHR + '/pulls/\\d+/merge'],
    PATCH: [GHR + '/git/refs/heads/.+', GHR + '/pulls/\\d+'],
    // main/master nunca são apagadas por aqui; a branch principal de verdade (qualquer nome) é conferida no GitHub antes de apagar (refApagada).
    // Releases e tags: só os vídeos, narrações e storyboards do app (tags video-*, voz-* e storyboard-*) e só no repositório dos vídeos (videoApagado + repoDosVideos).
    DELETE: [
      GHR, // apagar o repositório inteiro: proteções extras em rotaGitHub (confirmação, dono e protegidos)
      GHR + '/git/refs/heads/(?!(?:main|master)$).+',
      GHR + '/releases/\\d+',
      GHR + '/git/refs/tags/(?:video|voz|storyboard|cinematic)-[\\w.-]+'
    ]
  }).map(([m, l]) => [m, l.map(x => new RegExp('^(?:' + x + ')$'))])
);
function ghPermitido(method, sub) {
  const l = GH_ROTAS[method === 'HEAD' ? 'GET' : method];
  return !!l && l.some(r => r.test(sub));
}
// true se o corpo de um PATCH pede force (qualquer valor "verdadeiro", como o GitHub aceitaria)
const temForce = j => !!j && typeof j === 'object' && !Array.isArray(j) && !!j.force;
// DELETE de branch: devolve {repo:'dono/nome', branch:'nome-da-branch'} (já decodificado) ou null se o caminho não for de branch
function refApagada(sub) {
  const m = /^repos\/([\w.-]+\/[\w.-]+)\/git\/refs\/heads\/(.+)$/.exec(sub);
  if (!m) return null;
  try {
    return { repo: m[1], branch: decodeURIComponent(m[2]) };
  } catch {
    return null;
  }
}
// Release ou tag que o app apaga (botão 🗑 da aba Vídeos e da Galeria): {repo, release} ou {repo, tag}; null se o caminho não for desses
const TAG_DO_APP = /^(?:video|voz|storyboard|cinematic)-[\w.-]+$/;
function videoApagado(sub) {
  let m = /^repos\/([\w.-]+\/[\w.-]+)\/releases\/(\d+)$/.exec(sub);
  if (m) return { repo: m[1], release: m[2] };
  m = /^repos\/([\w.-]+\/[\w.-]+)\/git\/refs\/tags\/(.+)$/.exec(sub);
  return m ? { repo: m[1], tag: m[2] } : null;
}
// O repositório dos vídeos: o do segredo VIDEOS_REPO (dono/nome), se existir; senão, qualquer um chamado meus-videos
function repoDosVideos(repo, env) {
  const r = String(repo || '').toLowerCase(),
    v = String((env && env.VIDEOS_REPO) || '')
      .trim()
      .toLowerCase();
  return v ? r === v : r.split('/')[1] === 'meus-videos';
}
/* Repositórios protegidos contra exclusão pelo app (pedido do Lucas, 2026-12-12): todos os que ele já tinha.
   Cópia da lista de js/repos-protegidos.js (o proxy roda no Cloudflare e não importa da pasta js/);
   mudou lá, mude aqui: tests/repositorios-zip.test.mjs garante que as duas listas são iguais.
   Desbloquear um protegido exige editar as duas listas no código. Pelo site do GitHub ele continua
   podendo apagar: o bloqueio é só do app. */
const REPOS_PROTEGIDOS_PROXY = [
  {
    nome: 'cslucas106/web-amigos-app',
    id: 1459694249,
    motivo: 'é o app e o servidor do clube Web Amigos'
  },
  {
    nome: 'cslucas106/meus-cinematic',
    id: 1492012575,
    motivo: 'é o motor e os vídeos do Meus Cinematic'
  },
  {
    nome: 'cslucas106/Pocket-code-AI',
    id: 1466763573,
    motivo: 'é o código-fonte deste app (PocketCode AI)'
  },
  {
    nome: 'cslucas106/minhas-skills',
    id: 1469621804,
    motivo: 'guarda as suas skills, usadas em todos os modos'
  },
  {
    nome: 'cslucas106/meus-apps',
    id: 1466905578,
    motivo: 'é o destino dos jogos e apps publicados pelo PocketCode'
  },
  {
    nome: 'cslucas106/meus-videos',
    id: 1469191717,
    motivo: 'é o motor de vídeo (GitHub Actions que gera os vídeos)'
  }
];
const repoProtegidoProxy = nomeCompleto =>
  REPOS_PROTEGIDOS_PROXY.find(
    r => r.nome.toLowerCase() === String(nomeCompleto || '').toLowerCase()
  ) || null;
// DELETE do repositório inteiro: devolve {dono, nome, completo} ou null se o caminho não for exatamente repos/dono/nome
function repoApagado(sub) {
  const m = /^repos\/([\w.-]+)\/([\w.-]+)$/.exec(sub);
  return m ? { dono: m[1], nome: m[2], completo: m[1] + '/' + m[2] } : null;
}
// Chamada ao GitHub seguindo os redirecionamentos à mão (até 3). O token (Authorization) só vai para o próprio api.github.com:
// o log do Actions, por exemplo, redireciona para um endereço temporário de outro domínio, que já traz a permissão no próprio link,
// e não deve receber o token. Só https. 301/302/303 viram GET sem corpo (como o navegador faz); 307/308 repetem o pedido.
const GH_API = 'api.github.com',
  GH_SALTOS = 3;
async function ghBuscar(url, init, h) {
  let r = await fetch(url, { ...init, headers: h, redirect: 'manual' });
  for (let n = 0; n < GH_SALTOS; n++) {
    const onde = r.headers.get('Location');
    if (r.status < 300 || r.status > 399 || !onde) return r;
    let dest;
    try {
      dest = new URL(onde, url);
    } catch {
      return r;
    }
    if (dest.protocol !== 'https:') return r;
    const repete = r.status === 307 || r.status === 308,
      cab = { ...h };
    if (dest.hostname !== GH_API) {
      delete cab.Authorization;
      delete cab['X-GitHub-Api-Version'];
    }
    if (!repete) delete cab['Content-Type'];
    url = dest.href;
    r = await fetch(url, {
      method: repete ? init.method || 'GET' : 'GET',
      headers: cab,
      body: repete ? init.body : undefined,
      redirect: 'manual'
    });
  }
  return r;
}
// Caminho cru depois de /api/github/ (sem decodificar), recusando trechos vazios, "." e ".." e barras escondidas (%2F)
function ghCaminho(pn) {
  const m = /^\/api\/github\/(.+)$/.exec(pn);
  if (!m) return null;
  for (const s of m[1].split('/')) {
    let d;
    try {
      d = decodeURIComponent(s);
    } catch {
      return null;
    }
    if (!s || d === '.' || d === '..' || /[\\\/\x00-\x1f]/.test(d)) return null;
  }
  return m[1];
}

/* /api/github/* (já autenticado): confere o caminho e repassa ao GitHub com o token */
async function rotaGitHub(request, env, url) {
  if (!env.GITHUB_TOKEN) return J({ message: 'GITHUB_TOKEN não configurado no Cloudflare.' }, 400);
  const sub = ghCaminho(url.pathname);
  if (sub === null) return J({ message: 'Caminho inválido para o GitHub.' }, 400);
  if (!ghPermitido(request.method, sub))
    return J(
      {
        message:
          'O proxy não permite esta chamada ao GitHub: ' +
          request.method +
          ' /' +
          sub.split('/').slice(0, 4).join('/')
      },
      403
    );
  const assetDownload =
    /^repos\/[\w.-]+\/[\w.-]+\/releases\/assets\/\d+$/.test(sub) &&
    ['GET', 'HEAD'].includes(request.method);
  if (assetDownload && !/^repos\/cslucas106\/meus-cinematic\/releases\/assets\/\d+$/.test(sub))
    return J({ message: 'O player só acessa vídeos do repositório privado meus-cinematic.' }, 403);
  const h = {
    Authorization: 'Bearer ' + env.GITHUB_TOKEN,
    Accept: assetDownload
      ? 'application/octet-stream'
      : request.headers.get('Accept') || 'application/vnd.github+json',
    'User-Agent': 'pocketcode-ai',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  const ct = request.headers.get('Content-Type');
  if (ct) h['Content-Type'] = ct;
  const range = request.headers.get('Range');
  if (assetDownload && range && /^bytes=\d*-\d*(,\d*-\d*)*$/.test(range)) h.Range = range;
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text();
  // atualizar branch à força (force) reescreve o histórico: o app nunca faz isso. O corpo é lido como JSON (igual o GitHub lê), porque
  // procurar o texto "force":true deixava passar formas equivalentes, como "\u0066orce":true (o mesmo campo escrito com código de letra).
  if (request.method === 'PATCH') {
    let j;
    try {
      j = JSON.parse(body || '{}');
    } catch {
      return J({ message: 'Corpo do pedido inválido (não é JSON).' }, 400);
    }
    if (temForce(j)) return J({ message: 'O proxy não permite atualizar branch com force.' }, 403);
  }
  // Apagar o repositório inteiro: protegido nunca; os outros só com confirmação digitada igual ao dono/nome
  // e só se o dono for o próprio usuário do token. Qualquer dúvida = não apaga nada.
  const apagandoRepo = request.method === 'DELETE' ? repoApagado(sub) : null;
  if (apagandoRepo) {
    const protegido = repoProtegidoProxy(apagandoRepo.completo);
    if (protegido)
      return J(
        {
          message:
            'O repositório ' +
            apagandoRepo.completo +
            ' é protegido e não pode ser excluído pelo app (' +
            protegido.motivo +
            '). Para desbloquear, é preciso editar a lista de protegidos no código; pelo site do GitHub você continua podendo apagar.'
        },
        403
      );
    let confirmacao = '';
    try {
      confirmacao = String(JSON.parse(body || '{}').confirmacao || '');
    } catch {}
    if (confirmacao !== apagandoRepo.completo)
      return J(
        {
          message:
            'Exclusão recusada: a confirmação precisa ser exatamente "' +
            apagandoRepo.completo +
            '". Nada foi apagado.'
        },
        403
      );
    let eu = null;
    try {
      const ri = await ghBuscar('https://api.github.com/user', {}, h);
      if (ri.ok) eu = await ri.json();
    } catch {}
    if (!eu || !eu.login)
      return J(
        {
          message:
            'Não consegui conferir de quem é o token do GitHub. Nada foi apagado; tente de novo.'
        },
        502
      );
    if (String(eu.login).toLowerCase() !== apagandoRepo.dono.toLowerCase())
      return J(
        {
          message:
            'Exclusão recusada: ' +
            apagandoRepo.completo +
            ' não é do usuário do token (' +
            eu.login +
            '). Nada foi apagado.'
        },
        403
      );
  }
  // Releases e tags: só no repositório dos vídeos; o Release é conferido no GitHub (a tag dele precisa ser video-* ou voz-*)
  if (request.method === 'DELETE') {
    const v = videoApagado(sub);
    const cinematicTarget = !!v && v.repo.toLowerCase() === 'cslucas106/meus-cinematic';
    if (
      v &&
      (v.tag
        ? v.tag.startsWith('cinematic-')
          ? !cinematicTarget
          : !repoDosVideos(v.repo, env)
        : !cinematicTarget && !repoDosVideos(v.repo, env))
    )
      return J(
        {
          message:
            'O proxy só apaga Releases e tags do repositório dos vídeos (meus-videos, ou o do segredo VIDEOS_REPO no Cloudflare).'
        },
        403
      );
    if (v && v.release) {
      let tag;
      try {
        const rr = await ghBuscar(
          'https://api.github.com/repos/' + v.repo + '/releases/' + v.release,
          {},
          { ...h, Accept: 'application/vnd.github+json' }
        );
        if (rr.status === 404)
          return J({ message: 'Esse Release não existe (já foi apagado?).' }, 404);
        if (rr.ok) tag = (await rr.json()).tag_name;
      } catch {}
      if (!tag)
        return J(
          {
            message: 'Não consegui conferir o Release no GitHub. Nada foi apagado; tente de novo.'
          },
          502
        );
      if (
        !TAG_DO_APP.test(tag) ||
        (tag.startsWith('cinematic-') && !cinematicTarget) ||
        (!tag.startsWith('cinematic-') && cinematicTarget)
      )
        return J(
          {
            message:
              'O proxy só apaga Releases de vídeo, narração e storyboard feitos pelo app (tag ' +
              tag +
              ').'
          },
          403
        );
    }
  }
  // a branch principal do repositório (seja qual for o nome) nunca é apagada: o proxy pergunta ao GitHub qual é ela antes de repassar
  if (request.method === 'DELETE') {
    const alvo = refApagada(sub);
    if (alvo) {
      let principal;
      try {
        const ri = await ghBuscar(
          'https://api.github.com/repos/' + alvo.repo,
          {},
          { ...h, Accept: 'application/vnd.github+json' }
        );
        if (ri.ok) principal = (await ri.json()).default_branch;
      } catch {}
      if (!principal)
        return J(
          {
            message:
              'Não consegui conferir qual é a branch principal do repositório. Nada foi apagado; tente de novo.'
          },
          502
        );
      if (alvo.branch === principal)
        return J(
          { message: 'O proxy não apaga a branch principal do repositório (' + principal + ').' },
          403
        );
    }
  }
  const r = await ghBuscar(
    'https://api.github.com/' + sub + url.search,
    // o corpo da exclusão de repositório é só a confirmação para o proxy: o GitHub não recebe corpo nenhum
    { method: request.method, body: apagandoRepo ? undefined : body },
    h
  );
  // Se o GitHub/proxy retornar erro, preserve o corpo e o Content-Type originais.
  // Nunca entregue JSON de erro com MIME de vídeo/imagem.
  if (assetDownload && !r.ok) {
    return new Response(r.body, {
      status: r.status,
      headers: {
        'Content-Type': r.headers.get('Content-Type') || 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }
  const rh = assetDownload
    ? Object.fromEntries(
        ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']
          .map(k => [k, r.headers.get(k)])
          .filter(([, v]) => v)
      )
    : { 'Content-Type': r.headers.get('Content-Type') || 'text/plain' };
  if (assetDownload) {
    // O app informa um nome restrito para manter MP4/JPEG reconhecíveis no navegador e no Android.
    const requestedName = url.searchParams.get('filename') || 'cinematic.mp4';
    const filename = /^[a-zA-Z0-9._-]{1,100}$/.test(requestedName)
      ? requestedName
      : 'cinematic.mp4';
    const isMp4 = /\.mp4$/i.test(filename);
    const isJpeg = /\.jpe?g$/i.test(filename);
    if (!isMp4 && !isJpeg) return J({ message: 'Formato de arquivo não permitido.' }, 400);
    rh['Content-Type'] = isMp4 ? 'video/mp4' : 'image/jpeg';
    rh['Content-Disposition'] =
      (url.searchParams.get('download') === '1' ? 'attachment' : 'inline') +
      '; filename="' +
      filename +
      '"';
    rh['X-Content-Type-Options'] = 'nosniff';
    rh['Cache-Control'] = 'private, no-store';
  }
  const ex = r.headers.get('github-authentication-token-expiration');
  if (ex) rh['X-Token-Expiry'] = ex;
  return new Response(r.body, { status: r.status, headers: rh });
}

export {
  GH_ROTAS,
  ghPermitido,
  temForce,
  refApagada,
  videoApagado,
  repoDosVideos,
  REPOS_PROTEGIDOS_PROXY,
  repoProtegidoProxy,
  repoApagado,
  ghBuscar,
  ghCaminho,
  rotaGitHub
};
