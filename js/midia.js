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
  excluiRelease,
  barraEspera,
  ligaRelogioEspera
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
  ultima = /** @type {{id:string, url:string}|null} */ (null),
  imgInicio = 0,
  imgErro = '';
const guarda = () => salvar('mid', M, 1);

function abaBtn(/** @type {string} */ k, /** @type {string} */ t) {
  const on = M.aba === k;
  return html`<button class="vaba${on ? ' on' : ''}" data-m="aba" data-x="${k}" aria-pressed="${on}">${t}</button>`;
}

function telaImagem() {
  /* "Gerar imagem" só fica verde com prompt (v0/Replit/Perplexity): vazio, sem fill
     --brand (.btn.vazio). Continua clicável e avisa com toast, como antes. */
  const semPrompt = !String(M.prompt || '').trim(),
    semGerador = !(servidor.image || servidor.imageGemini);
  return juntaHtml(
    html`<div class="sec"><div class="vdr"><span><small class="hint">Gerador</small><br><b>${geradorTxt()}</b></span><button class="lk" data-m="gerador">Trocar</button></div>
<textarea id="mprompt" rows="3" aria-label="Descreva a imagem" placeholder="Descreva a imagem (em inglês costuma ficar melhor)">${M.prompt || ''}</textarea></div>
<button class="btn gh${semPrompt ? ' vazio' : ''}" data-m="gera"${semGerador || ocupado ? ' disabled' : ''}>${ocupado ? html`<span class="vgira" aria-hidden="true"></span> Gerando…` : html`${ic('paleta')} Gerar imagem`}</button>`,
    ocupado
      ? html`<div class="sec" role="status"><div class="mesqueleto" aria-hidden="true"></div><p class="hint"><b>Gerando sua imagem…</b> Costuma levar alguns segundos. Ela aparece aqui e fica guardada na Galeria.</p>${barraEspera(imgInicio, 0)}</div>`
      : imgErro
        ? html`<div class="warn vmal"><b>Não deu para gerar.</b><br>${imgErro}<br><button class="btn gh2" data-m="gera">Tentar de novo</button><p class="hint">Sua descrição continua no campo acima.</p></div>`
        : ultima
          ? html`<div class="sec"><img class="mimg" src="${ultima.url}" alt="${M.prompt || 'Imagem gerada'}"><button class="btn gh2" data-m="baixa" data-id="${ultima.id}">⬇️ Baixar</button></div>`
          : html`<div class="em"><b>Nenhuma imagem gerada ainda</b>A imagem aparece aqui e fica guardada na Galeria.</div>`,
    semGerador
      ? html`<div class="btn-motivo">Falta configurar um gerador de imagens no Cloudflare (veja Ajustes gerais).</div>`
      : ocupado
        ? html`<div class="btn-motivo">Gerando… o botão libera quando a imagem ficar pronta.</div>`
        : ''
  );
}

function telaVoz() {
  const v = M.voz;
  const voz = v.voz || prefs.vVoz || VOZ_PADRAO;
  /* Voz em dois níveis, igual à gaveta do Vídeo: primeiro o provedor (Fish Audio ou Microsoft),
     depois só as vozes dele. O provedor acompanha a voz escolhida ("Fish · Júlia"). M.voz.prov guarda o nível
     e M.voz.aberto guarda se o seletor está aberto: recolhido, fica só a voz escolhida e o ＋.
     Escolher uma voz recolhe o menu; reabrir volta ao nível dos provedores. */
  const aberto = !!v.aberto,
    prov = v.prov || null;
  const blocoVoz = juntaHtml(
    html`<div class="vcs vesc"><button class="vc on" data-m="voz" data-x="${voz}" aria-pressed="true">${rotuloVoz(voz)}</button><button class="vc vmais${aberto ? ' on' : ''}" data-m="vozmais" aria-expanded="${aberto}" aria-label="${(aberto ? 'Fechar as opções de ' : 'Mais opções de ') + 'voz'}">${aberto ? '✕ Fechar opções' : '＋ Mais opções'}</button></div>`,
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
<div class="hint">Vozes do Fish Audio e do Microsoft Edge. A narração é gerada no seu repositório de vídeos e leva 1–2 minutos.</div>
<div class="hint">Essas vozes não têm emoção nem tom: indicações como [raivoso] ou [sussurrando] são tiradas antes de narrar. Para dar ênfase, use pontuação: vírgulas, reticências, "!" e "?".</div>
<label>Voz</label>${blocoVoz}${typeof voz === 'string' && voz.startsWith('fish:')
  ? html`<div class="hint">Se o Fish Audio falhar, a narração sai com ${NOMES_VOZ[vozEdgeFallback()] || vozEdgeFallback()} (Microsoft).</div>`
  : ''}</div>`,
    v.fase === 'gerando'
      ? html`<div class="sec" role="status"><b><span class="vgira" aria-hidden="true"></span> ${v.msg || 'Gerando…'}</b>${barraEspera(v.t0 || 0, 90)}<p class="hint">Pode sair desta tela: a narração continua sendo feita e, ao voltar, o app retoma o acompanhamento.</p>${v.run ? html`<a class="lk" href="${v.run.url}" target="_blank" rel="noopener noreferrer">Ver no GitHub</a>` : ''}</div>${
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
<div class="varqs"><a class="vbx" href="${mp3.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>${ic('mic')} narracao.mp3</span></a>${
          srt
            ? html`<a class="vbx" href="${srt.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>${ic('legenda')} legendas.srt</span></a>`
            : ''
        }</div><button class="btn gh2 perigo" data-m="apagaVoz">${ic('lixo')} Excluir esta narração</button></div>`
      : '',
    !mp3 && !v.fase
      ? html`<div class="em"><b>Nenhuma narração pronta</b>A narração pronta aparece aqui e fica guardada na Galeria.</div>`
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
  if (!M.voz.t0) M.voz.t0 = Date.now();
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
  ligaRelogioEspera();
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
  imgInicio = Date.now();
  imgErro = '';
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
    imgErro = String((e && e.message) || e);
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
  Object.assign(v, { fase: 'gerando', msg: 'Conferindo o repositório…', rel: null, run: null, t0: Date.now() });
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
  v.msg = 'Gerando a narração (leva 1 a 2 minutos)…';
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
/* AV-056/064: filtro por tipo e seleção para apagar vários de uma vez.
   Chaves da seleção: img:<id> (aparelho), gh:<nome> (só no GitHub), voz:<tag> (narração). */
let galSelecionando = false;
const galMarcados = new Set();
const galFiltro = () => (['todas', 'imagens', 'narracoes'].includes(M.galFiltro) ? M.galFiltro : 'todas');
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
  const filtro = galFiltro(),
    nImgs = imgs.length + noGh.length,
    total = nImgs + vozes.length,
    marcados = galMarcados.size,
    mostraImgs = filtro !== 'narracoes',
    mostraVozes = filtro !== 'imagens',
    aba = (/** @type {string} */ k, /** @type {string} */ t, /** @type {number} */ n) =>
      html`<button class="vaba${filtro === k ? ' on' : ''}" data-g="filtro" data-x="${k}" aria-pressed="${filtro === k}">${t} (${n})</button>`;
  el.innerHTML = juntaHtml(
    html`<div class="vabas" role="group" aria-label="Filtrar a Galeria">${aba('todas', 'Tudo', total)}${aba('imagens', 'Imagens', nImgs)}${aba('narracoes', 'Narrações', vozes.length)}</div>`,
    total
      ? html`<div class="sel-topo"><span>${galSelecionando ? marcados + ' marcado(s)' : 'Toque num item para ver as opções'}</span><button class="lk" data-g="selecionar" aria-pressed="${galSelecionando}">${galSelecionando ? 'Cancelar seleção' : 'Selecionar vários'}</button></div>`
      : '',
    !total && !erroVoz
      ? html`<div class="em"><b>Galeria vazia</b>Imagens e narrações que você gerar aparecem aqui.<button class="btn gh" data-g="criarImg">${ic('paleta')} Criar uma imagem</button><button class="btn gh2" data-g="criarVoz">${ic('mic')} Criar narração</button></div>`
      : '',
    mostraImgs && total
      ? juntaHtml(
          html`<h3 class="mgt">${ic('imagem')} Imagens (${nImgs})</h3>`,
          imgs.length
            ? html`<div class="mgrade">${imgs.map((g, i) => {
                const marcado = galMarcados.has('img:' + g.id);
                return html`<button class="mth${marcado ? ' marcado' : ''}" data-gi="${i}"${galSelecionando ? html` role="checkbox" aria-checked="${marcado}" aria-label="Marcar a imagem ${g.p} para excluir"` : html` aria-label="Opções da imagem: ${g.p}"`}><img src="${'data:' + g.mime + ';base64,' + g.data}" alt="">${g.gh ? html`<span class="mgok" aria-hidden="true">${ic('nuvem')}</span>` : ''}${galSelecionando ? html`<span class="sel-check mth-check" aria-hidden="true">${marcado ? '✓' : ''}</span>` : ''}</button>`;
              })}</div><p class="hint">${galSelecionando ? 'Toque nas imagens para marcar. Imagem salva no GitHub sai dos dois lugares.' : 'Toque numa imagem para baixar, salvar no GitHub ou excluir. O aparelho guarda as 30 mais novas; a nuvem = já está no GitHub.'}</p>`
            : html`<div class="em"><b>Nenhuma imagem ainda</b>As imagens que você gerar aparecem aqui.<button class="btn gh" data-g="criarImg">${ic('paleta')} Criar uma imagem</button></div>`,
          noGh.length
            ? juntaHtml(
                html`<h3 class="mgt">${ic('nuvem')} Só no GitHub (${noGh.length})</h3>`,
                noGh.map((x, i) => {
                  const marcado = galMarcados.has('gh:' + x.nome);
                  return html`<div class="mgh${marcado ? ' marcado' : ''}">${galSelecionando ? html`<button class="sel-check" data-gh-sel="${i}" role="checkbox" aria-checked="${marcado}" aria-label="Marcar ${x.nome} para excluir">${marcado ? '✓' : ''}</button>` : ''}<a href="${x.url}" target="_blank" rel="noopener noreferrer">${ic('imagem')} ${x.nome}</a>${galSelecionando ? '' : html`<button class="vdel" data-gh="${i}" aria-label="Excluir ${x.nome} do GitHub">${ic('lixo')}</button>`}</div>`;
                })
              )
            : ''
        )
      : '',
    mostraVozes && (total || erroVoz)
      ? juntaHtml(
          html`<h3 class="mgt">${ic('mic')} Narrações (${vozes.length})</h3>`,
          erroVoz
            ? html`<div class="em"><b>Não consegui carregar as narrações</b>Confira a conexão e tente de novo. As imagens deste aparelho continuam aqui.<button class="btn gh" data-g="recarrega">${ic('atualizar')} Tentar de novo</button><div class="hint">${erroVoz}</div></div>`
            : vozes.length
              ? vozes.map((r, i) => {
                  const mp3 = arquivo(r, 'narracao.mp3'),
                    marcado = galMarcados.has('voz:' + r.tag_name);
                  return html`<div class="sec${marcado ? ' marcado' : ''}"><div class="vdr">${galSelecionando ? html`<button class="sel-check" data-gv-sel="${i}" role="checkbox" aria-checked="${marcado}" aria-label="Marcar a narração ${r.name || r.tag_name} para excluir">${marcado ? '✓' : ''}</button>` : ''}<b class="mg-titulo">${r.name || r.tag_name}</b>${galSelecionando ? '' : html`<button class="vdel" data-gv="${i}" aria-label="Excluir a narração ${r.name || r.tag_name}">${ic('lixo')}</button>`}</div><div class="hint">${new Date(r.created_at).toLocaleString('pt-BR')}</div>${
                    mp3
                      ? html`<audio class="vplay" controls preload="metadata" src="${mp3.browser_download_url}"></audio>`
                      : ''
                  }</div>`;
                })
              : html`<div class="em"><b>Nenhuma narração ainda</b>As narrações geradas aparecem aqui.<button class="btn gh" data-g="criarVoz">${ic('mic')} Criar narração</button></div>`
        )
      : '',
    galSelecionando
      ? html`<div class="sel-barra"><span>${marcados} marcado(s)</span><button class="btn gh2 perigo-outline" data-g="apagaMarcados"${marcados ? '' : ' disabled'}>${ic('lixo')} Excluir ${marcados || ''} item(ns)</button></div>${marcados ? '' : html`<div class="btn-motivo">Toque nos itens para marcar os que quer excluir.</div>`}`
      : ''
  );
  el.onclick = cliqueGaleria;
}

/** Apaga os itens marcados da Galeria (confirmação única, dizendo o que sai). */
async function apagaMarcadosGaleria() {
  const imgs = gal.imgs.filter(g => galMarcados.has('img:' + g.id)),
    noGh = gal.noGh.filter(x => galMarcados.has('gh:' + x.nome)),
    vozes = gal.vozes.filter(r => galMarcados.has('voz:' + r.tag_name)),
    total = imgs.length + noGh.length + vozes.length;
  if (!total) return;
  const partes = [
    imgs.length ? imgs.length + ' imagem(ns) deste aparelho' + (imgs.some(g => g.gh) ? ' (e do GitHub, as salvas lá)' : '') : '',
    noGh.length ? noGh.length + ' imagem(ns) só do GitHub' : '',
    vozes.length ? vozes.length + ' narração(ões) do GitHub' : ''
  ].filter(Boolean);
  if (
    !(await pergunta(
      `Excluir ${total} item(ns)? Sai: ${partes.join('; ')}. Não dá para desfazer.`,
      { sim: 'Excluir ' + total, nao: 'Voltar', perigo: 1 }
    ))
  )
    return;
  toast('Apagando ' + total + ' item(ns)…', 60000);
  let ok = 0;
  for (const g of imgs) {
    try {
      if (g.gh) await apagaImagemNoGitHub(g.gh.nome);
      await apagaImagemLocal(g.id);
      if (ultima && ultima.id === g.id) ultima = null;
      ok++;
    } catch (err) {
      logErr('apagar imagem em lote', err);
    }
  }
  for (const x of noGh) {
    try {
      await apagaImagemNoGitHub(x.nome);
      ok++;
    } catch (err) {
      logErr('apagar imagem do GitHub em lote', err);
    }
  }
  for (const r of vozes) if (await excluiRelease(r, null, { silencioso: true })) ok++;
  galMarcados.clear();
  galSelecionando = false;
  toast(
    ok === total
      ? ok + ' item(ns) apagado(s). 🗑'
      : ok + ' de ' + total + ' apagado(s); o resto continua na Galeria.',
    7000
  );
  desenhaGaleria();
}

async function cliqueGaleria(/** @type {Event} */ e) {
  const alvo = /** @type {HTMLElement} */ (e.target);
  const gBtn = /** @type {HTMLElement|null} */ (alvo.closest('[data-g]'));
  if (gBtn) {
    const a = gBtn.dataset.g;
    if (a === 'filtro') {
      M.galFiltro = gBtn.dataset.x;
      guarda();
      return desenhaGaleria();
    }
    if (a === 'selecionar') {
      galSelecionando = !galSelecionando;
      if (!galSelecionando) galMarcados.clear();
      return desenhaGaleria();
    }
    if (a === 'apagaMarcados') return apagaMarcadosGaleria();
    if (a === 'recarrega') return desenhaGaleria();
    return abreMidiaAba('midia', a === 'criarVoz' ? 'voz' : 'img');
  }
  const selGh = /** @type {HTMLElement|null} */ (alvo.closest('[data-gh-sel]'));
  if (selGh) {
    const x = gal.noGh[Number(selGh.dataset.ghSel)];
    if (x) {
      const k = 'gh:' + x.nome;
      galMarcados.has(k) ? galMarcados.delete(k) : galMarcados.add(k);
      desenhaGaleria();
    }
    return;
  }
  const selVoz = /** @type {HTMLElement|null} */ (alvo.closest('[data-gv-sel]'));
  if (selVoz) {
    const r = gal.vozes[Number(selVoz.dataset.gvSel)];
    if (r) {
      const k = 'voz:' + r.tag_name;
      galMarcados.has(k) ? galMarcados.delete(k) : galMarcados.add(k);
      desenhaGaleria();
    }
    return;
  }
  const b = /** @type {HTMLButtonElement|null} */ (
    alvo.closest('[data-gi],[data-gh],[data-gv]')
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
  if (galSelecionando) {
    const k = 'img:' + g.id;
    galMarcados.has(k) ? galMarcados.delete(k) : galMarcados.add(k);
    return desenhaGaleria();
  }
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
