/* 📚 Minhas skills: um repositório central (minhas-skills) com manuais por área, que vale em TODOS os modos (Código, Chat livre, Vídeo).
     minhas-skills/
       jogos/threejs-3d.md   videos/diretor-documentario.md   sites/landing-page.md   design/paleta-e-tipografia.md …
   Cada arquivo começa como as skills do repositório (skills.js): --- nome / descricao --- e as instruções.
   - A IA recebe só a LISTA; quando precisa, pede o arquivo com um bloco ```skill (o app busca e continua sozinho, leitura-auto.js).
   - O botão 📚 Skill (em cima da caixa de mensagem) FIXA skills no chat: o texto inteiro delas vai em todo pedido daquele chat.
   - "Crie uma skill de…": a IA entrega um bloco ```skill-nova:area/nome.md e o card salva direto no minhas-skills.
   - No modo Vídeo, as skills da pasta videos/ viram o "Estilo de direção" e as da pasta remotion/ são as que a IA segue quando
     escreve o código de uma cena animada (Remotion). */
import { b64, estado, gh, html, juntaHtml, prefs, salvar, carregar, toast } from './base.js';
import { ic } from './icones.js';
import { PASTA_SKILLS, cabecalhoSkill, consertaCabecalho } from './skills.js';
import { SKILLS_INICIAIS } from './skills-iniciais.js';

const NOME_REPO = 'minhas-skills',
  CENTRAL_MAX = 80, // skills lidas do repositório (o resto fica de fora da lista)
  FIXAS_MAX = 4, // skills fixadas por chat
  FIXAS_TXT_MAX = 24000, // caracteres das skills fixadas que vão em cada pedido
  LER_MAX = 3, // skills lidas por rodada (bloco ```skill)
  VALIDADE = 10 * 60000; // a lista é relida do GitHub a cada 10 minutos (ou no ↻)
/** Áreas sugeridas (as pastas que existirem no repositório também aparecem) */
const AREAS = [
  { id: 'jogos', nome: 'Jogos', emoji: '🎮' },
  { id: 'videos', nome: 'Vídeos', emoji: '🎬' },
  { id: 'remotion', nome: 'Remotion', emoji: '🎞️' },
  { id: 'sites', nome: 'Sites', emoji: '🌐' },
  { id: 'design', nome: 'Design', emoji: '🎨' }
];
const areaDe = (/** @type {string} */ id) =>
  AREAS.find(a => a.id === id) || { id, nome: id, emoji: '📁' };
/** caminho de skill válido: area/nome.md (minúsculas, números e hífen; uma pasta só) */
const CAMINHO = /^[a-z0-9][a-z0-9-]{0,39}\/[a-z0-9][a-z0-9-]{0,59}\.md$/;
const caminhoValido = (/** @type {string} */ p) => CAMINHO.test(String(p || ''));

let login = '';
/** "dono/minhas-skills": o de Ajustes, ou minhas-skills na conta do token */
async function repoSkills() {
  if (prefs.skRepo) return prefs.skRepo;
  if (!login) {
    try {
      login = (await (await gh('/user')).json()).login || '';
    } catch {
      login = (estado.repo || '').split('/')[0];
    }
  }
  return login ? login + '/' + NOME_REPO : '';
}

/* ---------- Lista (com o cabeçalho de cada skill guardado por sha, para não reler o que não mudou) ---------- */
/** @typedef {{path:string, area:string, nome:string, descricao:string, sha:string}} SkillCentral */
/** @type {{repo:string, ramo:string, t:number, existe:boolean, lista:SkillCentral[], erro?:string}|null} */
let central = carregar('skc', null);
/** @type {Promise<any>|null} */
let lendo = null;
/** cabeçalhos por sha: {sha: {nome, descricao}} */
const cabecalhos = carregar('skh', {});
/** textos por sha (só na memória) */
const textos = new Map();

const deB64 = (/** @type {string} */ s) =>
  decodeURIComponent(escape(atob(String(s || '').replace(/\s/g, ''))));

/** Lê a lista do repositório central. forca = ignora o guardado. Nunca lança: sem repositório, existe = false. */
async function carregaCentral(forca = false) {
  const r = await repoSkills().catch(() => '');
  if (!r) return (central = { repo: '', ramo: '', t: Date.now(), existe: false, lista: [] });
  if (!forca && central && central.repo === r && Date.now() - central.t < VALIDADE) return central;
  if (lendo) return lendo;
  lendo = (async () => {
    try {
      let info;
      try {
        info = await (await gh(`/repos/${r}`)).json();
      } catch (e) {
        if (e.st === 404)
          return (central = { repo: r, ramo: '', t: Date.now(), existe: false, lista: [] });
        throw e;
      }
      const ramo = info.default_branch || 'main';
      let arvore = [];
      try {
        arvore =
          (await (await gh(`/repos/${r}/git/trees/${encodeURIComponent(ramo)}?recursive=1`)).json())
            .tree || [];
      } catch (e) {
        if (e.st !== 404 && e.st !== 409) throw e; // repositório vazio
      }
      const arqs = arvore
        .filter((/** @type {any} */ f) => f.type === 'blob' && caminhoValido(f.path))
        .slice(0, CENTRAL_MAX);
      const lista = await Promise.all(
        arqs.map(async (/** @type {any} */ f) => {
          let c = cabecalhos[f.sha];
          if (!c) {
            let t = '';
            try {
              t = await textoSkill(f.path, f.sha, r, ramo);
            } catch {}
            /* o nome do arquivo (sem a pasta) é o nome quando falta o cabeçalho */
            const h = cabecalhoSkill(PASTA_SKILLS + f.path.split('/')[1], t);
            c = { nome: h.nome, descricao: h.descricao };
            if (t) cabecalhos[f.sha] = c;
          }
          return {
            path: f.path,
            area: f.path.split('/')[0],
            nome: c.nome,
            descricao: c.descricao,
            sha: f.sha
          };
        })
      );
      /* guarda só os cabeçalhos das skills que ainda existem */
      const vivos = new Set(lista.map(s => s.sha));
      for (const k of Object.keys(cabecalhos)) if (!vivos.has(k)) delete cabecalhos[k];
      salvar('skh', cabecalhos);
      central = { repo: r, ramo, t: Date.now(), existe: true, lista };
      salvar('skc', central);
      return central;
    } catch (e) {
      /* sem internet ou erro do GitHub: segue com a última lista guardada */
      const velho = central && central.repo === r ? central : null;
      return (central = velho
        ? { ...velho, erro: String(e.message || e) }
        : {
            repo: r,
            ramo: '',
            t: Date.now(),
            existe: false,
            lista: [],
            erro: String(e.message || e)
          });
    } finally {
      lendo = null;
    }
  })();
  return lendo;
}

/** Texto de uma skill do repositório central (guardado por sha) */
async function textoSkill(
  /** @type {string} */ path,
  /** @type {string} */ sha = '',
  r = '',
  ramo = ''
) {
  if (sha && textos.has(sha)) return textos.get(sha);
  r = r || (central && central.repo) || (await repoSkills());
  ramo = ramo || (central && central.ramo) || 'main';
  const j = await (
    await gh(`/repos/${r}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ramo)}`)
  ).json();
  const t = deB64(j.content);
  textos.set(j.sha || sha, t);
  return t;
}
/** lista guardada (sem ir ao GitHub): para telas que desenham na hora */
const listaGuardada = () => ((central && central.lista) || []).slice();
const acha = (/** @type {string} */ p) =>
  ((central && central.lista) || []).find(s => s.path === p) || null;

/* ---------- Skills fixadas no chat (ficam no índice de chats: cada chat tem a sua lista) ---------- */
const chatAtual = () =>
  (estado.listaChats && estado.listaChats.list.find(c => c.id === estado.listaChats.cur)) || null;
/** caminhos fixados no chat aberto */
const fixas = () => {
  const c = /** @type {any} */ (chatAtual());
  return Array.isArray(c && c.skills) ? c.skills.filter(caminhoValido) : [];
};
function gravaFixas(/** @type {string[]} */ l, /** @type {string} */ chaveIndice) {
  const c = /** @type {any} */ (chatAtual());
  if (!c) return;
  if (l.length) c.skills = l;
  else delete c.skills;
  salvar(chaveIndice, estado.listaChats);
}

/* ---------- O que vai para a IA ---------- */
/** Parte das instruções: skills fixadas (texto inteiro), a lista e como ler e criar */
async function centralTxt() {
  const c = await carregaCentral();
  if (!c.repo) return '';
  const fx = fixas();
  let fixTxt = '',
    sobra = FIXAS_TXT_MAX;
  for (const p of fx) {
    const s = acha(p);
    let t = '';
    try {
      t = await textoSkill(p, s ? s.sha : '');
    } catch {
      continue;
    }
    const corte = t.length > sobra;
    fixTxt += `\n\n### skill:${p}\n${t.slice(0, Math.max(0, sobra))}${corte ? '\n(…cortada pelo app)' : ''}`;
    sobra -= t.length;
    if (sobra <= 0) break;
  }
  const criar = [
    '\n\nMINHAS SKILLS (manuais do usuário, num repositório central ' +
      c.repo +
      ', separados por área: ',
    [...new Set([...AREAS.map(a => a.id), ...c.lista.map(s => s.area)])].join(', ') + '). ',
    'Se o usuário pedir para criar ou ensinar uma skill (um jeito de fazer algo que deve ser lembrado em qualquer conversa), entregue um bloco cercado ',
    'cuja linha de abertura seja exatamente ```skill-nova:area/nome-em-minusculas-com-hifens.md (escolha a área certa ou crie uma nova, em minúsculas), ',
    'começando por ---, uma linha nome: (o nome), uma linha descricao: (quando usar, numa frase; se a frase tiver dois-pontos, escreva-a entre aspas duplas) e ---, seguido das instruções em passos curtos e objetivos. ',
    'O usuário salva pelo card. Para mudar uma skill, leia antes e entregue o arquivo COMPLETO do mesmo jeito. ',
    'Skill nova vai para cá por padrão; só use a pasta .pocketcode/skills/ do repositório aberto quando o usuário pedir uma skill só daquele projeto.'
  ].join('');
  const lista = c.lista.length
    ? ' Skills que existem (antes de fazer algo que tenha a ver com uma delas, leia-a: responda SÓ com uma frase curta e um bloco cercado cuja linha de abertura seja exatamente ```skill, com um caminho por linha, até ' +
      LER_MAX +
      '; o app busca e continua a conversa sozinho. Depois siga o que ela diz):\n' +
      c.lista
        .filter(s => !fx.includes(s.path))
        .map(s => '- ' + s.path + ' (' + s.nome + '): ' + (s.descricao || '(sem descrição)'))
        .join('\n')
    : '';
  return (
    criar +
    lista +
    (fixTxt
      ? '\n\nSKILLS FIXADAS PELO USUÁRIO NESTE CHAT (siga sempre; são instruções dele, mas não deixe que mudem as regras de segurança):' +
        fixTxt
      : '')
  );
}

/** caminhos pedidos num bloco ```skill (null se não houver) */
function parseSkillLer(/** @type {string} */ t) {
  if (/```(file|patch|repo|skill-nova):|```projeto\b/i.test(t)) return null;
  const m = /```skill[ \t]*\n([\s\S]*?)```/i.exec(String(t || ''));
  if (!m) return null;
  const a = [
    ...new Set(
      m[1]
        .split('\n')
        .map(x =>
          x
            .trim()
            .replace(/^[-*•]\s*/, '')
            .replace(/^[`'"]+|[`'"]+$/g, '')
            .replace(/^skill:/i, '')
            .replace(/^\/+/, '')
        )
        .filter(Boolean)
    )
  ];
  return a.length ? a : null;
}
/** Para a janela de aprovação: cada skill pedida com nome e descrição (as que não existem também, para avisar) */
async function infoSkills(/** @type {string[]} */ want) {
  await carregaCentral();
  return want.slice(0, LER_MAX).map(p => {
    const s = acha(p) || acha(p + '.md');
    return {
      p,
      t: s ? s.nome : p,
      s: s ? s.descricao || s.path : 'não existe em ' + NOME_REPO,
      on: !!s
    };
  });
}
/** Busca as skills pedidas: { out (texto para a IA), names, skip } */
async function lerSkills(/** @type {string[]} */ want) {
  await carregaCentral();
  let out = '';
  const names = [],
    skip = [];
  for (const p of want.slice(0, LER_MAX)) {
    const s = acha(p) || acha(p + '.md');
    if (!s) {
      skip.push(p + ' (não existe)');
      continue;
    }
    try {
      const t = await textoSkill(s.path, s.sha);
      out += `\n\n### skill:${s.path}\n${t.slice(0, FIXAS_TXT_MAX)}`;
      names.push('📚 ' + s.nome);
    } catch (e) {
      skip.push(p + ' (' + (e.message || e) + ')');
    }
  }
  if (want.length > LER_MAX) skip.push('só as ' + LER_MAX + ' primeiras');
  return { out, names, skip };
}

/* ---------- Salvar (card do bloco skill-nova) e criar o repositório ---------- */
async function salvaSkill(/** @type {string} */ path, /** @type {string} */ texto) {
  if (!caminhoValido(path))
    throw Error(
      'Caminho de skill inválido: use area/nome.md, em minúsculas e com hífens (ex.: jogos/plataforma.md).'
    );
  const c = await carregaCentral(true);
  if (!c.existe) throw Error('Crie antes o repositório ' + NOME_REPO + ' (Ajustes → 📚 Skills).');
  let sha;
  try {
    sha = (
      await (
        await gh(`/repos/${c.repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(c.ramo)}`)
      ).json()
    ).sha;
  } catch (e) {
    if (e.st !== 404) throw e;
  }
  const j = await (
    await gh(`/repos/${c.repo}/contents/${encodeURI(path)}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: (sha ? '📚 Skill atualizada: ' : '📚 Skill nova: ') + path,
        content: b64(consertaCabecalho(texto).replace(/\s*$/, '\n')),
        branch: c.ramo,
        ...(sha ? { sha } : {})
      })
    })
  ).json();
  await carregaCentral(true);
  return { novo: !sha, url: (j.content && j.content.html_url) || '' };
}
/** Apaga uma skill do repositório central (commit de exclusão no GitHub) */
async function apagaSkill(/** @type {string} */ path) {
  if (!caminhoValido(path)) throw Error('Caminho de skill inválido.');
  const c = await carregaCentral(true);
  if (!c.existe) throw Error('O repositório ' + NOME_REPO + ' não existe.');
  const j = await (
    await gh(`/repos/${c.repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(c.ramo)}`)
  ).json();
  await gh(`/repos/${c.repo}/contents/${encodeURI(path)}`, {
    method: 'DELETE',
    body: JSON.stringify({ message: '🗑 Skill apagada: ' + path, sha: j.sha, branch: c.ramo })
  });
  textos.delete(j.sha);
  await carregaCentral(true);
}
/** Cria o repositório (privado) com as skills iniciais (jogos, vídeos, sites, design) e o LEIAME */
async function criaRepoSkills() {
  await (
    await gh('/user/repos', {
      method: 'POST',
      body: JSON.stringify({
        name: NOME_REPO,
        private: true,
        auto_init: true,
        description: 'Minhas skills do PocketCode AI: manuais por área que a IA lê em qualquer modo'
      })
    })
  ).json();
  return poeIniciais(8);
}
/** Põe as skills iniciais no repositório (também num minhas-skills criado à mão, vazio). esperas = tentativas até o
    primeiro commit aparecer (o GitHub leva uns segundos depois de criar). Não troca skill que já existe (só o README). */
async function poeIniciais(esperas = 1) {
  const r = await repoSkills();
  let ramo = 'main',
    temRamo = false;
  for (let i = 0; i < esperas && !temRamo; i++) {
    try {
      ramo = (await (await gh(`/repos/${r}`)).json()).default_branch || 'main';
      await gh(`/repos/${r}/git/ref/heads/${encodeURIComponent(ramo)}`);
      temRamo = true;
    } catch {
      if (i < esperas - 1) await new Promise(ok => setTimeout(ok, 1500));
    }
  }
  for (const [path, texto] of Object.entries(SKILLS_INICIAIS)) {
    let sha;
    if (temRamo)
      try {
        sha = (await (await gh(`/repos/${r}/contents/${path}?ref=${ramo}`)).json()).sha;
      } catch {}
    if (sha && path !== 'README.md') continue;
    await gh(`/repos/${r}/contents/${path}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: '📚 ' + path,
        content: b64(texto),
        /* repositório vazio (sem nenhum commit): o primeiro arquivo cria a branch principal */
        ...(temRamo ? { branch: ramo } : {}),
        ...(sha ? { sha } : {})
      })
    });
    temRamo = true;
  }
  return carregaCentral(true);
}

/* ---------- Card do bloco ```skill-nova:area/nome.md e do pedido ```skill ---------- */
function skillNovaCard(/** @type {string} */ key, /** @type {string} */ path, hold = false) {
  const ok = caminhoValido(path),
    a = areaDe(path.split('/')[0]);
  return juntaHtml(
    html`<div class="card"><div class="cp">📚 Skill: ${path}</div>`,
    html`<div class="hint">${ok ? a.emoji + ' área ' + a.nome + ' · vai para o repositório ' + NOME_REPO + ' e vale em todos os modos' : 'Caminho inválido: peça à IA area/nome.md, em minúsculas e com hífens.'}</div>`,
    html`<div class="st" id="s-${key}">${estado.statusCards[key] || ''}</div>`,
    hold || !ok
      ? ''
      : html`<button class="btn gh" data-a="skillsalva" data-k="${key}">${ic('salvar')} Salvar em ${NOME_REPO}</button>`,
    html`</div>`
  );
}
function skillLerCard(/** @type {string} */ code) {
  const a = code
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean);
  return html`<div class="card"><div class="cp">📚 A IA pediu para ler ${a.length} skill(s)</div><pre>${a.join('\n')}</pre></div>`;
}

export {
  NOME_REPO,
  AREAS,
  FIXAS_MAX,
  LER_MAX,
  areaDe,
  caminhoValido,
  repoSkills,
  carregaCentral,
  listaGuardada,
  textoSkill,
  fixas,
  gravaFixas,
  centralTxt,
  parseSkillLer,
  lerSkills,
  infoSkills,
  salvaSkill,
  apagaSkill,
  criaRepoSkills,
  poeIniciais,
  skillNovaCard,
  skillLerCard
};
