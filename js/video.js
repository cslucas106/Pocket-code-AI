/* Modo Vídeo: telas (pedido → dados e roteiro → gerando → pronto), aba Vídeos, aba Fontes e Ajustes do vídeo.
   A IA fica em video-ia.js; o GitHub (meus-videos, Actions, Release) em video-github.js.
   O estado do vídeo em andamento fica no localStorage 'vid', para continuar depois de fechar o app. */
import {
  $,
  carregar,
  esc,
  html,
  juntaHtml,
  logErr,
  prefs,
  salvar,
  servidor,
  toast,
  versaoTxt,
  b64
} from './base.js';
import { geradorImagem, pedeImagem } from './imagens.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { sheet } from './sheet.js';
import { FONTES } from './video-fontes.js';
import { bateComTabela, lerNumero, numerosDoTexto, VOZES } from './video-regras.js';
import {
  FUNDOS_MAX,
  aplicaManuais,
  checaPedido,
  corrigeRoteiro,
  montaRoteiro
} from './video-ia.js';
import {
  acompanha,
  apagaItem,
  ehRede,
  arquivo,
  cancela,
  confereRepo,
  dispara,
  enviaArquivos,
  listaReleases,
  itemDoRelease,
  nomePedido,
  pastaDoItem,
  releaseDe,
  repoVideos,
  trocaRepoVideos
} from './video-github.js';

const NOMES_VOZ = {
  'pt-BR-FranciscaNeural': 'Francisca',
  'pt-BR-AntonioNeural': 'Antonio',
  'pt-BR-ThalitaMultilingualNeural': 'Thalita',
  'pt-PT-RaquelNeural': 'Raquel (Portugal)',
  'pt-PT-DuarteNeural': 'Duarte (Portugal)'
};
const VOZES_TELA = VOZES.slice(0, 3);
const TIPO_NOME = {
  titulo: 'Título',
  numero: 'Número',
  barras: 'Barras',
  linha: 'Linha',
  texto: 'Texto',
  ranking: 'Ranking',
  comparacao: 'Comparação',
  mapa: 'Mapa',
  icones: 'Bonequinhos (%)'
};
const MUSICA_NOME = { animada: 'Animada', calma: 'Calma', nenhuma: 'Sem música' };
const RESPOSTAS_GUARDA = 450000; // caracteres das respostas guardados no aparelho

/** @type {any} */
let V = carregar('vid', null) || { fase: 'pedido' };
if (!V.o) V.o = { pedido: '', formato: 'vertical', duracao: 60 };
let ocupado = false,
  parar = false,
  log = /** @type {string[]} */ ([]),
  repoAviso = '',
  repoConferido = false;
const temImagem = () => !!(servidor.image || servidor.imageGemini);
const opcoes = () => ({
  ...V.o,
  voz: V.o.voz || prefs.vVoz || VOZES[0],
  velocidade: prefs.vVel || '+0%',
  musica: V.o.musica || 'animada',
  legenda: V.o.legenda !== false,
  fundos: V.o.fundos !== false && temImagem()
});
function guarda() {
  /* as respostas das fontes podem ser grandes: guarda só até RESPOSTAS_GUARDA no aparelho */
  let n = 0;
  const resp = (V.respostas || []).map((/** @type {any} */ r) => {
    const c = String(r.corpo || '');
    const cabe = Math.max(0, Math.min(c.length, RESPOSTAS_GUARDA - n));
    n += cabe;
    return { ...r, corpo: c.slice(0, cabe) };
  });
  if (!salvar('vid', { ...V, respostas: resp }, 1)) salvar('vid', { ...V, respostas: [] }, 1);
}
const fmt = (/** @type {number} */ v, /** @type {number} */ c) =>
  new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: c ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)
  }).format(v);
const valorTxt = (/** @type {any} */ d) =>
  typeof d.valor !== 'number'
    ? '?'
    : d.unidade === '%'
      ? fmt(d.valor, d.casas) + '%'
      : d.unidade === 'R$'
        ? 'R$ ' + fmt(d.valor, d.casas ?? 2)
        : fmt(d.valor, d.casas) + (d.unidade ? ' ' + d.unidade : '');

/* ---------- Telas ---------- */
const chip = (
  /** @type {string} */ grupo,
  /** @type {any} */ valor,
  /** @type {string} */ txt,
  /** @type {boolean} */ on
) =>
  html`<button class="vc${on ? ' on' : ''}" data-v="op" data-g="${grupo}" data-x="${String(valor)}" aria-pressed="${on}">${txt}</button>`;

function telaPedido() {
  const o = opcoes();
  return juntaHtml(
    html`<div id="vaviso">${avisoRepo()}</div>`,
    html`<div class="sec"><h3>🎬 Que vídeo você quer?</h3>
<textarea id="vped" rows="4" aria-label="Descreva o vídeo" placeholder="Ex.: a população das capitais do Nordeste no Censo 2022">${o.pedido}</textarea>
<label>Formato</label><div class="vcs">${chip('formato', 'vertical', 'Vertical 9:16', o.formato === 'vertical')}${chip('formato', 'horizontal', 'Horizontal 16:9', o.formato === 'horizontal')}</div>
<label>Duração</label><div class="vcs">${[30, 60, 90].map(d => chip('duracao', d, '~' + d + ' s', Number(o.duracao) === d))}</div>
<label>Voz</label><div class="vcs">${VOZES_TELA.map(v => chip('voz', v, NOMES_VOZ[v], o.voz === v))}</div>
<label>Trilha</label><div class="vcs">${['animada', 'calma', 'nenhuma'].map(m => chip('musica', m, MUSICA_NOME[m], o.musica === m))}</div>
<label>Legenda animada</label><div class="vcs">${chip('legenda', 1, 'Com legenda', o.legenda)}${chip('legenda', 0, 'Sem legenda', !o.legenda)}</div>
${temImagem() ? html`<label>Imagens de fundo (geradas pelo FLUX)</label><div class="vcs">${chip('fundos', 1, 'Com imagens', o.fundos)}${chip('fundos', 0, 'Sem imagens', !o.fundos)}</div>` : ''}
<div class="hint">A IA busca os números só nas fontes liberadas (${FONTES.map(
      f => f.nome.split(' ·')[0].split(' (')[0]
    )
      .filter((x, i, a) => a.indexOf(x) === i)
      .join(', ')}). Ela usa o modelo escolhido lá em cima: o Gemini costuma ir melhor.</div>
</div>
<button class="btn ai" data-v="montar"${servidor.ai[prefs.prov] ? '' : ' disabled'}>🔎 Buscar dados e escrever roteiro</button>`,
    V.pedido
      ? html`<button class="btn gh2" data-v="voltaRevisao">↩ Voltar ao roteiro anterior</button>`
      : ''
  );
}

function telaBuscando() {
  return html`<div class="sec"><h3>⏳ Montando o vídeo</h3><p class="hint">${V.o.pedido}</p>
<ol class="vpassos">${log.map((m, i) => html`<li class="${i === log.length - 1 ? 'faz' : 'ok'}">${m}</li>`)}</ol></div>
<button class="btn gh2" data-v="cancelaMontar">Cancelar</button>`;
}

function linhaDado(/** @type {any} */ d) {
  const st = d.manual ? 'manual' : d.calculo != null ? 'conta' : V.ok && V.ok[d.id] ? 'ok' : 'mal';
  const selo =
    st === 'manual'
      ? html`<span class="vs conta">✍️ informado por você</span> <button class="lk vmini" data-v="tiraManual" data-id="${d.id}">remover</button>`
      : st === 'conta'
        ? html`<span class="vs conta" title="${d.calculo}">conta com a tabela</span>`
        : st === 'ok'
          ? html`<span class="vs ok">✓ conferido na fonte</span>`
          : html`<span class="vs mal">⚠ não achei na fonte</span>`;
  return html`<div class="vd"><div class="vdr"><span>${d.rotulo || d.id}</span><b>${valorTxt(d)}</b></div>
<div class="vdf">${d.url ? html`<a href="${d.url}" target="_blank" rel="noopener noreferrer">${d.fonte || 'fonte'}</a>` : d.fonte || ''} · ${d.data || 'sem data'} ${selo}</div></div>`;
}

function marcasNumeros(/** @type {string} */ txt, /** @type {any[]} */ dados) {
  const nums = numerosDoTexto(txt);
  if (!nums.length) return '';
  return html`<div class="vns">${nums.map(n =>
    bateComTabela(n, dados)
      ? html`<span class="vs ok">${n.texto} · na tabela</span>`
      : html`<span class="vs mal">${n.texto} · ${n.limite ? 'não confere' : 'fora da tabela'}</span>`
  )}</div>`;
}

/* Formulário do dado informado pela pessoa (quando a IA não achou nas fontes, ou para acrescentar um) */
function formManual() {
  const f = V.form || {};
  const campo = (
    /** @type {string} */ id,
    /** @type {string} */ rotulo,
    /** @type {string} */ ph,
    /** @type {string} */ v,
    numero = false
  ) =>
    html`<label for="${id}">${rotulo}</label><input type="text" id="${id}" placeholder="${ph}" value="${v || ''}"${numero ? ' inputmode="decimal"' : ''} autocomplete="off">`;
  return html`<div class="sec vform"><h3>✍️ Informar um dado</h3>
${campo('mfR', 'O que é', 'Ex.: População do Recife em 2025', f.rotulo)}
${campo('mfV', 'Valor (só o número)', 'Ex.: 1.488.920 ou 6,5', f.valor, true)}
${campo('mfU', 'Unidade (opcional)', 'Ex.: habitantes, %, R$', f.unidade)}
${campo('mfF', 'Fonte (de onde você tirou)', 'Ex.: Prefeitura do Recife, relatório anual', f.fonte)}
${campo('mfD', 'Data ou período do dado', 'Ex.: 2025 ou 2024-10', f.data)}
${campo('mfL', 'Link da fonte (opcional, https)', 'https://…', f.url)}
<p class="hint">O app não consegue conferir este número: confira você. No vídeo, a tela de fontes mostra "informado por quem fez o vídeo".</p>
<div class="vcs"><button class="btn gh" data-v="manualOk">Adicionar e ajustar o roteiro</button><button class="btn gh2" data-v="manualX">Cancelar</button></div></div>`;
}

/* As 3 aberturas que a IA propôs: tocar numa troca o título, o subtítulo e a narração da cena 1 */
function telaGanchos(/** @type {any} */ p, /** @type {any[]} */ dados) {
  const g = V.ganchos || [],
    c0 = (p.cenas || [])[0];
  if (g.length < 2 || !c0 || c0.tipo !== 'titulo') return '';
  return html`<div class="sec"><h3>🪝 Escolha a abertura</h3><p class="hint">A IA propôs ${g.length} começos para o vídeo. Toque no que prende mais a atenção.</p>${g.map(
    (/** @type {any} */ x, /** @type {number} */ i) => {
      const on = c0.titulo === x.titulo && c0.narracao === x.narracao;
      const fora = numerosDoTexto([x.titulo, x.subtitulo, x.narracao].join(' · ')).some(
        n => !bateComTabela(n, dados)
      );
      return html`<button class="vgancho${on ? ' on' : ''}" data-v="gancho" data-i="${i}" aria-pressed="${on}"><b>${on ? '✅ ' : ''}${x.titulo || 'Abertura ' + (i + 1)}</b>${
        x.subtitulo ? html`<small>${x.subtitulo}</small>` : ''
      }<span>🗣️ ${x.narracao}</span>${fora ? html`<span class="vs mal">tem número fora da tabela</span>` : ''}</button>`;
    }
  )}</div>`;
}

function telaRevisao() {
  const p = V.pedido || { dados: [], cenas: [] };
  const dados = (p.dados || []).filter((/** @type {any} */ d) => d && typeof d.valor === 'number');
  const pendente = (V.faltando || []).length && !V.faltaOk;
  const pode = !(V.erros || []).length && !pendente;
  return juntaHtml(
    html`<div class="sec"><h3>${p.titulo || 'Roteiro'}</h3><div class="hint">${V.o.formato === 'horizontal' ? 'Horizontal 16:9' : 'Vertical 9:16'} · ~${V.o.duracao}s · voz ${NOMES_VOZ[opcoes().voz] || opcoes().voz} · trilha ${MUSICA_NOME[opcoes().musica]} · ${opcoes().legenda ? 'com' : 'sem'} legenda${
      opcoes().fundos
        ? ' · ' +
          (p.cenas || []).filter((/** @type {any} */ c) => c.fundo).length +
          ' imagens de fundo'
        : ''
    }</div></div>`,
    pendente
      ? html`<div class="warn"><b>Não achei nas fontes:</b><ul>${V.faltando.map(
          (/** @type {any} */ f, /** @type {number} */ i) =>
            html`<li>${f.o_que || f}${f.motivo ? html` <span class="wm">(${f.motivo})</span>` : ''} <button class="lk vmini" data-v="manual" data-i="${i}">✍️ Eu tenho esse dado</button></li>`
        )}</ul>Nada foi inventado. Você pode seguir sem isso, pedir outra busca ou informar o dado (com a fonte).
<div class="vcs"><button class="lk" data-v="faltaOk">Seguir sem isso</button><button class="lk" data-v="outraFonte">Procurar em outra fonte</button></div></div>`
      : '',
    V.form ? formManual() : '',
    telaGanchos(p, dados),
    html`<div class="sec"><h3>📊 Dados (${dados.length})</h3>${dados.length ? dados.map(linhaDado) : html`<p class="hint">Nenhum dado.</p>`}
<button class="lk" data-v="manual" data-i="-1">➕ Adicionar um dado meu</button></div>`,
    html`<div class="sec"><h3>🎞️ Roteiro (${(p.cenas || []).length} cenas)</h3>${(
      p.cenas || []
    ).map(
      (
        /** @type {any} */ c,
        /** @type {number} */ i
      ) => html`<div class="vcena"><div class="vct">${i + 1} · ${TIPO_NOME[c.tipo] || c.tipo}${c.titulo ? ': ' + c.titulo : ''}${c.texto ? ': ' + c.texto : ''}</div>
<div>🗣️ ${c.narracao || ''}</div>${marcasNumeros(c.narracao || '', dados)}${
        c.fundo ? html`<div class="hint">🖼️ ${c.fundo}</div>` : ''
      }${c.transicao ? html`<div class="hint">↪ ${c.transicao}</div>` : ''}</div>`
    )}</div>`,
    (V.erros || []).length
      ? html`<div class="warn vmal"><b>A conferência achou ${V.erros.length} problema(s):</b><ul>${V.erros.map((/** @type {string} */ e) => html`<li>${e}</li>`)}</ul></div>
<button class="btn ai" data-v="corrigir">🔧 Corrigir com a IA</button>`
      : '',
    html`<button class="btn gh" data-v="aprovar"${pode ? '' : ' disabled'}>✅ Aprovar e gerar o vídeo</button>
<button class="btn gh2" data-v="mudar">✏️ Pedir uma mudança à IA</button>
<button class="btn gh2" data-v="recomecar">Recomeçar</button>`,
    pode
      ? ''
      : html`<p class="hint vcentro">${pendente ? 'Resolva o aviso "Não achei" para liberar.' : 'Corrija os problemas para liberar.'}</p>`
  );
}

function telaGerando() {
  const passos = V.passos || [];
  const seg = V.t0 ? Math.round((Date.now() - V.t0) / 1000) : 0;
  return juntaHtml(
    html`<div class="sec"><h3>⚙️ Gerando no GitHub Actions</h3><div class="hint">${V.pedido ? V.pedido.titulo : V.nome} · ${seg}s · leva uns 3 a 6 minutos</div>
<ol class="vpassos">${
      passos.length
        ? passos
            .filter(
              (/** @type {any} */ s) => !/^(Set up|Post |Complete|Run actions\/)/.test(s.nome)
            )
            .map(
              (/** @type {any} */ s) =>
                html`<li class="${s.status === 'completed' ? (s.conclusao === 'success' || s.conclusao === 'skipped' ? 'ok' : 'mal') : s.status === 'in_progress' ? 'faz' : ''}">${s.nome}</li>`
            )
        : html`<li class="faz">${V.msg || 'Esperando o GitHub começar…'}</li>`
    }</ol>
${V.run ? html`<a class="lk" href="${V.run.url}" target="_blank" rel="noopener noreferrer">Ver no GitHub</a>` : ''}</div>`,
    ocupado
      ? html`<button class="btn gh2" data-v="cancelaRun">Cancelar a geração</button>`
      : html`<button class="btn ai" data-v="acompanhar">Continuar acompanhando</button>`
  );
}

function telaPronto() {
  const r = V.rel;
  if (!r) return html`<p class="em">Nada aqui ainda.</p>`;
  const v = arquivo(r, 'video.mp4'),
    a = arquivo(r, 'narracao.mp3');
  const arqs = [
    ['video.mp4', '🎬 Vídeo com narração'],
    ['video-sem-audio.mp4', '🔇 Vídeo sem áudio'],
    ['narracao.mp3', '🎙️ Só a narração'],
    ['legendas.srt', '💬 Legendas (.srt)']
  ]
    .map(([n, t]) => [arquivo(r, n), t])
    .filter(([x]) => x);
  return juntaHtml(
    html`<div class="sec"><h3>✅ ${r.name || 'Pronto'}</h3>`,
    v
      ? html`<video class="vplay" controls playsinline preload="metadata" src="${v.browser_download_url}"></video>`
      : a
        ? html`<audio class="vplay" controls preload="metadata" src="${a.browser_download_url}"></audio>`
        : '',
    html`<div class="varqs">${arqs.map(
      ([x, t]) =>
        html`<a class="vbx" href="${x.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>${t}</span><small>${Math.max(1, Math.round(x.size / 1024))} KB</small></a>`
    )}</div><a class="lk" href="${r.html_url}" target="_blank" rel="noopener noreferrer">Abrir o Release no GitHub</a></div>`,
    V.pedido && v
      ? html`<button class="btn gh2" data-v="trocaVoz">🔁 Gerar de novo com outra voz</button>`
      : '',
    html`<button class="btn ai" data-v="novo">🎬 Novo vídeo</button>`,
    html`<button class="btn gh2 perigo" data-v="apagaRel">🗑 Excluir ${r.tag_name && r.tag_name.startsWith('voz-') ? 'esta narração' : 'este vídeo'}</button>`
  );
}

function telaErro() {
  return juntaHtml(
    html`<div class="warn vmal"><b>Não deu certo.</b><br>${V.msg || 'Erro desconhecido.'}</div>`,
    V.run && !V.rel
      ? html`<button class="btn ai" data-v="acompanhar">Continuar acompanhando</button>`
      : '',
    V.run
      ? html`<a class="btn gh2" href="${V.run.url}" target="_blank" rel="noopener noreferrer">Ver o que aconteceu no GitHub</a>`
      : '',
    V.pedido ? html`<button class="btn ai" data-v="voltaRevisao">↩ Voltar ao roteiro</button>` : '',
    html`<button class="btn gh2" data-v="recomecar">Recomeçar</button>`
  );
}

const TELAS = {
  pedido: telaPedido,
  buscando: telaBuscando,
  revisao: telaRevisao,
  gerando: telaGerando,
  pronto: telaPronto,
  erro: telaErro
};
const avisoRepo = () =>
  repoAviso
    ? html`<div class="warn">${repoAviso} <button class="lk" data-v="vset">Ajustes do vídeo</button></div>`
    : '';
function desenhaVideo() {
  const el = $('#vv');
  if (!el) return;
  if (V.fase === 'buscando' && !ocupado) V.fase = V.pedido ? 'revisao' : 'pedido';
  el.innerHTML = (TELAS[V.fase] || telaPedido)();
  /* voltou ao app com um vídeo sendo feito (o celular tinha parado a página): volta a acompanhar sozinho */
  if (V.fase === 'gerando' && V.run && !ocupado && servidor.github) setTimeout(continuar, 0);
  if (!repoConferido && V.fase === 'pedido' && servidor.github) {
    repoConferido = true;
    confereRepo()
      .then(c => {
        repoAviso = c.ok ? '' : c.msg;
        /* só o aviso muda: redesenhar a tela inteira apagaria o que a pessoa está digitando ou tocando */
        const a = $('#vaviso');
        if (a) a.innerHTML = avisoRepo();
      })
      .catch(e => logErr('conferir repositório de vídeos', e));
  }
}

/* ---------- Ações ---------- */
const lePedidoTela = () => {
  const t = $('#vped');
  if (t) V.o.pedido = t.value.trim();
};
const avisoMontar = (/** @type {string} */ m) => {
  if (log[log.length - 1] !== m) log.push(m);
  if (V.fase === 'buscando') desenhaVideo();
};

async function montar(/** @type {any[]} */ anteriores = [], nota = '') {
  lePedidoTela();
  if (!V.o.pedido) return toast('Descreva o vídeo primeiro.');
  if (ocupado) return;
  ocupado = true;
  parar = false;
  log = [];
  const antigo = { ...V };
  V.fase = 'buscando';
  guarda();
  desenhaVideo();
  try {
    const o = { ...opcoes(), nota };
    const r = await montaRoteiro(o, avisoMontar, anteriores);
    if (parar) {
      V = antigo;
      return;
    }
    if (r.impossivel) {
      V = {
        ...V,
        fase: 'erro',
        msg: 'A IA não achou fonte liberada para isso: ' + r.impossivel,
        pedido: antigo.pedido
      };
      return;
    }
    V.pedido = r.pedido;
    V.respostas = r.respostas;
    V.faltando = r.faltando;
    V.faltaOk = false;
    V.ganchos = r.ganchos || [];
    confere();
    V.fase = 'revisao';
  } catch (e) {
    logErr('montar vídeo', e);
    if (!parar) V = { ...V, fase: 'erro', msg: String((e && e.message) || e) };
  } finally {
    ocupado = false;
    guarda();
    desenhaVideo();
  }
}

function confere() {
  V.pedido = aplicaManuais(V.pedido, V.manuais || []);
  const c = checaPedido(V.pedido, V.respostas || []);
  V.erros = c.erros;
  V.ok = c.ok;
}

async function corrigir(/** @type {string} */ instrucao) {
  if (ocupado) return;
  ocupado = true;
  log = [];
  V.fase = 'buscando';
  desenhaVideo();
  try {
    const r = await corrigeRoteiro(
      opcoes(),
      V.pedido,
      V.respostas || [],
      instrucao ? [] : V.erros || [],
      instrucao,
      avisoMontar
    );
    V.pedido = r.pedido;
    if ((r.ganchos || []).length) V.ganchos = r.ganchos;
    if (r.faltando.length) {
      V.faltando = r.faltando;
      V.faltaOk = false;
    }
    confere();
  } catch (e) {
    toast(String((e && e.message) || e), 8000);
  } finally {
    ocupado = false;
    V.fase = 'revisao';
    guarda();
    desenhaVideo();
  }
}

/* Gera as imagens de fundo das cenas que têm "fundo" (descrição em inglês). Imagem que falhar fica de fora (a cena usa o fundo animado). */
async function comFundos(/** @type {any} */ pedido, /** @type {any[]} */ arquivos) {
  if (!opcoes().fundos)
    return {
      ...pedido,
      cenas: pedido.cenas.map((/** @type {any} */ c) => ({ ...c, fundo: undefined }))
    };
  const alvo = pedido.cenas.filter((/** @type {any} */ c) => c.fundo).slice(0, FUNDOS_MAX);
  let k = 0,
    falhas = 0;
  const cenas = [];
  for (const c of pedido.cenas) {
    if (!c.fundo || !alvo.includes(c)) {
      cenas.push(c);
      continue;
    }
    k++;
    V.msg = `Gerando imagem de fundo ${k} de ${alvo.length}…`;
    desenhaVideo();
    const p =
      c.fundo +
      (pedido.formato === 'horizontal'
        ? ', wide landscape composition'
        : ', vertical portrait composition');
    try {
      let j;
      try {
        j = await pedeImagem(p, geradorImagem());
      } catch (e) {
        if (geradorImagem() !== 'gemini' || e.status !== 429 || !servidor.image) throw e;
        j = await pedeImagem(p, 'cloudflare');
      }
      const nome = `fundo-${k}.${/png/.test(j.mime || '') ? 'png' : 'jpg'}`;
      arquivos.push({ path: `${pastaDoItem('video', V.nome)}/fundos/${nome}`, base64: j.image });
      cenas.push({ ...c, imagem: nome });
    } catch (e) {
      logErr('imagem de fundo do vídeo', e);
      falhas++;
      cenas.push(c);
    }
  }
  if (falhas)
    toast(
      `${falhas} imagem(ns) de fundo não saíram (cota do dia?). Essas cenas ficam com o fundo animado.`,
      9000
    );
  return { ...pedido, cenas };
}

/* repete = true: mesmo roteiro e mesmas imagens, só troca a voz (reaproveita o nome e a pasta das imagens) */
async function gerar(/** @type {any} */ pedido, repete = false, prefixo = 'video') {
  if (ocupado) return;
  ocupado = true;
  parar = false;
  V.fase = 'gerando';
  V.passos = [];
  V.run = null;
  V.rel = null;
  V.msg = 'Conferindo o repositório…';
  V.t0 = Date.now();
  desenhaVideo();
  try {
    const c = await confereRepo();
    if (!c.ok) throw Error(c.msg);
    V.ramo = c.ramo;
    const arquivos = /** @type {{path:string, base64:string}[]} */ ([]);
    let p;
    if (repete && V.enviado && V.nome) p = { ...V.enviado, voz: pedido.voz };
    else {
      V.nome = nomePedido(pedido.titulo);
      p = await comFundos(pedido, arquivos);
    }
    arquivos.push({
      path: `${pastaDoItem('video', V.nome)}/pedido.json`,
      base64: b64(JSON.stringify(p, null, 2) + '\n')
    });
    V.msg = 'Gravando o pedido no repositório…';
    desenhaVideo();
    await enviaArquivos(V.ramo, arquivos, '🎬 Vídeo: ' + String(p.titulo || V.nome).slice(0, 60));
    V.enviado = p;
    V.msg = 'Pedindo ao GitHub para começar…';
    desenhaVideo();
    const run = await dispara(V.nome, V.ramo);
    V.run = { id: run.id, numero: run.run_number, url: run.html_url };
    V.prefixo = prefixo;
    guarda();
    await seguir();
  } catch (e) {
    logErr('gerar vídeo', e);
    V.fase = 'erro';
    V.msg = msgErro(e);
  } finally {
    ocupado = false;
    guarda();
    desenhaVideo();
  }
}

/* acompanha a execução já disparada (também serve para continuar depois de fechar o app) */
async function seguir() {
  const fim = await acompanha(
    V.run.id,
    v => {
      V.passos = v.passos;
      if (V.fase === 'gerando') desenhaVideo();
    },
    () => parar
  );
  if (!fim) return;
  if (fim.run.conclusion !== 'success') {
    V.fase = 'erro';
    V.msg =
      fim.run.conclusion === 'cancelled'
        ? 'A geração foi cancelada.'
        : 'O GitHub Actions falhou (' +
          fim.run.conclusion +
          '). Se foi na conferência dos números, o roteiro tem número fora da tabela.';
    return;
  }
  V.msg = 'Buscando os arquivos…';
  for (let i = 0; i < 5 && !V.rel; i++) {
    V.rel = await releaseDe(V.prefixo || 'video', V.nome, V.run.numero);
    if (!V.rel) await new Promise(ok => setTimeout(ok, 3000));
  }
  if (!V.rel)
    throw Error(
      'A execução terminou, mas não achei o Release. Veja a aba Releases do repositório.'
    );
  V.fase = 'pronto';
  toast('Vídeo pronto! 🎬', 6000);
}

/* mensagem do erro: sem internet (ou app minimizado) o vídeo continua sendo feito no GitHub */
const msgErro = (/** @type {any} */ e) =>
  ehRede(e) && V.run
    ? 'Perdi a conexão com o GitHub (celular sem internet ou app minimizado por muito tempo). O vídeo continua sendo feito lá: toque em Continuar acompanhando.'
    : String((e && e.message) || e);

async function continuar() {
  if (ocupado || !V.run) return;
  ocupado = true;
  parar = false;
  V.fase = 'gerando';
  desenhaVideo();
  try {
    await seguir();
  } catch (e) {
    V.fase = 'erro';
    V.msg = msgErro(e);
  } finally {
    ocupado = false;
    guarda();
    desenhaVideo();
  }
}

function salvaManual() {
  const v = (/** @type {string} */ id) => String(($(id) || { value: '' }).value || '').trim();
  const f = {
    rotulo: v('#mfR'),
    valor: v('#mfV'),
    unidade: v('#mfU'),
    fonte: v('#mfF'),
    data: v('#mfD'),
    url: v('#mfL')
  };
  V.form = { ...V.form, ...f };
  const num = lerNumero(f.valor.replace(/[^\d.,-]/g, ''));
  if (!f.rotulo) return toast('Diga o que é o dado.');
  if (!f.valor || !Number.isFinite(num))
    return toast('O valor precisa ser um número (ex.: 1.488.920 ou 6,5).');
  if (!f.fonte) return toast('Diga de onde você tirou o dado (a fonte).');
  if (!f.data) return toast('Diga a data ou o período do dado (ex.: 2025).');
  if (f.url && !/^https:\/\/\S+$/.test(f.url)) return toast('O link precisa começar com https://');
  V.manuais = V.manuais || [];
  const id = 'meu' + (V.manuais.length + 1) + Date.now().toString(36).slice(-3);
  const d = /** @type {any} */ ({
    id,
    rotulo: f.rotulo,
    valor: num,
    fonte: f.fonte,
    data: f.data,
    manual: true
  });
  if (f.unidade) d.unidade = f.unidade;
  if (f.url) d.url = f.url;
  V.manuais.push(d);
  const i = V.form.i;
  if (i >= 0 && V.faltando)
    V.faltando = V.faltando.filter((/** @type {any} */ _, /** @type {number} */ n) => n !== i);
  V.form = null;
  confere();
  guarda();
  return corrigir(
    `Eu informei um dado novo (id ${id}): ${d.rotulo} = ${f.valor}${d.unidade ? ' ' + d.unidade : ''} (fonte: ${d.fonte}, ${d.data}). ` +
      'Ele já está na tabela com "manual": true. Use esse dado no roteiro onde fizer sentido, sem mudar valor, fonte nem data.'
  );
}

async function cliqueVideo(/** @type {Event} */ e) {
  const b = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-v]')
  );
  if (!b) return;
  const a = b.dataset.v;
  if (a === 'op') {
    lePedidoTela();
    const g = String(b.dataset.g);
    V.o[g] =
      g === 'duracao'
        ? Number(b.dataset.x)
        : g === 'legenda' || g === 'fundos'
          ? b.dataset.x === '1'
          : b.dataset.x;
    guarda();
    return desenhaVideo();
  }
  if (a === 'montar') return montar();
  if (a === 'cancelaMontar') {
    parar = true;
    ocupado = false;
    V.fase = V.pedido ? 'revisao' : 'pedido';
    return desenhaVideo();
  }
  if (a === 'voltaRevisao') {
    V.fase = 'revisao';
    return desenhaVideo();
  }
  if (a === 'faltaOk') {
    V.faltaOk = true;
    guarda();
    return desenhaVideo();
  }
  if (a === 'outraFonte') {
    const ja = (V.respostas || []).filter((/** @type {any} */ r) => !r.erro);
    return montar(
      ja,
      'Na busca anterior não achei: ' +
        (V.faltando || []).map((/** @type {any} */ f) => f.o_que || f).join('; ') +
        '. Tente outras fontes ou outras tabelas do catálogo.'
    );
  }
  if (a === 'corrigir') return corrigir('');
  if (a === 'gancho') {
    const g = (V.ganchos || [])[Number(b.dataset.i)],
      c0 = V.pedido && (V.pedido.cenas || [])[0];
    if (!g || !c0) return;
    const cenas = [...V.pedido.cenas];
    cenas[0] = { ...c0, titulo: g.titulo, subtitulo: g.subtitulo, narracao: g.narracao };
    V.pedido = { ...V.pedido, cenas };
    confere();
    guarda();
    return desenhaVideo();
  }
  if (a === 'manual') {
    const i = Number(b.dataset.i);
    const f = i >= 0 && V.faltando && V.faltando[i];
    V.form = { i, rotulo: f ? String(f.o_que || f) : '' };
    desenhaVideo();
    const r = $('#mfR');
    if (r) r.scrollIntoView({ block: 'center' });
    return;
  }
  if (a === 'manualX') {
    V.form = null;
    return desenhaVideo();
  }
  if (a === 'manualOk') return salvaManual();
  if (a === 'tiraManual') {
    const id = String(b.dataset.id);
    V.manuais = (V.manuais || []).filter((/** @type {any} */ m) => m.id !== id);
    V.pedido = {
      ...V.pedido,
      dados: (V.pedido.dados || []).filter((/** @type {any} */ d) => d.id !== id)
    };
    confere();
    guarda();
    return desenhaVideo();
  }
  if (a === 'mudar') {
    const t = (
      (await pedeTexto('O que você quer mudar no roteiro?', '', { sim: 'Pedir à IA' })) || ''
    ).trim();
    if (t) corrigir(t);
    return;
  }
  if (a === 'aprovar') {
    confere();
    if ((V.erros || []).length) return desenhaVideo();
    const o = opcoes();
    const p = {
      ...V.pedido,
      voz: o.voz,
      velocidade: o.velocidade,
      musica: o.musica,
      legenda: o.legenda
    };
    return gerar(p);
  }
  if (a === 'acompanhar') return continuar();
  if (a === 'apagaRel') {
    if (await excluiRelease(V.rel, /** @type {HTMLButtonElement} */ (b))) {
      V = { fase: 'pedido', o: { ...V.o, pedido: '' } };
      guarda();
      desenhaVideo();
    }
    return;
  }
  if (a === 'cancelaRun') {
    if (!V.run) return;
    if (
      !(await pergunta('Cancelar a geração deste vídeo?', {
        sim: 'Cancelar',
        nao: 'Voltar',
        perigo: 1
      }))
    )
      return;
    try {
      await cancela(V.run.id);
      toast('Pedido de cancelamento enviado.');
    } catch (err) {
      toast(String((err && err.message) || err), 8000);
    }
    return;
  }
  if (a === 'trocaVoz') {
    const atual = (V.pedido && V.pedido.voz) || opcoes().voz;
    const outras = VOZES.filter(v => v !== atual);
    sheet(
      'Gerar de novo com qual voz?',
      outras.map(v => ({ t: NOMES_VOZ[v] || v, s: v, v })),
      (/** @type {any} */ it) => gerar({ ...V.pedido, voz: it.v }, true)
    );
    return;
  }
  if (a === 'novo' || a === 'recomecar') {
    if (
      a === 'recomecar' &&
      V.pedido &&
      !(await pergunta('Apagar este roteiro e começar outro?', { sim: 'Recomeçar', nao: 'Voltar' }))
    )
      return;
    V = { fase: 'pedido', o: { ...V.o, pedido: '' } };
    guarda();
    return desenhaVideo();
  }
  if (a === 'vset') return abreVideoAba('vset');
}

/* ---------- Excluir (Release + tag + pasta do item) ---------- */
let apagando = false;
/** Pergunta e apaga um vídeo ou narração do GitHub. Devolve true se apagou. b = botão (fica desligado enquanto apaga). */
async function excluiRelease(/** @type {any} */ r, /** @type {HTMLButtonElement|null} */ b) {
  if (!r || apagando) return false;
  const it = itemDoRelease(r.tag_name),
    voz = !!it && it.tipo === 'voz';
  if (!it) {
    toast('Esse Release não foi feito pelo app; apague pelo site do GitHub.', 7000);
    return false;
  }
  if (
    !(await pergunta(
      `Excluir ${voz ? 'a narração' : 'o vídeo'} "${r.name || r.tag_name}"? Sai do GitHub: o Release com os arquivos (${voz ? 'narração e legendas' : 'vídeo, narração e legendas'}), a tag e a pasta ${pastaDoItem(it.tipo, it.nome)}. Não dá para desfazer.`,
      { sim: 'Excluir', nao: 'Voltar', perigo: 1 }
    ))
  )
    return false;
  apagando = true;
  if (b) b.disabled = true;
  toast('Apagando…', 20000);
  try {
    const x = await apagaItem(r);
    toast(
      x.pasta === 'mantida'
        ? `Apagado. A pasta continua porque ainda há ${x.outras} outra(s) versão(ões) deste item.`
        : `${voz ? 'Narração apagada' : 'Vídeo apagado'} do GitHub. 🗑`,
      6000
    );
    return true;
  } catch (e) {
    logErr('apagar vídeo/narração', e);
    toast('Não deu para apagar: ' + String((e && e.message) || e), 9000);
    return false;
  } finally {
    apagando = false;
    if (b) b.disabled = false;
  }
}

/* ---------- Aba Vídeos (Releases) ---------- */
async function desenhaListaVideos() {
  const el = $('#vl');
  el.innerHTML = html`<p class="em">Carregando…</p>`;
  try {
    const rs = (await listaReleases()).filter((/** @type {any} */ r) =>
      /^(video|voz)-/.test(r.tag_name)
    );
    el.innerHTML = rs.length
      ? juntaHtml(
          rs.map(
            (/** @type {any} */ r, /** @type {number} */ i) =>
              html`<div class="vlrow"><button class="it" data-vl="${i}"><span>${r.tag_name.startsWith('voz-') ? '🎙️' : '🎬'} ${String(r.name || r.tag_name).replace(/^🎙️\s*/, '')}</span><small>${new Date(r.created_at).toLocaleString('pt-BR')} · ${(r.assets || []).length} arquivos</small></button><button class="vdel" data-vdel="${i}" aria-label="Excluir ${r.name || r.tag_name}">🗑</button></div>`
          )
        )
      : html`<p class="em">Nenhum vídeo ainda. Crie o primeiro na aba Criar.</p>`;
    el.onclick = async (/** @type {Event} */ e) => {
      const alvo = /** @type {HTMLElement} */ (e.target);
      const del = /** @type {HTMLButtonElement|null} */ (alvo.closest('[data-vdel]'));
      if (del) {
        if (await excluiRelease(rs[Number(del.dataset.vdel)], del)) desenhaListaVideos();
        return;
      }
      const b = /** @type {HTMLElement|null} */ (alvo.closest('[data-vl]'));
      if (!b) return;
      V = { ...V, fase: 'pronto', rel: rs[Number(b.dataset.vl)], pedido: null };
      guarda();
      abreVideoAba('video');
    };
  } catch (e) {
    el.innerHTML = html`<div class="warn">${String((e && e.message) || e)}</div>`;
  }
}

/* ---------- Aba Fontes ---------- */
function desenhaFontes() {
  $('#vf').innerHTML = juntaHtml(
    html`<p class="hint">A IA só pode buscar números nestas fontes. O app confere se cada valor aparece mesmo na resposta da fonte, e o vídeo mostra todas as fontes no final.</p>`,
    FONTES.map(
      f => html`<div class="sec"><h3>${f.nome}</h3><div>${f.oque}</div><div class="hint">${f.host} · ${f.licenca}</div>
<details><summary>Exemplos</summary>${f.exemplos.map(([o, u]) => html`<div class="hint"><b>${o}</b><br><code>${u}</code></div>`)}${f.dicas ? html`<div class="hint">${f.dicas}</div>` : ''}</details></div>`
    )
  );
}

/* ---------- Ajustes do vídeo e da mídia ---------- */
async function desenhaAjustesVideo() {
  const r = (await repoVideos().catch(() => '')) || '';
  const vel = prefs.vVel || '+0%';
  $('#vs').innerHTML =
    html`<div class="aj-top"><h2>Ajustes <small class="aj-ver">${versaoTxt()}</small></h2><button class="aj-lk" data-a="reload" aria-label="Atualizar o app (carrega a versão nova)">↻ Atualizar app</button></div>
<div class="sec"><h3>📁 Repositório dos vídeos</h3>
<input type="text" id="vrepo" aria-label="Repositório dos vídeos (dono/nome)" value="${prefs.vRepo || r}" placeholder="dono/meus-videos" autocapitalize="off" autocomplete="off" spellcheck="false">
<div class="vcs"><button class="lk" data-vs="salvaRepo">Salvar</button><button class="lk" data-vs="confere">Conferir</button></div>
<div class="hint" id="vrepoSt">Público: o GitHub Actions é grátis e sem limite. Nenhuma chave fica lá.</div></div>
<div class="sec"><h3>🎙️ Voz padrão</h3><div class="vcs">${VOZES.map(
      v =>
        html`<button class="vc${(prefs.vVoz || VOZES[0]) === v ? ' on' : ''}" data-vs="voz" data-x="${v}" aria-pressed="${(prefs.vVoz || VOZES[0]) === v}">${NOMES_VOZ[v]}</button>`
    )}</div>
<label>Velocidade da fala</label><div class="vcs">${['-10%', '+0%', '+10%', '+20%'].map(
      x =>
        html`<button class="vc${vel === x ? ' on' : ''}" data-vs="vel" data-x="${x}" aria-pressed="${vel === x}">${x === '+0%' ? 'Normal' : x}</button>`
    )}</div></div>
<button class="btn gh2" data-vs="gerais">⚙️ Ajustes gerais do app (IAs, senha, GitHub)</button>`;
}
async function cliqueAjustesVideo(/** @type {Event} */ e) {
  const b = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-vs]')
  );
  if (!b) return;
  const a = b.dataset.vs;
  if (a === 'salvaRepo' || a === 'confere') {
    const v = String($('#vrepo').value || '').trim();
    if (v && !/^[\w.-]+\/[\w.-]+$/.test(v)) return toast('Use o formato dono/nome.');
    if (a === 'salvaRepo') {
      trocaRepoVideos(v);
      repoConferido = false;
      toast('Repositório salvo.');
    }
    $('#vrepoSt').textContent = 'Conferindo…';
    const c = await confereRepo().catch(err => ({ ok: false, msg: String(err.message || err) }));
    $('#vrepoSt').textContent = (c.ok ? '✅ ' : '⚠️ ') + c.msg;
    repoAviso = c.ok ? '' : c.msg;
    return;
  }
  if (a === 'voz' || a === 'vel') {
    prefs[a === 'voz' ? 'vVoz' : 'vVel'] = b.dataset.x;
    if (a === 'voz') V.o.voz = b.dataset.x;
    salvar('pf', prefs);
    guarda();
    return desenhaAjustesVideo();
  }
  if (a === 'gerais') {
    const { abreAba } = await import('./cabecalho-abas.js');
    abreAba('set');
  }
}

/** Abre uma aba do modo Vídeo/Mídia e desenha o conteúdo dela */
async function abreVideoAba(/** @type {string} */ n) {
  const { abreAba } = await import('./cabecalho-abas.js');
  abreAba(n);
}
function desenhaAbaVideo(/** @type {string} */ n) {
  if (n === 'video') desenhaVideo();
  else if (n === 'vlist') desenhaListaVideos();
  else if (n === 'vfontes') desenhaFontes();
  else if (n === 'vset') desenhaAjustesVideo();
}

$('#vv').addEventListener('click', cliqueVideo);
$('#vs').addEventListener('click', cliqueAjustesVideo);
$('#vlr').onclick = desenhaListaVideos;
$('#vv').addEventListener('input', (/** @type {Event} */ e) => {
  if (/** @type {HTMLElement} */ (e.target).id === 'vped') {
    lePedidoTela();
    guarda();
  }
});
/* se o app foi fechado no meio da geração, a tela oferece "Continuar acompanhando" */
if (V.fase === 'gerando' && !V.run) V.fase = V.pedido ? 'revisao' : 'pedido';

/** para os testes */
const _video = { get: () => V, set: (/** @type {any} */ x) => (V = x), esc };

export {
  excluiRelease,
  desenhaVideo,
  desenhaAbaVideo,
  desenhaListaVideos,
  desenhaFontes,
  desenhaAjustesVideo,
  NOMES_VOZ,
  _video
};
