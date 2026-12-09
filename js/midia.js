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
import { ic } from './icones.js';
import {
  apagaImagemLocal,
  baixaImagem,
  escolheGerador,
  geradorImagem,
  geradorTxt,
  guardaImagem,
  imagensGeradas,
  listaImagens,
  marcaImagem,
  pedeImagem
} from './imagens.js';
import { escolhe, pergunta } from './dialogos.js';
import { sheet } from './sheet.js';
import {
  NOMES_VOZ,
  VOZ_PADRAO,
  PROVEDORES_VOZ,
  provedorDe,
  rotuloVoz,
  vozEdgeFallback,
  vozFishDe,
  vozesDoProvedor,
  excluiRelease
} from './video.js';
import {
  WF_VOZ,
  acompanha,
  ehRede,
  apagaImagemNoGitHub,
  arquivo,
  confereRepo,
  dispara,
  enviaPedido,
  listaReleases,
  imagensNoGitHub,
  nomePedido,
  releaseDe,
  salvaImagemNoGitHub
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
  /* "Gerar imagem" só fica verde com prompt (v0/Replit/Perplexity): vazio, sem fill
     --brand (.btn.vazio). Continua clicável e avisa com toast, como antes. */
  const semPrompt = !String(M.prompt || '').trim();
  return juntaHtml(
    html`<div class="sec"><div class="vdr"><span><small class="hint">Gerador</small><br><b>${geradorTxt()}</b></span><button class="lk" data-m="gerador">Trocar</button></div>
<textarea id="mprompt" rows="3" aria-label="Descreva a imagem" placeholder="Descreva a imagem (em inglês costuma ficar melhor)">${M.prompt || ''}</textarea></div>
<button class="btn gh${semPrompt ? ' vazio' : ''}" data-m="gera"${servidor.image || servidor.imageGemini ? '' : ' disabled'}>${ocupado ? '⏳ Gerando…' : html`${ic('paleta')} Gerar imagem`}</button>`,
    ultima
      ? html`<div class="sec"><img class="mimg" src="${ultima.url}" alt="${M.prompt || 'Imagem gerada'}"><button class="btn gh2" data-m="baixa" data-id="${ultima.id}">⬇️ Baixar</button></div>`
      : ocupado
        ? ''
        : html`<div class="em"><b>Nenhuma imagem gerada ainda</b>A imagem aparece aqui e fica guardada na Galeria.<button class="btn gh2" data-m="galeria">${ic('imagem')} Abrir a Galeria</button></div>`,
    servidor.image || servidor.imageGemini
      ? ''
      : html`<div class="btn-motivo">Falta configurar um gerador de imagens no Cloudflare (veja Ajustes gerais).</div>`
  );
}

function telaVoz() {
  const v = M.voz;
  const voz = v.voz || prefs.vVoz || VOZ_PADRAO;
  /* Voz em dois níveis, igual à gaveta do Vídeo: primeiro o provedor (Fish Audio ou Microsoft),
     depois só as vozes dele. O selo F ou M acompanha a voz escolhida. M.voz.prov guarda o nível
     e M.voz.aberto guarda se o seletor está aberto: recolhido, fica só a voz escolhida e o ＋.
     Escolher uma voz recolhe o menu; reabrir volta ao nível dos provedores. */
  const aberto = !!v.aberto,
    prov = v.prov || null;
  const blocoVoz = juntaHtml(
    html`<div class="vcs vesc"><button class="vc on" data-m="voz" data-x="${voz}" aria-pressed="true">${rotuloVoz(voz)}</button><button class="vc vmais${aberto ? ' on' : ''}" data-m="vozmais" aria-expanded="${aberto}" aria-label="${(aberto ? 'Fechar as opções de ' : 'Mais opções de ') + 'voz'}">${aberto ? '✕' : '＋'}</button></div>`,
    !aberto
      ? ''
      : !prov
        ? html`<div class="vopc">${PROVEDORES_VOZ.map(
            p =>
              html`<button class="vc vcard" data-m="vozprov" data-x="${p.id}" aria-pressed="false"><b>${p.t}</b><small>${vozesDoProvedor(p.id).length} vozes${provedorDe(voz) === p.id ? ' · atual: ' + rotuloVoz(voz) : ''}</small></button>`
          )}</div>`
        : juntaHtml(
            html`<div class="vcs">${vozesDoProvedor(prov).map(
              x =>
                html`<button class="vc${voz === x.v ? ' on' : ''}" data-m="voz" data-x="${x.v}" aria-pressed="${voz === x.v}">${rotuloVoz(x.v)}</button>`
            )}</div>`,
            html`<button class="lk" data-m="vozprov" data-x="">← Provedores</button>`
          )
  );
  const rel = v.rel,
    mp3 = rel && arquivo(rel, 'narracao.mp3'),
    srt = rel && arquivo(rel, 'legendas.srt');
  /* "Gerar narração" só fica verde com texto (v0/Replit/Perplexity): vazio, desabilitado
     com o token --disabled (.btn:disabled). O motivo do GitHub continua em .btn-motivo. */
  const semTexto = !String(v.texto || '').trim();
  return juntaHtml(
    html`<div class="sec"><textarea id="mtexto" rows="6" maxlength="${TEXTO_MAX}" aria-label="Texto para narrar" placeholder="Cole ou escreva o texto que vai virar narração">${v.texto || ''}</textarea>
<div class="hint mcont" id="mcontador" aria-live="polite"></div>
<div class="hint">Vozes do Fish Audio e do Microsoft Edge, geradas no GitHub Actions do repositório dos vídeos.</div>
<div class="hint">🎭 Essas vozes não têm emoção nem tom: indicações como [raivoso] ou [sussurrando] são tiradas antes de narrar. Para dar ênfase, use pontuação: vírgulas, reticências, "!" e "?".</div>
<label>Voz</label>${blocoVoz}${typeof voz === 'string' && voz.startsWith('fish:')
  ? html`<div class="hint">Se o Fish Audio falhar, a narração sai com ${NOMES_VOZ[vozEdgeFallback()] || vozEdgeFallback()} (Edge).</div>`
  : ''}</div>`,
    v.fase === 'gerando'
      ? html`<div class="sec"><b>⚙️ ${v.msg || 'Gerando…'}</b>${v.run ? html` <a class="lk" href="${v.run.url}" target="_blank" rel="noopener noreferrer">Ver no GitHub</a>` : ''}</div>${
          ocupado
            ? ''
            : html`<button class="btn ai" data-m="seguir">Continuar acompanhando</button>`
        }`
      : juntaHtml(
          html`<button class="btn gh" data-m="narra"${!servidor.github || semTexto ? ' disabled' : ''}>${ic('mic')} Gerar narração</button>`,
          servidor.github
            ? ''
            : html`<div class="btn-motivo">Conecte o GitHub em Ajustes para gerar narrações.</div>`
        ),
    v.fase === 'erro' ? html`<div class="warn vmal">${v.msg}</div>` : '',
    v.fase === 'erro' && v.run && !v.rel && !ocupado
      ? html`<button class="btn gh2" data-m="seguir">Continuar acompanhando</button>`
      : '',
    mp3
      ? html`<div class="sec"><h3>${ic('check')} Narração pronta</h3><audio class="vplay" controls preload="metadata" src="${mp3.browser_download_url}"></audio>
<div class="varqs"><a class="vbx" href="${mp3.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>🎙️ narracao.mp3</span></a>${
          srt
            ? html`<a class="vbx" href="${srt.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>💬 legendas.srt</span></a>`
            : ''
        }</div><button class="btn gh2 perigo" data-m="apagaVoz">${ic('lixo')} Excluir esta narração</button></div>`
      : '',
    !mp3 && !v.fase
      ? html`<div class="em"><b>Nenhuma narração pronta</b>Escreva o texto acima e toque em Gerar narração.</div>`
      : ''
  );
}

/* sem internet (ou app minimizado) a narração continua sendo feita no GitHub */
const msgErroVoz = (/** @type {any} */ e) =>
  ehRede(e) && M.voz.run
    ? 'Perdi a conexão com o GitHub (celular sem internet ou app minimizado por muito tempo). A narração continua sendo feita lá: toque em Continuar acompanhando.'
    : String((e && e.message) || e);

/** Volta a acompanhar uma narração já disparada (botão, ou sozinho quando o app volta à tela) */
async function retomaVoz() {
  if (ocupado || !M.voz.run || M.voz.rel) return;
  ocupado = true;
  M.voz.fase = 'gerando';
  desenhaMidia();
  try {
    await seguirVoz();
  } catch (err) {
    Object.assign(M.voz, { fase: 'erro', msg: msgErroVoz(err) });
  } finally {
    ocupado = false;
    guarda();
    desenhaMidia();
  }
}

/* Contador de letras da narração: "X / 3.000"; avisa quando faltam 300 letras e quando bate no limite
   (o campo já trava em TEXTO_MAX, então "passar do limite" é chegar nele). */
function atualizaContador() {
  const t = $('#mtexto'),
    c = $('#mcontador');
  if (!t || !c) return;
  const n = t.value.length;
  c.textContent =
    n.toLocaleString('pt-BR') +
    ' / ' +
    TEXTO_MAX.toLocaleString('pt-BR') +
    ' letras' +
    (n >= TEXTO_MAX ? ' — limite atingido' : '');
  c.classList.toggle('mcont-aviso', n >= TEXTO_MAX - 300 && n < TEXTO_MAX);
  c.classList.toggle('mcont-limite', n >= TEXTO_MAX);
}

function desenhaMidia() {
  const el = $('#mm');
  if (!el) return;
  if (M.voz.fase === 'gerando' && M.voz.run && !ocupado && servidor.github)
    setTimeout(retomaVoz, 0);
  el.innerHTML = juntaHtml(
    html`<div class="vabas" role="group" aria-label="Tipo de mídia">${abaBtn('img', html`${ic('imagem')} Imagem`)}${abaBtn('voz', html`${ic('mic')} Voz`)}</div>`,
    M.aba === 'voz' ? telaVoz() : telaImagem()
  );
  atualizaContador();
}

/* abre uma aba do modo Mídia (na de Criar, já deixa na sub-aba certa: imagem ou voz) */
/** @param {string} n @param {string} [aba] */
async function abreMidiaAba(n, aba) {
  if (aba) {
    M.aba = aba;
    guarda();
  }
  const { abreAba } = await import('./cabecalho-abas.js');
  abreAba(n);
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
    /* a voz guardada pode ser Fish ("fish:<id>" ou "fish:"); o voz do pedido continua sendo o nome Edge de
       fallback, e provedorVoz/vozFish dizem ao motor qual voz usar de verdade */
    const vozEscolhida = v.voz || prefs.vVoz || VOZ_PADRAO,
      { provedorVoz, vozFish } = vozFishDe(vozEscolhida);
    await enviaPedido(
      v.nome,
      {
        versao: 1,
        tipo: 'voz',
        titulo,
        texto,
        voz: provedorVoz === 'fish' ? vozEdgeFallback() : vozEscolhida,
        ...(provedorVoz === 'fish' ? { provedorVoz, vozFish } : {}),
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
    Object.assign(v, { fase: 'erro', msg: msgErroVoz(e) });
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
  if (a === 'galeria') return abreMidiaAba('mgal');
  if (a === 'baixa') return baixaImagem(String(b.dataset.id));
  if (a === 'voz') {
    M.voz.voz = b.dataset.x;
    M.voz.prov = null; // escolher a voz recolhe o menu (reabrir volta ao nível dos provedores)
    M.voz.aberto = false;
    guarda();
    return desenhaMidia();
  }
  if (a === 'vozmais') {
    M.voz.aberto = !M.voz.aberto;
    M.voz.prov = null; // fechar (ou abrir) volta ao nível dos provedores
    guarda();
    return desenhaMidia();
  }
  if (a === 'vozprov') {
    M.voz.prov = b.dataset.x || null;
    guarda();
    return desenhaMidia();
  }
  if (a === 'narra') return narra();
  if (a === 'seguir') return retomaVoz();
  if (a === 'apagaVoz') {
    if (await excluiRelease(M.voz.rel, /** @type {HTMLButtonElement} */ (b))) {
      M.voz = { voz: M.voz.voz };
      guarda();
      desenhaMidia();
    }
  }
}

/* ---------- Galeria ---------- */
/* o que a Galeria mostrou por último (os botões apontam para o índice) */
let gal = {
  imgs: /** @type {any[]} */ ([]),
  vozes: /** @type {any[]} */ ([]),
  noGh: /** @type {{nome:string, url:string}[]} */ ([])
};
async function desenhaGaleria() {
  const el = $('#mg');
  el.innerHTML = html`<p class="em">Carregando…</p>`;
  const imgs = await listaImagens();
  let vozes = /** @type {any[]} */ ([]),
    noGh = /** @type {{nome:string, url:string}[]} */ ([]),
    erroVoz = '';
  if (servidor.github) {
    try {
      vozes = (await listaReleases()).filter((/** @type {any} */ r) => /^voz-/.test(r.tag_name));
    } catch (e) {
      erroVoz = String((e && e.message) || e);
    }
    try {
      /* imagens salvas no GitHub que não estão mais neste aparelho (as do aparelho aparecem na grade) */
      const aqui = new Set(imgs.filter(g => g.gh).map(g => g.gh.nome));
      noGh = (await imagensNoGitHub()).filter(x => !aqui.has(x.nome));
    } catch {}
  }
  gal = { imgs, vozes, noGh };
  el.innerHTML = juntaHtml(
    html`<h3 class="mgt">${ic('imagem')} Imagens (${imgs.length})</h3>`,
    imgs.length
      ? html`<div class="mgrade">${imgs.map(
          (g, i) =>
            html`<button class="mth" data-gi="${i}" aria-label="Opções da imagem: ${g.p}"><img src="${'data:' + g.mime + ';base64,' + g.data}" alt="">${g.gh ? html`<span class="mgok" aria-hidden="true">${ic('nuvem')}</span>` : ''}</button>`
        )}</div><p class="hint">Toque numa imagem para baixar, salvar no GitHub ou excluir. O aparelho guarda as 30 mais novas; ☁️ = já está no GitHub.</p>`
      : html`<div class="em"><b>Nenhuma imagem ainda</b>As imagens que você gerar aparecem aqui.<button class="btn gh" data-g="criarImg">${ic('paleta')} Criar uma imagem</button></div>`,
    noGh.length
      ? juntaHtml(
          html`<h3 class="mgt">${ic('nuvem')} Só no GitHub (${noGh.length})</h3>`,
          noGh.map(
            (x, i) =>
              html`<div class="mgh"><a href="${x.url}" target="_blank" rel="noopener noreferrer">${ic('imagem')} ${x.nome}</a><button class="vdel" data-gh="${i}" aria-label="Excluir ${x.nome} do GitHub">${ic('lixo')}</button></div>`
          )
        )
      : '',
    html`<h3 class="mgt">${ic('mic')} Narrações (${vozes.length})</h3>`,
    erroVoz ? html`<div class="warn">${erroVoz}</div>` : '',
    vozes.length
      ? vozes.map((r, i) => {
          const mp3 = arquivo(r, 'narracao.mp3');
          return html`<div class="sec"><div class="vdr"><b>${r.name || r.tag_name}</b><button class="vdel" data-gv="${i}" aria-label="Excluir a narração ${r.name || r.tag_name}">${ic('lixo')}</button></div><div class="hint">${new Date(r.created_at).toLocaleString('pt-BR')}</div>${
            mp3
              ? html`<audio class="vplay" controls preload="none" src="${mp3.browser_download_url}"></audio>`
              : ''
          }</div>`;
        })
      : html`<div class="em"><b>Nenhuma narração ainda</b>As narrações geradas aparecem aqui.<button class="btn gh" data-g="criarVoz">${ic('mic')} Criar narração</button></div>`
  );
  el.onclick = cliqueGaleria;
}

async function cliqueGaleria(/** @type {Event} */ e) {
  const gBtn = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-g]')
  );
  if (gBtn) return abreMidiaAba('midia', gBtn.dataset.g === 'criarVoz' ? 'voz' : 'img');
  const b = /** @type {HTMLButtonElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-gi],[data-gh],[data-gv]')
  );
  if (!b) return;
  if (b.dataset.gv != null) {
    if (await excluiRelease(gal.vozes[Number(b.dataset.gv)], b)) desenhaGaleria();
    return;
  }
  if (b.dataset.gh != null) {
    const x = gal.noGh[Number(b.dataset.gh)];
    if (
      !x ||
      !(await pergunta(
        `Excluir a imagem "${x.nome}" do GitHub (a pasta imagens/${x.nome})? Não dá para desfazer.`,
        { sim: 'Excluir', nao: 'Voltar', perigo: 1 }
      ))
    )
      return;
    b.disabled = true;
    try {
      await apagaImagemNoGitHub(x.nome);
      toast('Imagem apagada do GitHub. 🗑', 5000);
      desenhaGaleria();
    } catch (err) {
      b.disabled = false;
      toast('Não deu para apagar: ' + String((err && err.message) || err), 9000);
    }
    return;
  }
  const g = gal.imgs[Number(b.dataset.gi)];
  if (!g) return;
  sheet(
    String(g.p || 'Imagem').slice(0, 80),
    [
      { t: 'Baixar', s: 'salva no aparelho (pasta Downloads)', k: 'baixa' },
      g.gh
        ? { t: 'Abrir no GitHub', s: 'já está salva em imagens/' + g.gh.nome, k: 'abre' }
        : servidor.github
          ? {
              t: 'Salvar no GitHub',
              s: 'guarda em imagens/ no repositório dos vídeos (não some do aparelho)',
              k: 'salva'
            }
          : { t: 'Salvar no GitHub', s: 'falta o GITHUB_TOKEN no Cloudflare', nop: 1 },
      {
        t: 'Excluir',
        s: g.gh ? 'deste aparelho e, se quiser, do GitHub' : 'deste aparelho',
        k: 'apaga'
      }
    ],
    (/** @type {any} */ it) => acaoImagem(g, it.k)
  );
}

async function acaoImagem(/** @type {any} */ g, /** @type {string} */ k) {
  if (k === 'baixa') return baixaImagem(g.id);
  if (k === 'abre') return window.open(g.gh.url, '_blank', 'noopener');
  if (k === 'salva') {
    toast('Salvando no GitHub…', 20000);
    try {
      const x = await salvaImagemNoGitHub(g);
      await marcaImagem(g.id, { gh: x });
      toast('Imagem salva em imagens/' + x.nome + '. ☁️', 6000);
    } catch (err) {
      logErr('salvar imagem no GitHub', err);
      toast('Não deu para salvar: ' + String((err && err.message) || err), 9000);
    }
    return desenhaGaleria();
  }
  if (k !== 'apaga') return;
  let doGh = false;
  if (g.gh) {
    const i = await escolhe(
      'Excluir esta imagem de onde? (do GitHub não dá para desfazer)',
      ['Só deste aparelho', 'Do aparelho e do GitHub'],
      { nao: 'Voltar' }
    );
    if (i !== 0 && i !== 1) return;
    doGh = i === 1;
  } else if (
    !(await pergunta('Excluir esta imagem deste aparelho? Não dá para desfazer.', {
      sim: 'Excluir',
      nao: 'Voltar',
      perigo: 1
    }))
  )
    return;
  try {
    if (doGh) await apagaImagemNoGitHub(g.gh.nome);
    await apagaImagemLocal(g.id);
    if (ultima && ultima.id === g.id) ultima = null;
    toast(
      doGh ? 'Imagem apagada do aparelho e do GitHub. 🗑' : 'Imagem apagada deste aparelho. 🗑',
      5000
    );
  } catch (err) {
    logErr('apagar imagem', err);
    toast('Não deu para apagar: ' + String((err && err.message) || err), 9000);
  }
  desenhaGaleria();
}

$('#mm').addEventListener('click', cliqueMidia);
$('#mm').addEventListener('input', () => {
  leCampos();
  guarda();
  atualizaContador();
  /* "Gerar narração" acompanha o texto ao digitar: sem texto, desabilitado */
  const b = $('#mm [data-m="narra"]');
  if (b) b.disabled = !String(M.voz.texto || '').trim() || !servidor.github;
  /* "Gerar imagem" acompanha o prompt ao digitar: sem prompt, sem verde */
  const g = $('#mm [data-m="gera"]');
  if (g) g.classList.toggle('vazio', !String(M.prompt || '').trim());
});
if (M.voz.fase === 'gerando' && !M.voz.run) M.voz.fase = '';

/** para os testes */
const _midia = {
  get: () => M.voz,
  set: (/** @type {any} */ x) => {
    M.voz = x;
  },
  telaVoz
};

export { desenhaMidia, desenhaGaleria, semColchetes, _midia };
