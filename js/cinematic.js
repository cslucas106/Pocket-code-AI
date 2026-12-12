/* Meus Cinematic: direção cinematográfica com IA (roteiro em cenas → renderização no
   repositório meus-cinematic → biblioteca). Mesmo sistema visual do resto do app
   (AV-051): tokens e componentes comuns, violeta só como acento do modo. */
import { $, carregar, salvar, gh, html, servidor, prefs, toast } from './base.js';
import { pedeIa } from './chamada-ia.js';
import { pergunta } from './dialogos.js';
import { ic } from './icones.js';

const KEY = 'cinematic:projects', ENGINE = 'cslucas106/meus-cinematic';
let items = carregar(KEY, []);
if (!Array.isArray(items)) items = [];
let selected = null, busy = false, screen = 'create', clockTimer = null;
let promptAtual = '', videosErro = '';
let cinSelecionando = false;
const cinMarcados = new Set();
const watching = new Set();

const SYS = [
  'Você é diretora audiovisual. Transforme o pedido em plano de vídeo, não slides.',
  'Responda somente JSON: {"title":"...","description":"...","scenes":[{"type":"opening|statement|fact|closing","headline":"...","body":"...","background":"midnight|ocean|ember|forest|violet","duration":5,"visual":{"camera":"static|push-in|pull-out|pan-left|pan-right|drift","depth":"flat|layered","atmosphere":"clean|particles|mist|rays|storm","lighting":"soft|dramatic|underwater|warm","intensity":1}}]}',
  'Crie 4 a 10 cenas, cada uma de 3 a 8 segundos, total até 60s. Uma ideia por cena, abertura com gancho e fechamento. Alterne tipos.',
  'Português brasileiro. Não invente estatísticas, datas, URLs ou código. Atue também como diretora de fotografia: escolha câmera, profundidade, atmosfera, iluminação e intensidade para CADA cena. Varie movimentos entre cenas vizinhas e faça as escolhas combinarem com o assunto; oceano favorece drift/layered/rays/underwater, cenas íntimas favorecem push-in/soft, impacto pode usar pan-left ou pan-right/dramatic/storm. Motion graphics procedurais: luz, profundidade, partículas e tipografia animada.'
].join('\n');

function validate(p) {
  const types = ['opening', 'statement', 'fact', 'closing'];
  const bgs = ['midnight', 'ocean', 'ember', 'forest', 'violet'];
  const cameras = ['static', 'push-in', 'pull-out', 'pan-left', 'pan-right', 'drift'];
  const atmospheres = ['clean', 'particles', 'mist', 'rays', 'storm'];
  const lightings = ['soft', 'dramatic', 'underwater', 'warm'];
  if (!p || !String(p.title || '').trim() || !Array.isArray(p.scenes) || p.scenes.length < 4 || p.scenes.length > 10)
    throw Error('O roteiro precisa ter título e de 4 a 10 cenas.');
  let secs = 0;
  const scenes = p.scenes.map((s, i) => {
    if (!s || !types.includes(s.type)) throw Error('Tipo inválido na cena ' + (i + 1));
    const duration = Math.max(3, Math.min(8, Number(s.duration) || 5));
    secs += duration;
    const headline = String(s.headline || '').trim().slice(0, 100);
    if (!headline) throw Error('Cena sem título: ' + (i + 1));
    const background = bgs.includes(s.background) ? s.background : 'midnight';
    const visual = s.visual || {};
    return { type: s.type, headline, body: String(s.body || '').slice(0, 220), background, duration, visual: {
      camera: cameras.includes(visual.camera) ? visual.camera : (background === 'ocean' ? 'drift' : 'push-in'),
      depth: visual.depth === 'layered' ? 'layered' : 'flat',
      atmosphere: atmospheres.includes(visual.atmosphere) ? visual.atmosphere : (background === 'ocean' ? 'rays' : 'particles'),
      lighting: lightings.includes(visual.lighting) ? visual.lighting : (background === 'ocean' ? 'underwater' : background === 'ember' ? 'warm' : 'dramatic'),
      intensity: Number.isInteger(visual.intensity) ? Math.max(1, Math.min(3, visual.intensity)) : 2
    } };
  });
  if (secs > 60) throw Error('O vídeo ultrapassa 60 segundos.');
  return { schemaVersion: 1, title: String(p.title).trim().slice(0, 90), description: String(p.description || '').slice(0, 300), fps: 30, scenes };
}
function save() { items = items.slice(0, 30); salvar(KEY, items); }
function node(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
}
function button(label, cls, fn) {
  const b = node('button', cls, label); b.type = 'button';
  if (fn) b.addEventListener('click', fn);
  return b;
}
/* Botão com ícone de linha da família comum (AV-041); o rótulo continua em texto. */
function buttonIc(icone, label, cls, fn) {
  const b = button('', cls, fn);
  b.innerHTML = html`${ic(icone)}<span></span>`;
  b.lastElementChild.textContent = label;
  return b;
}
/* Tipo de cena em português na tela (AV-069); o valor guardado continua o do motor. */
const TIPO_CENA = { opening: 'Abertura', statement: 'Afirmação', fact: 'Fato', closing: 'Fechamento' };
function ghJson(path, init) {
  return gh(path, init).then(async r => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = Error(j.message || 'GitHub respondeu ' + r.status); e.status = r.status; throw e; }
    return j;
  });
}
function assetStreamUrl(assetId, filename = 'cinematic.mp4', download = false) {
  const query = '?filename=' + encodeURIComponent(filename) + (download ? '&download=1' : '');
  return '/api/github/repos/' + ENGINE + '/releases/assets/' + encodeURIComponent(String(assetId)) + query;
}
function assetFor(release, name) {
  const assets = release && release.assets || [];
  return (name ? assets.find(a => a.name === name) : null) || assets.find(a => /\.mp4$/i.test(a.name)) || null;
}
function current() { return items.find(x => x.id === selected) || null; }
function matchesProjectRun(run, id) {
  return String(run.display_title || '').includes(id) || String(run.name || '').includes(id);
}
function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  return h ? [h, m, sec].map(x => String(x).padStart(2, '0')).join(':') : [m, sec].map(x => String(x).padStart(2, '0')).join(':');
}
function updateClocks() {
  const p = current();
  if (!p) return;
  const now = Date.now();
  const total = document.querySelector('.cin-total-time');
  if (total) total.textContent = formatDuration(now - (p.startedAt || p.createdAt || now));
  /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-step-clock]')).forEach(el => {
    const step = (p.steps || [])[Number(el.dataset.stepClock)];
    if (!step || !step.startedAt) { el.textContent = '—'; return; }
    const end = step.completedAt || (step.status === 'in_progress' ? now : null);
    el.textContent = end ? formatDuration(end - step.startedAt) : '—';
  });
}
function startClock() {
  if (clockTimer) clearInterval(clockTimer);
  updateClocks();
  clockTimer = setInterval(updateClocks, 1000);
}
function statusText(p) {
  if (p.status === 'ready') return 'Vídeo pronto';
  if (p.status === 'publishing') return 'Preparando o vídeo para a biblioteca';
  if (p.status === 'rendering') return 'Renderização em andamento';
  if (p.status === 'error') return 'Falha na renderização';
  return 'Roteiro pronto';
}
function activate(screenName, tabName) {
  if (screenName !== 'cinematic-process' && clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  screen = screenName;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + screenName));
  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('nav button[data-tab]')).forEach(b => {
    const on = b.dataset.tab === tabName;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  draw();
  const view = document.getElementById('v-' + screenName);
  if (view) view.scrollTop = 0;
}
function showCreate() { activate('cinematic', 'cinematic'); }
function showVideos() { activate('cinematic-videos', 'cinematic-videos'); }
function showProcessing(p) { selected = p.id; activate('cinematic-process', 'cinematic'); }
function showPlayer(p) { selected = p.id; activate('cinematic-player', 'cinematic-videos'); }
function renderPlayer(parent, p) {
  if (!p.assetId) {
    parent.append(node('p', 'cin-empty', 'O arquivo MP4 ainda não foi localizado no Release.'));
    return;
  }
  const wrap = node('div', 'cin-player-wrap');
  const video = node('video', 'cin-player');
  video.controls = true; video.playsInline = true; video.preload = 'metadata';
  const filename = 'cinematic-' + String(p.id).replace(/[^a-zA-Z0-9_-]/g, '') + '.mp4';
  video.src = assetStreamUrl(p.assetId, filename);
  video.setAttribute('aria-label', 'Reproduzir ' + p.title);
  video.addEventListener('error', () => {
    const msg = node('p', 'cin-player-error', 'Não foi possível carregar o vídeo. Confira a conexão e tente novamente.');
    if (!wrap.querySelector('.cin-player-error')) wrap.append(msg);
  });
  wrap.append(video);
  const download = node('a', 'cin-release');
  download.innerHTML = html`${ic('baixar')}<span>Baixar vídeo MP4</span>`;
  download.href = assetStreamUrl(p.assetId, filename, true);
  download.download = filename;
  download.setAttribute('type', 'video/mp4');
  const info = node('p', 'cin-hint', 'Vídeo privado, carregado pelo app com a sua sessão.');
  parent.append(wrap, download, info);
}
function drawCreate() {
  const root = $('#cinematic-content'); if (!root) return;
  root.replaceChildren();
  /* AV-052/069: sem hero de apresentação. Título compacto e a diferença prática
     para o modo Vídeo numa linha; com rascunho, a revisão vem primeiro. */
  const topo = node('div', 'cin-topo');
  const h1 = node('h1');
  h1.innerHTML = html`${ic('claquete')}<span>Criar vídeo cinematográfico</span>`;
  topo.append(h1, node('p', '', 'Direção cinematográfica: a IA escreve as cenas e o movimento de câmera. Para vídeo com dados conferidos e narração, use o modo Vídeo.'));
  root.append(topo);
  const drafts = items.filter(x => x.status === 'draft');
  const p = drafts[0];
  if (p) {
    const panel = node('section', 'cin-panel cin-selected'), head = node('div', 'cin-panel-head'), title = node('div');
    title.append(node('span', 'cin-kicker', 'Roteiro para revisão'), node('h2', '', p.title));
    head.append(title, node('span', 'cin-count', statusText(p))); panel.append(head, node('p', '', p.description));
    const scenes = node('div', 'cin-scenes');
    p.scenes.forEach((s, i) => {
      const card = node('article', 'cin-scene');
      card.append(node('span', '', String(i + 1).padStart(2, '0') + ' · ' + (TIPO_CENA[s.type] || s.type) + ' · ' + s.duration + ' s'), node('b', '', s.headline), node('small', '', s.body));
      scenes.append(card);
    });
    panel.append(scenes);
    panel.append(node('p', 'cin-hint', 'Rascunho guardado neste aparelho até você descartar ou renderizar.'));
    const acts = node('div', 'cin-actions');
    acts.append(buttonIc('claquete', 'Renderizar vídeo', 'cin-primary', () => renderProject(p.id)),
      buttonIc('lixo', 'Descartar roteiro', 'cin-danger', () => discardDraft(p.id)));
    panel.append(acts);
    root.append(panel);
  }
  const form = node('section', 'cin-panel'), label = node('label', '', p ? 'Criar outro roteiro' : 'O que vamos criar?'), prompt = node('textarea');
  prompt.id = 'cin-prompt'; prompt.rows = 4; prompt.value = promptAtual;
  prompt.addEventListener('input', () => { promptAtual = prompt.value; });
  prompt.placeholder = 'Ex.: Um vídeo cinematográfico sobre a exploração espacial, com sensação de descoberta e escala.';
  label.htmlFor = 'cin-prompt'; form.append(label, prompt);
  const actions = node('div', 'cin-actions'), plan = buttonIc('editar', 'Criar roteiro', 'cin-primary', createPlan);
  plan.disabled = busy; actions.append(plan, button('Limpar tema', 'cin-secondary', () => { prompt.value = ''; promptAtual = ''; prompt.focus(); }));
  form.append(actions, node('p', 'cin-hint', p ? 'Criar outro roteiro substitui o rascunho acima.' : 'A IA prepara as cenas; a renderização acontece no seu repositório do Cinematic. O roteiro fica guardado neste aparelho até você descartar ou renderizar.'));
  root.append(form);
}
function drawProcess() {
  const root = $('#cinematic-process-content'); if (!root) return;
  root.replaceChildren();
  const p = current(), panel = node('section', 'cin-panel');
  if (!p) { panel.append(node('p', 'cin-empty', 'Nenhum processo selecionado.')); root.append(panel); return; }
  panel.append(node('span', 'cin-kicker', 'Renderizando'), node('h2', '', p.title), node('p', 'cin-status', statusText(p) + (p.error ? ' · ' + p.error : '')));
  const elapsed = node('div', 'cin-elapsed'); elapsed.append(node('span', '', 'Tempo decorrido'), node('strong', 'cin-total-time', formatDuration(Date.now() - (p.startedAt || p.createdAt || Date.now())))); panel.append(elapsed);
  if (p.runUrl) {
    const a = node('a', 'cin-release'); a.innerHTML = html`${ic('expandir')}<span>Abrir a execução no GitHub</span>`; a.href = p.runUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; panel.append(a);
  }
  const list = node('ol', 'cin-steps');
  (p.steps || []).map((s, i) => ({ s, i })).filter(({ s }) => !/^(Set up|Post |Complete|Run actions\/)/.test(s.name || '') && s.conclusion !== 'skipped').forEach(({ s, i }) => {
    const li = node('li', 'cin-step ' + (s.status === 'completed' ? (s.conclusion === 'success' ? 'ok' : 'bad') : s.status === 'in_progress' ? 'active' : ''));
    li.append(node('span', '', s.name), node('small', '', s.status === 'completed' ? (s.conclusion || 'concluído') : s.status === 'in_progress' ? 'em andamento' : 'aguardando'), node('small', 'cin-step-time', s.startedAt ? formatDuration((s.completedAt || (s.status === 'in_progress' ? Date.now() : s.startedAt)) - s.startedAt) : '—'));
    li.lastElementChild.dataset.stepClock = String(i);
    list.append(li);
  });
  if (!list.children.length) list.append(node('li', 'cin-step active', p.status === 'rendering' ? 'Aguardando o GitHub iniciar as etapas…' : 'Nenhuma etapa registrada ainda.'));
  panel.append(list);
  const actions = node('div', 'cin-actions');
  actions.append(buttonIc('atualizar', 'Atualizar processo', 'cin-secondary', () => refreshStatus(true)));
  if (p.status === 'error') actions.append(buttonIc('claquete', 'Voltar à criação', 'cin-primary', showCreate));
  panel.append(actions);
  root.append(panel);
  startClock();
}
function drawPlayer() {
  const root = $('#cinematic-player-content'); if (!root) return;
  root.replaceChildren();
  const p = current(), panel = node('section', 'cin-panel');
  if (!p) { panel.append(node('p', 'cin-empty', 'Vídeo não encontrado.')); root.append(panel); return; }
  panel.append(node('span', 'cin-kicker', 'Vídeo pronto'), node('h1', 'cin-player-title', p.title));
  if (p.description) panel.append(node('p', '', p.description));
  renderPlayer(panel, p);
  const meta = node('div', 'cin-meta');
  meta.append(node('span', '', 'Criado em ' + new Date(p.createdAt).toLocaleString('pt-BR')));
  if (p.completedAt) meta.append(node('span', '', 'Concluído em ' + new Date(p.completedAt).toLocaleString('pt-BR')));
  if (p.releaseUrl) {
    const a = node('a', 'cin-release'); a.innerHTML = html`${ic('expandir')}<span>Abrir no GitHub (Release privado)</span>`; a.href = p.releaseUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; meta.append(a);
  }
  panel.append(meta, buttonIc('filme', 'Voltar aos vídeos', 'cin-secondary', showVideos));
  root.append(panel);
}
function drawVideos() {
  const root = $('#cinematic-videos-content'); if (!root) return;
  root.replaceChildren();
  const panel = node('section', 'cin-panel'), head = node('div', 'cin-panel-head'), group = node('div');
  group.append(node('span', 'cin-kicker', 'Biblioteca'), node('h2', '', 'Vídeos cinematográficos'));
  head.append(group, node('span', 'cin-count', String(items.filter(x => x.status === 'ready').length)));
  panel.append(head);
  const readyCount = items.filter(x => x.status === 'ready').length;
  if (readyCount) {
    const topo = node('div', 'cin-sel-topo');
    topo.append(node('span', '', cinSelecionando ? cinMarcados.size + ' marcado(s)' : 'Toque num vídeo para assistir'));
    const btnSel = button(cinSelecionando ? 'Cancelar seleção' : 'Selecionar vários', 'cin-secondary', () => {
      cinSelecionando = !cinSelecionando;
      if (!cinSelecionando) cinMarcados.clear();
      drawVideos();
    });
    btnSel.setAttribute('aria-pressed', String(cinSelecionando));
    topo.append(btnSel);
    panel.append(topo);
  }
  const ready = items.filter(x => x.status === 'ready').sort((a,b) => (b.completedAt || b.createdAt) - (a.completedAt || a.createdAt));
  if (videosErro) {
    const box = node('div', 'cin-erro');
    box.append(node('b', '', 'Não consegui atualizar os vídeos'),
      node('p', 'cin-hint', 'Confira a conexão e tente de novo. Os vídeos já guardados neste aparelho continuam aqui.'),
      button('Tentar de novo', 'cin-secondary', () => { videosErro = ''; drawVideos(); refreshStatus(); }));
    panel.append(box);
  }
  if (!ready.length && !videosErro) panel.append(node('p', 'cin-empty', 'Os vídeos concluídos aparecerão aqui.'));
  ready.forEach(p => {
    const marcado = cinMarcados.has(p.id);
    const card = node('article', 'cin-library-item' + (marcado ? ' marcado' : '')),
      open = button('', 'cin-video-open', () => {
        if (cinSelecionando) {
          cinMarcados.has(p.id) ? cinMarcados.delete(p.id) : cinMarcados.add(p.id);
          drawVideos();
        } else showPlayer(p);
      });
    if (cinSelecionando) {
      open.setAttribute('role', 'checkbox');
      open.setAttribute('aria-checked', String(marcado));
      open.setAttribute('aria-label', 'Marcar ' + p.title + ' para excluir');
      const check = node('span', 'cin-check', marcado ? '✓' : '');
      check.setAttribute('aria-hidden', 'true');
      card.append(check);
    }
    const poster = node('div', 'cin-poster');
    if (p.thumbnailId) {
      const img = node('img', '', '');
      img.src = assetStreamUrl(p.thumbnailId, 'thumbnail.jpg'); img.alt = 'Miniatura de ' + p.title; img.loading = 'lazy'; poster.append(img);
    } else {
      const marca = node('span', 'cin-poster-mark'); marca.innerHTML = html`${ic('reproduzir')}`; poster.append(marca);
      poster.append(node('b', '', p.title));
    }
    const info = node('div', 'cin-library-info');
    info.append(node('b', '', p.title), node('small', '', new Date(p.createdAt).toLocaleString('pt-BR')));
    open.append(poster, info);
    card.append(open);
    if (!cinSelecionando) {
      const excluir = button('', 'cin-delete', () => deleteProject(p.id));
      excluir.innerHTML = html`${ic('lixo')}`;
      excluir.setAttribute('aria-label', 'Excluir o vídeo ' + p.title);
      excluir.title = 'Excluir vídeo';
      card.append(excluir);
    }
    panel.append(card);
  });
  if (cinSelecionando && ready.length) {
    const barra = node('div', 'cin-sel-barra');
    barra.append(node('span', '', cinMarcados.size + ' marcado(s)'));
    const excluir = buttonIc('lixo', 'Excluir ' + (cinMarcados.size || '') + ' vídeo(s)', 'cin-danger', deleteMarcados);
    excluir.disabled = !cinMarcados.size;
    barra.append(excluir);
    panel.append(barra);
    if (!cinMarcados.size) panel.append(node('p', 'cin-hint', 'Toque nos vídeos para marcar os que quer excluir.'));
  }
  root.append(panel);
}
function draw() {
  if (screen === 'create') drawCreate();
  else if (screen === 'cinematic-process') drawProcess();
  else if (screen === 'cinematic-player') drawPlayer();
  else if (screen === 'cinematic-videos') drawVideos();
}
async function createPlan() {
  if (busy) return;
  const prompt = $('#cin-prompt') && $('#cin-prompt').value.trim();
  if (prompt) promptAtual = prompt;
  if (!prompt || prompt.length < 12) return toast('Descreva melhor o vídeo (pelo menos 12 caracteres).');
  if (!servidor.ok || !servidor.ai[prefs.prov]) return toast('Configure uma IA em Ajustes antes de criar o roteiro.');
  busy = true; drawCreate();
  try {
    const answer = await pedeIa([{ role: 'user', content: prompt }], SYS, undefined, { k: 'cinematic' });
    const a = answer.indexOf('{'), b = answer.lastIndexOf('}');
    if (a < 0 || b <= a) throw Error('A IA não retornou um roteiro estruturado.');
    const p = { id: Date.now().toString(36), ...validate(JSON.parse(answer.slice(a, b + 1))), prompt, status: 'draft', createdAt: Date.now() };
    items = items.filter(x => x.status !== 'draft');
    items.unshift(p); selected = p.id; save();
    toast('Roteiro criado. Confira as cenas antes de renderizar.', 5000, 'ok');
  } catch (e) { toast(e.message || 'Falha ao criar roteiro.', 7000, 'erro'); }
  finally { busy = false; drawCreate(); }
}
async function discardDraft(id) {
  const p = items.find(x => x.id === id);
  if (!p || busy) return;
  if (!(await pergunta('Descartar o roteiro "' + p.title + '"? As cenas somem deste aparelho e nenhum vídeo é gerado. O tema continua no campo para tentar de novo.', { sim: 'Descartar roteiro', nao: 'Voltar', perigo: 1 }))) return;
  items = items.filter(x => x.id !== id);
  if (selected === id) selected = null;
  save(); drawCreate(); toast('Roteiro descartado.', 5000, 'ok');
}
async function renderProject(projectId) {
  const p = items.find(x => x.id === projectId);
  if (!p || busy) return;
  if (!servidor.github) return toast('Conecte o GitHub em Ajustes para usar o motor Remotion.');
  busy = true; p.status = 'rendering'; p.error = ''; p.steps = []; p.startedAt = Date.now(); save(); showProcessing(p);
  try {
    const before = await ghJson('/repos/' + ENGINE + '/actions/workflows/render.yml/runs?event=workflow_dispatch&per_page=20');
    await gh('/repos/' + ENGINE + '/actions/workflows/render.yml/dispatches', {
      method: 'POST',
      body: JSON.stringify({ ref: 'main', inputs: { project_id: p.id, project_json: JSON.stringify({ schemaVersion: p.schemaVersion, title: p.title, description: p.description, fps: p.fps, scenes: p.scenes }) } })
    }).then(async r => { if (!r.ok) { const j = await r.json().catch(() => ({})); throw Error(j.message || 'GitHub não aceitou iniciar a renderização (' + r.status + ').'); } });
    const known = new Set((before.workflow_runs || []).map(x => x.id));
    for (let i = 0; i < 18 && !p.runId; i++) {
      await new Promise(resolve => setTimeout(resolve, 4000));
      const now = await ghJson('/repos/' + ENGINE + '/actions/workflows/render.yml/runs?event=workflow_dispatch&per_page=20');
      const run = (now.workflow_runs || []).find(x => !known.has(x.id) && matchesProjectRun(x, p.id));
      if (run) { p.runId = run.id; p.runUrl = run.html_url; save(); }
    }
    if (!p.runId) throw Error('O GitHub aceitou o pedido, mas não encontrei a execução. A tela de processamento continuará disponível para atualizar.');
    await watchRun(p);
  } catch (e) {
    p.status = p.runId ? 'rendering' : 'error';
    p.error = e.message || String(e);
    toast('Renderização: ' + p.error, 9000, 'erro');
    if (p.status === 'error') drawProcess();
  } finally { busy = false; save(); }
}
async function watchRun(p) {
  if (watching.has(p.id)) return;
  watching.add(p.id);
  try {
    for (let i = 0; i < 360; i++) {
      const [run, jobs] = await Promise.all([
        ghJson('/repos/' + ENGINE + '/actions/runs/' + p.runId),
        ghJson('/repos/' + ENGINE + '/actions/runs/' + p.runId + '/jobs')
      ]);
      p.startedAt = Date.parse(run.run_started_at || run.created_at) || p.startedAt || Date.now();
      p.steps = (jobs.jobs || []).flatMap(j => (j.steps || []).map(s => ({ name: s.name, status: s.status, conclusion: s.conclusion, startedAt: s.started_at ? Date.parse(s.started_at) : null, completedAt: s.completed_at ? Date.parse(s.completed_at) : null })));
      p.status = run.status === 'completed' ? (run.conclusion === 'success' ? 'publishing' : 'error') : 'rendering';
      p.runUrl = run.html_url || p.runUrl; p.error = run.conclusion && run.conclusion !== 'success' ? 'GitHub Actions: ' + run.conclusion : '';
      save(); if (screen === 'cinematic-process') drawProcess();
      if (run.status === 'completed') {
        if (run.conclusion !== 'success') throw Error('O GitHub Actions terminou com ' + run.conclusion + '. Confira as etapas no link acima.');
        for (let n = 0; n < 12; n++) {
          const releases = await ghJson('/repos/' + ENGINE + '/releases?per_page=30');
          const release = releases.find(x => x.tag_name === 'cinematic-' + p.id);
          const asset = assetFor(release);
          if (release && asset) {
            p.status = 'ready'; p.releaseId = release.id; p.releaseTag = release.tag_name; p.assetId = asset.id;
            const thumb = (release.assets || []).find(x => x.name === 'thumbnail.jpg');
            p.thumbnailId = thumb ? thumb.id : null;
            p.releaseUrl = release.html_url; p.completedAt = Date.now(); p.error = '';
            save(); showPlayer(p); toast('Vídeo pronto! Abrindo o player.', 6000, 'ok'); return;
          }
          await new Promise(resolve => setTimeout(resolve, 3000));
        }
        throw Error('A renderização terminou, mas o MP4 ainda não apareceu no Release.');
      }
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
    throw Error('O acompanhamento chegou ao limite de 30 minutos. A execução continua no GitHub; abra o app novamente para retomar.');
  } catch (e) {
    p.status = 'error'; p.error = e.message || String(e); save();
    if (screen === 'cinematic-process') drawProcess();
    toast('Processamento: ' + p.error, 9000, 'erro');
  } finally { watching.delete(p.id); }
}
async function refreshStatus(openScreen) {
  if (busy) return;
  try {
    const [runs, releases] = await Promise.all([
      ghJson('/repos/' + ENGINE + '/actions/workflows/render.yml/runs?event=workflow_dispatch&per_page=40'),
      ghJson('/repos/' + ENGINE + '/releases?per_page=40')
    ]);
    for (const item of items) {
      if (item.status === 'draft') continue;
      let run = item.runId ? (runs.workflow_runs || []).find(x => x.id === item.runId) : null;
      if (!run) run = (runs.workflow_runs || []).find(x => matchesProjectRun(x, item.id));
      if (run) { item.runId = run.id; item.runUrl = run.html_url; }
      const release = releases.find(x => x.tag_name === 'cinematic-' + item.id);
      const asset = assetFor(release);
      if (release && asset) {
        item.status = 'ready'; item.releaseId = release.id; item.releaseTag = release.tag_name; item.assetId = asset.id;
        const thumb = (release.assets || []).find(x => x.name === 'thumbnail.jpg'); item.thumbnailId = thumb ? thumb.id : null;
        item.releaseUrl = release.html_url; item.completedAt = item.completedAt || new Date(release.published_at || Date.now()).getTime(); item.error = '';
      } else if (run && run.status === 'completed') {
        item.status = run.conclusion === 'success' ? 'publishing' : 'error';
        item.error = run.conclusion === 'success' ? 'Aguardando o MP4 no Release.' : 'GitHub Actions: ' + run.conclusion;
      } else if (run) item.status = 'rendering';
      if (run && run.status !== 'completed') {
        const jobs = await ghJson('/repos/' + ENGINE + '/actions/runs/' + run.id + '/jobs');
        item.startedAt = Date.parse(run.run_started_at || run.created_at) || item.startedAt || Date.now();
        item.steps = (jobs.jobs || []).flatMap(j => (j.steps || []).map(s => ({ name: s.name, status: s.status, conclusion: s.conclusion, startedAt: s.started_at ? Date.parse(s.started_at) : null, completedAt: s.completed_at ? Date.parse(s.completed_at) : null })));
      }
    }
    videosErro = '';
    save();
    const running = items.find(x => x.status === 'rendering' || x.status === 'publishing');
    if (running) {
      showProcessing(running);
      if (running.runId) watchRun(running);
    } else if (openScreen && selected) {
      const p = current(); if (p && p.status === 'ready') showPlayer(p);
    }
    if (screen === 'cinematic-videos') drawVideos();
  } catch (e) {
    videosErro = String((e && e.message) || e);
    if (screen === 'cinematic-videos') drawVideos();
    else toast('Não consegui atualizar os vídeos. Confira a conexão e tente de novo.', 7000, 'erro');
  }
}
async function apagaProjeto(p) {
  if (p.releaseId) {
    await ghJson('/repos/' + ENGINE + '/releases/' + p.releaseId, { method: 'DELETE' });
    try { await ghJson('/repos/' + ENGINE + '/git/refs/tags/' + encodeURIComponent(p.releaseTag || ('cinematic-' + p.id)), { method: 'DELETE' }); }
    catch (e) { if (e.status !== 404 && e.status !== 422) throw e; }
  }
  items = items.filter(x => x.id !== p.id);
  if (selected === p.id) selected = null;
  save();
}
async function deleteProject(id) {
  const p = items.find(x => x.id === id);
  if (!p || busy) return;
  if (!(await pergunta('Excluir "' + p.title + '"? O Release privado e a tag serão apagados permanentemente. Não dá para desfazer.', { sim: 'Excluir vídeo', nao: 'Voltar', perigo: 1 }))) return;
  busy = true;
  try {
    await apagaProjeto(p);
    drawVideos(); toast('Vídeo excluído da biblioteca e do Release privado.', 6000, 'ok');
  } catch (e) { toast('Não foi possível excluir: ' + (e.message || e), 9000, 'erro'); }
  finally { busy = false; }
}
/* AV-064: apagar vários vídeos do Cinematic com uma confirmação só */
async function deleteMarcados() {
  const lista = items.filter(x => cinMarcados.has(x.id));
  if (!lista.length || busy) return;
  const nomes = lista.slice(0, 5).map(x => '“' + x.title + '”').join(', ');
  if (!(await pergunta('Excluir ' + lista.length + ' vídeo(s)? ' + nomes + (lista.length > 5 ? ' e mais ' + (lista.length - 5) : '') + '. Os Releases privados e as tags são apagados. Não dá para desfazer.', { sim: 'Excluir ' + lista.length, nao: 'Voltar', perigo: 1 }))) return;
  busy = true;
  toast('Apagando ' + lista.length + ' vídeo(s)…', 60000);
  let ok = 0;
  for (const p of lista) {
    try { await apagaProjeto(p); ok++; } catch (e) { /* segue para o próximo; o resumo diz quantos saíram */ }
  }
  cinMarcados.clear();
  cinSelecionando = false;
  busy = false;
  drawVideos();
  toast(ok === lista.length ? ok + ' vídeo(s) excluído(s).' : ok + ' de ' + lista.length + ' excluído(s); o resto continua na biblioteca.', 7000, ok === lista.length ? 'ok' : 'erro');
}
function desenhaCinematic(n) {
  if (n === 'cinematic-videos') { screen = 'cinematic-videos'; drawVideos(); refreshStatus(); }
  else if (n === 'cinematic-process') { screen = 'cinematic-process'; drawProcess(); refreshStatus(); }
  else if (n === 'cinematic-player') { screen = 'cinematic-player'; drawPlayer(); }
  else { screen = 'create'; drawCreate(); }
}
export { desenhaCinematic };
