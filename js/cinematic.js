import { $, carregar, salvar, gh, servidor, prefs, toast } from './base.js';
import { pedeIa } from './chamada-ia.js';

const KEY = 'cinematic:projects', ENGINE = 'cslucas106/meus-cinematic';
let items = carregar(KEY, []);
if (!Array.isArray(items)) items = [];
let selected = null, busy = false, activeTab = 'create';
const watching = new Set();

const SYS = [
  'Você é diretora audiovisual. Transforme o pedido em plano de vídeo, não slides.',
  'Responda somente JSON: {"title":"...","description":"...","scenes":[{"type":"opening|statement|fact|closing","headline":"...","body":"...","background":"midnight|ocean|ember|forest|violet","duration":5}]}',
  'Crie 4 a 10 cenas, cada uma de 3 a 8 segundos, total até 60s. Uma ideia por cena, abertura com gancho e fechamento. Alterne tipos.',
  'Português brasileiro. Não invente estatísticas, datas, URLs ou código. Motion graphics procedurais: luz, profundidade, partículas e tipografia animada.'
].join('\n');

function validate(p) {
  const types = ['opening', 'statement', 'fact', 'closing'];
  const bgs = ['midnight', 'ocean', 'ember', 'forest', 'violet'];
  if (!p || !String(p.title || '').trim() || !Array.isArray(p.scenes) || p.scenes.length < 4 || p.scenes.length > 10)
    throw Error('O roteiro precisa ter título e de 4 a 10 cenas.');
  let secs = 0;
  const scenes = p.scenes.map((s, i) => {
    if (!s || !types.includes(s.type)) throw Error('Tipo inválido na cena ' + (i + 1));
    const duration = Math.max(3, Math.min(8, Number(s.duration) || 5));
    secs += duration;
    const headline = String(s.headline || '').trim().slice(0, 100);
    if (!headline) throw Error('Cena sem título: ' + (i + 1));
    return { type: s.type, headline, body: String(s.body || '').slice(0, 220), background: bgs.includes(s.background) ? s.background : 'midnight', duration };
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
function ghJson(path) {
  return gh(path).then(async r => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(j.message || 'GitHub respondeu ' + r.status);
    return j;
  });
}
function assetStreamUrl(assetId) {
  return '/api/github/repos/' + ENGINE + '/releases/assets/' + encodeURIComponent(String(assetId));
}
function assetFor(release) {
  return (release?.assets || []).find(a => a.name === 'cinematic.mp4') || (release?.assets || []).find(a => /\.mp4$/i.test(a.name));
}
function current() { return items.find(x => x.id === selected) || null; }
function matchesProjectRun(run, id) {
  return String(run.display_title || '').includes(id) || String(run.name || '').includes(id);
}
function statusText(p) {
  if (p.status === 'ready') return 'Vídeo pronto';
  if (p.status === 'publishing') return 'Preparando o vídeo para a biblioteca';
  if (p.status === 'rendering') return 'Renderização em andamento';
  if (p.status === 'error') return 'Falha na renderização';
  return 'Roteiro pronto';
}
function tabButton(label, key) {
  const b = button(label, 'cin-tab' + (activeTab === key ? ' on' : ''), () => { activeTab = key; draw(); });
  b.setAttribute('aria-pressed', String(activeTab === key));
  return b;
}
function renderPlayer(parent, p) {
  if (!p.assetId) return;
  const wrap = node('div', 'cin-player-wrap');
  const video = node('video', 'cin-player');
  video.controls = true; video.playsInline = true; video.preload = 'metadata';
  video.src = assetStreamUrl(p.assetId);
  video.setAttribute('aria-label', 'Reproduzir ' + p.title);
  wrap.append(video);
  const info = node('p', 'cin-hint', 'O vídeo é carregado pelo proxy autenticado do app. O token GitHub não é enviado ao navegador.');
  parent.append(wrap, info);
}
function drawCreate(root) {
  const form = node('section', 'cin-panel'), label = node('label', '', 'O que vamos criar?'), prompt = node('textarea');
  prompt.id = 'cin-prompt'; prompt.rows = 4;
  prompt.placeholder = 'Ex.: Um vídeo cinematográfico sobre a exploração espacial, com sensação de descoberta e escala.';
  label.htmlFor = 'cin-prompt'; form.append(label, prompt);
  const actions = node('div', 'cin-actions'), plan = button('Criar roteiro com IA', 'cin-primary', createPlan);
  plan.disabled = busy; actions.append(plan, button('Limpar', 'cin-secondary', () => { prompt.value = ''; }));
  form.append(actions, node('p', 'cin-hint', 'A IA prepara as cenas; o Remotion renderiza o vídeo. Nesta versão, o motor usa motion graphics procedurais.'));
  root.append(form);
  const p = current();
  if (!p) return;
  const panel = node('section', 'cin-panel cin-selected'), head = node('div', 'cin-panel-head'), title = node('div');
  title.append(node('span', 'cin-kicker', 'ROTEIRO SELECIONADO'), node('h2', '', p.title));
  head.append(title, node('span', 'cin-count', statusText(p))); panel.append(head, node('p', '', p.description));
  const scenes = node('div', 'cin-scenes');
  p.scenes.forEach((s, i) => {
    const card = node('article', 'cin-scene');
    card.append(node('span', '', String(i + 1).padStart(2, '0') + ' · ' + s.type), node('b', '', s.headline), node('small', '', s.body));
    scenes.append(card);
  });
  panel.append(scenes);
  const row = node('div', 'cin-actions'), render = button('Renderizar vídeo', 'cin-primary', renderProject);
  render.disabled = busy || p.status === 'rendering' || p.status === 'ready';
  row.append(render, button('Acompanhar processo', 'cin-secondary', () => { activeTab = 'process'; draw(); refreshStatus(); }));
  panel.append(row); root.append(panel);
}
function drawProcess(root) {
  const p = current();
  const panel = node('section', 'cin-panel');
  panel.append(node('span', 'cin-kicker', 'ACOMPANHAMENTO'), node('h2', '', p ? p.title : 'Nenhum projeto selecionado'));
  if (!p) { panel.append(node('p', 'cin-empty', 'Crie um roteiro primeiro para acompanhar a renderização.')); root.append(panel); return; }
  panel.append(node('p', 'cin-status', statusText(p) + (p.error ? ' · ' + p.error : '')));
  if (p.runUrl) {
    const a = node('a', 'cin-release', 'Abrir execução no GitHub Actions'); a.href = p.runUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; panel.append(a);
  }
  const list = node('ol', 'cin-steps');
  (p.steps || []).filter(s => !/^(Set up|Post |Complete|Run actions\/)/.test(s.name || '') && s.conclusion !== 'skipped').forEach(s => {
    const li = node('li', 'cin-step ' + (s.status === 'completed' ? (s.conclusion === 'success' ? 'ok' : 'bad') : s.status === 'in_progress' ? 'active' : ''));
    li.append(node('span', '', s.name), node('small', '', s.status === 'completed' ? (s.conclusion || 'concluído') : s.status === 'in_progress' ? 'em andamento' : 'aguardando'));
    list.append(li);
  });
  if (!list.children.length) list.append(node('li', 'cin-step active', p.status === 'rendering' ? 'Aguardando o GitHub iniciar as etapas…' : 'Nenhuma etapa registrada ainda.'));
  panel.append(list);
  const actions = node('div', 'cin-actions');
  actions.append(button('Atualizar processo', 'cin-secondary', refreshStatus));
  if (p.status === 'ready') actions.append(button('Assistir vídeo', 'cin-primary', () => { activeTab = 'library'; draw(); }));
  panel.append(actions);
  if (p.status === 'ready') renderPlayer(panel, p);
  root.append(panel);
}
function drawLibrary(root) {
  const panel = node('section', 'cin-panel'), head = node('div', 'cin-panel-head'), group = node('div');
  group.append(node('span', 'cin-kicker', 'ARQUIVO PESSOAL'), node('h2', '', 'Meus vídeos'));
  head.append(group, node('span', 'cin-count', String(items.filter(x => x.status === 'ready').length)));
  panel.append(head);
  const ready = items.filter(x => x.status === 'ready');
  if (!ready.length) panel.append(node('p', 'cin-empty', 'Os vídeos concluídos aparecerão aqui para assistir novamente.'));
  ready.forEach(p => {
    const card = node('article', 'cin-library-item'), info = node('div');
    info.append(node('b', '', p.title), node('small', '', new Date(p.createdAt).toLocaleString('pt-BR')));
    card.append(info, button('Assistir', 'cin-secondary', () => { selected = p.id; draw(); renderPlayerIntoSelected(); }));
    panel.append(card);
  });
  root.append(panel);
}
function renderPlayerIntoSelected() {
  const p = current();
  if (!p) return;
  const old = document.querySelector('.cin-library-player'); if (old) old.remove();
  const target = document.querySelector('#cinematic-content .cin-panel');
  if (!target) return;
  const wrap = node('div', 'cin-library-player'); target.append(wrap);
  wrap.append(node('h3', '', p.title)); renderPlayer(wrap, p);
}
function draw() {
  const root = $('#cinematic-content'); if (!root) return;
  root.replaceChildren();
  const hero = node('section', 'cin-hero');
  hero.append(node('div', 'cin-kicker', 'DIREÇÃO AUDIOVISUAL COM IA'), node('h1', 'cin-title', 'Meus Cinematic'),
    node('p', '', 'Descreva a história. A IA organiza as cenas e o motor Remotion transforma o plano em movimento, ritmo e atmosfera.'));
  const tags = node('div', 'cin-tags');
  ['Motion graphics', 'Movimento de câmera', 'Tipografia cinética', 'Remotion'].forEach(x => tags.append(node('span', '', x)));
  hero.append(tags); root.append(hero);
  const tabs = node('div', 'cin-tabs');
  tabs.append(tabButton('Criar', 'create'), tabButton('Processando', 'process'), tabButton('Biblioteca', 'library'));
  root.append(tabs);
  if (activeTab === 'create') drawCreate(root);
  else if (activeTab === 'process') drawProcess(root);
  else drawLibrary(root);
  root.append(node('section', 'cin-foot', 'Motor privado: cslucas106/meus-cinematic · Histórico separado do modo Vídeo.'));
}
async function createPlan() {
  if (busy) return;
  const prompt = $('#cin-prompt').value.trim();
  if (prompt.length < 12) return toast('Descreva melhor o vídeo (pelo menos 12 caracteres).');
  if (!servidor.ok || !servidor.ai[prefs.prov]) return toast('Configure uma IA em Ajustes antes de criar o roteiro.');
  busy = true; draw();
  try {
    const answer = await pedeIa([{ role: 'user', content: prompt }], SYS, undefined, { k: 'cinematic' });
    const a = answer.indexOf('{'), b = answer.lastIndexOf('}');
    if (a < 0 || b <= a) throw Error('A IA não retornou um roteiro estruturado.');
    const p = { id: Date.now().toString(36), ...validate(JSON.parse(answer.slice(a, b + 1))), prompt, status: 'draft', createdAt: Date.now() };
    items.unshift(p); selected = p.id; save();
    toast('Roteiro criado. Confira as cenas antes de renderizar.', 5000, 'ok');
  } catch (e) { toast(e.message || 'Falha ao criar roteiro.', 7000, 'erro'); }
  finally { busy = false; draw(); }
}
async function renderProject() {
  const p = current(); if (!p || busy) return;
  if (!servidor.github) return toast('Conecte o GitHub em Ajustes para usar o motor Remotion.');
  busy = true; p.status = 'rendering'; p.error = ''; p.steps = []; save(); activeTab = 'process'; draw();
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
    if (!p.runId) throw Error('O GitHub aceitou o pedido, mas não encontrei a execução. Use Atualizar processo em alguns instantes.');
    toast('Renderização iniciada. Acompanhe as etapas nesta tela.', 5000, 'ok');
    await watchRun(p);
  } catch (e) {
    p.status = p.runId ? 'rendering' : 'error';
    p.error = e.message || String(e);
    toast('Renderização: ' + p.error, 9000, 'erro');
  } finally { busy = false; save(); draw(); }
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
    p.steps = (jobs.jobs || []).flatMap(j => (j.steps || []).map(s => ({ name: s.name, status: s.status, conclusion: s.conclusion })));
    p.status = run.status === 'completed' ? (run.conclusion === 'success' ? 'publishing' : 'error') : 'rendering';
    p.runUrl = run.html_url || p.runUrl; p.error = run.conclusion && run.conclusion !== 'success' ? 'GitHub Actions: ' + run.conclusion : '';
    save(); draw();
    if (run.status === 'completed') {
      if (run.conclusion !== 'success') throw Error('O GitHub Actions terminou com ' + run.conclusion + '. Confira as etapas acima.');
      for (let n = 0; n < 12; n++) {
        const releases = await ghJson('/repos/' + ENGINE + '/releases?per_page=30');
        const release = releases.find(x => x.tag_name === 'cinematic-' + p.id);
        const asset = assetFor(release);
        if (release && asset) {
          p.status = 'ready'; p.releaseId = release.id; p.releaseTag = release.tag_name; p.assetId = asset.id;
          p.releaseUrl = release.html_url; p.completedAt = Date.now(); p.error = ''; p.steps = p.steps || [];
          save(); draw(); toast('Vídeo pronto! Já está na biblioteca.', 6000, 'ok'); return;
        }
        await new Promise(resolve => setTimeout(resolve, 3000));
      }
      throw Error('A renderização terminou, mas o MP4 ainda não apareceu no Release.');
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw Error('O acompanhamento chegou ao limite de 30 minutos. A execução continua no GitHub; atualize para retomar.');
  } finally { watching.delete(p.id); }
}
async function refreshStatus() {
  if (busy) return;
  const p = current();
  try {
    const [runs, releases] = await Promise.all([
      ghJson('/repos/' + ENGINE + '/actions/workflows/render.yml/runs?event=workflow_dispatch&per_page=30'),
      ghJson('/repos/' + ENGINE + '/releases?per_page=30')
    ]);
    for (const item of items) {
      let run = item.runId ? (runs.workflow_runs || []).find(x => x.id === item.runId) : null;
      if (!run) run = (runs.workflow_runs || []).find(x => matchesProjectRun(x, item.id));
      if (run) { item.runId = run.id; item.runUrl = run.html_url; }
      const release = releases.find(x => x.tag_name === 'cinematic-' + item.id);
      const asset = assetFor(release);
      if (release && asset) {
        item.status = 'ready'; item.releaseId = release.id; item.releaseTag = release.tag_name; item.assetId = asset.id; item.releaseUrl = release.html_url; item.error = '';
      } else if (run && run.status === 'completed') {
        item.status = run.conclusion === 'success' ? 'publishing' : 'error';
        item.error = run.conclusion === 'success' ? 'Aguardando o MP4 no Release.' : 'GitHub Actions: ' + run.conclusion;
      } else if (run) item.status = 'rendering';
      if (run && run.status !== 'completed') {
        const jobs = await ghJson('/repos/' + ENGINE + '/actions/runs/' + run.id + '/jobs');
        item.steps = (jobs.jobs || []).flatMap(j => (j.steps || []).map(s => ({ name: s.name, status: s.status, conclusion: s.conclusion })));
      }
    }
    save(); draw();
    if (p && p.status === 'rendering' && p.runId) watchRun(p).catch(e => { p.error = e.message; save(); draw(); });
  } catch (e) { toast('Não consegui atualizar o processo: ' + (e.message || e), 7000, 'erro'); }
}
function desenhaCinematic() { draw(); if (items.length) refreshStatus(); }
export { desenhaCinematic };
