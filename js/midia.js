/* Modo Mídia: imagem (Cloudflare FLUX ou Gemini, pelo /api/image) e voz (narração Edge TTS gerada no GitHub Actions do
   repositório dos vídeos, workflow voz.yml). A aba Galeria mostra as imagens guardadas no aparelho e as narrações do GitHub. */
import {
  $,
  carregar,
  html,
  juntaHtml,
  logErr,
  offMsg,
  prefs,
  salvar,
  servidor,
  toast
} from './base.js';
import {
  baixaImagem,
  escolheGerador,
  geradorImagem,
  geradorTxt,
  guardaImagem,
  imagensGeradas,
  listaImagens,
  pedeImagem
} from './imagens.js';
import { VOZES } from './video-regras.js';
import { NOMES_VOZ } from './video.js';
import {
  WF_VOZ,
  acompanha,
  arquivo,
  confereRepo,
  dispara,
  enviaPedido,
  listaReleases,
  nomePedido,
  releaseDe
} from './video-github.js';

const TEXTO_MAX = 3000;
/** Tira indicações entre colchetes ([raivoso], [sussurrando]): as vozes do Edge não têm emoção e liam o colchete em voz alta. */
const semColchetes = (/** @type {string} */ t) =>
  String(t || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
/** @type {any} */
const M = carregar('mid', null) || {};
M.aba = M.aba || 'img';
M.voz = M.voz || {};
let ocupado = false,
  ultima = /** @type {{id:string, url:string}|null} */ (null);
const guarda = () => salvar('mid', M, 1);

function abaBtn(/** @type {string} */ k, /** @type {string} */ t) {
  const on = M.aba === k;
  return html`<button class="vaba${on ? ' on' : ''}" data-m="aba" data-x="${k}" aria-pressed="${on}">${t}</button>`;
}

function telaImagem() {
  return juntaHtml(
    html`<div class="sec"><div class="vdr"><span><small class="hint">Gerador</small><br><b>${geradorTxt()}</b></span><button class="lk" data-m="gerador">Trocar</button></div>
<textarea id="mprompt" rows="3" aria-label="Descreva a imagem" placeholder="Descreva a imagem (em inglês costuma ficar melhor)">${M.prompt || ''}</textarea></div>
<button class="btn ai" data-m="gera"${servidor.image || servidor.imageGemini ? '' : ' disabled'}>${ocupado ? '⏳ Gerando…' : '🎨 Gerar imagem'}</button>`,
    ultima
      ? html`<div class="sec"><img class="mimg" src="${ultima.url}" alt="${M.prompt || 'Imagem gerada'}"><button class="btn gh2" data-m="baixa" data-id="${ultima.id}">⬇️ Baixar</button></div>`
      : '',
    servidor.image || servidor.imageGemini
      ? ''
      : html`<p class="hint vcentro">Falta configurar um gerador de imagens no Cloudflare (veja Ajustes gerais).</p>`
  );
}

function telaVoz() {
  const v = M.voz;
  const voz = v.voz || prefs.vVoz || VOZES[0];
  const rel = v.rel,
    mp3 = rel && arquivo(rel, 'narracao.mp3'),
    srt = rel && arquivo(rel, 'legendas.srt');
  return juntaHtml(
    html`<div class="sec"><textarea id="mtexto" rows="6" maxlength="${TEXTO_MAX}" aria-label="Texto para narrar" placeholder="Cole ou escreva o texto que vai virar narração">${v.texto || ''}</textarea>
<div class="hint">Até ${TEXTO_MAX} letras. Vozes do Microsoft Edge, geradas no GitHub Actions do repositório dos vídeos.</div>
<div class="hint">🎭 Essas vozes não têm emoção nem tom: indicações como [raivoso] ou [sussurrando] são tiradas antes de narrar. Para dar ênfase, use pontuação: vírgulas, reticências, "!" e "?".</div>
<label>Voz</label><div class="vcs">${VOZES.map(
      x =>
        html`<button class="vc${voz === x ? ' on' : ''}" data-m="voz" data-x="${x}" aria-pressed="${voz === x}">${NOMES_VOZ[x]}</button>`
    )}</div></div>`,
    v.fase === 'gerando'
      ? html`<div class="sec"><b>⚙️ ${v.msg || 'Gerando…'}</b>${v.run ? html` <a class="lk" href="${v.run.url}" target="_blank" rel="noopener noreferrer">Ver no GitHub</a>` : ''}</div>${
          ocupado
            ? ''
            : html`<button class="btn ai" data-m="seguir">Continuar acompanhando</button>`
        }`
      : html`<button class="btn ai" data-m="narra"${servidor.github ? '' : ' disabled'}>🎙️ Gerar narração</button>`,
    v.fase === 'erro' ? html`<div class="warn vmal">${v.msg}</div>` : '',
    mp3
      ? html`<div class="sec"><h3>✅ Narração pronta</h3><audio class="vplay" controls preload="metadata" src="${mp3.browser_download_url}"></audio>
<div class="varqs"><a class="vbx" href="${mp3.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>🎙️ narracao.mp3</span></a>${
          srt
            ? html`<a class="vbx" href="${srt.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>💬 legendas.srt</span></a>`
            : ''
        }</div></div>`
      : ''
  );
}

function desenhaMidia() {
  const el = $('#mm');
  if (!el) return;
  el.innerHTML = juntaHtml(
    html`<div class="vabas" role="group" aria-label="Tipo de mídia">${abaBtn('img', '🖼️ Imagem')}${abaBtn('voz', '🎙️ Voz')}</div>`,
    M.aba === 'voz' ? telaVoz() : telaImagem()
  );
}

const leCampos = () => {
  const p = $('#mprompt'),
    t = $('#mtexto');
  if (p) M.prompt = p.value;
  if (t) M.voz.texto = t.value;
};

async function geraImg() {
  leCampos();
  const p = String(M.prompt || '').trim();
  if (!p) return toast('Descreva a imagem primeiro.');
  if (servidor.ok === false || servidor.locked) return toast(offMsg(), 6000);
  if (ocupado) return;
  ocupado = true;
  guarda();
  desenhaMidia();
  try {
    let j;
    try {
      j = await pedeImagem(p, geradorImagem());
    } catch (e) {
      if (geradorImagem() !== 'gemini' || e.status !== 429 || !servidor.image) throw e;
      toast('O Gemini recusou por cota. Gerando pelo Cloudflare…', 8000);
      j = await pedeImagem(p, 'cloudflare');
    }
    const id = 'g' + Date.now().toString(36);
    imagensGeradas[id] = { p, mime: j.mime || 'image/jpeg', data: j.image };
    await guardaImagem(id, imagensGeradas[id]);
    ultima = { id, url: 'data:' + (j.mime || 'image/jpeg') + ';base64,' + j.image };
  } catch (e) {
    logErr('gerar imagem (Mídia)', e);
    toast('Não deu para gerar: ' + String((e && e.message) || e), 9000);
  } finally {
    ocupado = false;
    desenhaMidia();
  }
}

async function narra() {
  leCampos();
  const original = String(M.voz.texto || '').trim(),
    texto = semColchetes(original);
  if (!texto)
    return toast(
      original
        ? 'Só sobraram indicações entre colchetes: escreva o texto.'
        : 'Escreva o texto primeiro.'
    );
  if (texto !== original)
    toast('Tirei as indicações entre [colchetes]: a voz não interpreta emoção.', 6000);
  if (texto.length > TEXTO_MAX)
    return toast('Texto longo demais (máximo ' + TEXTO_MAX + ' letras).');
  if (ocupado) return;
  ocupado = true;
  const v = M.voz;
  Object.assign(v, { fase: 'gerando', msg: 'Conferindo o repositório…', rel: null, run: null });
  guarda();
  desenhaMidia();
  try {
    const c = await confereRepo();
    if (!c.ok) throw Error(c.msg);
    const titulo = texto.split(/\s+/).slice(0, 8).join(' ');
    v.nome = nomePedido(titulo);
    v.ramo = c.ramo;
    v.msg = 'Gravando o pedido…';
    desenhaMidia();
    await enviaPedido(
      v.nome,
      {
        versao: 1,
        tipo: 'voz',
        titulo,
        texto,
        voz: v.voz || prefs.vVoz || VOZES[0],
        velocidade: prefs.vVel || '+0%'
      },
      v.ramo
    );
    v.msg = 'Pedindo ao GitHub para começar…';
    desenhaMidia();
    const run = await dispara(v.nome, v.ramo, WF_VOZ);
    v.run = { id: run.id, numero: run.run_number, url: run.html_url };
    guarda();
    await seguirVoz();
  } catch (e) {
    logErr('narração (Mídia)', e);
    Object.assign(v, { fase: 'erro', msg: String((e && e.message) || e) });
  } finally {
    ocupado = false;
    guarda();
    desenhaMidia();
  }
}

async function seguirVoz() {
  const v = M.voz;
  v.msg = 'Gerando a narração no GitHub Actions (1 a 2 minutos)…';
  desenhaMidia();
  const fim = await acompanha(
    v.run.id,
    () => {},
    () => false
  );
  if (!fim || fim.run.conclusion !== 'success') {
    Object.assign(v, {
      fase: 'erro',
      msg: 'O GitHub Actions não terminou bem (' + ((fim && fim.run.conclusion) || '?') + ').'
    });
    return;
  }
  for (let i = 0; i < 5 && !v.rel; i++) {
    v.rel = await releaseDe('voz', v.nome, v.run.numero);
    if (!v.rel) await new Promise(ok => setTimeout(ok, 3000));
  }
  v.fase = v.rel ? 'pronto' : 'erro';
  if (!v.rel) v.msg = 'Terminou, mas não achei o Release.';
  else toast('Narração pronta! 🎙️', 5000);
}

async function cliqueMidia(/** @type {Event} */ e) {
  const b = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-m]')
  );
  if (!b) return;
  const a = b.dataset.m;
  leCampos();
  if (a === 'aba') {
    M.aba = b.dataset.x;
    guarda();
    return desenhaMidia();
  }
  if (a === 'gerador') return escolheGerador(desenhaMidia);
  if (a === 'gera') return geraImg();
  if (a === 'baixa') return baixaImagem(String(b.dataset.id));
  if (a === 'voz') {
    M.voz.voz = b.dataset.x;
    guarda();
    return desenhaMidia();
  }
  if (a === 'narra') return narra();
  if (a === 'seguir') {
    if (ocupado || !M.voz.run) return;
    ocupado = true;
    try {
      await seguirVoz();
    } catch (err) {
      Object.assign(M.voz, { fase: 'erro', msg: String((err && err.message) || err) });
    } finally {
      ocupado = false;
      guarda();
      desenhaMidia();
    }
  }
}

/* ---------- Galeria ---------- */
async function desenhaGaleria() {
  const el = $('#mg');
  el.innerHTML = html`<p class="em">Carregando…</p>`;
  const imgs = await listaImagens();
  let vozes = /** @type {any[]} */ ([]),
    erroVoz = '';
  if (servidor.github)
    try {
      vozes = (await listaReleases()).filter((/** @type {any} */ r) => /^voz-/.test(r.tag_name));
    } catch (e) {
      erroVoz = String((e && e.message) || e);
    }
  el.innerHTML = juntaHtml(
    html`<h3 class="mgt">🖼️ Imagens (${imgs.length})</h3>`,
    imgs.length
      ? html`<div class="mgrade">${imgs.map(
          g =>
            html`<button class="mth" data-g="${g.id}" aria-label="Baixar: ${g.p}"><img src="${'data:' + g.mime + ';base64,' + g.data}" alt=""></button>`
        )}</div><p class="hint">Toque numa imagem para baixar. O aparelho guarda as 30 mais novas.</p>`
      : html`<p class="hint">Nenhuma imagem ainda.</p>`,
    html`<h3 class="mgt">🎙️ Narrações (${vozes.length})</h3>`,
    erroVoz ? html`<div class="warn">${erroVoz}</div>` : '',
    vozes.map(r => {
      const mp3 = arquivo(r, 'narracao.mp3');
      return html`<div class="sec"><b>${r.name || r.tag_name}</b><div class="hint">${new Date(r.created_at).toLocaleString('pt-BR')}</div>${
        mp3
          ? html`<audio class="vplay" controls preload="none" src="${mp3.browser_download_url}"></audio>`
          : ''
      }</div>`;
    })
  );
  el.onclick = (/** @type {Event} */ e) => {
    const b = /** @type {HTMLElement|null} */ (
      /** @type {HTMLElement} */ (e.target).closest('[data-g]')
    );
    if (b) baixaImagem(String(b.dataset.g));
  };
}

$('#mm').addEventListener('click', cliqueMidia);
$('#mm').addEventListener('input', () => {
  leCampos();
  guarda();
});
if (M.voz.fase === 'gerando' && !M.voz.run) M.voz.fase = '';

export { desenhaMidia, desenhaGaleria, semColchetes };
