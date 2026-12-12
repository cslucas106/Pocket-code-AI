/* Geração de imagem (Gemini "Nano Banana" ou Cloudflare Workers AI) e salvamento. */
/* Gerar imagem (Cloudflare Workers AI): a imagem fica na memória (imagensGeradas) e uma cópia no IndexedDB do navegador (as 30 mais novas), para não sumir ao recarregar */
import {
  $,
  cabecalhosApp,
  estado,
  gh,
  ghSha,
  html,
  juntaHtml,
  logErr,
  offMsg,
  servidor,
  prefs,
  salvar,
  toast
} from './base.js';
import { ic } from './icones.js';
import { sheet } from './sheet.js';
import { saveChat } from './armazem-chats.js';
import { mostraStatusCard } from './commit-pr.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { grow } from './chat-envio.js';
import { desenhaChat } from './chat-render.js';
import { desenhaArquivos } from './lista-arquivos.js';
const imagensGeradas = {},
  imagensCarregando = {};
let bancoImagensAbrindo, timerRedesenho;
const bancoImagens = () =>
  bancoImagensAbrindo ||
  (bancoImagensAbrindo = new Promise((ok, no) => {
    try {
      const q = indexedDB.open('pocketcode-img', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('img', { keyPath: 'id' });
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    } catch (e) {
      no(e);
    }
  }));
async function guardaImagem(id, g) {
  try {
    const db = await bancoImagens();
    await new Promise((ok, no) => {
      const t = db.transaction('img', 'readwrite'),
        st = t.objectStore('img');
      st.put({ id, t: Date.now(), ...g });
      const all = [],
        c = st.openCursor();
      c.onsuccess = () => {
        const k = c.result;
        if (k) {
          all.push({ id: k.value.id, t: k.value.t });
          k.continue();
        } else
          all
            .sort((a, b) => b.t - a.t)
            .slice(30)
            .forEach(x => st.delete(x.id));
      };
      t.oncomplete = ok;
      t.onerror = t.onabort = () => no(t.error);
    });
  } catch (e) {
    logErr('IndexedDB (guardar imagem)', e);
  }
}
async function carregaImagem(id) {
  try {
    const db = await bancoImagens();
    const r = await new Promise((ok, no) => {
      const q = db.transaction('img').objectStore('img').get(id);
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    });
    if (r) {
      imagensGeradas[id] = { p: r.p, mime: r.mime, data: r.data };
      return true;
    }
  } catch {}
  imagensCarregando[id] = 2;
  return false;
}
/** As imagens guardadas no aparelho (até 30), da mais nova para a mais velha: [{id, t, p, mime, data}] */
async function listaImagens() {
  try {
    const db = await bancoImagens();
    const l = await new Promise((ok, no) => {
      const q = db.transaction('img').objectStore('img').getAll();
      q.onsuccess = () => ok(q.result || []);
      q.onerror = () => no(q.error);
    });
    return /** @type {any[]} */ (l).sort((a, b) => b.t - a.t);
  } catch (e) {
    logErr('IndexedDB (listar imagens)', e);
    return [];
  }
}
/** Muda campos de uma imagem guardada (ex.: gh = onde ela foi salva no GitHub), sem mexer na ordem (t) */
async function marcaImagem(id, campos) {
  try {
    const db = await bancoImagens();
    await new Promise((ok, no) => {
      const t = db.transaction('img', 'readwrite'),
        st = t.objectStore('img'),
        q = st.get(id);
      q.onsuccess = () => {
        if (q.result) st.put({ ...q.result, ...campos });
      };
      t.oncomplete = ok;
      t.onerror = t.onabort = () => no(t.error);
    });
    if (imagensGeradas[id]) Object.assign(imagensGeradas[id], campos);
    return true;
  } catch (e) {
    logErr('IndexedDB (marcar imagem)', e);
    return false;
  }
}
/** Apaga uma imagem deste aparelho (o card no chat passa a dizer que ela não está mais guardada) */
async function apagaImagemLocal(id) {
  const db = await bancoImagens();
  await new Promise((ok, no) => {
    const t = db.transaction('img', 'readwrite');
    t.objectStore('img').delete(id);
    t.oncomplete = ok;
    t.onerror = t.onabort = () => no(t.error);
  });
  delete imagensGeradas[id];
  imagensCarregando[id] = 2;
}
async function pegaImagem(id) {
  return imagensGeradas[id] || ((await carregaImagem(id)) ? imagensGeradas[id] : null);
}
const nomeArquivoImagem = p =>
  p
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'imagem';
/* Quem gera as imagens (prefs.img): 'cloudflare' (FLUX do Workers AI, grátis por dia; o padrão) ou 'gemini' (Nano Banana, usa a
   GEMINI_API_KEY; só quando escolhido, porque no plano grátis do Google os modelos de imagem têm cota zero). Se o Gemini recusar por
   cota, a imagem sai pelo Cloudflare sozinha, com um aviso. prefs.imgModelo troca o modelo de imagem do Gemini (padrão do proxy: gemini-3.1-flash-image). */
const GEMINI_IMG = 'gemini-3.1-flash-image';
/** @returns {'gemini'|'cloudflare'} */
function geradorImagem() {
  if (prefs.img === 'gemini' && servidor.imageGemini) return 'gemini';
  return servidor.image || !servidor.imageGemini ? 'cloudflare' : 'gemini';
}
const geradorTxt = () =>
  geradorImagem() === 'gemini'
    ? 'Gemini (' + (prefs.imgModelo || GEMINI_IMG) + ')'
    : 'Cloudflare (FLUX, grátis por dia)';
function escolheGerador(depois) {
  sheet(
    'Gerador de imagens',
    [
      {
        t: '✨ Gemini · ' + (prefs.imgModelo || GEMINI_IMG),
        s: servidor.imageGemini
          ? 'melhor qualidade, mas no plano grátis do Google a cota de imagem é zero (precisa de faturamento); se recusar, o app usa o Cloudflare'
          : 'falta a GEMINI_API_KEY no Cloudflare',
        tg: geradorImagem() === 'gemini' ? [['em uso', 'ok']] : [],
        nop: !servidor.imageGemini,
        k: 'gemini'
      },
      {
        t: '☁️ Cloudflare · FLUX',
        s: servidor.image
          ? 'grátis até a cota do dia; qualidade mais simples'
          : 'falta o binding AI no Cloudflare',
        tg: geradorImagem() === 'cloudflare' ? [['em uso', 'ok']] : [],
        nop: !servidor.image,
        k: 'cloudflare'
      },
      {
        t: 'Outro modelo de imagem do Gemini…',
        s: 'ex.: gemini-2.5-flash-image',
        k: 'modelo',
        nop: !servidor.imageGemini
      }
    ],
    async i => {
      if (i.k === 'modelo') {
        const m = (
          (await pedeTexto('Modelo de imagem do Gemini:', prefs.imgModelo || GEMINI_IMG, {
            sim: 'Usar'
          })) || ''
        ).trim();
        if (!m) return;
        if (!/^[\w.-]{3,80}$/.test(m)) return toast('Nome de modelo inválido.');
        prefs.imgModelo = m === GEMINI_IMG ? undefined : m;
        prefs.img = 'gemini';
      } else prefs.img = i.k;
      salvar('pf', prefs);
      toast('Imagens: ' + geradorTxt());
      if (depois) depois();
    }
  );
}
/** pede a imagem ao proxy; erro com .status quando o proxy recusa @param {string} p @param {'gemini'|'cloudflare'} via */
async function pedeImagem(p, via) {
  const limite = via === 'gemini' ? 100000 : 60000,
    ac = new AbortController(),
    tm = setTimeout(() => ac.abort(), limite);
  try {
    const r = await fetch('/api/image', {
      method: 'POST',
      signal: ac.signal,
      headers: { 'Content-Type': 'application/json', ...cabecalhosApp() },
      body: JSON.stringify({
        prompt: p,
        via,
        ...(via === 'gemini' && prefs.imgModelo ? { modelo: prefs.imgModelo } : {})
      })
    });
    const j = await r
      .json()
      .catch(() => ({ error: 'Resposta inválida do proxy (' + r.status + ')' }));
    if (!r.ok) throw Object.assign(Error(j.error || String(r.status)), { status: r.status });
    return j;
  } catch (e) {
    throw e.name === 'AbortError'
      ? Error('A imagem demorou mais de ' + limite / 1000 + 's e foi cancelada. Tente de novo.')
      : e;
  } finally {
    clearTimeout(tm);
  }
}
async function geraImagem() {
  if (estado.busy) return toast('Espere a IA terminar a resposta atual.');
  if (servidor.ok === false || servidor.locked) return toast(offMsg(), 6000);
  const p = (
    (await pedeTexto('Descreva a imagem (em inglês costuma ficar melhor):', $('#ta').value, {
      sim: 'Gerar imagem'
    })) || ''
  ).trim();
  if (!p) return;
  $('#ta').value = '';
  grow();
  estado.chat.push({ role: 'user', content: 'Gerar imagem: ' + p });
  estado.busy = true;
  $('#snd').disabled = true;
  /* Enviar desabilitado enquanto a imagem é gerada: o motivo fica visível abaixo do compositor */
  const motivo = $('#snd-motivo');
  if (motivo) motivo.textContent = 'Gerando a imagem…';
  desenhaChat();
  try {
    let j;
    try {
      j = await pedeImagem(p, geradorImagem());
    } catch (e) {
      /* Gemini sem cota (no plano grátis a de imagem é zero): tenta o Cloudflare, avisando */
      if (geradorImagem() !== 'gemini' || e.status !== 429 || !servidor.image) throw e;
      toast(
        'O Gemini recusou por cota (no plano grátis ele não faz imagem). Gerando pelo Cloudflare…',
        8000
      );
      j = await pedeImagem(p, 'cloudflare');
    }
    const id = 'g' + Date.now().toString(36);
    imagensGeradas[id] = { p, mime: j.mime || 'image/jpeg', data: j.image };
    guardaImagem(id, imagensGeradas[id]);
    estado.chat.push({
      role: 'assistant',
      content: '🖼️ Imagem gerada: ' + p,
      gimg: id
    });
  } catch (e) {
    estado.chat.push({ role: 'err', content: e.message });
  }
  estado.busy = false;
  $('#snd').disabled = false;
  if (motivo) motivo.textContent = '';
  saveChat();
  desenhaChat();
}
function cardImagem(m) {
  const g = imagensGeradas[m.gimg];
  if (!g) {
    if (!imagensCarregando[m.gimg]) {
      imagensCarregando[m.gimg] = 1;
      carregaImagem(m.gimg).then(() => {
        clearTimeout(timerRedesenho);
        timerRedesenho = setTimeout(desenhaChat, 50);
      });
    }
    return imagensCarregando[m.gimg] === 2
      ? html`<div class="hint">Essa imagem não está mais guardada neste aparelho (só as 30 mais recentes ficam). Gere de novo se precisar.</div>`
      : html`<div class="hint">Carregando imagem…</div>`;
  }
  return juntaHtml(
    html`<div class="card"><img src="data:${g.mime};base64,${g.data}" alt="${g.p}" style="width:100%;display:block;border-radius:var(--raio-s)">`,
    html`<div class="st" id="s-${m.gimg}">${estado.statusCards[m.gimg] || ''}</div><button class="btn gh2" data-a="gdl" data-id="${m.gimg}">`,
    html`⬇️ Baixar</button>${estado.free ? '' : html`<button class="btn gh" data-a="gsave" data-id="${m.gimg}">${ic('salvar')} Salvar no repositório</button>`}</div>`
  );
}
const extensaoImagem = g => (g.mime === 'image/png' ? '.png' : '.jpg');
async function baixaImagem(id) {
  const g = await pegaImagem(id);
  if (!g) return toast('Essa imagem não está mais guardada. Gere de novo.');
  const bin = atob(g.data),
    u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([u], { type: g.mime }));
  a.download = nomeArquivoImagem(g.p) + '-' + id.slice(-4) + extensaoImagem(g);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Imagem baixada. Procure na pasta Downloads.', 5000);
}
async function salvaImagemNoRepo(id, btn) {
  const g = await pegaImagem(id);
  if (!g) return toast('Essa imagem não está mais guardada. Gere de novo.');
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  const path = (
    (await pedeTexto(
      'Salvar no repositório em (caminho):',
      'imagens/' + nomeArquivoImagem(g.p) + extensaoImagem(g),
      {
        sim: 'Salvar'
      }
    )) || ''
  )
    .trim()
    .replace(/^\/+/, '');
  if (!path) return;
  if (btn) btn.disabled = true;
  try {
    mostraStatusCard(id, 'Enviando…');
    const sha = await ghSha(path, estado.branch);
    if (
      sha &&
      !(await pergunta('Já existe um arquivo em ' + path + '. Substituir?', {
        sim: 'Substituir',
        perigo: true
      }))
    ) {
      mostraStatusCard(id, '');
      return;
    }
    const put = await (
      await gh(`/repos/${estado.repo}/contents/${encodeURI(path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: 'AI: imagem ' + path,
          content: g.data,
          branch: estado.branch,
          ...(sha ? { sha } : {})
        })
      })
    ).json();
    if (!estado.tree.some(x => x.path === path)) {
      estado.tree.push({ path, type: 'blob' });
      estado.tree.sort((a, b) => a.path.localeCompare(b.path));
      desenhaArquivos();
    }
    mostraStatusCard(
      id,
      juntaHtml(
        html`<span style="color:var(--brand)">Salvo em</span> <code>${path}</code> (commit em <code>`,
        html`${estado.branch}</code>)<button class="btn gh2" data-a="undo" data-sha="${put.commit.sha}" data-br="${estado.branch}">`,
        html`↩ Desfazer este commit</button>`
      )
    );
  } catch (e) {
    mostraStatusCard(id, html`<span style="color:var(--danger)">${e.message}</span>`);
  } finally {
    if (btn) btn.disabled = false;
  }
}
document.addEventListener('click', e => {
  const b = /** @type {HTMLButtonElement} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-a="gdl"],[data-a="gsave"]')
  );
  if (!b) return;
  if (b.dataset.a === 'gdl') baixaImagem(b.dataset.id);
  else salvaImagemNoRepo(b.dataset.id, b);
});

export {
  pedeImagem,
  geradorImagem,
  geradorTxt,
  escolheGerador,
  imagensGeradas,
  imagensCarregando,
  bancoImagensAbrindo,
  timerRedesenho,
  bancoImagens,
  guardaImagem,
  carregaImagem,
  listaImagens,
  marcaImagem,
  apagaImagemLocal,
  pegaImagem,
  nomeArquivoImagem,
  geraImagem,
  cardImagem,
  extensaoImagem,
  baixaImagem,
  salvaImagemNoRepo
};
