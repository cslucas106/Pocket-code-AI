/* GitHub de mentira, guardado na memória, para os testes no navegador.
   Responde às mesmas rotas da API que o proxy repassa (só as que o app usa). Cada commit guarda a árvore inteira (caminho -> texto),
   então dá para conferir o estado de qualquer branch depois de um commit, PR, merge ou desfazer. */
import crypto from 'node:crypto';

const sha = (...p) =>
  crypto
    .createHash('sha1')
    .update(p.join('\0') + Math.random())
    .digest('hex');
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const deB64 = s => Buffer.from(String(s || '').replace(/\s/g, ''), 'base64').toString('utf8');

export function criaGitHub({
  dono = 'eu',
  repo = 'app',
  arquivos = {},
  outros = [],
  vazios = [],
  vazio = false
} = {}) {
  const nome = dono + '/' + repo;
  const destinoMeusApps =
    dono === 'cslucas106' && repo === 'meus-apps'
      ? null
      : criaGitHub({ dono: 'cslucas106', repo: 'meus-apps' });
  const arvores = new Map(); // sha da árvore -> {caminho: texto}
  const commits = new Map(); // sha do commit -> {tree, parents, message}
  const blobs = new Map(); // sha do blob -> texto
  const refs = new Map(); // branch -> sha do commit
  const pulls = [];
  const pedidos = []; // {metodo, caminho} de tudo o que chegou (para os testes conferirem)
  const execucoes = [], // GitHub Actions (modo Vídeo)
    releases = [],
    tags = new Set();
  const novaArvore = t => {
    const s = sha('t', JSON.stringify(t));
    arvores.set(s, { ...t });
    return s;
  };
  const novoCommit = (tree, parents, message) => {
    const s = sha('c', tree, message);
    commits.set(s, { tree, parents, message, date: new Date().toISOString() });
    return s;
  };
  /* vazio = repositório sem nenhum commit, como o GitHub deixa um criado com auto_init: false:
     a API de dados do Git recusa blobs/trees/commits/refs com 409 "Git Repository is empty."
     (foi o bug da primeira importação de ZIP de verdade); só a Contents API inicializa. */
  if (!vazio) refs.set('main', novoCommit(novaArvore(arquivos), [], 'Primeiro commit'));

  const arvoreDe = br => {
    const c = commits.get(refs.get(br));
    return c ? arvores.get(c.tree) : null;
  };
  const commitaEm = (br, mudar, message) => {
    const pai = refs.get(br),
      t = { ...arvores.get(commits.get(pai).tree) };
    mudar(t);
    const c = novoCommit(novaArvore(t), [pai], message);
    refs.set(br, c);
    return c;
  };
  const J = (o, status = 200) =>
    new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  const nao = () => J({ message: 'Not Found' }, 404);
  const repoInfo = (n = nome) => ({
    id: [...n].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 1000000000,
    full_name: n,
    name: n.split('/')[1],
    private: false,
    description: 'Repositório de mentira ' + n,
    language: 'JavaScript',
    size: refs.size ? 123 : 0,
    updated_at: '2026-12-10T12:00:00Z',
    default_branch: 'main'
  });
  /* repositórios criados durante o teste (POST user/repos) e apagados (DELETE repos/dono/nome) */
  const extras = new Map(),
    apagados = new Set();
  /* repositórios vazios que já existem antes do teste (ex.: muse-design, criado por uma
     importação que parou no 409): entram como extras sem nenhum commit */
  for (const n of vazios)
    extras.set(n, criaGitHub({ dono: n.split('/')[0], repo: n.split('/')[1], vazio: true }));
  /* os "outros" são repositórios de verdade, com conteúdo: sem instância própria, o head deles
     respondia 404 e eles pareciam vazios para quem confere antes de importar um ZIP */
  const outrosInst = new Map(
    outros.map(n => [
      n,
      criaGitHub({
        dono: n.split('/')[0],
        repo: n.split('/')[1],
        arquivos: { 'README.md': '# ' + n.split('/')[1] }
      })
    ])
  );
  const prJson = p => ({
    number: p.number,
    title: p.title,
    state: p.state,
    html_url: 'https://github.com/' + nome + '/pull/' + p.number,
    head: { ref: p.head, repo: { full_name: nome } },
    base: { ref: p.base }
  });

  async function responder(url, o = {}) {
    const u = new URL(url),
      m = (o.method || 'GET').toUpperCase(),
      cam = decodeURI(u.pathname.replace(/^\//, ''));
    const h = new Headers(o.headers || {}),
      corpo = o.body ? JSON.parse(o.body) : {};
    pedidos.push({ metodo: m, caminho: cam });
    if (cam === 'user') return J({ login: dono });
    if (cam === 'user/repos' && m === 'GET') {
      const pg = +(u.searchParams.get('page') || 1),
        lista = [
          ...(apagados.has(nome) ? [] : [repoInfo()]),
          ...outros.filter(n => !apagados.has(n)).map(n => repoInfo(n)),
          ...[...extras.entries()].map(([n, inst]) => ({ ...repoInfo(n), size: inst.refs.size ? 123 : 0 }))
        ];
      return J(pg === 1 ? lista : []);
    }
    if (cam === 'user/repos' && m === 'POST') {
      const novo = dono + '/' + corpo.name;
      if (novo === nome || outros.includes(novo) || extras.has(novo))
        return J({ message: 'name already exists on this account' }, 422);
      /* auto_init: true nasce com commit inicial (README); sem ele, nasce vazio de verdade */
      extras.set(
        novo,
        corpo.auto_init
          ? criaGitHub({ dono, repo: corpo.name, arquivos: { 'README.md': '# ' + corpo.name } })
          : criaGitHub({ dono, repo: corpo.name, vazio: true })
      );
      const info = repoInfo(novo);
      info.private = !!corpo.private;
      info.description = corpo.description || '';
      return J(info, 201);
    }
    /* repositório criado no teste: tudo dele vai para a instância dele; apagar tira da lista */
    const mRepo = /^repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(cam);
    if (mRepo) {
      const completo = mRepo[1] + '/' + mRepo[2];
      if (extras.has(completo)) {
        if (!mRepo[3] && m === 'DELETE') {
          extras.delete(completo);
          apagados.add(completo);
          return new Response(null, { status: 204 });
        }
        return extras.get(completo).responder(url, o);
      }
      if (outrosInst.has(completo) && !apagados.has(completo)) {
        if (!mRepo[3] && m === 'DELETE') {
          apagados.add(completo);
          outrosInst.delete(completo);
          return new Response(null, { status: 204 });
        }
        return outrosInst.get(completo).responder(url, o);
      }
      if (completo === nome && !mRepo[3] && m === 'DELETE') {
        apagados.add(nome);
        return new Response(null, { status: 204 });
      }
    }
    const base = 'repos/' + nome;
    const baseDestino = 'repos/cslucas106/meus-apps';
    if (destinoMeusApps && cam.startsWith(baseDestino)) return destinoMeusApps.responder(url, o);
    if (!cam.startsWith(base)) return nao();
    const r = cam.slice(base.length).replace(/^\//, '');
    if (r === '' && m === 'GET') return J(repoInfo());
    /* repositório vazio: a API de dados do Git recusa tudo com 409, igual ao GitHub de verdade */
    if (
      refs.size === 0 &&
      ((m === 'POST' && ['git/blobs', 'git/trees', 'git/commits', 'git/refs'].includes(r)) ||
        (m === 'GET' && r === 'commits'))
    )
      return J({ message: 'Git Repository is empty.' }, 409);
    if (r === 'branches')
      return J(
        +(u.searchParams.get('page') || 1) === 1
          ? [...refs.keys()].map(name => ({ name, commit: { sha: refs.get(name) } }))
          : []
      );
    let x;
    if (r === 'commits' && m === 'GET') {
      const alvo = u.searchParams.get('sha') || 'main',
        inicio = refs.get(alvo) || (commits.has(alvo) ? alvo : null),
        pg = Math.max(1, +(u.searchParams.get('page') || 1)),
        por = Math.max(1, Math.min(100, +(u.searchParams.get('per_page') || 30))),
        lista = [];
      let atual = inicio,
        passos = 0;
      while (atual && commits.has(atual) && passos++ < 500) {
        const c = commits.get(atual);
        lista.push({
          sha: atual,
          html_url: 'https://github.com/' + nome + '/commit/' + atual,
          commit: { message: c.message, author: { name: dono, date: c.date } },
          author: { login: dono },
          parents: c.parents.map(sha => ({ sha }))
        });
        atual = c.parents[0];
      }
      return J(lista.slice((pg - 1) * por, pg * por));
    }
    if ((x = /^compare\/([0-9a-f]+)\.\.\.([0-9a-f]+)$/.exec(r)) && m === 'GET') {
      const a = commits.get(x[1]),
        b = commits.get(x[2]);
      if (!a || !b) return nao();
      const ta = arvores.get(a.tree) || {},
        tb = arvores.get(b.tree) || {},
        nomes = [...new Set([...Object.keys(ta), ...Object.keys(tb)])].filter(k => ta[k] !== tb[k]);
      return J({
        status: nomes.length ? 'ahead' : 'identical',
        ahead_by: 1,
        total_commits: 1,
        files: nomes.map(filename => ({
          filename,
          status: !(filename in tb) ? 'removed' : !(filename in ta) ? 'added' : 'modified'
        }))
      });
    }
    if ((x = /^git\/trees\/(.+)$/.exec(r)) && m === 'GET') {
      const t = refs.has(x[1]) ? arvoreDe(x[1]) : arvores.get(x[1]);
      if (!t) return nao();
      return J({
        truncated: false,
        tree: Object.entries(t).map(([path, txt]) => {
          const blob = sha('b', path, txt);
          blobs.set(blob, txt);
          return { path, type: 'blob', size: Buffer.byteLength(txt), sha: blob };
        })
      });
    }
    if (r === 'git/trees' && m === 'POST') {
      const t = { ...(arvores.get(corpo.base_tree) || {}) };
      for (const e of corpo.tree || []) {
        if (e.sha === null) delete t[e.path];
        else t[e.path] = e.content != null ? e.content : blobs.get(e.sha);
      }
      return J({ sha: novaArvore(t) }, 201);
    }
    if (r === 'git/blobs' && m === 'POST') {
      const s = sha('b', corpo.content);
      blobs.set(s, corpo.encoding === 'base64' ? deB64(corpo.content) : corpo.content);
      return J({ sha: s }, 201);
    }
    if ((x = /^git\/commits\/([0-9a-f]+)$/.exec(r))) {
      const c = commits.get(x[1]);
      if (!c) return nao();
      return J({
        sha: x[1],
        message: c.message,
        tree: { sha: c.tree },
        parents: c.parents.map(s => ({ sha: s }))
      });
    }
    if (r === 'git/commits' && m === 'POST')
      return J({ sha: novoCommit(corpo.tree, corpo.parents || [], corpo.message) }, 201);
    if ((x = /^git\/ref\/heads\/(.+)$/.exec(r)))
      return refs.has(x[1])
        ? J({ ref: 'refs/heads/' + x[1], object: { sha: refs.get(x[1]) } })
        : nao();
    if (r === 'git/refs' && m === 'POST') {
      const br = corpo.ref.replace('refs/heads/', '');
      if (refs.has(br)) return J({ message: 'Reference already exists' }, 422);
      refs.set(br, corpo.sha);
      return J({ ref: corpo.ref }, 201);
    }
    if ((x = /^git\/refs\/heads\/(.+)$/.exec(r))) {
      if (m === 'PATCH') {
        if (corpo.force) return J({ message: 'force não' }, 422);
        if (!refs.has(x[1])) return J({ message: 'Reference does not exist' }, 422);
        /* sem force, só avança se o commit novo descende do head atual (fast-forward) */
        let atual = corpo.sha,
          alcanca = false;
        for (let passos = 0; atual && passos++ < 500;) {
          if (atual === refs.get(x[1])) {
            alcanca = true;
            break;
          }
          const c = commits.get(atual);
          atual = c && c.parents[0];
        }
        if (!alcanca) return J({ message: 'Update is not a fast forward' }, 422);
        refs.set(x[1], corpo.sha);
        return J({ object: { sha: corpo.sha } });
      }
      if (m === 'DELETE') {
        refs.delete(x[1]);
        return new Response(null, { status: 204 });
      }
    }
    if ((x = /^contents\/(.+)$/.exec(r))) {
      const br = u.searchParams.get('ref') || corpo.branch || 'main',
        p = x[1];
      if (m === 'GET') {
        const commitRef = commits.get(br),
          t = arvoreDe(br) || (commitRef ? arvores.get(commitRef.tree) : null) || {};
        if (p in t) {
          const blob = sha('b', p, t[p]);
          blobs.set(blob, t[p]);
          return /raw/.test(h.get('Accept') || '')
            ? new Response(t[p], { headers: { 'Content-Type': 'text/plain' } })
            : J({ path: p, type: 'file', sha: blob, content: b64(t[p]) });
        }
        const dentro = Object.keys(t).filter(k => k.startsWith(p + '/'));
        if (!dentro.length) return nao();
        return J(
          [...new Set(dentro.map(k => k.slice(p.length + 1).split('/')[0]))].map(n => ({
            path: p + '/' + n,
            type: p + '/' + n in t ? 'file' : 'dir'
          }))
        );
      }
      if (m === 'PUT') {
        /* Contents API é o caminho que inicializa um repositório vazio: cria o 1º commit */
        if (!refs.has(br)) {
          if (refs.size) return nao();
          const c0 = novoCommit(novaArvore({ [p]: deB64(corpo.content) }), [], corpo.message);
          refs.set(br, c0);
          return J({ commit: { sha: c0 }, content: { path: p } }, 201);
        }
        const c = commitaEm(
          br,
          t => {
            t[p] = deB64(corpo.content);
          },
          corpo.message
        );
        return J({ commit: { sha: c }, content: { path: p } }, 201);
      }
    }
    if (r === 'pulls' && m === 'GET')
      return J(
        +(u.searchParams.get('page') || 1) === 1
          ? pulls.filter(p => p.state === 'open').map(prJson)
          : []
      );
    if (r === 'pulls' && m === 'POST') {
      const p = {
        number: pulls.length + 1,
        title: corpo.title,
        head: corpo.head,
        base: corpo.base,
        state: 'open'
      };
      pulls.push(p);
      return J(prJson(p), 201);
    }
    if ((x = /^pulls\/(\d+)(\/files|\/merge)?$/.exec(r))) {
      const p = pulls.find(q => q.number === +x[1]);
      if (!p) return nao();
      if (!x[2] && m === 'GET') return J(prJson(p));
      if (!x[2] && m === 'PATCH') {
        if (corpo.state) p.state = corpo.state;
        return J(prJson(p));
      }
      if (x[2] === '/files') {
        const a = arvoreDe(p.base) || {},
          b = arvoreDe(p.head) || {};
        const nomes = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
          k => a[k] !== b[k]
        );
        return J(
          +(u.searchParams.get('page') || 1) === 1
            ? nomes.map(filename => ({
                filename,
                status: !(filename in b) ? 'removed' : !(filename in a) ? 'added' : 'modified'
              }))
            : []
        );
      }
      if (x[2] === '/merge' && m === 'PUT') {
        const t = arvoreDe(p.head);
        const c = novoCommit(novaArvore(t), [refs.get(p.base)], p.title + ' (#' + p.number + ')');
        refs.set(p.base, c);
        p.state = 'closed';
        return J({ merged: true, sha: c });
      }
    }
    if (r === 'pages') return nao();
    /* GitHub Actions + Releases (modo Vídeo): o workflow existe, cada dispatch vira uma execução que termina na hora
       e publica um Release video-<pedido>-<número> com os arquivos */
    if ((x = /^actions\/workflows\/([\w.-]+)$/.exec(r)) && m === 'GET')
      return J({ id: 1, path: x[1] });
    if ((x = /^actions\/workflows\/([\w.-]+)\/runs$/.exec(r)))
      return J({ workflow_runs: execucoes.filter(e => e.wf === x[1]).toReversed() });
    if ((x = /^actions\/workflows\/([\w.-]+)\/dispatches$/.exec(r)) && m === 'POST') {
      const n = execucoes.length + 1;
      const e = {
        id: 1000 + n,
        run_number: n,
        wf: x[1],
        status: 'completed',
        conclusion: 'success',
        html_url: 'https://github.com/' + nome + '/actions/runs/' + (1000 + n),
        inputs: corpo.inputs
      };
      execucoes.push(e);
      const sb = x[1] !== 'voz.yml' && corpo.inputs.modo === 'storyboard';
      const tag =
        (x[1] === 'voz.yml' ? 'voz-' : sb ? 'storyboard-' : 'video-') +
        corpo.inputs.pedido +
        '-' +
        n;
      const arq = n2 => ({
        name: n2,
        size: 2048,
        browser_download_url: 'https://github.com/' + nome + '/releases/download/' + tag + '/' + n2
      });
      tags.add(tag);
      /* como o workflow de verdade: quando o vídeo sai, o storyboard dele é apagado */
      if (x[1] !== 'voz.yml' && !sb)
        for (let i = releases.length - 1; i >= 0; i--)
          if (releases[i].tag_name.startsWith('storyboard-' + corpo.inputs.pedido + '-')) {
            tags.delete(releases[i].tag_name);
            releases.splice(i, 1);
          }
      releases.push({
        id: 5000 + n,
        tag_name: tag,
        name: sb ? 'Storyboard: Vídeo de teste' : 'Vídeo de teste',
        body: sb
          ? 'Storyboard.\n\n<!-- storyboard:' +
            JSON.stringify([
              { n: 1, tipo: 'titulo', arquivo: 'cena-01.jpg', inicio: 0, fim: 3 },
              { n: 2, tipo: 'numero', arquivo: 'cena-02.jpg', inicio: 3, fim: 6.5 },
              { n: 3, tipo: 'texto', arquivo: 'cena-03.jpg', inicio: 6.5, fim: 9 },
              { n: 4, tipo: 'fontes', arquivo: 'fontes.jpg', inicio: 9, fim: 14 }
            ]) +
            ' -->\n'
          : 'Notas do vídeo.',
        created_at: new Date().toISOString(),
        html_url: 'https://github.com/' + nome + '/releases/tag/' + tag,
        assets: (x[1] === 'voz.yml'
          ? ['narracao.mp3', 'legendas.srt']
          : sb
            ? ['cena-01.jpg', 'cena-02.jpg', 'cena-03.jpg', 'fontes.jpg', 'narracao.mp3']
            : [
                'video.mp4',
                'video-sem-audio.mp4',
                'narracao.mp3',
                'legendas.srt',
                'capa.jpg',
                'post.txt'
              ]
        ).map(arq)
      });
      return new Response(null, { status: 204 });
    }
    if ((x = /^actions\/runs\/(\d+)$/.exec(r))) {
      const e = execucoes.find(e2 => e2.id === +x[1]);
      if (!e) return J({});
      /* api.demora = N: as N primeiras olhadas mostram a execução ainda rodando */
      if (api.demora > 0) {
        api.demora--;
        return J({ ...e, status: 'in_progress', conclusion: null });
      }
      return J(e);
    }
    if ((x = /^actions\/runs\/(\d+)\/jobs$/.exec(r)))
      return J({
        jobs: [
          {
            steps: [
              {
                name: '1/4 Confere os números do roteiro',
                status: 'completed',
                conclusion: 'success'
              }
            ]
          }
        ]
      });
    if (r === 'releases') return J(releases.toReversed());
    if ((x = /^releases\/(\d+)$/.exec(r))) {
      const i = releases.findIndex(q2 => q2.id === +x[1]);
      if (i < 0) return nao();
      if (m === 'GET') return J(releases[i]);
      if (m === 'DELETE') {
        releases.splice(i, 1);
        return new Response(null, { status: 204 });
      }
    }
    if ((x = /^git\/refs\/tags\/(.+)$/.exec(r)) && m === 'DELETE') {
      if (!tags.delete(x[1])) return J({ message: 'Reference does not exist' }, 422);
      return new Response(null, { status: 204 });
    }
    if ((x = /^releases\/tags\/(.+)$/.exec(r))) {
      const q = releases.find(q2 => q2.tag_name === x[1]);
      return q ? J(q) : nao();
    }
    return J({ message: 'Rota não simulada: ' + m + ' ' + r }, 501);
  }

  const api = {
    nome,
    responder,
    meusApps: destinoMeusApps,
    pedidos,
    refs,
    pulls,
    arvoreDe,
    commits,
    execucoes,
    releases,
    tags,
    extras,
    apagados,
    demora: 0
  };
  return api;
}
