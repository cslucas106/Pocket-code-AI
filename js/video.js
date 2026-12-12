/* Modo Vídeo: telas (pedido → dados e roteiro → gerando → pronto), aba Vídeos, aba Fontes e Ajustes do vídeo.
   A IA fica em video-ia.js; o GitHub (meus-videos, Actions, Release) em video-github.js.
   O estado do vídeo em andamento fica no localStorage 'vid', para continuar depois de fechar o app. */
import {
  $,
  carregar,
  esc,
  html,
  juntaHtml,
  loadCfg,
  logErr,
  prefs,
  salvar,
  servidor,
  toast,
  versaoTxt,
  b64
} from './base.js';
import { ic } from './icones.js';
import { geradorImagem, pedeImagem } from './imagens.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { sheet } from './sheet.js';
import {
  FONTES,
  HOSTS_FIXOS,
  apagaFonteExtra,
  dominioDe,
  fontesExtras,
  fontesTodas,
  hostLiberado,
  salvaFonteExtra,
  urlBonita
} from './video-fontes.js';
import {
  EFEITOS,
  LEGENDAS,
  TRANSICOES,
  bateComTabela,
  ehAno,
  lerNumero,
  numerosDoTexto,
  ufDoMunicipio,
  VOZES
} from './video-regras.js';
import {
  baixaFoto,
  buscaFotos,
  fontesFotoLiberadas,
  poeFotos,
  safeSearchLigado
} from './video-fotos.js';
import { ordenarFotos } from './video-fotos-fallback.js';
import { baixaSom, buscaSons, poeSons } from './video-sons.js';
import { duracaoEstimadaCena, ordenarSons } from './video-sons-ranking.js';
import { carregaCentral, listaGuardada, textoSkill } from './minhas-skills.js';
import { adicionaSkill, apagaSkillTela } from './skills-tela.js';
import {
  FUNDOS_MAX,
  MODELOS,
  TEMAS_VIDEO,
  estiloDoTema,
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
  lePedido,
  nomePedido,
  pastaDoItem,
  releaseDe,
  repoVideos,
  storyboardDoRelease,
  apagaStoryboard,
  trocaRepoVideos
} from './video-github.js';

const NOMES_VOZ = {
  /* Fish Audio: a chave é o valor guardado em V.o.voz ("fish:<id>" ou "fish:" para a padrão do Fish) */
  'fish:': 'Padrão do Fish',
  'fish:0ba1afd27db44eb2b4cb27fd331b93aa': 'Narrador de Histórias e Ciências',
  'fish:84c748173dc14017a29c99ff7feb4d32': 'Adam — narração calma',
  'fish:7344de0f70a84483975a5163f2a21837': 'Curiosidades',
  'fish:1144e96e33694aae97cee8860f367897': 'Narrador Profissional',
  'fish:56055dafca844129890b00ec763b60a0': 'Voz Profissional Clara',
  'fish:eb81775a43bc469dafda02de59d13cb7': 'Júlia',
  'pt-BR-FranciscaNeural': 'Francisca',
  'pt-BR-AntonioNeural': 'Antonio',
  'pt-BR-ThalitaMultilingualNeural': 'Thalita',
  'pt-PT-RaquelNeural': 'Raquel (Portugal)',
  'pt-PT-DuarteNeural': 'Duarte (Portugal)'
};
const VOZ_PADRAO = 'pt-BR-AntonioNeural';
/* Vozes da narração na gaveta (o primeiro de cada grupo é o padrão dele): Fish Audio primeiro, depois as do
   Edge na ordem atual. v = o valor guardado em V.o.voz ("fish:<id>", "fish:" ou o nome Edge). */
/** @type {{v: string, t: string, s?: string}[]} */
const VOZES_TELA = [
  {
    v: 'fish:',
    t: 'Padrão do Fish',
    s: 'a voz padrão do Fish Audio, sem escolher uma voz específica'
  },
  {
    v: 'fish:0ba1afd27db44eb2b4cb27fd331b93aa',
    t: 'Narrador de Histórias e Ciências',
    s: 'calma e clara, para vídeos informativos'
  },
  {
    v: 'fish:84c748173dc14017a29c99ff7feb4d32',
    t: 'Adam — narração calma',
    s: 'calma e profissional, para narração e storytelling'
  },
  {
    v: 'fish:7344de0f70a84483975a5163f2a21837',
    t: 'Curiosidades',
    s: 'clara e profissional, para conteúdo educativo'
  },
  {
    v: 'fish:1144e96e33694aae97cee8860f367897',
    t: 'Narrador Profissional',
    s: 'calma e profissional, para narração educativa'
  },
  {
    v: 'fish:56055dafca844129890b00ec763b60a0',
    t: 'Voz Profissional Clara',
    s: 'clara e profissional, voz feminina'
  },
  {
    v: 'fish:eb81775a43bc469dafda02de59d13cb7',
    t: 'Júlia',
    s: 'jovem, suave e calma, para narração'
  },
  ...VOZES.map(v => ({ v, t: '' + (NOMES_VOZ[v] || v) })).sort((a, b) =>
    a.v === VOZ_PADRAO ? -1 : b.v === VOZ_PADRAO ? 1 : 0
  )
];
/** "fish:<id>" ou "fish:" → Fish (vozFish = o reference_id, ou null para a padrão do Fish); senão, Edge. */
const vozFishDe = (/** @type {any} */ valor) => {
  if (typeof valor === 'string' && valor.startsWith('fish:')) {
    const id = valor.slice('fish:'.length);
    return { provedorVoz: 'fish', vozFish: id || null };
  }
  return { provedorVoz: 'edge', vozFish: null };
};
/** Nome Edge de fallback quando a voz escolhida é do Fish: a Edge salva nos ajustes, senão o padrão. */
const vozEdgeFallback = () =>
  typeof prefs.vVoz === 'string' && prefs.vVoz && !prefs.vVoz.startsWith('fish:')
    ? prefs.vVoz
    : VOZ_PADRAO;
/** Provedor de uma voz: "fish" quando o valor começa com "fish:", senão "edge" (Microsoft). */
const provedorDe = (/** @type {any} */ valor) =>
  typeof valor === 'string' && valor.startsWith('fish:') ? 'fish' : 'edge';
/** Provedor da voz por extenso (AV-053: "F"/"M" pareciam gênero e ninguém explicava). */
const seloVoz = (/** @type {any} */ valor) => (provedorDe(valor) === 'fish' ? 'Fish' : 'Microsoft');
/** Nome da voz com o provedor: "Fish · Júlia", "Microsoft · Antonio". */
const rotuloVoz = (/** @type {any} */ valor) => seloVoz(valor) + ' · ' + (NOMES_VOZ[valor] || valor);
/** Provedores do seletor de voz, na ordem em que aparecem: Fish Audio primeiro, Microsoft depois. */
const PROVEDORES_VOZ = [
  { id: 'fish', t: 'Fish Audio' },
  { id: 'edge', t: 'Microsoft' }
];
/** Vozes de um provedor, na ordem atual da lista (Fish primeiro na lista geral; Edge com o padrão primeiro). */
const vozesDoProvedor = (/** @type {string} */ prov) =>
  VOZES_TELA.filter(x => provedorDe(x.v) === prov);
/** Voz atual no formato da lista (a que fica de fora do seletor de voz): Fish usa provedorVoz/vozFish
    do pedido enviado; senão o voz dele, ou a escolha da gaveta quando o pedido não tem voz. */
const vozAtualDe = (/** @type {any} */ enviado, /** @type {string} */ vozEscolhida) =>
  enviado && enviado.provedorVoz === 'fish'
    ? 'fish:' + (enviado.vozFish || '')
    : (enviado && enviado.voz) || vozEscolhida;
/** Pedido com a voz nova: o voz vira o Edge de fallback quando for Fish, e provedorVoz/vozFish acompanham;
    quando a voz nova é Edge, os campos do Fish somem (o pedido não leva voz antiga junto). Não muda o pedido original. */
const pedidoComVoz = (/** @type {any} */ pedido, /** @type {string} */ vozEscolhida) => {
  const { provedorVoz, vozFish } = vozFishDe(vozEscolhida);
  const p = { ...pedido, voz: provedorVoz === 'fish' ? vozEdgeFallback() : vozEscolhida };
  if (provedorVoz === 'fish') {
    p.provedorVoz = 'fish';
    p.vozFish = vozFish;
  } else {
    delete p.provedorVoz;
    delete p.vozFish;
  }
  return p;
};
const TIPO_NOME = {
  titulo: 'Título',
  numero: 'Número',
  barras: 'Barras',
  linha: 'Linha',
  texto: 'Texto',
  ranking: 'Ranking',
  comparacao: 'Comparação',
  mapa: 'Mapa',
  animacao: 'Animação',
  icones: 'Bonequinhos (%)',
  linhaTempo: 'Linha do tempo',
  lista: 'Lista'
};
/* Opções da gaveta (o primeiro de cada lista é o padrão) */
const MUSICAS_TELA = [
  { v: 'nenhuma', ic: 'semSom', t: 'Sem trilha' },
  { v: 'calma', ic: 'musica', t: 'Calma', s: 'acordes suaves, devagar' },
  { v: 'animada', ic: 'musica', t: 'Animada', s: 'arpejo e batida leve' },
  { v: 'lofi', ic: 'musica', t: 'Lo-fi', s: 'batida arrastada e chiado de vinil' },
  { v: 'epica', ic: 'musica', t: 'Épica', s: 'acordes cheios e tambores graves' },
  { v: 'suspense', ic: 'musica', t: 'Suspense', s: 'tom menor e pulso de coração' },
  { v: 'alegre', ic: 'musica', t: 'Alegre', s: 'saltitante, com palmas' },
  { v: 'eletronica', ic: 'musica', t: 'Eletrônica', s: 'bumbo em todo tempo' }
];
const MUSICA_NOME = Object.fromEntries(MUSICAS_TELA.map(m => [m.v, m.t]));
const LEGENDAS_TELA = [
  { v: 'animada', ic: 'legenda', t: 'Animada', s: '2 a 4 palavras por vez; a palavra falada acende' },
  { v: 'simples', ic: 'legenda', t: 'Simples', s: 'uma linha numa faixa escura, como na TV' },
  { v: 'grande', ic: 'legenda', t: 'Grande', s: 'uma palavra por vez, bem grande' },
  { v: 'caixa', ic: 'legenda', t: 'Caixa', s: 'palavras numa caixa; a falada muda de cor' }
];
const EFEITOS_TELA = [
  { v: 'ia', ic: 'raio', t: 'IA decide', s: 'a IA escolhe o estilo que combina com o assunto' },
  {
    v: 'completo',
    ic: 'som',
    t: 'Completo',
    s: 'whoosh nas trocas, pops nas listas e contagem nos números'
  },
  { v: 'suave', ic: 'som', t: 'Suave', s: 'os mesmos, mais baixos e sem a contagem' },
  { v: 'transicoes', ic: 'trocar', t: 'Só transições', s: 'só nas trocas de cena' },
  { v: 'arcade', ic: 'raio', t: 'Arcade', s: 'bipes de videogame' }
];
/* Transição entre as cenas (o primeiro é o padrão: a IA varia por cena) */
const TRANSICOES_TELA = [
  { v: 'ia', ic: 'raio', t: 'IA decide', s: 'a IA varia a transição de cada cena pelo assunto' },
  {
    v: 'corte',
    ic: 'trocar',
    t: 'Corte',
    s: 'troca seca, sem flash nem efeito: a cena seguinte entra de uma vez'
  },
  { v: 'zoom', ic: 'busca', t: 'Zoom', s: 'a cena entra crescendo, para revelar um número' },
  { v: 'deslizar', ic: 'trocar', t: 'Deslizar', s: 'a cena entra deslizando de lado, para o próximo assunto' },
  { v: 'subir', ic: 'trocar', t: 'Subir', s: 'a cena entra subindo, para a conclusão' }
];
const VOLUME_PADRAO = 50;
const RESPOSTAS_GUARDA = 450000; // caracteres das respostas guardados no aparelho

/** @type {any} */
let V = carregar('vid', null) || { fase: 'pedido' };
if (!V.o) V.o = { pedido: '', formato: 'vertical', duracao: 60 };
/** Teste do volume da trilha: { m: trilha, v: narração (ou null), t: timer } */
let teste = /** @type {any} */ (null);
let ocupado = false,
  parar = false,
  log = /** @type {string[]} */ ([]),
  repoAviso = '',
  repoConferido = false;
const temImagem = () => !!(servidor.image || servidor.imageGemini);
/** Imagens de fundo: 'nenhuma' (padrão), 'flux' (geradas; precisa de gerador no Cloudflare) ou 'fotos' (Wikimedia Commons; sem chave).
    Pedidos antigos tinham só fundos: true/false. */
const tipoImagens = () => {
  const t = V.o.imagens || (V.o.fundos === true ? 'flux' : 'nenhuma');
  return t === 'flux' && !temImagem()
    ? 'nenhuma'
    : ['nenhuma', 'flux', 'fotos'].includes(t)
      ? t
      : 'nenhuma';
};
const opcoes = () => {
  /* a voz guardada pode ser Fish ("fish:<id>" ou "fish:"); o voz do pedido continua sendo o nome Edge de
     fallback, e provedorVoz/vozFish dizem ao motor qual voz usar de verdade */
  const vozEscolhida = V.o.voz || prefs.vVoz || VOZ_PADRAO,
    { provedorVoz, vozFish } = vozFishDe(vozEscolhida);
  return {
    ...V.o,
    vozEscolhida,
    voz: provedorVoz === 'fish' ? vozEdgeFallback() : vozEscolhida,
    provedorVoz,
    vozFish,
    velocidade: prefs.vVel || '+0%',
    musica: MUSICAS_TELA.some(m => m.v === V.o.musica) ? V.o.musica : 'nenhuma',
    musicaVolume: Number.isInteger(V.o.musicaVolume) ? V.o.musicaVolume : VOLUME_PADRAO,
    /* legenda: false ou o estilo (pedidos antigos: true = animada) */
    legenda:
      V.o.legenda === false ? false : LEGENDAS.includes(V.o.legenda) ? V.o.legenda : 'animada',
    imagens: tipoImagens(),
    fundos: tipoImagens() === 'flux',
    /* tema e efeitos: 'ia' = a IA escolhe no roteiro */
    tema: V.o.tema || 'ia',
    efeitos:
      V.o.efeitos == null || V.o.efeitos === false
        ? false
        : V.o.efeitos === true
          ? 'completo'
          : V.o.efeitos === 'ia' || EFEITOS.includes(V.o.efeitos)
            ? V.o.efeitos
            : 'ia',
    /* transição: 'ia' = a IA varia por cena; ou uma só para o vídeo todo */
    transicao: TRANSICOES.includes(V.o.transicao) ? V.o.transicao : 'ia',
    storyboard: !!V.o.storyboard,
    animacoes: !!V.o.animacoes,
    estilo: V.o.estilo || '',
    estiloTxt: V.o.estilo ? V.estiloTxt || '' : '',
    /* skill do Remotion: só vale com as cenas animadas ligadas */
    remotion: V.o.remotion || '',
    remotionTxt: V.o.remotion && V.o.animacoes ? V.remotionTxt || '' : '',
    livre: !!V.o.livre,
    semConf: !!V.o.livre && !!V.o.semConf,
    wiki: !!V.o.wiki,
    /* final do vídeo */
    falarFontes: !!V.o.falarFontes,
    mostrarFontes: V.o.mostrarFontes !== false,
    avisoIA: V.o.avisoIA !== false,
    post: V.o.post !== false,
    /* sons de ambiente do Freesound: 'nenhum' ou 'ia' (a IA marca as cenas) */
    sons: V.o.sons === 'ia' ? 'ia' : 'nenhum',
    sonsVolume: Number.isInteger(V.o.sonsVolume) ? V.o.sonsVolume : VOLUME_PADRAO,
    modelo: V.o.modelo || ''
  };
};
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
    : ehAno(d)
      ? String(Math.round(d.valor))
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

/* ---------- Gaveta do pedido: cada menu é uma seção que abre e fecha (fechadas por padrão), com a escolha atual no título.
   Nos menus de escolha aparece só a opção escolhida e um ＋: ele abre as outras (cartões); a escolhida troca de lugar com a anterior.
   V.secoes = { id: true } (abertas), V.mais = grupo com o ＋ aberto. ---------- */
const secAberta = (/** @type {string} */ id) => !!(V.secoes && V.secoes[id]);
function secao(
  /** @type {string} */ id,
  /** @type {string} */ titulo,
  /** @type {string} */ resumo,
  /** @type {any} */ corpo
) {
  const ab = secAberta(id);
  return html`<div class="vsec${ab ? ' on' : ''}"><button class="vsec-h" data-v="sec" data-s="${id}" aria-expanded="${ab}"><span class="vsec-t">${titulo}</span><span class="vsec-r">${resumo}</span><span class="vsec-i" aria-hidden="true">${ab ? '▾' : '▸'}</span></button>${ab ? html`<div class="vsec-c">${corpo}</div>` : ''}</div>`;
}
/** Cartão de opção (com a explicação embaixo) */
const cartao = (/** @type {string} */ g, /** @type {any} */ i) =>
  html`<button class="vc vcard" data-v="op" data-g="${g}" data-x="${String(i.v)}" aria-pressed="false"><b>${i.ic ? ic(i.ic) : ''} ${i.t}</b>${i.s ? html`<small>${i.s}</small>` : ''}</button>`;
/** Escolha com ＋: a opção atual e, aberto, as outras em cartões. itens = [{v, t, s?}] (o primeiro é o padrão). */
function escolha(
  /** @type {string} */ g,
  /** @type {{v:any, t:string, s?:string, ic?:string}[]} */ itens,
  /** @type {any} */ atual,
  /** @type {string} */ rotulo
) {
  const cur = itens.find(i => String(i.v) === String(atual)) || itens[0],
    aberto = V.mais === g,
    outras = itens.filter(i => i !== cur);
  return juntaHtml(
    html`<div class="vcs vesc">${chip(g, cur.v, cur.ic ? html`${ic(cur.ic)} ${cur.t}` : cur.t, true)}`,
    outras.length
      ? html`<button class="vc vmais${aberto ? ' on' : ''}" data-v="mais" data-g="${g}" aria-expanded="${aberto}" aria-label="${(aberto ? 'Fechar as opções de ' : 'Mais opções de ') + rotulo}">${aberto ? '✕ Fechar opções' : '＋ Mais opções'}</button>`
      : '',
    html`</div>`,
    cur.s ? html`<div class="hint">${cur.s}</div>` : '',
    aberto ? html`<div class="vopc">${outras.map(i => cartao(g, i))}</div>` : ''
  );
}
/** Voz em dois níveis: primeiro o provedor (Fish Audio ou Microsoft), depois só as vozes dele.
    O provedor acompanha a voz escolhida ("Fish · Júlia"). Não muda o disparo: Fish continua com provedorVoz
    fish + vozFish e Edge de fallback; Microsoft continua só com a voz do Edge.
    V.maisVoz = provedor aberto ('fish' | 'edge'), ou null no nível dos provedores. */
function escolhaVoz(atual) {
  const cur = VOZES_TELA.find(i => String(i.v) === String(atual)) || VOZES_TELA[0],
    aberto = V.mais === 'voz',
    prov = V.maisVoz || null;
  return juntaHtml(
    html`<div class="vcs vesc">${chip('voz', cur.v, rotuloVoz(cur.v), true)}`,
    html`<button class="vc vmais${aberto ? ' on' : ''}" data-v="mais" data-g="voz" aria-expanded="${aberto}" aria-label="${(aberto ? 'Fechar as opções de ' : 'Mais opções de ') + 'voz'}">${aberto ? '✕ Fechar opções' : '＋ Mais opções'}</button>`,
    html`</div>`,
    cur.s ? html`<div class="hint">${cur.s}</div>` : '',
    !aberto
      ? ''
      : !prov
        ? html`<div class="vopc">${PROVEDORES_VOZ.map(
            p =>
              html`<button class="vc vcard" data-v="vozprov" data-x="${p.id}" aria-pressed="false"><b>${p.t}</b><small>${vozesDoProvedor(p.id).length} vozes${provedorDe(cur.v) === p.id ? ' · atual: ' + rotuloVoz(cur.v) : ''}</small></button>`
          )}</div>`
        : juntaHtml(
            html`<div class="vopc">${vozesDoProvedor(prov)
              .filter(i => i.v !== cur.v)
              .map(i => cartao('voz', { ...i, t: rotuloVoz(i.v) }))}</div>`,
            html`<button class="lk" data-v="vozprov" data-x="">← Provedores</button>`
          )
  );
}
/** Interruptor (final do vídeo) */
const chave = (
  /** @type {string} */ g,
  /** @type {boolean} */ on,
  /** @type {string} */ t,
  /** @type {string} */ sub,
  desligado = false
) =>
  html`<button class="vtg" data-v="tg" data-g="${g}" role="switch" aria-checked="${on}"${desligado ? html` disabled` : ''}><span><b>${t}</b><small>${sub}</small></span><span class="vtg-s" aria-hidden="true"></span></button>`;
const nomeTema = (/** @type {string} */ id) =>
  id === 'ia' ? 'IA decide' : (TEMAS_VIDEO.find(t => t.id === id) || TEMAS_VIDEO[0]).nome;
/* Ícone de cada tema/modelo na escolha (AV-041); o emoji antigo saiu da interface. */
const ICONE_TEMA = { ia: 'raio', escuro: 'lua', neon: 'raio', jornal: 'jornal', natureza: 'folha', pop: 'paleta' };
const ICONE_MODELO = { '': 'raio', top5: 'trofeu', antesDepois: 'trocar', voceSabia: 'anuncio', linhaTempo: 'calendario' };
const nomeEfeitos = (/** @type {any} */ e) =>
  e === false ? 'Sem efeitos' : (EFEITOS_TELA.find(x => x.v === e) || EFEITOS_TELA[0]).t;
const nomeTransicao = (/** @type {any} */ t) =>
  (TRANSICOES_TELA.find(x => x.v === t) || TRANSICOES_TELA[0]).t;
const nomeLegenda = (/** @type {any} */ l) =>
  l === false ? 'Sem legenda' : (LEGENDAS_TELA.find(x => x.v === l) || LEGENDAS_TELA[0]).t;
const nomeEstilo = (/** @type {string} */ p) =>
  p ? String(p.split('/').pop()).replace(/\.md$/, '') : 'Padrão do app';
/** O que vai no fim do vídeo, em poucas palavras (título da seção Final do vídeo) */
function resumoFinal(/** @type {any} */ o) {
  const l = [];
  if (o.mostrarFontes) l.push(o.falarFontes ? 'fontes (com voz)' : 'fontes');
  if (o.livre && o.avisoIA) l.push('aviso de IA');
  if (o.post) l.push('post');
  return l.length ? l.join(' · ') : 'nada';
}


/** AV-045: resumo do acabamento recolhido — os padrões atuais numa linha, para não precisar abrir. */
function resumoAcabamento(/** @type {any} */ o, /** @type {any} */ modelo) {
  const partes = [
    modelo.nome,
    'trilha ' + MUSICA_NOME[o.musica].toLowerCase(),
    'legenda ' + nomeLegenda(o.legenda).toLowerCase()
  ];
  return partes.join(' · ');
}

/* ---------- Espera legível (AV-048/066): barra de progresso, tempo decorrido/estimado e
   indicador animado discreto na etapa atual (desliga com movimento reduzido, no CSS).
   O relógio atualiza só os textos/barra, sem redesenhar a tela (não perde rolagem nem foco). */
const fmtTempo = (/** @type {number} */ seg) => {
  seg = Math.max(0, Math.round(seg));
  return seg < 60
    ? seg + ' s'
    : Math.floor(seg / 60) + ' min ' + String(seg % 60).padStart(2, '0') + ' s';
};
const textoFalta = (/** @type {number} */ seg, /** @type {number} */ esperado) => {
  if (!esperado) return '';
  const resta = esperado - seg;
  if (resta > 20) return 'faltam ~' + fmtTempo(resta) + ' (estimativa)';
  if (resta > -60) return 'quase lá (estimativa)';
  return 'passou da estimativa; continua trabalhando';
};
const pctEspera = (
  /** @type {number} */ seg,
  /** @type {number} */ esperado,
  /** @type {number} */ feitos,
  /** @type {number} */ total,
  /** @type {boolean} */ temAtual
) => {
  if (total > 0) return Math.min(100, Math.round(((feitos + (temAtual ? 0.5 : 0)) / total) * 100));
  if (esperado > 0) return Math.min(92, Math.round((seg / esperado) * 100));
  return 0;
};
/** Barra de progresso da espera. inicio/esperado em ms/s; feitos/total = etapas (0 = sem etapas). */
function barraEspera(
  /** @type {number} */ inicio,
  /** @type {number} */ esperado,
  /** @type {number} */ feitos = 0,
  /** @type {number} */ total = 0,
  /** @type {boolean} */ temAtual = false
) {
  const seg = inicio ? Math.round((Date.now() - inicio) / 1000) : 0,
    pct = pctEspera(seg, esperado, feitos, total, temAtual),
    indet = !total && !esperado;
  return html`<div class="vespera" data-espera-inicio="${inicio || ''}" data-espera-esperado="${esperado}" data-espera-feitos="${feitos}" data-espera-total="${total}" data-espera-atual="${temAtual ? 1 : 0}">
<div class="vespera-barra${indet ? ' indet' : ''}" role="progressbar" aria-label="Progresso" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${indet ? 100 : pct}%"></i></div>
<div class="vespera-tempos"><span data-espera-tempo>${fmtTempo(seg)}</span>${total ? html`<span>etapa ${Math.min(total, feitos + (temAtual ? 1 : 0))} de ${total}</span>` : ''}<span data-espera-falta>${textoFalta(seg, esperado)}</span></div></div>`;
}
let relogioEspera = /** @type {any} */ (null);
/** Liga o relógio da espera (1 s) se houver barra na tela; desliga sozinho quando ela some. */
function ligaRelogioEspera() {
  if (relogioEspera || typeof document === 'undefined') return;
  if (!document.querySelector('[data-espera-inicio]')) return;
  relogioEspera = setInterval(() => {
    const el = document.querySelector('[data-espera-inicio]');
    if (!el) {
      clearInterval(relogioEspera);
      relogioEspera = null;
      return;
    }
    const inicio = Number(el.getAttribute('data-espera-inicio')) || 0,
      esperado = Number(el.getAttribute('data-espera-esperado')) || 0,
      feitos = Number(el.getAttribute('data-espera-feitos')) || 0,
      total = Number(el.getAttribute('data-espera-total')) || 0,
      atual = el.getAttribute('data-espera-atual') === '1',
      seg = inicio ? Math.round((Date.now() - inicio) / 1000) : 0,
      pct = pctEspera(seg, esperado, feitos, total, atual);
    const t = el.querySelector('[data-espera-tempo]'),
      f = el.querySelector('[data-espera-falta]'),
      barra = el.querySelector('.vespera-barra'),
      i = el.querySelector('.vespera-barra i');
    if (t) t.textContent = fmtTempo(seg);
    if (f) f.textContent = textoFalta(seg, esperado);
    if (barra && !barra.classList.contains('indet')) barra.setAttribute('aria-valuenow', String(pct));
    if (i && !(barra && barra.classList.contains('indet')))
      /** @type {HTMLElement} */ (i).style.width = pct + '%';
  }, 1000);
}
/** Etapa da espera com estado em texto (não só cor): ✓ pronta, girando agora, número aguardando, ✕ falhou. */
const passoEspera = (/** @type {string} */ nome, /** @type {string} */ estado, /** @type {number} */ n) =>
  html`<li class="${estado}"><span class="vpasso-ic" aria-hidden="true">${estado === 'ok' ? '✓' : estado === 'mal' ? '✕' : estado === 'faz' ? html`<span class="vgira"></span>` : n}</span><span class="vpasso-nome">${nome}</span><small>${estado === 'ok' ? 'pronta' : estado === 'mal' ? 'falhou' : estado === 'faz' ? 'agora' : 'aguardando'}</small></li>`;

function telaPedido() {
  const o = opcoes();
  /* o botão principal depende da configuração do servidor (/api/config, assíncrona em loadCfg):
     na primeira tela o servidor ainda é {ai:{}, ok:null} — não é "sem chave", é "ainda não chegou".
     Sem distinguir, o botão nascia desabilitado com o motivo errado e só mudava ao navegar e voltar.
     O redesenho quando a configuração chega já existe (loadCfg → desenhaCabecalho → cabecalhoModo);
     aqui o motivo passa a dizer o estado real, e a falha de carga ganha um "Tentar de novo". */
  const cfgPronta = servidor.ok === true,
    temIA = cfgPronta && !!servidor.ai[prefs.prov],
    motivoMontar = !cfgPronta
      ? servidor.ok === false
        ? 'Não consegui carregar a configuração do servidor.'
        : 'Carregando a configuração do servidor…'
      : servidor.locked
        ? 'Entre com a senha do app (aba Ajustes, linha Conexão) para liberar os provedores de IA.'
        : 'Sem provedor de IA com chave: configure um em Ajustes para continuar.';
  const nomesFontes = fontesTodas()
    .map(f => f.nome.split(' ·')[0].split(' (')[0])
    .filter((x, i, a) => a.indexOf(x) === i)
    .join(', ');
  const modelo = MODELOS.find(m => m.id === o.modelo) || MODELOS[0],
    imagens = [
      { v: 'nenhuma', ic: 'imagem', t: 'Sem imagens' },
      {
        v: 'fotos',
        ic: 'camera',
        t: 'Fotos reais',
        s:
          (servidor.brave ? 'Brave (principal), ' : '') +
          'Wikimedia Commons' +
          (servidor.pixabay ? ', Pixabay' : '') +
          ' e NASA; o crédito aparece na cena e no fim. Na revisão você busca e troca cada foto.'
      },
      ...(temImagem()
        ? [
            {
              v: 'flux',
              ic: 'paleta',
              t: 'Geradas (FLUX)',
              s: 'imagens criadas pela IA de imagem, no estilo do tema'
            }
          ]
        : [])
    ],
    temas = [
      {
        v: 'ia',
        ic: 'raio',
        t: 'IA decide',
        s: 'a IA escolhe o visual que combina com o assunto (e com o estilo de direção)'
      },
      ...TEMAS_VIDEO.map(t => ({ v: t.id, ic: ICONE_TEMA[t.id] || 'paleta', t: t.nome }))
    ],
    semFinal = !o.mostrarFontes && !(o.livre && o.avisoIA);
  return juntaHtml(
    html`<div id="vaviso">${avisoRepo()}</div>`,
    html`<div class="sec"><h3>${ic('video')} Que vídeo você quer?</h3>
<p class="hint">Vídeo com dados conferidos e narração. Para direção cinematográfica, use o modo Meus Cinematic.</p>
<label>Tipo de vídeo</label><div class="vcs">${chip('livre', 0, html`${ic('grafico')} Com dados públicos`, !o.livre)}${chip('livre', 1, html`${ic('editar')} Roteiro livre`, o.livre && !o.semConf)}${chip('semconf', 1, html`${ic('foguete')} Sem conferência`, o.livre && o.semConf)}</div>
<textarea id="vped" rows="3" aria-label="Descreva o vídeo" placeholder="${o.livre ? 'Ex.: 5 curiosidades sobre o café' : 'Ex.: a população das capitais do Nordeste no Censo 2022'}">${o.pedido}</textarea>`,
    o.semConf
      ? html`<div class="hint">Sem conferência: a IA escreve livre, sem buscar fontes. Confira você mesmo o que o vídeo afirma.</div>`
      : o.livre
        ? html`<div class="hint">Roteiro livre: curiosidades, dicas e histórias, sem buscar estatísticas${o.wiki ? '; anos conferidos na Wikipédia' : ''}.</div>`
        : '',
    html`<div class="vsecs"><div class="vgrupo">Essencial</div>`,
    secao(
      'formato',
      'Formato',
      o.formato === 'horizontal' ? 'Horizontal 16:9' : 'Vertical 9:16',
      html`<div class="vcs">${chip('formato', 'vertical', 'Vertical 9:16', o.formato === 'vertical')}${chip('formato', 'horizontal', 'Horizontal 16:9', o.formato === 'horizontal')}</div>`
    ),
    secao(
      'duracao',
      'Duração',
      '~' + o.duracao + ' s',
      juntaHtml(
        html`<div class="vcs">${[30, 60, 90, 120].map(d => chip('duracao', d, '~' + d + ' s', Number(o.duracao) === d))}</div>`,
        html`<div class="hint">É uma meta: a duração certa sai do tempo da narração. Vídeo mais longo gasta mais a IA e demora mais no GitHub.</div>`
      )
    ),
    secao('voz', 'Voz', rotuloVoz(o.vozEscolhida), escolhaVoz(o.vozEscolhida)),
    html`<div class="vacab${!!V.acabamentoAberto ? ' on' : ''}"><button class="vacab-h" data-v="acabamento" aria-expanded="${!!V.acabamentoAberto}"><span class="vacab-t">Acabamento</span><span class="vacab-r">${resumoAcabamento(o, modelo)}</span><span class="vacab-ajustar">${!!V.acabamentoAberto ? 'Fechar' : 'Ajustar'}</span><span class="vsec-i" aria-hidden="true">${!!V.acabamentoAberto ? '▾' : '▸'}</span></button><div class="vacab-c"><p class="hint">Os padrões já funcionam. Abra só o que quiser mudar: modelo, trilha, legenda, imagens, tema, efeitos, direção e publicação.</p>`,
    secao(
      'modelo',
      'Modelo',
      modelo.nome,
      juntaHtml(
        html`<div class="hint">A estrutura que o roteiro segue. “A IA escolhe” deixa a IA decidir pelo assunto.</div>`,
        escolha(
          'modelo',
          MODELOS.map(m => ({
            v: m.id,
            ic: ICONE_MODELO[m.id] || 'raio',
            t: m.nome,
            s: m.id ? '' : 'a IA escolhe a estrutura que combina com o assunto'
          })),
          o.modelo,
          'modelo'
        )
      )
    ),
    html`<div class="vgrupo">Visual e som</div>`,
    secao(
      'trilha',
      'Trilha',
      MUSICA_NOME[o.musica],
      escolha('musica', MUSICAS_TELA, o.musica, 'trilha')
    ),
    o.musica !== 'nenhuma'
      ? secao(
          'volume',
          'Volume da trilha',
          o.musicaVolume + '%',
          html`<div class="vvol"><label for="vvol">Volume: <b id="vvolT">${o.musicaVolume}%</b></label><input type="range" id="vvol" min="0" max="100" step="5" value="${o.musicaVolume}" aria-label="Volume da trilha em porcentagem"></div>
<button class="btn gh2" data-v="testaTrilha" id="vtesta">${teste ? '⏹ Parar o teste' : '▶ Testar com a voz'}</button>
<div class="hint">Prévia aproximada: um trecho da trilha com a narração do seu último vídeo (se houver). No vídeo, a trilha abaixa um pouco quando a voz fala. 50% é o padrão.</div>`
        )
      : '',
    secao(
      'legenda',
      'Legenda',
      nomeLegenda(o.legenda),
      juntaHtml(
        html`<div class="vcs">${chip('legenda', 0, 'Sem legenda', o.legenda === false)}${chip('legenda', o.legenda || 'animada', 'Com legenda', o.legenda !== false)}</div>`,
        o.legenda !== false
          ? juntaHtml(
              html`<label>Estilo da legenda</label>`,
              escolha('legenda', LEGENDAS_TELA, o.legenda, 'legenda')
            )
          : ''
      )
    ),
    secao(
      'imagens',
      'Imagens',
      (imagens.find(i => i.v === o.imagens) || imagens[0]).t,
      juntaHtml(
        escolha('imagens', imagens, o.imagens, 'imagens'),
        html`<div class="hint">Quer usar suas próprias imagens? Em qualquer opção acima, depois que o roteiro sair, cada cena tem o botão <b>Usar minha imagem</b> (até ${MINHAS_MAX} por vídeo). A sua vale mais que a foto ou a imagem gerada da mesma cena.</div>`
      )
    ),
    secao('tema', 'Tema visual', nomeTema(o.tema), escolha('tema', temas, o.tema, 'tema visual')),
    secao(
      'efeitos',
      'Efeitos sonoros',
      nomeEfeitos(o.efeitos),
      juntaHtml(
        html`<div class="vcs">${chip('efeitos', 0, 'Sem efeitos', o.efeitos === false)}${chip('efeitos', o.efeitos || 'ia', html`${ic('som')} Com efeitos`, o.efeitos !== false)}</div>`,
        o.efeitos !== false
          ? juntaHtml(
              html`<label>Estilo dos efeitos</label>`,
              escolha('efeitos', EFEITOS_TELA, o.efeitos, 'efeitos')
            )
          : ''
      )
    ),
    secao(
      'transicao',
      'Transição',
      nomeTransicao(o.transicao),
      escolha('transicao', TRANSICOES_TELA, o.transicao, 'transição')
    ),
    secao(
      'sons',
      'Sons de ambiente',
      o.sons === 'ia' ? 'IA escolhe · ' + o.sonsVolume + '%' : 'Sem sons',
      juntaHtml(
        escolha(
          'sons',
          [
            { v: 'nenhum', ic: 'semSom', t: 'Sem sons', s: 'só a voz, a trilha e os efeitos' },
            {
              v: 'ia',
              ic: 'raio',
              t: 'IA escolhe',
              s: 'em até 3 cenas que falam de algo com som (chuva, mar, multidão…), a IA escolhe um som de ambiente do Freesound; toca baixinho por baixo da voz. Você ouve e troca na revisão.'
            }
          ],
          o.sons,
          'sons de ambiente'
        ),
        o.sons === 'ia'
          ? html`<div class="vvol"><label for="vsvol">Volume dos sons: <b id="vsvolT">${o.sonsVolume}%</b></label><input type="range" id="vsvol" min="0" max="100" step="5" value="${o.sonsVolume}" aria-label="Volume dos sons de ambiente em porcentagem"></div><div class="hint">50% é o padrão: o som fica por baixo da voz. Na revisão, o ▶ de cada som toca nesse volume.</div>`
          : '',
        servidor.freesound
          ? ''
          : html`<div class="hint">Para usar, ponha o segredo FREESOUND_API_KEY no Cloudflare.</div>`
      )
    ),
    html`<div id="vestilo">${estiloHtml()}</div>`,
    o.livre
      ? o.semConf
        ? ''
        : secao(
            'datas',
            'Datas',
            o.wiki ? 'Wikipédia' : 'Sem datas exatas',
            escolha(
              'wiki',
              [
                {
                  v: 0,
                  t: 'Sem datas exatas',
                  s: 'a IA fala em séculos e décadas, sem anos exatos'
                },
                {
                  v: 1,
                  ic: 'livro',
                  t: 'Conferir na Wikipédia',
                  s: 'os anos só entram se estiverem nos artigos da Wikipédia que o app lê'
                }
              ],
              o.wiki ? 1 : 0,
              'datas'
            )
          )
      : '',
    html`<div class="vgrupo">Publicação</div>`,
    secao(
      'final',
      'Final do vídeo',
      resumoFinal(o),
      juntaHtml(
        chave(
          'mostrarFontes',
          o.mostrarFontes,
          'Mostrar a tela de fontes',
          'a lista das fontes e dos créditos no fim do vídeo'
        ),
        chave(
          'falarFontes',
          o.falarFontes && !semFinal,
          'Falar as fontes',
          'a voz lê as fontes' +
            (o.livre ? ' (e o aviso de IA)' : '') +
            ' na tela final' +
            (semFinal ? ' — desligado: o vídeo não tem fontes nem aviso' : ''),
          semFinal
        ),
        o.livre
          ? chave(
              'avisoIA',
              o.avisoIA,
              'Aviso de texto escrito com IA',
              'no fim do vídeo e no post. Recomendado: as redes pedem que conteúdo feito com IA seja identificado.'
            )
          : '',
        chave(
          'post',
          o.post,
          'Post e hashtags',
          'a IA escreve o texto para postar nas redes (vem no Kit para postar)'
        ),
        semFinal
          ? html`<div class="hint">Sem fontes e sem aviso, o vídeo termina na última cena. Os créditos das fotos continuam na própria cena.</div>`
          : ''
      )
    ),
    secao(
      'animacoes',
      'Cenas animadas pela IA',
      o.animacoes ? 'Pode criar' : 'Só cenas do app',
      juntaHtml(
        html`<div class="vcs">${chip('animacoes', 0, 'Só cenas do app', !o.animacoes)}${chip('animacoes', 1, html`${ic('teste')} Pode criar`, o.animacoes)}</div>`,
        o.animacoes ? html`<div id="vremotion">${remotionHtml()}</div>` : '',
        o.animacoes
          ? html`<div class="hint">Experimental: em até 2 cenas a IA escreve o código de uma animação nova (um copo enchendo, moedas empilhando…). O código passa por regras de segurança e por um teste antes do vídeo; se falhar, a cena vira um texto com o título. Confira no storyboard.</div>`
          : html`<div class="hint">Só as cenas que o app já sabe desenhar: título, número, gráficos, ranking, comparação, mapa, bonequinhos, linha do tempo, lista e texto.</div>`
      )
    ),
    secao(
      'storyboard',
      'Antes do vídeo',
      o.storyboard ? 'Com storyboard' : 'Sem storyboard',
      juntaHtml(
        html`<div class="vcs">${chip('storyboard', 0, 'Gerar sem storyboard', !o.storyboard)}${chip('storyboard', 1, html`${ic('filme')} Gerar com storyboard`, o.storyboard)}</div>`,
        o.storyboard
          ? html`<div class="hint">Depois de aprovar o roteiro, o GitHub tira em 1 a 2 minutos uma foto de cada cena e grava a narração. Você confere e só então gera o vídeo inteiro.</div>`
          : ''
      )
    ),
    html`</div></div></div>`,
    o.livre
      ? ''
      : html`<div class="hint">A IA busca os números só nas fontes liberadas (${nomesFontes}). Ela usa o modelo escolhido lá em cima: o Gemini costuma ir melhor.</div>`,
    html`</div>`,
    V.pedido
      ? html`<button class="btn gh2" data-v="voltaRevisao">↩ Voltar ao roteiro anterior</button>`
      : '',
    html`<div class="vcriar-acao"><button class="btn gh" data-v="montar"${temIA ? '' : ' disabled'}>${o.livre ? html`${ic('editar')} Escrever o roteiro` : html`${ic('busca')} Buscar dados e escrever roteiro`}</button>${temIA ? '' : html`<div class="btn-motivo">${motivoMontar}</div>`}${!cfgPronta && servidor.ok === false ? html`<button class="btn gh2" data-v="recarregarCfg">↻ Tentar de novo</button>` : ''}</div>`
  );
}

/* 🎬 Direção: as skills da pasta videos/ do minhas-skills (a lista guardada; desenhaVideo relê do GitHub) */
function estiloHtml() {
  const o = opcoes(),
    l = listaGuardada().filter(s => s.area === 'videos');
  const itens = [
    { v: '', ic: 'claquete', t: 'Padrão do app', s: 'o jeito padrão do app de escrever o roteiro (gancho, ritmo e cortes)' },
    ...l.map(s => ({ v: s.path, ic: 'livro', t: s.nome, s: s.descricao || '' }))
  ];
  return secao(
    'direcao',
    'Direção do roteiro',
    nomeEstilo(o.estilo),
    juntaHtml(
      escolha('estilo', itens, o.estilo, 'direção'),
      l.length
        ? html`<div class="hint">As skills de direção mudam o jeito de escrever (gancho, ritmo, cortes); o tema muda o visual.</div>`
        : html`<div class="hint">Estilos ficam na pasta videos/ das suas skills (Skill, no Chat livre ou no Código): ex. documentário, TikTok.</div>`,
      botoesSkill('videos')
    )
  );
}

/* ➕ Nova e 🗑 Excluir skill de uma pasta do minhas-skills (videos = direção, remotion = cenas animadas) */
const botoesSkill = (/** @type {string} */ area) =>
  html`<div class="vcs"><button class="vc" data-v="skadd" data-area="${area}">${ic('mais')} Nova skill</button><button class="vc" data-v="skdel" data-area="${area}">${ic('lixo')} Excluir skill</button></div>`;

/* 🎞️ Remotion: as skills da pasta remotion/ do minhas-skills. A escolhida vai junto quando a IA escreve o código de uma cena animada. */
function remotionHtml() {
  const o = opcoes(),
    l = listaGuardada().filter(s => s.area === 'remotion');
  const itens = [
    { v: '', ic: 'filme', t: 'Sem skill', s: 'a IA usa só as regras do app para as animações' },
    ...l.map(s => ({ v: s.path, ic: 'livro', t: s.nome, s: s.descricao || '' }))
  ];
  return juntaHtml(
    html`<div class="hint"><b>Skill do Remotion</b>: um manual seu que a IA segue ao escrever o código das animações (tempo, mola, composição). Fica na pasta remotion/ das suas skills.</div>`,
    escolha('remotion', itens, o.remotion, 'skill do Remotion'),
    l.length
      ? ''
      : html`<div class="hint">Nenhuma skill do Remotion ainda: toque em Nova skill.</div>`,
    botoesSkill('remotion')
  );
}
/** redesenha as duas listas de skills da tela do pedido (depois de criar ou excluir) */
function atualizaSkillsTela() {
  const e = $('#vestilo'),
    r = $('#vremotion');
  if (e) e.innerHTML = estiloHtml();
  if (r) r.innerHTML = remotionHtml();
}

function telaBuscando() {
  const passos = log.length ? log : ['Começando…'];
  return juntaHtml(
    html`<div class="sec"><h3><span class="vgira" aria-hidden="true"></span> Montando o roteiro</h3><p class="hint">${V.o.pedido}</p>`,
    barraEspera(V.t0Busca || 0, 0, passos.length - 1, 0, true),
    html`<ol class="vpassos">${passos.map((m, i) =>
      passoEspera(m, i === passos.length - 1 ? 'faz' : 'ok', i + 1)
    )}</ol>
<p class="hint">Não feche o app nesta etapa: é aqui que a IA escreve e confere o roteiro.</p></div>`,
    html`<button class="btn gh2 cancelar-espera" data-v="cancelaMontar">Cancelar</button>`
  );
}

/* AV-044: rótulo humano do dado. Id interno ("c1") ou rótulo igual ao id não é nome:
   vira "Valor sem nome" e o dado cai no grupo recolhido de internos da revisão. */
const rotuloDado = (/** @type {any} */ d) => {
  const r = String((d && d.rotulo) || '').trim();
  return r && r !== d.id && !/^[a-z]\d+$/i.test(r) ? r : '';
};
function linhaDado(/** @type {any} */ d) {
  const nome = rotuloDado(d) || 'Valor sem nome';
  // sem conferência: só o valor, sem selo nem linha de fonte (não há o que conferir, e "não achei na fonte" seria falso)
  if (V.pedido && V.pedido.semConferencia === true)
    return html`<div class="vd"><div class="vdr"><span>${nome}</span><b>${valorTxt(d)}</b></div></div>`;
  const st = d.manual ? 'manual' : d.calculo != null ? 'conta' : V.ok && V.ok[d.id] ? 'ok' : 'mal';
  const selo =
    st === 'manual'
      ? html`<span class="vs conta">${ic('editar')} informado por você</span> <button class="lk vmini" data-v="tiraManual" data-id="${d.id}">remover</button>`
      : st === 'conta'
        ? html`<span class="vs conta" title="${d.calculo}">calculado dos outros dados</span>`
        : st === 'ok'
          ? html`<span class="vs ok">✓ conferido ${/wikipedia\.org/.test(d.url || '') ? 'na Wikipédia' : 'na fonte'}</span>`
          : html`<span class="vs mal">⚠ sem fonte — confira ou remova</span>`;
  const fonteHtml = d.url
    ? html`<a href="${urlBonita(d.url)}" target="_blank" rel="noopener noreferrer">${d.fonte || 'fonte'}</a>`
    : d.fonte || '';
  return html`<div class="vd"><div class="vdr"><span>${nome}</span><b>${valorTxt(d)}</b></div>
<div class="vdf">${fonteHtml}${fonteHtml ? ' · ' : ''}${d.data || 'sem data'} ${selo}</div></div>`;
}

/* o que aparece na tela além da narração: os eventos da linha do tempo e os itens da lista */
function detalheCena(/** @type {any} */ c, /** @type {any[]} */ dados) {
  const porId = Object.fromEntries(dados.map(d => [d.id, d]));
  if (c.tipo === 'linhaTempo' && Array.isArray(c.eventos))
    return html`<ol class="vev">${c.eventos.map(
      (/** @type {any} */ x) =>
        html`<li><b>${x && porId[x.dado] ? valorTxt(porId[x.dado]) : '?'}</b> ${(x && x.texto) || ''}${marcasNumeros((x && x.texto) || '', dados)}</li>`
    )}</ol>`;
  if (c.tipo === 'animacao')
    return html`<details class="vanim"><summary>Código da animação (${String(c.codigo || '').length} letras)</summary><pre>${String(c.codigo || '')}</pre></details>`;
  if (c.tipo === 'mapa') {
    const ds = (c.dados || []).map((/** @type {string} */ id) => porId[id]).filter(Boolean);
    const uf = ds.length && ds.every(d => d.mun != null) ? ufDoMunicipio(ds[0].mun) : '';
    if (uf)
      return html`<div class="hint">Mapa dos municípios de ${uf} (contorno das malhas do IBGE)</div>`;
  }
  if (c.tipo === 'lista' && Array.isArray(c.itens))
    return html`<ol class="vev">${c.itens.map(
      (/** @type {any} */ t) => html`<li>${String(t)}${marcasNumeros(String(t), dados)}</li>`
    )}</ol>`;
  return '';
}

/* 🖼️ Imagens do próprio usuário: o arquivo é reduzido no aparelho (lado maior 1600 px, JPEG) e fica só na memória (MINHAS);
   a cena guarda só { id, miniatura }. Ao gerar, vira videos/<nome>/fundos/foto-N.jpg com cena.imagem (nome que o GitHub já aceita). */
const MINHAS = /** @type {Map<string, {base64: string, mime: string}>} */ (new Map());
const MINHAS_MAX = 24; // = MAX_CENAS: uma imagem sua por cena, igual ao teto das fotos buscadas
const LADO_MINHA = 1600;
function reduzImagem(/** @type {File} */ arq) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(arq),
      im = new Image();
    im.onload = () => {
      const feito = (/** @type {number} */ lado, /** @type {number} */ q) => {
        const k = Math.min(1, lado / Math.max(im.width, im.height)),
          c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k));
        c.height = Math.max(1, Math.round(im.height * k));
        const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
        x.fillStyle = '#000';
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', q);
      };
      const d = feito(LADO_MINHA, 0.85);
      const m = feito(160, 0.7);
      URL.revokeObjectURL(u);
      res({ base64: d.split(',')[1], mime: 'image/jpeg', miniatura: m });
    };
    im.onerror = () => {
      URL.revokeObjectURL(u);
      rej(Error('Não consegui abrir a imagem ' + arq.name + ' (use JPG, PNG ou WebP).'));
    };
    im.src = u;
  });
}
function escolheArquivoImagem() {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    i.onchange = () => res((i.files && i.files[0]) || null);
    i.oncancel = () => res(null);
    i.click();
  });
}
const minhasEmUso = () =>
  ((V.pedido && V.pedido.cenas) || []).filter((/** @type {any} */ c) => c && c.minhaFoto).length;
/** 🖼️ Sua imagem na cena: miniatura + trocar/tirar. Vale em qualquer opção de Imagens (a sua ganha da foto e da gerada). */
function minhaFotoDaCena(/** @type {any} */ c, /** @type {number} */ i) {
  const m = c.minhaFoto;
  return m
    ? html`<div class="vfoto"><img src="${m.miniatura}" alt="Sua imagem na cena ${i + 1}" loading="lazy"><div class="hint">${ic('imagem')} Sua imagem${MINHAS.has(m.id) ? '' : ' (perdida: reabra o app e escolha de novo)'}</div></div><div class="vcs"><button class="lk vmini" data-v="minhaPoe" data-i="${i}">${ic('imagem')} Trocar minha imagem</button><button class="lk vmini" data-v="minhaTira" data-i="${i}">✖ Tirar</button></div>`
    : html`<div class="vcs"><button class="lk vmini" data-v="minhaPoe" data-i="${i}">${ic('imagem')} Usar minha imagem</button></div>`;
}

/* 📷 foto da cena: miniatura, crédito e trocar/tirar */
/* 📷 Foto de cada cena: a foto atual (com o crédito) e o botão que abre a busca. A busca (V.busca) fica aberta dentro da cena:
   campo de texto que você edita, fonte (Brave é o padrão; Wikimedia, Pixabay e NASA são o fallback), o botão de Safe Search do
   Brave, grade de resultados e "Mais resultados". Se o Brave falhar ou não retornar nada, a busca cai sozinha para o fallback. */
function fotoDaCena(/** @type {any} */ c, /** @type {number} */ i) {
  if (opcoes().imagens !== 'fotos') return '';
  const aberta = V.busca && V.busca.i === i;
  const f = c.foto;
  return juntaHtml(
    f
      ? html`<div class="vfoto"><img src="${f.miniatura || f.url}" alt="${f.titulo || 'Foto da cena'}" loading="lazy"><div class="hint">${ic('camera')} <a href="${f.pagina}" target="_blank" rel="noopener noreferrer">${f.autor}</a>${f.licenca && !/^confira a licença na fonte$/i.test(f.licenca) ? ' · ' + f.licenca : ''} · ${f.fonte || 'Wikimedia Commons'}</div></div>`
      : c.fotoBusca
        ? html`<div class="hint">Sem foto para "${c.fotoBusca}".</div>`
        : '',
    aberta
      ? buscaFotoHtml(i)
      : html`<div class="vcs"><button class="lk vmini" data-v="fotoAbre" data-i="${i}">${f ? html`${ic('busca')} Trocar foto` : html`${ic('busca')} Procurar foto`}</button>${f ? html`<button class="lk vmini" data-v="fotoTira" data-i="${i}">✖ Sem foto</button>` : ''}</div>`
  );
}
function buscaFotoHtml(/** @type {number} */ i) {
  const B = V.busca,
    fontes = fontesFotoLiberadas(),
    atual = (V.pedido && (V.pedido.cenas || [])[i]) || {},
    nomeFonte = (fontes.find(x => x.id === B.fonte) || fontes[0]).nome;
  return html`<div class="vbusca vbusca-foto" role="group" aria-label="Buscar foto para a cena ${i + 1}">
<div class="vbusca-alca" aria-hidden="true" title="Arraste para baixo para fechar"></div>
<div class="vbusca-l"><input type="search" id="vfq" value="${B.termo}" placeholder="Ex.: caju, cashew fruit" aria-label="O que procurar" enterkeyhint="search" autocomplete="off"><button class="btn gh vbusca-b" data-v="fotoBusca">${ic('busca')}</button></div>
<div class="vcs">${fontes.map(x => html`<button class="vc${B.fonte === x.id ? ' on' : ''}" data-v="fotoFonte" data-x="${x.id}" aria-pressed="${B.fonte === x.id}">${x.nome}</button>`)}</div>
${servidor.brave ? html`<div class="vcs"><button class="vc${safeSearchLigado() ? ' on' : ''}" data-v="fotoSafe" aria-pressed="${safeSearchLigado()}">Safe Search: ${safeSearchLigado() ? 'ligado' : 'desligado'}</button></div><div class="hint">Safe Search vale para a busca no Brave (ligado é o padrão; a escolha fica guardada neste aparelho). No Brave dá para usar qualquer imagem dos resultados — confira a licença na página de origem.</div>` : html`<div class="hint">Brave: ponha o segredo BRAVE_API_KEY no Cloudflare para ele ser o motor principal de imagens.</div>`}
${servidor.pixabay ? '' : html`<div class="hint">Pixabay: ponha o segredo PIXABAY_API_KEY no Cloudflare para buscar lá também.</div>`}
<div class="hint">Dica: em inglês costuma achar mais (ex.: "cashew fruit").${B.fonte === 'nasa' ? ' NASA: espaço, planetas, foguetes e a Terra vista de cima.' : ''}</div>
${B.aviso ? html`<div class="hint">${B.aviso}</div>` : ''}
${
  B.carregando && !(B.lista || []).length
    ? html`<p class="hint">⏳ Procurando no ${nomeFonte}…</p>`
    : B.erro
      ? html`<div class="warn">${B.erro}</div>`
      : B.lista
        ? B.lista.length
          ? html`<div class="hint">Resultados do ${nomeFonte}: toque numa foto para usar.</div><div class="vgrade">${B.lista.map(
              (/** @type {any} */ x, /** @type {number} */ k) =>
                html`<button class="vgf${atual.foto && atual.foto.url === x.url ? ' on' : ''}" data-v="fotoEscolhe" data-k="${k}" aria-label="Usar a foto ${x.titulo || k + 1}, de ${x.autor}"><img src="${x.miniatura || x.url}" alt="" loading="lazy"><small>${x.autor}</small></button>`
            )}</div>${B.mais ? html`<button class="btn gh2" data-v="fotoMais"${B.carregando ? ' disabled' : ''}>${B.carregando ? '⏳ Carregando…' : 'Mais resultados'}</button>` : ''}`
          : html`<p class="hint">Nada para "${B.feito || B.termo}" no ${nomeFonte}. Tente outras palavras ou outra fonte.</p>`
        : ''
}
<div class="vcs">${atual.foto ? html`<button class="lk vmini" data-v="fotoTira" data-i="${i}">✖ Sem foto</button>` : ''}<button class="lk vmini" data-v="fotoFecha">Fechar a busca</button></div></div>`;
}
/** Faz a busca aberta (V.busca); mais = true acrescenta a próxima página.
    No Brave (motor principal), se a busca falhar ou não retornar nada na 1ª página, cai sozinha para o fallback
    (Wikimedia, Pixabay, NASA, nessa ordem) e avisa na tela de onde vieram os resultados. */
async function buscaDaCena(mais = false) {
  const B = V.busca;
  if (!B || !B.termo) return;
  const pagina = mais ? (B.pagina || 1) + 1 : 1;
  Object.assign(B, { carregando: true, erro: '' }, mais ? {} : { lista: null, aviso: '' });
  desenhaVideo();
  try {
    let l;
    try {
      l = await buscaFotos(B.termo, B.fonte, pagina, true);
      if (!l.length && B.fonte === 'brave' && !mais) throw Error('sem resultados');
    } catch (e) {
      if (B.fonte !== 'brave' || mais) throw e;
      /* Fallback do Brave: Wikimedia → Pixabay (se houver a chave) → NASA, até uma retornar resultados */
      const nomes = { commons: 'Wikimedia', pixabay: 'Pixabay', nasa: 'NASA' };
      let ultimoErro = e;
      l = [];
      for (const fonte of fontesFotoLiberadas()
        .map(x => x.id)
        .filter(x => x !== 'brave')) {
        try {
          l = await buscaFotos(B.termo, fonte, 1, true);
        } catch (e2) {
          ultimoErro = e2;
          continue;
        }
        if (l.length) {
          B.aviso =
            'O Brave não retornou resultados agora; mostrando ' + nomes[fonte] + ' (fallback).';
          B.fonte = fonte;
          break;
        }
      }
      if (!l.length && ultimoErro && ultimoErro.message !== 'sem resultados') throw ultimoErro;
    }
    if (V.busca !== B) return;
    const vistas = new Set((mais ? B.lista || [] : []).map((/** @type {any} */ x) => x.url));
    /* grade ordenada pelo mesmo ranking da escolha automática (melhores primeiro), sem esconder nenhuma */
    const cenaBusca = (V.pedido && (V.pedido.cenas || [])[B.i]) || {};
    B.lista = ordenarFotos(
      [...(mais ? B.lista || [] : []), ...l.filter((/** @type {any} */ x) => !vistas.has(x.url))],
      [B.termo, cenaBusca.fotoBuscaPt].filter(Boolean),
      { formato: V.pedido && V.pedido.formato }
    );
    B.pagina = pagina;
    B.mais = l.length >= 6;
    B.feito = B.termo;
  } catch (e) {
    if (V.busca !== B) return;
    B.erro = String((e && e.message) || e);
  } finally {
    if (V.busca === B) B.carregando = false;
  }
  desenhaVideo();
  const g = $('#vfq');
  if (g && !mais) g.closest('.vbusca').scrollIntoView({ block: 'nearest' });
}

/* 🔊 Som de ambiente de cada cena: o som atual (▶ ouvir, crédito) e a busca (V.buscaSom) dentro da cena */
let somTocando = /** @type {{a: HTMLAudioElement, url: string}|null} */ (null);
function paraSom() {
  if (!somTocando) return;
  try {
    somTocando.a.pause();
  } catch {}
  somTocando = null;
  document.querySelectorAll('[data-v="somOuve"]').forEach(b => (b.textContent = '▶'));
}
function tocaSom(/** @type {string} */ url, /** @type {HTMLElement} */ b) {
  const mesmo = somTocando && somTocando.url === url;
  paraSom();
  if (mesmo) return;
  const a = new Audio(url);
  a.volume = volumeSom();
  somTocando = { a, url };
  a.onended = paraSom;
  b.textContent = '⏹';
  a.play().catch(e => {
    logErr('ouvir som', e);
    paraSom();
    toast('Não consegui tocar o som aqui.');
  });
}
/** volume da prévia do som: proporcional ao volume escolhido (100% = volume cheio) */
const volumeSom = () => Math.max(0, Math.min(1, opcoes().sonsVolume / 100));
const segTxt = (/** @type {number} */ s) =>
  String(Math.round(s * 10) / 10).replace('.', ',') + ' s';
function somDaCena(/** @type {any} */ c, /** @type {number} */ i) {
  if (opcoes().sons !== 'ia') return '';
  const aberta = V.buscaSom && V.buscaSom.i === i,
    s = c.som;
  /* cena sem som: dá para pôr um, enquanto o vídeo tiver menos de 3 (só em cenas de texto, título e lista) */
  if (!s && !c.somBusca && !aberta) {
    const n = ((V.pedido && V.pedido.cenas) || []).filter(
      (/** @type {any} */ x) => x && x.som
    ).length;
    return n < 3 && ['titulo', 'texto', 'lista', 'linhaTempo'].includes(c.tipo)
      ? html`<div class="vcs"><button class="lk vmini" data-v="somAbre" data-i="${i}">${ic('som')} Pôr som de ambiente</button></div>`
      : '';
  }
  return juntaHtml(
    s
      ? html`<div class="vsom"><button class="vc vsom-p" data-v="somOuve" data-u="${s.url}" aria-label="Ouvir o som ${s.titulo || ''}">▶</button><div class="hint">${ic('som')} <a href="${s.pagina}" target="_blank" rel="noopener noreferrer">${s.titulo || 'som'}</a> · ${s.autor} · ${s.licenca} · Freesound${s.duracao ? ' · ' + segTxt(s.duracao) : ''}</div></div>`
      : c.somBusca
        ? html`<div class="hint">Sem som para "${c.somBusca}".</div>`
        : '',
    aberta
      ? buscaSomHtml(i)
      : html`<div class="vcs"><button class="lk vmini" data-v="somAbre" data-i="${i}">${s ? html`${ic('busca')} Trocar som` : html`${ic('busca')} Procurar som`}</button>${s ? html`<button class="lk vmini" data-v="somTira" data-i="${i}">✖ Sem som</button>` : ''}</div>`
  );
}
function buscaSomHtml(/** @type {number} */ i) {
  const B = V.buscaSom,
    atual = (V.pedido && (V.pedido.cenas || [])[i]) || {};
  return html`<div class="vbusca" role="group" aria-label="Buscar som para a cena ${i + 1}">
<div class="vbusca-l"><input type="search" id="vsq" value="${B.termo}" placeholder="Ex.: rain, ocean waves" aria-label="Que som procurar" enterkeyhint="search" autocomplete="off"><button class="btn gh vbusca-b" data-v="somBusca">${ic('busca')}</button></div>
<div class="hint">Em inglês acha mais (ex.: "heavy rain", "crowd cheering"). Só sons de 1 a 30 s, com licença CC0 ou CC BY.</div>
${
  B.carregando && !(B.lista || []).length
    ? html`<p class="hint">⏳ Procurando no Freesound…</p>`
    : B.erro
      ? html`<div class="warn">${B.erro}</div>`
      : B.lista
        ? B.lista.length
          ? html`<div class="hint">Resultados do Freesound, melhores primeiro: ▶ ouve, toque no nome para usar.</div><div class="vsons">${B.lista.map(
              (/** @type {any} */ x, /** @type {number} */ k) =>
                html`<div class="vsom${atual.som && atual.som.url === x.url ? ' on' : ''}"><button class="vc vsom-p" data-v="somOuve" data-u="${x.url}" aria-label="Ouvir ${x.titulo}">▶</button><button class="vsom-u" data-v="somEscolhe" data-k="${k}"><b>${x.titulo}</b><small>${x.autor} · ${x.licenca} · ${segTxt(x.duracao)}</small></button></div>`
            )}</div>${B.mais ? html`<button class="btn gh2" data-v="somMais"${B.carregando ? ' disabled' : ''}>${B.carregando ? '⏳ Carregando…' : 'Mais resultados'}</button>` : ''}`
          : html`<p class="hint">Nada com licença livre para "${B.feito || B.termo}". Tente outras palavras (em inglês).</p>`
        : ''
}
<div class="vcs">${atual.som ? html`<button class="lk vmini" data-v="somTira" data-i="${i}">✖ Sem som</button>` : ''}<button class="lk vmini" data-v="somFecha">Fechar a busca</button></div></div>`;
}
async function buscaSomDaCena(mais = false) {
  const B = V.buscaSom;
  if (!B || !B.termo) return;
  const pagina = mais ? (B.pagina || 1) + 1 : 1;
  Object.assign(B, { carregando: true, erro: '' }, mais ? {} : { lista: null });
  desenhaVideo();
  try {
    const r = await buscaSons(B.termo, pagina, true);
    if (V.buscaSom !== B) return;
    const vistos = new Set((mais ? B.lista || [] : []).map((/** @type {any} */ x) => x.url));
    /* grade ordenada pelo mesmo ranking da escolha automática (melhores primeiro), sem esconder nenhum */
    const cenaSom = (V.pedido && (V.pedido.cenas || [])[B.i]) || {};
    B.lista = ordenarSons(
      [
        ...(mais ? B.lista || [] : []),
        ...r.sons.filter((/** @type {any} */ x) => !vistos.has(x.url))
      ],
      B.termo,
      { duracaoCena: duracaoEstimadaCena(cenaSom) }
    );
    B.pagina = pagina;
    B.mais = r.mais;
    B.feito = B.termo;
  } catch (e) {
    if (V.buscaSom !== B) return;
    B.erro = String((e && e.message) || e);
  } finally {
    if (V.buscaSom === B) B.carregando = false;
  }
  desenhaVideo();
}

function marcasNumeros(/** @type {string} */ txt, /** @type {any[]} */ dados) {
  const nums = numerosDoTexto(txt);
  if (!nums.length) return '';
  return html`<div class="vns">${nums.map(n =>
    bateComTabela(n, dados)
      ? html`<span class="vs ok">${n.texto} · confere com os dados</span>`
      : html`<span class="vs mal">${n.texto} · ${n.limite ? 'não confere com os dados' : 'sem dado que confira'}</span>`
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
  return html`<div class="sec vform"><h3>${ic('editar')} Informar um dado</h3>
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
  return html`<div class="sec"><h3>${ic('alvo')} Escolha a abertura</h3><p class="hint">A IA propôs ${g.length} começos para o vídeo. Toque no que prende mais a atenção.</p>${g.map(
    (/** @type {any} */ x, /** @type {number} */ i) => {
      const on = c0.titulo === x.titulo && c0.narracao === x.narracao;
      const fora = numerosDoTexto([x.titulo, x.subtitulo, x.narracao].join(' · ')).some(
        n => !bateComTabela(n, dados)
      );
      return html`<button class="vgancho${on ? ' on' : ''}" data-v="gancho" data-i="${i}" aria-pressed="${on}"><b>${on ? html`${ic('check')} ` : ''}${x.titulo || 'Abertura ' + (i + 1)}</b>${
        x.subtitulo ? html`<small>${x.subtitulo}</small>` : ''
      }<span>${ic('chat')} ${x.narracao}</span>${fora ? html`<span class="vs mal">tem número sem dado que confira</span>` : ''}</button>`;
    }
  )}</div>`;
}

/* AV-042/043: revisão como revisão, não como relatório — resumo e estado de aprovação no topo,
   problemas primeiro (com link para a cena/dado), cenas compactas expansíveis e o resto recolhido. */
function telaRevisao() {
  const p = V.pedido || { dados: [], cenas: [] };
  const dados = (p.dados || []).filter((/** @type {any} */ d) => d && typeof d.valor === 'number');
  const cenas = p.cenas || [];
  const erros = V.erros || [];
  const pendente = (V.faltando || []).length && !V.faltaOk;
  const pode = !erros.length && !pendente;
  const o = opcoes();
  const fotos = cenas.filter((/** @type {any} */ c) => c.foto || c.minhaFoto).length;
  const sons = cenas.filter((/** @type {any} */ c) => c.som).length;
  const semFonte = dados.filter(
    (/** @type {any} */ d) => !d.manual && d.calculo == null && !(V.ok && V.ok[d.id])
  ).length;
  /* selo curto: cabe ao lado do título também com o topo encolhido ao rolar; o motivo completo
     fica junto do Aprovar (AV-043), sem repetir “Pronto para gerar” embaixo do botão */
  const estado = pode
    ? html`<span class="vs ok">✓ Pronto para gerar</span>`
    : erros.length
      ? html`<span class="vs mal" title="Estes problemas impedem aprovar">⚠ ${erros.length} problema(s)</span>`
      : html`<span class="vs mal" title="Resolva o aviso “Não achei” para aprovar">⚠ Falta um dado</span>`;
  const resumo = [
    `${cenas.length} cenas`,
    `~${V.o.duracao}s`,
    V.o.formato === 'horizontal' ? 'Horizontal 16:9' : 'Vertical 9:16',
    dados.length ? `${dados.length} dados` : '',
    fotos ? `foto em ${fotos} cena(s)` : '',
    sons ? `som em ${sons} cena(s)` : ''
  ]
    .filter(Boolean)
    .join(' · ');
  /* problema com cena/dado citado vira link para o lugar (AV-043) */
  const alvoProblema = (/** @type {string} */ e) => {
    const m = /cena (\d+)/i.exec(e);
    if (m && cenas[Number(m[1]) - 1]) return 'vcena-' + (Number(m[1]) - 1);
    return /dado|tabela|fonte/i.test(e) ? 'vdados' : '';
  };
  const dadosNomeados = dados.filter(d => rotuloDado(d));
  const dadosInternos = dados.filter(d => !rotuloDado(d));
  const metadados = `voz ${rotuloVoz(o.vozEscolhida)} · trilha ${MUSICA_NOME[o.musica]}${o.musica !== 'nenhuma' ? ' ' + o.musicaVolume + '%' : ''} · legenda ${nomeLegenda(o.legenda)
    .replace(/^\S+\s/, '')
    .toLowerCase()}${o.fundos ? ' · ' + cenas.filter((/** @type {any} */ c) => c.fundo).length + ' imagens de fundo' : ''} · tema ${o.tema === 'ia' ? nomeTema(p.tema || 'escuro') + ' (a IA escolheu)' : nomeTema(o.tema)} · efeitos: ${o.efeitos === 'ia' ? nomeEfeitos(p.efeitos && p.efeitos !== true ? p.efeitos : 'completo') + ' (a IA escolheu)' : nomeEfeitos(o.efeitos)} · transição: ${o.transicao === 'ia' ? 'a IA escolhe' : nomeTransicao(o.transicao)}${o.estilo ? ' · direção ' + nomeEstilo(o.estilo) : ''} · fim: ${resumoFinal(o)}`;
  return juntaHtml(
    html`<div class="sec vrev-topo" id="vrevTopo"><div class="vrev-linha"><h3>${p.titulo || 'Roteiro'}</h3><div class="vrev-estado">${estado}</div></div><div class="hint vrev-resumo">${resumo}</div>${p.livre ? html`<div class="vs conta vrev-livre">${p.semConferencia ? html`${ic('foguete')} Sem conferência` : html`${ic('editar')} Roteiro livre`}${o.avisoIA ? ': o fim do vídeo avisa que o texto foi escrito com IA' : ' (sem aviso de IA no fim)'}</div>` : ''}</div>`,
    erros.length
      ? html`<div class="warn vmal"><b>A conferência achou ${erros.length} problema(s):</b><ul>${erros.map(
          (/** @type {string} */ e) => {
            const alvo = alvoProblema(e);
            return html`<li>${e}${alvo ? html` <button class="lk vmini" data-v="irPara" data-alvo="${alvo}">ver onde</button>` : ''}</li>`;
          }
        )}</ul></div>
<button class="btn ai" data-v="corrigir">${ic('ferramenta')} Corrigir com a IA</button>`
      : '',
    pendente
      ? html`<div class="warn"><b>Não achei nas fontes:</b><ul>${V.faltando.map(
          (/** @type {any} */ f, /** @type {number} */ i) =>
            html`<li>${f.o_que || f}${f.motivo ? html` <span class="wm">(${f.motivo})</span>` : ''} <button class="lk vmini" data-v="manual" data-i="${i}">${ic('editar')} Eu tenho esse dado</button></li>`
        )}</ul>Nada foi inventado. Você pode seguir sem isso, pedir outra busca ou informar o dado (com a fonte).
<div class="vcs"><button class="lk" data-v="faltaOk">Seguir sem isso</button>${p.livre ? '' : html`<button class="lk" data-v="outraFonte">Procurar em outra fonte</button>`}</div></div>`
      : '',
    V.form ? formManual() : '',
    telaGanchos(p, dados),
    html`<div class="sec"><h3>${ic('filme')} Roteiro (${cenas.length} cenas)</h3><p class="hint">Toque numa cena para ver foto, som e detalhes.</p>${cenas.map(
      (/** @type {any} */ c, /** @type {number} */ i) => {
        const aberta =
          (V.busca && V.busca.i === i) ||
          (V.buscaSom && V.buscaSom.i === i) ||
          !!c.minhaFoto ||
          (V.cenasAbertas || []).includes(i);
        const mal = numerosDoTexto(c.narracao || '').some(n => !bateComTabela(n, dados));
        return html`<details class="vcena" id="vcena-${i}"${aberta ? ' open' : ''}><summary><span class="vct">${i + 1} · ${TIPO_NOME[c.tipo] || c.tipo}${c.titulo ? ': ' + c.titulo : ''}${c.texto ? ': ' + c.texto : ''}</span><span class="vcena-narr">${ic('mic')} ${c.narracao || ''}</span><span>${c.foto || c.minhaFoto ? html`<span class="vs conta">com foto</span>` : ''}${c.som ? html`<span class="vs conta">com som</span>` : ''}${mal ? html`<span class="vs mal">número sem dado que confira</span>` : ''}</span></summary><div class="vcena-corpo">${detalheCena(c, dados)}${c.minhaFoto ? '' : fotoDaCena(c, i)}${minhaFotoDaCena(c, i)}${somDaCena(c, i)}${marcasNumeros(c.narracao || '', dados)}${c.fundo ? html`<div class="hint">${ic('imagem')} ${c.fundo}</div>` : ''}${c.transicao ? html`<div class="hint">↪ ${c.transicao}</div>` : ''}</div></details>`;
      }
    )}</div>`,
    html`<details class="sec vdet" id="vdados"${semFonte || dadosInternos.length || dados.some(d => d.manual) ? ' open' : ''}><summary>${ic('grafico')} Dados (${dados.length})${semFonte ? ` · ${semFonte} sem fonte` : ''}</summary><div class="vdet-corpo">${dadosNomeados.length ? dadosNomeados.map(linhaDado) : dados.length ? '' : html`<p class="hint">Nenhum dado.</p>`}${dadosInternos.length ? html`<details class="vdet-in"><summary>Dados internos (${dadosInternos.length})</summary>${dadosInternos.map(linhaDado)}</details>` : ''}
<button class="lk" data-v="manual" data-i="-1">${ic('mais')} Adicionar um dado meu</button></div></details>`,
    p.post
      ? html`<details class="sec vdet"><summary>${ic('anuncio')} Texto para postar</summary><div class="vdet-corpo"><div>${p.post.texto}</div>${marcasNumeros(p.post.texto, dados)}<div class="hint">${(p.post.hashtags || []).join(' ')}</div><div class="hint">O texto e a capa para postar vão junto do vídeo, com as fontes. <small>arquivos post.txt e capa.jpg</small></div></div></details>`
      : '',
    html`<details class="sec vdet"><summary>${ic('ajustes')} Ajustes deste vídeo</summary><div class="vdet-corpo hint">${metadados}</div></details>`,
    html`<button class="btn gh" data-v="aprovar"${pode ? '' : ' disabled'}>${o.storyboard ? html`${ic('check')} Aprovar e ver o storyboard` : html`${ic('check')} Aprovar e gerar o vídeo`}</button>${pode ? '' : html`<div class="btn-motivo">${pendente ? 'Resolva o aviso “Não achei” (no topo) para liberar.' : `Corrija os ${erros.length} problema(s) (no topo) para liberar.`}</div>`}
<button class="btn gh2" data-v="mudar">${ic('editar')} Pedir uma mudança à IA</button>
<button class="btn gh2" data-v="cancelarRevisao">Cancelar</button>`
  );
}

function telaGerando() {
  const sb = V.prefixo === 'storyboard',
    esperado = sb ? 90 : 270,
    passos = (V.passos || []).filter(
      (/** @type {any} */ x) =>
        !/^(Set up|Post |Complete|Run actions\/)/.test(x.nome) && x.conclusao !== 'skipped'
    ),
    feitos = passos.filter((/** @type {any} */ x) => x.status === 'completed').length,
    atual = passos.some((/** @type {any} */ x) => x.status === 'in_progress');
  return juntaHtml(
    html`<div class="sec"><h3><span class="vgira" aria-hidden="true"></span> ${sb ? 'Fazendo o storyboard' : 'Gerando seu vídeo'}</h3><div class="hint">${V.pedido ? V.pedido.titulo : V.nome} · costuma levar ${sb ? '1 a 2' : '3 a 6'} minutos</div>`,
    barraEspera(V.t0 || 0, esperado, feitos, passos.length, atual || !passos.length),
    html`<ol class="vpassos">${
      passos.length
        ? passos.map((/** @type {any} */ x, /** @type {number} */ i) =>
            passoEspera(
              x.nome,
              x.status === 'completed'
                ? x.conclusao === 'success' || x.conclusao === 'skipped'
                  ? 'ok'
                  : 'mal'
                : x.status === 'in_progress'
                  ? 'faz'
                  : 'espera',
              i + 1
            )
          )
        : passoEspera(V.msg || 'Esperando começar…', 'faz', 1)
    }</ol>
<p class="hint">Pode sair desta tela: a geração continua e, ao voltar, o app retoma o acompanhamento.</p>
${V.run ? html`<a class="lk" href="${V.run.url}" target="_blank" rel="noopener noreferrer">Ver no GitHub</a>` : ''}</div>`,
    ocupado
      ? html`<button class="btn gh2 cancelar-espera" data-v="cancelaRun">Cancelar a geração</button>`
      : html`<button class="btn ai" data-v="acompanhar">Continuar acompanhando</button>`
  );
}

/** Texto do post: o da IA (conferido), o aviso do roteiro livre, as fontes e as hashtags (igual ao post.txt do Release) */
function textoDoPost(/** @type {any} */ p) {
  if (!p || !p.post) return ''; // post desligado (Final do vídeo > Post e hashtags)
  const post = p.post || {};
  const fontes = [
    ...new Set(
      (p.dados || [])
        .filter((/** @type {any} */ d) => d && d.calculo == null && (d.url || d.manual))
        .map((/** @type {any} */ d) => String(d.fonte || ''))
        .filter(Boolean)
    )
  ].sort();
  return [
    String(post.texto || p.titulo || '').trim(),
    p.livre && p.avisoIA !== false
      ? fontes.length
        ? '✍️ Texto escrito com IA; só as datas e os números foram conferidos.'
        : '✍️ Texto escrito com IA, sem fonte conferida.'
      : '',
    fontes.length ? 'Fontes: ' + fontes.join('; ') : '',
    (post.hashtags || []).join(' ')
  ]
    .filter(Boolean)
    .join('\n\n');
}
/* 📣 Kit para postar: capa (foto da abertura), texto pronto e as fontes. O pedido do vídeo vem do app (acabou de gerar) ou do repositório. */
let carregandoKit = '';
function kitPostar(/** @type {any} */ r) {
  const capa = arquivo(r, 'capa.jpg'),
    post = arquivo(r, 'post.txt'),
    voz = String(r.tag_name || '').startsWith('voz-');
  if (voz) return '';
  const ped = V.relPedidoTag === r.tag_name ? V.relPedido : null;
  if (!ped && carregandoKit !== r.tag_name) {
    carregandoKit = r.tag_name;
    const it = itemDoRelease(r.tag_name);
    if (it)
      lePedido(it.nome)
        .then(x => {
          if (!V.rel || V.rel.tag_name !== r.tag_name) return;
          V.relPedido = x;
          V.relPedidoTag = r.tag_name;
          guarda();
          if (V.fase === 'pronto') desenhaVideo();
        })
        .catch(e => {
          /* pedido sumiu (pasta apagada) ou sem rede: o kit fica só com a capa e o post.txt, sem "Carregando…" para sempre */
          if (e && e.st !== 404) logErr('kit para postar', e);
          if (!V.rel || V.rel.tag_name !== r.tag_name) return;
          V.relPedido = {};
          V.relPedidoTag = r.tag_name;
          if (V.fase === 'pronto') desenhaVideo();
        });
  }
  const texto = textoDoPost(ped);
  if (!capa && !post && !texto) return '';
  /* sem post no pedido e sem post.txt no Release: a pessoa desligou o post, o kit fica só com a capa */
  const semPost = ped && !ped.post && !post;
  return juntaHtml(
    html`<div class="sec"><h3>${semPost ? html`${ic('imagem')} Capa` : html`${ic('anuncio')} Kit para postar`}</h3>`,
    capa
      ? html`<img class="vcapa" src="${capa.browser_download_url}" alt="Capa do vídeo" loading="lazy">`
      : '',
    texto
      ? html`<textarea class="vpost" id="vpost" readonly rows="7" aria-label="Texto para postar">${texto}</textarea><button class="btn gh2" data-v="copiaPost">${ic('copiar')} Copiar texto do post</button>`
      : ped
        ? post
          ? html`<p class="hint">O texto para postar está logo abaixo.</p>`
          : ''
        : html`<p class="hint">Carregando o texto do post…</p>`,
    html`<div class="varqs">${[
      [capa, 'imagem', 'Capa para postar', 'capa.jpg'],
      [post, 'arquivo', 'Texto para postar', 'post.txt']
    ]
      .filter(([x]) => x)
      .map(
        ([x, icone, t, arq]) =>
          html`<a class="vbx" href="${x.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>${ic(icone)} ${t}</span><small>${arq}</small></a>`
      )}</div></div>`
  );
}

function telaPronto() {
  const r = V.rel;
  if (!r) return html`<p class="em"><b>Nada aqui ainda</b>O vídeo pronto aparece aqui.</p>`;
  const v = arquivo(r, 'video.mp4'),
    a = arquivo(r, 'narracao.mp3'),
    /* trocar só a narração precisa do vídeo sem áudio do Release original (vídeos muito antigos não têm) */
    semAudio = arquivo(r, 'video-sem-audio.mp4');
  const arqs = [
    ['video.mp4', 'video', 'Vídeo com narração'],
    ['video-sem-audio.mp4', 'semSom', 'Vídeo sem áudio'],
    ['narracao.mp3', 'mic', 'Narração do narrador (MP3)'],
    ['trilha.mp3', 'musica', 'Só a trilha (MP3)'],
    ['legendas.srt', 'legenda', 'Legendas (.srt)']
  ]
    .map(([n, icone, t]) => [arquivo(r, n), icone, t])
    .filter(([x]) => x);
  const podeTrocaNarracao = v && semAudio && itemDoRelease(r.tag_name),
    podeOutraVoz = V.pedido && v;
  /* AV-049: resultado em camadas — assistir, postar, arquivos recolhidos, refazer recolhido.
     A narração não se repete: player e baixar moram dentro de Arquivos. */
  return juntaHtml(
    html`<div class="sec"><h3>${ic('check')} ${r.name || 'Pronto'}</h3>`,
    v
      ? html`<video class="vplay" controls playsinline preload="metadata" src="${v.browser_download_url}"></video>`
      : a
        ? html`<audio class="vplay" controls preload="metadata" src="${a.browser_download_url}"></audio>`
        : '',
    html`</div>`,
    kitPostar(r),
    arqs.length
      ? juntaHtml(
          html`<details class="sec vdet"><summary>${ic('pasta')} Arquivos para baixar (${arqs.length})</summary><div class="vdet-corpo">`,
          v && a
            ? html`<div class="vnarr"><b>${ic('mic')} Narração separada</b><audio class="vplay" controls preload="metadata" src="${a.browser_download_url}"></audio><a class="btn gh2" href="${a.browser_download_url}" target="_blank" rel="noopener noreferrer" download>${ic('baixar')} Baixar narração (MP3, ${Math.max(1, Math.round(a.size / 1024))} KB)</a></div>`
            : '',
          html`<div class="varqs">${arqs.map(
            ([x, icone, t]) =>
              html`<a class="vbx" href="${x.browser_download_url}" target="_blank" rel="noopener noreferrer" download><span>${ic(icone)} ${t}</span><small>${Math.max(1, Math.round(x.size / 1024))} KB</small></a>`
          )}</div><a class="lk" href="${r.html_url}" target="_blank" rel="noopener noreferrer">Abrir no GitHub (Release)</a></div></details>`
        )
      : '',
    podeTrocaNarracao || podeOutraVoz
      ? juntaHtml(
          html`<details class="sec vdet"><summary>${ic('atualizar')} Refazer ou trocar a voz</summary><div class="vdet-corpo">`,
          podeTrocaNarracao
            ? juntaHtml(
                html`<button class="btn gh2" data-v="trocaNarracao">${ic('atualizar')} Trocar só a narração</button>`,
                html`<p class="hint">Mesmas cenas, só a voz muda — mais rápido que gerar tudo de novo.</p>`
              )
            : '',
          podeOutraVoz
            ? html`<button class="btn gh2" data-v="trocaVoz">${ic('atualizar')} Gerar de novo com outra voz</button>`
            : '',
          html`</div></details>`
        )
      : '',
    html`<button class="btn ai" data-v="novo">${ic('video')} Novo vídeo</button>`,
    html`<button class="btn gh2 perigo-outline" data-v="apagaRel">${ic('lixo')} Excluir ${r.tag_name && r.tag_name.startsWith('voz-') ? 'esta narração' : 'este vídeo'}</button>`
  );
}

/* 🎞️ Storyboard: uma foto de cada cena + a narração (Release storyboard-*), antes de gastar o render do vídeo inteiro */
function telaStoryboard() {
  const r = V.rel;
  if (!r)
    return html`<p class="em"><b>Nada aqui ainda</b>O storyboard aparece aqui quando for gerado.</p>`;
  const p = V.enviado || V.pedido || { cenas: [] },
    l = storyboardDoRelease(r),
    a = arquivo(r, 'narracao.mp3');
  return juntaHtml(
    html`<div class="sec"><h3>${ic('filme')} Storyboard: ${p.titulo || V.nome}</h3><div class="hint">Uma foto de cada cena (meia resolução, sem a legenda) e a narração. Toque em ▶ para ouvir a narração de uma cena. Se estiver bom, gere o vídeo inteiro (uns 3 a 6 minutos).</div>`,
    a
      ? html`<audio id="vsbAudio" class="vplay" controls preload="metadata" src="${a.browser_download_url}"></audio>`
      : '',
    l.length
      ? html`<div class="vsb">${l.map((/** @type {any} */ q) => {
          const c = q.tipo === 'fontes' ? null : (p.cenas || [])[q.n - 1];
          return html`<div class="vsbq"><img src="${q.url}" alt="Foto da cena ${q.n}" loading="lazy"><div><div class="vct">${q.tipo === 'fontes' ? 'Fim · Fontes' : q.n + ' · ' + (TIPO_NOME[q.tipo] || q.tipo)}</div>${q.aviso ? html`<div class="warn">${ic('teste')} A animação não funcionou e virou texto: ${q.aviso}</div>` : ''}${c ? html`<div class="hint">${ic('chat')} ${c.narracao || ''}</div>` : ''}${a && c ? html`<button class="lk" data-v="sbOuve" data-t="${q.inicio}" data-f="${q.fim}">▶ Ouvir esta cena</button>` : ''}</div></div>`;
        })}</div>`
      : html`<div class="warn">Não achei as fotos deste storyboard.</div>`,
    html`<a class="lk" href="${r.html_url}" target="_blank" rel="noopener noreferrer">Abrir no GitHub</a></div>`,
    html`<button class="btn gh" data-v="sbAprova">${ic('check')} Ficou bom: gerar o vídeo</button>
<button class="btn gh2" data-v="sbMuda">${ic('editar')} Mudar o roteiro</button>
<button class="btn gh2" data-v="recomecar">Recomeçar</button>`
  );
}

function telaErro() {
  return juntaHtml(
    html`<div class="warn vmal"><b>Não deu certo.</b><br>${V.msg || 'Erro desconhecido.'}</div>`,
    V.semDados
      ? html`<div class="sec"><h3>${ic('editar')} Que tal um roteiro livre?</h3><div class="hint">Esse tema não tem números nas fontes públicas (filosofia, história, dicas…). No roteiro livre a IA escreve sem buscar estatísticas, os anos podem ser conferidos na Wikipédia e o vídeo avisa no final que o texto foi escrito com IA.</div></div>
<button class="btn ai" data-v="livreAgora">${ic('editar')} Fazer como roteiro livre</button>`
      : '',
    V.run && !V.rel
      ? html`<button class="btn ${V.pedido ? 'gh2' : 'ai'}" data-v="acompanhar">Continuar acompanhando</button>`
      : '',
    V.run
      ? html`<a class="btn gh2" href="${V.run.url}" target="_blank" rel="noopener noreferrer">Ver o que aconteceu no GitHub</a>`
      : '',
    V.pedido ? html`<button class="btn ai" data-v="voltaRevisao">↩ Voltar ao roteiro</button>` : '',
    /* AV-047: erro nunca apaga a entrada — tentar de novo e voltar mantêm tema e ajustes */
    V.o && V.o.pedido && !V.run
      ? juntaHtml(
          html`<button class="btn gh" data-v="tentarDeNovo">${ic('atualizar')} Tentar de novo</button>`,
          html`<button class="btn gh2" data-v="trocarModelo">Trocar de modelo e tentar</button>`,
          html`<p class="hint">Seu tema e os ajustes ficam como estão: “${V.o.pedido}”</p>`
        )
      : '',
    html`<button class="btn gh2" data-v="recomecar">Recomeçar do zero</button>`
  );
}

const TELAS = {
  pedido: telaPedido,
  buscando: telaBuscando,
  revisao: telaRevisao,
  gerando: telaGerando,
  pronto: telaPronto,
  storyboard: telaStoryboard,
  erro: telaErro
};
const avisoRepo = () =>
  repoAviso
    ? html`<div class="warn">${repoAviso} <button class="lk" data-v="vset">Ajustes do vídeo</button></div>`
    : '';
/* Encolhe o topo fixo da revisão depois de rolar um pouco (e volta ao tamanho cheio no início).
   Histerese para não piscar quando a altura muda na fronteira. */
function ajustaTopoRevisao(/** @type {HTMLElement} */ el) {
  const topo = el.querySelector('#vrevTopo');
  if (!topo) return;
  const compacto = topo.classList.contains('compacto');
  if (!compacto && el.scrollTop > 56) topo.classList.add('compacto');
  else if (compacto && el.scrollTop < 8) topo.classList.remove('compacto');
}
function desenhaVideo() {
  const el = $('#vv');
  if (!el) return;
  if (V.fase === 'buscando' && !ocupado) V.fase = V.pedido ? 'revisao' : 'pedido';
  el.innerHTML = (TELAS[V.fase] || telaPedido)();
  /* topo da revisão encolhe ao rolar para não cobrir as cenas (correção do print do Lucas) */
  if (!el.dataset.revScroll) {
    el.dataset.revScroll = '1';
    el.addEventListener('scroll', () => ajustaTopoRevisao(el), { passive: true });
  }
  ajustaTopoRevisao(el);
  ligaRelogioEspera();
  /* voltou ao app com um vídeo sendo feito (o celular tinha parado a página): volta a acompanhar sozinho */
  if (V.fase === 'gerando' && V.run && !ocupado && servidor.github) setTimeout(continuar, 0);
  if (V.fase === 'pedido' && servidor.github)
    carregaCentral()
      .then(atualizaSkillsTela)
      .catch(() => {});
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
  V.semDados = false;
  V.msg = '';
  V.t0Busca = Date.now();
  V.fase = 'buscando';
  guarda();
  desenhaVideo();
  try {
    V.estiloTxt = '';
    if (V.o.estilo) {
      avisoMontar('Lendo o estilo de direção…');
      try {
        V.estiloTxt = await textoSkill(V.o.estilo);
      } catch (e) {
        toast('Não consegui ler o estilo de direção; sigo no padrão.', 6000);
        logErr('estilo de direção', e);
      }
    }
    V.remotionTxt = '';
    if (V.o.remotion && V.o.animacoes) {
      avisoMontar('Lendo a skill do Remotion…');
      try {
        V.remotionTxt = await textoSkill(V.o.remotion);
      } catch (e) {
        toast('Não consegui ler a skill do Remotion; sigo sem ela.', 6000);
        logErr('skill do Remotion', e);
      }
    }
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
        semDados: !!r.semDados,
        pedido: antigo.pedido
      };
      return;
    }
    V.pedido = r.pedido;
    V.respostas = r.respostas;
    V.faltando = r.faltando;
    V.faltaOk = false;
    V.ganchos = r.ganchos || [];
    V.fotosOp = {};
    V.busca = null;
    V.buscaSom = null;
    await procuraFotos();
    await procuraSons();
    if (parar) {
      V = antigo;
      return;
    }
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

/** Fotos reais (opção 📷): procura no Commons as cenas que ainda não têm foto. Guarda as outras opções para trocar. */
async function procuraSons() {
  if (opcoes().sons !== 'ia' || !V.pedido || !servidor.freesound) return;
  V.pedido = await poeSons(V.pedido, avisoMontar);
}
async function procuraFotos() {
  if (opcoes().imagens !== 'fotos' || !V.pedido) return;
  const r = await poeFotos(V.pedido, avisoMontar);
  V.pedido = r.pedido;
  V.fotosOp = { ...(V.fotosOp || {}), ...r.opcoes };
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
  V.t0Busca = Date.now();
  V.fase = 'buscando';
  desenhaVideo();
  try {
    /* a miniatura da imagem do usuário não vai para a IA; depois volta para a mesma cena (mesmo número, ou mesma narração) */
    const antes = (V.pedido.cenas || []).map((/** @type {any} */ c) => c);
    const semMinhas = {
      ...V.pedido,
      cenas: antes.map((/** @type {any} */ c) => {
        if (!c || !c.minhaFoto) return c;
        const { minhaFoto, ...resto } = c;
        return resto;
      })
    };
    const r = await corrigeRoteiro(
      opcoes(),
      semMinhas,
      V.respostas || [],
      instrucao ? [] : V.erros || [],
      instrucao,
      avisoMontar
    );
    V.pedido = r.pedido;
    const donas = antes.filter((/** @type {any} */ c) => c && c.minhaFoto);
    if (donas.length && Array.isArray(V.pedido.cenas)) {
      let perdeu = 0;
      const novas = [...V.pedido.cenas];
      for (const d of donas) {
        const k = antes.indexOf(d);
        const alvo =
          novas[k] && novas[k].narracao === d.narracao
            ? k
            : novas.findIndex((/** @type {any} */ c) => c && c.narracao === d.narracao);
        if (alvo >= 0 && !novas[alvo].minhaFoto) {
          const { foto, fotoBusca, ...resto } = novas[alvo];
          novas[alvo] = { ...resto, minhaFoto: d.minhaFoto };
        } else {
          perdeu++;
          MINHAS.delete(d.minhaFoto.id);
        }
      }
      V.pedido = { ...V.pedido, cenas: novas };
      if (perdeu)
        toast(
          `${perdeu} imagem(ns) sua(s) saíram porque a IA mudou a cena. Coloque de novo.`,
          8000
        );
    }
    if ((r.ganchos || []).length) V.ganchos = r.ganchos;
    if (r.faltando.length) {
      V.faltando = r.faltando;
      V.faltaOk = false;
    }
    await procuraFotos();
    await procuraSons();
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
  const alvo = pedido.cenas
    .filter((/** @type {any} */ c) => c.fundo && !c.minhaFoto)
    .slice(0, FUNDOS_MAX);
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
      ', ' +
      estiloDoTema(pedido.tema) +
      ', no text' +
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

/* Baixa as fotos das cenas (pelo /api/foto) e grava em fundos/foto-N.jpg, com cena.imagem apontando para ela.
   A cena continua com cena.foto (crédito); a foto vale mais que a imagem gerada da mesma cena, como no GitHub.
   Foto que falhar fica só com o endereço (sem cena.imagem): o GitHub ainda tenta baixar. */
async function comFotos(/** @type {any} */ pedido, /** @type {any[]} */ arquivos) {
  const alvo = pedido.cenas.filter((/** @type {any} */ c) => c.foto && c.foto.url);
  if (!alvo.length) return pedido;
  let k = 0,
    falhas = 0;
  const cenas = [];
  for (const c of pedido.cenas) {
    if (!alvo.includes(c)) {
      cenas.push(c);
      continue;
    }
    k++;
    V.msg = `Baixando foto ${k} de ${alvo.length}…`;
    desenhaVideo();
    try {
      const j = await baixaFoto(c.foto);
      const nome = `foto-${k}.${/png/.test(j.mime || '') ? 'png' : 'jpg'}`;
      arquivos.push({ path: `${pastaDoItem('video', V.nome)}/fundos/${nome}`, base64: j.image });
      cenas.push({ ...c, imagem: nome });
    } catch (e) {
      logErr('foto do vídeo', e);
      falhas++;
      const { imagem, ...resto } = c;
      cenas.push(/^foto-/.test(String(imagem || '')) ? resto : c);
    }
  }
  if (falhas)
    toast(
      `${falhas} foto(s) não baixaram aqui; o GitHub vai tentar de novo na hora do vídeo.`,
      8000
    );
  return { ...pedido, cenas };
}

/* Grava as imagens do próprio usuário em fundos/foto-N.jpg (número livre depois das fotos baixadas) e põe cena.imagem.
   O objeto minhaFoto (só do app) nunca vai para o pedido.json. Imagem perdida (app reaberto) sai da cena. */
async function comMinhas(/** @type {any} */ pedido, /** @type {any[]} */ arquivos) {
  const usados = new Set(
    arquivos
      .map(a => /\/fundos\/foto-(\d{1,2})\.(jpg|png)$/.exec(a.path))
      .filter(Boolean)
      .map(x => Number(/** @type {RegExpExecArray} */ (x)[1]))
  );
  let n = 0,
    perdidas = 0;
  const cenas = [];
  for (const c of pedido.cenas) {
    if (!c.minhaFoto) {
      cenas.push(c);
      continue;
    }
    const { minhaFoto, ...resto } = c;
    const m = MINHAS.get(minhaFoto.id);
    if (!m) {
      perdidas++;
      cenas.push(resto);
      continue;
    }
    do n++;
    while (usados.has(n));
    if (n > 99) {
      cenas.push(resto);
      continue;
    }
    usados.add(n);
    const nome = `foto-${n}.jpg`;
    arquivos.push({ path: `${pastaDoItem('video', V.nome)}/fundos/${nome}`, base64: m.base64 });
    cenas.push({ ...resto, imagem: nome });
  }
  if (perdidas)
    toast(`${perdidas} imagem(ns) sua(s) se perderam ao reabrir o app; escolha de novo.`, 9000);
  return { ...pedido, cenas };
}

/* Baixa os sons de ambiente das cenas (pelo /api/som) e grava em sons/som-N.mp3, com cena.somArquivo. Som que falhar sai da cena. */
async function comSons(/** @type {any} */ pedido, /** @type {any[]} */ arquivos) {
  const alvo = pedido.cenas.filter((/** @type {any} */ c) => c.som && c.som.url);
  if (!alvo.length) return pedido;
  let k = 0,
    falhas = 0,
    motivo = '';
  const cenas = [];
  for (const c of pedido.cenas) {
    const { somArquivo, ...semArquivo } = c;
    if (!alvo.includes(c)) {
      cenas.push(semArquivo);
      continue;
    }
    k++;
    V.msg = `Baixando som ${k} de ${alvo.length}…`;
    desenhaVideo();
    try {
      const j = await baixaSom(c.som.url);
      const nome = `som-${k}.mp3`;
      arquivos.push({ path: `${pastaDoItem('video', V.nome)}/sons/${nome}`, base64: j.audio });
      cenas.push({ ...semArquivo, somArquivo: nome });
    } catch (e) {
      logErr('som do vídeo', e);
      falhas++;
      if (!motivo) motivo = String((e && e.message) || e).slice(0, 120);
      const { som, ...resto } = semArquivo;
      cenas.push(resto);
    }
  }
  if (falhas)
    toast(
      `${falhas} som(ns) de ambiente não baixaram${motivo ? ' (' + motivo + ')' : ''}; essas cenas ficam sem som.`,
      8000
    );
  return { ...pedido, cenas };
}

/* repete = true: mesmo roteiro e mesmas imagens, só troca a voz (reaproveita o nome e a pasta das imagens) */
/* op.modo = 'storyboard': só a foto de cada cena e a narração (o vídeo vem depois, com op.soDispara: o pedido já está gravado) */
async function gerar(
  /** @type {any} */ pedido,
  repete = false,
  prefixo = 'video',
  /** @type {{modo?: string, origem?: string, soDispara?: boolean}} */ op = {}
) {
  if (ocupado) return;
  ocupado = true;
  parar = false;
  V.fase = 'gerando';
  V.prefixo = op.modo === 'storyboard' ? 'storyboard' : prefixo;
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
    if (op.soDispara && V.enviado && V.nome) p = V.enviado;
    else {
      if (repete && V.enviado && V.nome) {
        p = { ...V.enviado, voz: pedido.voz };
        /* a voz nova pode ser Fish (ou voltar para Edge): os campos do provedor trocam junto, senão o
           pedido repetido sairia com a voz antiga */
        if (pedido.provedorVoz === 'fish') {
          p.provedorVoz = 'fish';
          p.vozFish = pedido.vozFish ?? null;
        } else {
          delete p.provedorVoz;
          delete p.vozFish;
        }
      } else {
        /* roteiro mudado depois do storyboard: mesma pasta (o pedido e as imagens são regravados) */
        V.nome = V.reusaNome || nomePedido(pedido.titulo);
        p = await comSons(
          await comMinhas(await comFotos(await comFundos(pedido, arquivos), arquivos), arquivos),
          arquivos
        );
      }
      arquivos.push({
        path: `${pastaDoItem('video', V.nome)}/pedido.json`,
        base64: b64(JSON.stringify(p, null, 2) + '\n')
      });
      V.msg = 'Gravando o pedido no repositório…';
      desenhaVideo();
      await enviaArquivos(V.ramo, arquivos, '🎬 Vídeo: ' + String(p.titulo || V.nome).slice(0, 60));
      V.enviado = p;
    }
    V.reusaNome = '';
    V.msg = 'Pedindo ao GitHub para começar…';
    desenhaVideo();
    const run = await dispara(V.nome, V.ramo, undefined, {
      ...(op.modo ? { modo: op.modo } : {}),
      ...(op.origem ? { origem: op.origem } : {})
    });
    V.run = { id: run.id, numero: run.run_number, url: run.html_url };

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
          '). Se foi na conferência dos números, o roteiro tem número sem dado que confira.';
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
  if (V.prefixo === 'storyboard') {
    V.fase = 'storyboard';
    toast('Storyboard pronto! 🎞️ Confira antes de gerar o vídeo.', 6000);
    return;
  }
  V.relPedido = V.enviado || null;
  V.relPedidoTag = V.rel.tag_name;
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

/* ▶ Testar a trilha: toca um trecho da trilha (amostras/trilha-<estilo>.mp3, gerada pelo mesmo musica.py do meus-videos) com a
   narração do último vídeo, no volume escolhido. É uma prévia aproximada: no vídeo, a trilha abaixa um pouco quando a voz fala. */
const TESTE_SEG = 12;
/** volume do elemento de áudio da trilha: o mesmo ganho do juntar.py (0,6 × %), abaixado quando há voz por cima */
const volumeTeste = (/** @type {number} */ pct, /** @type {boolean} */ comVoz) =>
  Math.max(0, Math.min(1, 0.6 * (pct / 100) * (comVoz ? 0.55 : 1)));
function volumeDoTeste() {
  if (teste) teste.m.volume = volumeTeste(opcoes().musicaVolume, !!teste.v);
}
function paraTeste() {
  if (!teste) return;
  clearTimeout(teste.t);
  for (const a of [teste.m, teste.v])
    if (a)
      try {
        a.pause();
      } catch {}
  teste = null;
  const b = $('#vtesta');
  if (b) b.textContent = '▶ Testar com a voz';
}
/** narração do último vídeo pronto (Release video-*), para tocar junto com a trilha */
let vozDoTeste = /** @type {string|null|undefined} */ (undefined);
async function narracaoParaTeste() {
  if (vozDoTeste !== undefined) return vozDoTeste;
  try {
    const r = (await listaReleases(30)).find(
      (/** @type {any} */ x) =>
        String(x.tag_name).startsWith('video-') && arquivo(x, 'narracao.mp3')
    );
    vozDoTeste = r ? arquivo(r, 'narracao.mp3').browser_download_url : null;
  } catch {
    vozDoTeste = null;
  }
  return vozDoTeste;
}
async function testaTrilha() {
  if (teste) return paraTeste();
  const o = opcoes();
  if (o.musica === 'nenhuma') return;
  const b = $('#vtesta');
  if (b) b.textContent = '⏳ Preparando…';
  const url = servidor.github ? await narracaoParaTeste() : null;
  const m = new Audio('amostras/trilha-' + o.musica + '.mp3'),
    v = url ? new Audio(url) : null;
  teste = { m, v, t: setTimeout(paraTeste, TESTE_SEG * 1000) };
  volumeDoTeste();
  m.onended = paraTeste;
  try {
    await m.play();
    if (v) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
    if (b) b.textContent = '⏹ Parar o teste';
    if (!v) toast('Sem um vídeo pronto para pegar a voz: tocando só a trilha.', 4000);
  } catch (e) {
    logErr('testar trilha', e);
    paraTeste();
    toast('Não consegui tocar a trilha aqui.');
  }
}

async function cliqueVideo(/** @type {Event} */ e) {
  /* cena aberta na mão continua aberta no redesenho (escolher foto/som redesenha a revisão) */
  const sum = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('details.vcena > summary')
  );
  if (sum) {
    const det = /** @type {HTMLDetailsElement} */ (sum.parentElement);
    const i = Number(String(det.id).replace('vcena-', ''));
    const abertas = new Set(V.cenasAbertas || []);
    if (det.open) abertas.delete(i);
    else abertas.add(i);
    V.cenasAbertas = [...abertas];
    guarda();
  }
  const b = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-v]')
  );
  if (!b) return;
  const a = b.dataset.v;
  if (a === 'op') {
    lePedidoTela();
    const g = String(b.dataset.g),
      x = String(b.dataset.x);
    if (g === 'semconf') {
      V.o.livre = true;
      V.o.semConf = true;
      V.o.mostrarFontes = false; // sem fonte conferida, a tela de fontes no fim não faz sentido (dá para religar)
      guarda();
      return desenhaVideo();
    }
    if (g === 'livre') V.o.semConf = false; // escolher "dados" ou "roteiro livre" sai do modo sem conferência
    V.o[g] =
      g === 'duracao'
        ? Number(x)
        : ['fundos', 'livre', 'wiki', 'storyboard', 'animacoes'].includes(g)
          ? x === '1'
          : g === 'legenda' || g === 'efeitos'
            ? x === '0'
              ? false
              : x
            : x;
    if (g === 'voz') V.maisVoz = null; // escolher a voz volta ao nível dos provedores
    if (V.mais === g) V.mais = null;
    if (g === 'musica') paraTeste();
    guarda();
    return desenhaVideo();
  }
  if (a === 'skadd' || a === 'skdel') {
    lePedidoTela();
    const area = String(b.dataset.area || 'videos');
    const fim = () => {
      /* a skill escolhida pode ter sido excluída */
      const vivas = new Set(listaGuardada().map(s => s.path));
      for (const g of ['estilo', 'remotion']) if (V.o[g] && !vivas.has(V.o[g])) V.o[g] = '';
      guarda();
      desenhaVideo();
    };
    if (a === 'skdel') return apagaSkillTela(area, fim);
    await adicionaSkill(area);
    return fim();
  }
  if (a === 'sec') {
    lePedidoTela();
    const id = String(b.dataset.s);
    V.secoes = { ...(V.secoes || {}), [id]: !secAberta(id) };
    if (!V.secoes[id]) delete V.secoes[id];
    if (id === 'voz') V.maisVoz = null; // fechar (ou abrir) a seção Voz volta ao nível dos provedores
    guarda();
    desenhaVideo();
    const h = document.querySelector(`[data-v="sec"][data-s="${id}"]`);
    if (h) /** @type {HTMLElement} */ (h).focus();
    return;
  }
  if (a === 'acabamento') {
    lePedidoTela();
    V.acabamentoAberto = !V.acabamentoAberto;
    guarda();
    desenhaVideo();
    const h = document.querySelector('[data-v="acabamento"]');
    if (h) /** @type {HTMLElement} */ (h).focus();
    return;
  }
  if (a === 'mais') {
    lePedidoTela();
    const g = String(b.dataset.g);
    V.mais = V.mais === g ? null : g;
    if (g === 'voz') V.maisVoz = null; // abrir de novo mostra os provedores
    desenhaVideo();
    const m = document.querySelector(`[data-v="mais"][data-g="${g}"]`);
    if (m) /** @type {HTMLElement} */ (m).focus();
    return;
  }
  if (a === 'vozprov') {
    lePedidoTela();
    V.maisVoz = String(b.dataset.x || '') || null;
    desenhaVideo();
    return;
  }
  if (a === 'tg') {
    lePedidoTela();
    const g = String(b.dataset.g);
    V.o[g] = !(/** @type {any} */ (opcoes())[g]);
    guarda();
    return desenhaVideo();
  }
  if (a === 'testaTrilha') return testaTrilha();
  if (a === 'recarregarCfg') {
    await loadCfg();
    return desenhaVideo();
  }
  if (a === 'montar' || a === 'tentarDeNovo') return montar();
  if (a === 'trocarModelo') {
    /* volta ao pedido com tema e ajustes; o cartão de erro sai da tela (AV-047) */
    V.fase = 'pedido';
    V.msg = '';
    V.semDados = false;
    guarda();
    desenhaVideo();
    toast('Tema mantido. Troque o modelo de IA em Ajustes e toque em escrever o roteiro.', 7000);
    return;
  }
  if (a === 'irPara') {
    const alvo = document.getElementById(String(b.dataset.alvo || ''));
    if (alvo) {
      if (alvo.tagName === 'DETAILS') /** @type {HTMLDetailsElement} */ (alvo).open = true;
      alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }
  if (a === 'livreAgora') {
    V.o.livre = true;
    V.semDados = false;
    guarda();
    return montar();
  }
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
  if (a === 'somOuve') return tocaSom(String(b.dataset.u), b);
  if (a === 'somAbre') {
    const i = Number(b.dataset.i),
      c = ((V.pedido && V.pedido.cenas) || [])[i];
    if (!c) return;
    paraSom();
    V.cenasAbertas = [...new Set([...(V.cenasAbertas || []), i])];
    V.buscaSom = { i, termo: c.somBusca || '', lista: null };
    desenhaVideo();
    if (V.buscaSom.termo) return buscaSomDaCena();
    const q = $('#vsq');
    if (q) q.focus();
    return;
  }
  if (a === 'somFecha') {
    paraSom();
    V.buscaSom = null;
    return desenhaVideo();
  }
  if (a === 'somBusca') {
    const q = $('#vsq');
    if (!V.buscaSom || !q) return;
    V.buscaSom.termo = q.value.trim();
    if (!V.buscaSom.termo) return toast('Escreva o que procurar.');
    paraSom();
    return buscaSomDaCena();
  }
  if (a === 'somMais') return buscaSomDaCena(true);
  if (a === 'somEscolhe' || a === 'somTira') {
    const i = a === 'somTira' ? Number(b.dataset.i) : V.buscaSom ? V.buscaSom.i : -1,
      cenas = [...((V.pedido && V.pedido.cenas) || [])],
      c = cenas[i];
    if (!c || ocupado) return;
    paraSom();
    if (a === 'somTira') {
      const { som, somBusca, ...resto } = c;
      cenas[i] = resto;
    } else {
      const so = (V.buscaSom.lista || [])[Number(b.dataset.k)];
      if (!so) return;
      cenas[i] = { ...c, somBusca: V.buscaSom.feito || V.buscaSom.termo, som: so };
      toast('🔊 ' + so.titulo + ' · ' + so.autor, 3000);
    }
    V.buscaSom = null;
    V.pedido = { ...V.pedido, cenas };
    confere();
    guarda();
    return desenhaVideo();
  }
  if (a === 'minhaPoe') {
    const i = Number(b.dataset.i),
      cenas = [...((V.pedido && V.pedido.cenas) || [])],
      c = cenas[i];
    if (!c || ocupado) return;
    if (!c.minhaFoto && minhasEmUso() >= MINHAS_MAX)
      return toast(`Máximo de ${MINHAS_MAX} imagens suas por vídeo.`);
    const arq = await escolheArquivoImagem();
    if (!arq) return;
    try {
      toast('Preparando a imagem…', 2000);
      const r = await reduzImagem(arq);
      const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (c.minhaFoto) MINHAS.delete(c.minhaFoto.id);
      MINHAS.set(id, { base64: r.base64, mime: r.mime });
      const { foto, fotoBusca, ...resto } = c;
      cenas[i] = { ...resto, minhaFoto: { id, miniatura: r.miniatura } };
      V.busca = null;
      V.pedido = { ...V.pedido, cenas };
      confere();
      guarda();
      desenhaVideo();
    } catch (e) {
      logErr('imagem do usuário', e);
      toast(String((e && e.message) || e), 6000);
    }
    return;
  }
  if (a === 'minhaTira') {
    const i = Number(b.dataset.i),
      cenas = [...((V.pedido && V.pedido.cenas) || [])],
      c = cenas[i];
    if (!c || ocupado) return;
    if (c.minhaFoto) MINHAS.delete(c.minhaFoto.id);
    const { minhaFoto, ...resto } = c;
    cenas[i] = resto;
    V.pedido = { ...V.pedido, cenas };
    confere();
    guarda();
    return desenhaVideo();
  }
  if (a === 'fotoAbre') {
    const i = Number(b.dataset.i),
      c = ((V.pedido && V.pedido.cenas) || [])[i];
    if (!c) return;
    const fontes = fontesFotoLiberadas(),
      daFoto =
        c.foto &&
        { Brave: 'brave', 'Wikimedia Commons': 'commons', Pixabay: 'pixabay', NASA: 'nasa' }[
          c.foto.fonte
        ];
    V.cenasAbertas = [...new Set([...(V.cenasAbertas || []), i])];
    V.busca = {
      i,
      termo: c.fotoBusca || '',
      /* Brave é o motor principal (o padrão da busca); sem a chave dele, a primeira fonte liberada */
      fonte: fontes.some(x => x.id === daFoto) ? daFoto : fontes[0].id,
      lista: null
    };
    desenhaVideo();
    if (V.busca.termo) return buscaDaCena();
    const q = $('#vfq');
    if (q) q.focus();
    return;
  }
  if (a === 'fotoFecha') {
    V.busca = null;
    return desenhaVideo();
  }
  if (a === 'fotoFonte') {
    if (!V.busca) return;
    const q = $('#vfq');
    if (q) V.busca.termo = q.value.trim();
    V.busca.fonte = String(b.dataset.x);
    return buscaDaCena();
  }
  if (a === 'fotoSafe') {
    /* Liga/desliga o Safe Search do Brave e guarda a escolha no aparelho; busca de novo já com o novo ajuste */
    prefs.safeSearch = !safeSearchLigado();
    salvar('pf', prefs);
    const q = $('#vfq');
    if (V.busca && q) V.busca.termo = q.value.trim();
    if (V.busca && V.busca.termo) {
      V.busca.fonte = 'brave';
      return buscaDaCena();
    }
    return desenhaVideo();
  }
  if (a === 'fotoBusca') {
    const q = $('#vfq');
    if (!V.busca || !q) return;
    V.busca.termo = q.value.trim();
    if (!V.busca.termo) return toast('Escreva o que procurar.');
    return buscaDaCena();
  }
  if (a === 'fotoMais') return buscaDaCena(true);
  if (a === 'fotoEscolhe' || a === 'fotoTira') {
    const i = a === 'fotoTira' ? Number(b.dataset.i) : V.busca ? V.busca.i : -1,
      cenas = [...((V.pedido && V.pedido.cenas) || [])],
      c = cenas[i];
    if (!c || ocupado) return;
    if (a === 'fotoTira') {
      const { foto, fotoBusca, ...resto } = c;
      cenas[i] = resto;
    } else {
      const f = (V.busca.lista || [])[Number(b.dataset.k)];
      if (!f) return;
      if (c.minhaFoto) MINHAS.delete(c.minhaFoto.id);
      const { minhaFoto, ...semMinha } = c;
      cenas[i] = { ...semMinha, fotoBusca: V.busca.feito || V.busca.termo, foto: f };
      toast('📷 ' + f.autor + ' · ' + f.fonte, 3000);
    }
    V.busca = null;
    V.pedido = { ...V.pedido, cenas };
    confere();
    guarda();
    return desenhaVideo();
  }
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
    /* "IA decide": o tema e os efeitos que a IA escolheu no roteiro (V.pedido); o resto é o que está na tela agora */
    const p = {
      ...V.pedido,
      voz: o.voz,
      velocidade: o.velocidade,
      musica: o.musica,
      legenda: o.legenda,
      tema: o.tema === 'ia' ? V.pedido.tema || 'escuro' : o.tema,
      efeitos:
        o.efeitos === 'ia'
          ? V.pedido.efeitos && V.pedido.efeitos !== true
            ? V.pedido.efeitos
            : 'completo'
          : o.efeitos,
      falarFontes: o.falarFontes,
      mostrarFontes: o.mostrarFontes
    };
    if (o.musica !== 'nenhuma') p.musicaVolume = o.musicaVolume;
    else delete p.musicaVolume;
    if (p.livre) p.avisoIA = o.avisoIA;
    else delete p.avisoIA;
    if (!o.post) delete p.post;
    /* sons de ambiente desligados depois do roteiro: saem do pedido */
    if (o.sons === 'ia') p.sonsVolume = o.sonsVolume;
    else delete p.sonsVolume;
    if (o.sons !== 'ia')
      p.cenas = (p.cenas || []).map((/** @type {any} */ c) => {
        const { som, somBusca, somArquivo, ...resto } = c;
        return resto;
      });
    return gerar(p, false, 'video', { modo: o.storyboard ? 'storyboard' : 'video' });
  }
  if (a === 'acompanhar') return continuar();
  if (a === 'sbOuve') {
    const au = /** @type {HTMLAudioElement|null} */ ($('#vsbAudio'));
    if (!au) return;
    const fim = Number(b.dataset.f) || 0;
    au.currentTime = Number(b.dataset.t) || 0;
    /* toca só a cena: para sozinho no fim dela */
    au.ontimeupdate = () => {
      if (fim && au.currentTime >= fim) {
        au.pause();
        au.ontimeupdate = null;
      }
    };
    au.play().catch(() => toast('Toque no ▶ do player para ouvir.'));
    return;
  }
  if (a === 'sbAprova') return gerar(V.enviado || V.pedido, false, 'video', { soDispara: true });
  if (a === 'sbMuda') {
    V.reusaNome = V.nome;
    V.fase = 'revisao';
    guarda();
    return desenhaVideo();
  }
  if (a === 'copiaPost') {
    const t = /** @type {HTMLTextAreaElement|null} */ ($('#vpost'));
    try {
      await navigator.clipboard.writeText(t ? t.value : '');
      b.innerHTML = html`${ic('check')} Copiado`;
      setTimeout(() => (b.innerHTML = html`${ic('copiar')} Copiar texto do post`), 1500);
    } catch {
      toast('Não foi possível copiar. Toque e segure no texto para selecionar.');
    }
    return;
  }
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
    const enviado = V.enviado || V.pedido || {},
      atual = vozAtualDe(enviado, opcoes().vozEscolhida);
    sheet(
      'Gerar de novo com qual voz?',
      VOZES_TELA.filter(x => x.v !== atual).map(x => ({ t: rotuloVoz(x.v), s: x.s, v: x.v })),
      (/** @type {any} */ it) => {
        /* troca a escolha inteira (com o prefixo fish: quando for Fish) e gera de novo com o mesmo roteiro */
        V.o.voz = it.v;
        guarda();
        const o = opcoes();
        gerar(pedidoComVoz(V.pedido, o.vozEscolhida), true);
      }
    );
    return;
  }
  if (a === 'trocaNarracao') {
    const it = V.rel ? itemDoRelease(V.rel.tag_name) : null;
    if (!it) {
      toast('Não achei o vídeo original deste Release; gera o vídeo de novo.');
      return;
    }
    const tag = V.rel.tag_name;
    /* o pedido: o da tela (acabou de gerar, ou o kit já carregou), o guardado, ou o do repositório.
       O {} que o kit grava quando o pedido sumiu não vale: nesse caso tenta ler do repositório. */
    let pedido = V.relPedidoTag === tag && V.relPedido && V.relPedido.titulo ? V.relPedido : null;
    if (!pedido && V.nome === it.nome) pedido = V.pedido || V.enviado || null;
    if (!pedido) {
      try {
        pedido = await lePedido(it.nome);
      } catch {
        toast(
          'Não achei o roteiro deste vídeo no repositório — ele pode ter sido apagado; gera o vídeo de novo.'
        );
        return;
      }
    }
    if (!pedido || !pedido.titulo) {
      toast(
        'Não achei o roteiro deste vídeo no repositório — ele pode ter sido apagado; gera o vídeo de novo.'
      );
      return;
    }
    /* guarda para o caminho repete do gerar() e para o botão continuar a aparecer */
    V.nome = it.nome;
    V.pedido = pedido;
    V.enviado = pedido;
    V.relPedido = pedido;
    V.relPedidoTag = tag;
    guarda();
    const atual = vozAtualDe(pedido, opcoes().vozEscolhida);
    sheet(
      'Trocar só a narração — com qual voz?',
      VOZES_TELA.filter(x => x.v !== atual).map(x => ({ t: rotuloVoz(x.v), s: x.s, v: x.v })),
      (/** @type {any} */ escolha) => {
        /* só a narração muda: o motor reutiliza o vídeo sem áudio do Release original, sem redesenhar as cenas */
        V.o.voz = escolha.v;
        guarda();
        const o = opcoes();
        gerar(pedidoComVoz(pedido, o.vozEscolhida), true, 'video', {
          modo: 'trocar-narracao',
          origem: tag
        });
      }
    );
    return;
  }
  if (a === 'cancelarRevisao') {
    /* Cancelar na revisão: descarta só o roteiro; o tema digitado continua na tela de criar */
    if (
      !(await pergunta(
        'Cancelar este roteiro? As cenas são descartadas e nenhum vídeo é gerado. O tema que você digitou continua na tela de criar.',
        { sim: 'Cancelar roteiro', nao: 'Voltar', perigo: 1 }
      ))
    )
      return;
    V = { fase: 'pedido', o: { ...V.o } };
    guarda();
    desenhaVideo();
    const vv = $('#vv');
    if (vv) vv.scrollTop = 0;
    return;
  }
  if (a === 'novo' || a === 'recomecar') {
    if (
      a === 'recomecar' &&
      (V.pedido || (V.o && V.o.pedido)) &&
      !(await pergunta(
        V.pedido
          ? 'Apagar este roteiro e o tema e começar do zero?'
          : 'Apagar o tema digitado e começar do zero?',
        { sim: 'Recomeçar do zero', nao: 'Voltar', perigo: 1 }
      ))
    )
      return;
    /* storyboard que não virou vídeo: apaga o Release dele e a pasta do pedido (se nenhum vídeo usa) */
    const sb = V.fase === 'storyboard' && V.rel,
      nome = V.nome;
    V = { fase: 'pedido', o: { ...V.o, pedido: '' } };
    guarda();
    desenhaVideo();
    if (sb) apagaStoryboard(sb, nome, true).catch(err => logErr('apagar storyboard', err));
    return;
  }
  if (a === 'vset') return abreVideoAba('vset');
}

/* ---------- Excluir (Release + tag + pasta do item) ---------- */
let apagando = false;
/** Pergunta e apaga um vídeo ou narração do GitHub. Devolve true se apagou. b = botão (fica desligado enquanto apaga). */
async function excluiRelease(
  /** @type {any} */ r,
  /** @type {HTMLButtonElement|null} */ b,
  /** @type {{silencioso?: boolean}} */ op = {}
) {
  if (!r || (apagando && !op.silencioso)) return false;
  const it = itemDoRelease(r.tag_name),
    voz = !!it && it.tipo === 'voz';
  if (!it) {
    toast('Esse Release não foi feito pelo app; apague pelo site do GitHub.', 7000);
    return false;
  }
  if (
    !op.silencioso &&
    !(await pergunta(
      `Excluir ${voz ? 'a narração' : 'o vídeo'} "${r.name || r.tag_name}"? Sai do GitHub: o Release com os arquivos (${voz ? 'narração e legendas' : 'vídeo, narração e legendas'}), a tag e a pasta ${pastaDoItem(it.tipo, it.nome)}. Não dá para desfazer.`,
      { sim: 'Excluir', nao: 'Voltar', perigo: 1 }
    ))
  )
    return false;
  apagando = true;
  if (b) b.disabled = true;
  if (!op.silencioso) toast('Apagando…', 20000);
  try {
    const x = await apagaItem(r);
    if (!op.silencioso)
      toast(
        x.pasta === 'mantida'
          ? `Apagado. A pasta continua porque ainda há ${x.outras} outra(s) versão(ões) deste item.`
          : `${voz ? 'Narração apagada' : 'Vídeo apagado'} do GitHub. 🗑`,
        6000
      );
    return true;
  } catch (e) {
    logErr('apagar vídeo/narração', e);
    if (!op.silencioso) toast('Não deu para apagar: ' + String((e && e.message) || e), 9000);
    return false;
  } finally {
    apagando = false;
    if (b) b.disabled = false;
  }
}

/* ---------- Aba Vídeos (Releases) ---------- */
/* AV-064: seleção para apagar vários vídeos de uma vez (padrão único de exclusão) */
let vlSelecionando = false;
const vlMarcados = new Set();
async function desenhaListaVideos() {
  const el = $('#vl');
  el.innerHTML = html`<p class="em">Carregando…</p>`;
  try {
    const rs = (await listaReleases()).filter((/** @type {any} */ r) => /^video-/.test(r.tag_name));
    const marcados = rs.filter((/** @type {any} */ r) => vlMarcados.has(r.tag_name));
    el.innerHTML = rs.length
      ? juntaHtml(
          html`<div class="sel-topo"><span>${rs.length} vídeo(s)${vlSelecionando ? ' · ' + marcados.length + ' marcado(s)' : ''}</span><button class="lk" data-vc="selecionar" aria-pressed="${vlSelecionando}">${vlSelecionando ? 'Cancelar seleção' : 'Selecionar vários'}</button></div>`,
          rs.map((/** @type {any} */ r, /** @type {number} */ i) => {
            const capa = arquivo(r, 'capa.jpg'),
              marcado = vlMarcados.has(r.tag_name);
            return html`<div class="vlrow${marcado ? ' marcado' : ''}"><button class="it" data-vl="${i}"${vlSelecionando ? html` role="checkbox" aria-checked="${marcado}" aria-label="Marcar ${r.name || r.tag_name} para excluir"` : ''}>${vlSelecionando ? html`<span class="sel-check" aria-hidden="true">${marcado ? '✓' : ''}</span>` : ''}${capa ? html`<img class="vlthumb" src="${capa.browser_download_url}" alt="Capa do vídeo ${r.name || r.tag_name}" loading="lazy">` : ''}<span class="vltxt"><span>${ic('video')} ${r.name || r.tag_name}</span><small>${new Date(r.created_at).toLocaleString('pt-BR')} · ${(r.assets || []).length} arquivos</small></span></button>${vlSelecionando ? '' : html`<button class="vdel" data-vdel="${i}" aria-label="Excluir ${r.name || r.tag_name}">${ic('lixo')}</button>`}</div>`;
          }),
          vlSelecionando
            ? html`<div class="sel-barra"><span>${marcados.length} marcado(s)</span><button class="btn gh2 perigo-outline" data-vc="apagaMarcados"${marcados.length ? '' : ' disabled'}>${ic('lixo')} Excluir ${marcados.length || ''} vídeo(s)</button></div>${marcados.length ? '' : html`<div class="btn-motivo">Toque nos vídeos para marcar os que quer excluir.</div>`}`
            : ''
        )
      : html`<div class="em"><b>Nenhum vídeo ainda</b>Crie o primeiro na aba Criar.<button class="btn gh" data-vc="criar">${ic('video')} Criar um vídeo</button></div>`;
    el.onclick = async (/** @type {Event} */ e) => {
      const alvo = /** @type {HTMLElement} */ (e.target);
      if (alvo.closest('[data-vc="ajustes"]')) return abreVideoAba('vset');
      if (alvo.closest('[data-vc="recarrega"]')) return desenhaListaVideos();
      if (alvo.closest('[data-vc="selecionar"]')) {
        vlSelecionando = !vlSelecionando;
        if (!vlSelecionando) vlMarcados.clear();
        return desenhaListaVideos();
      }
      if (alvo.closest('[data-vc="apagaMarcados"]')) {
        const lista = rs.filter((/** @type {any} */ r) => vlMarcados.has(r.tag_name));
        if (!lista.length) return;
        const nomes = lista
          .slice(0, 5)
          .map((/** @type {any} */ r) => '“' + (r.name || r.tag_name) + '”')
          .join(', ');
        if (
          !(await pergunta(
            `Excluir ${lista.length} vídeo(s) do GitHub? ${nomes}${lista.length > 5 ? ' e mais ' + (lista.length - 5) : ''}. Saem os arquivos, as tags e as pastas. Não dá para desfazer.`,
            { sim: 'Excluir ' + lista.length, nao: 'Voltar', perigo: 1 }
          ))
        )
          return;
        toast('Apagando ' + lista.length + ' vídeo(s)…', 60000);
        let ok = 0;
        for (const r of lista) if (await excluiRelease(r, null, { silencioso: true })) ok++;
        vlMarcados.clear();
        vlSelecionando = false;
        toast(
          ok === lista.length
            ? ok + ' vídeo(s) apagado(s) do GitHub. 🗑'
            : ok + ' de ' + lista.length + ' apagado(s); o resto continua na lista.',
          7000
        );
        return desenhaListaVideos();
      }
      if (alvo.closest('[data-vc]')) return abreVideoAba('video');
      const del = /** @type {HTMLButtonElement|null} */ (alvo.closest('[data-vdel]'));
      if (del) {
        if (await excluiRelease(rs[Number(del.dataset.vdel)], del)) desenhaListaVideos();
        return;
      }
      const b = /** @type {HTMLElement|null} */ (alvo.closest('[data-vl]'));
      if (!b) return;
      const r = rs[Number(b.dataset.vl)];
      if (vlSelecionando) {
        vlMarcados.has(r.tag_name) ? vlMarcados.delete(r.tag_name) : vlMarcados.add(r.tag_name);
        return desenhaListaVideos();
      }
      V = { ...V, fase: 'pronto', rel: r, pedido: null };
      guarda();
      abreVideoAba('video');
    };
  } catch (e) {
    /* AV-060: erro em linguagem de uso, com saída — nada de "GitHub: Not Found" cru */
    const bruto = String((e && e.message) || e);
    const naoAchou = /not found|404/i.test(bruto);
    el.innerHTML = html`<div class="em"><b>${naoAchou ? 'Não achei o repositório dos vídeos' : 'Não consegui carregar os vídeos'}</b>${naoAchou ? 'Ele pode ainda não existir, ou o nome nos Ajustes do vídeo está diferente. Confira o repositório (dono/nome) e tente de novo.' : 'Confira a conexão e tente de novo.'}<button class="btn gh" data-vc="recarrega">${ic('atualizar')} Tentar de novo</button><button class="btn gh2" data-vc="ajustes">${ic('ajustes')} Abrir Ajustes do vídeo</button><div class="hint">${bruto}</div></div>`;
    el.onclick = (/** @type {Event} */ ev) => {
      const alvo = /** @type {HTMLElement} */ (ev.target);
      if (alvo.closest('[data-vc="ajustes"]')) return abreVideoAba('vset');
      if (alvo.closest('[data-vc="recarrega"]')) return desenhaListaVideos();
    };
  }
}

/* ---------- Aba Fontes ---------- */
let formFonte = /** @type {any} */ (null);
function desenhaFontes() {
  const extras = fontesTodas().filter(f => f.extra);
  const faltam = extras.filter(f => !hostLiberado(f.host)).map(f => f.host);
  const campo = (
    /** @type {string} */ id,
    /** @type {string} */ rotulo,
    /** @type {string} */ ph,
    /** @type {string} */ v
  ) =>
    html`<label for="${id}">${rotulo}</label><input type="text" id="${id}" placeholder="${ph}" value="${v || ''}" autocomplete="off" autocapitalize="off" spellcheck="false">`;
  $('#vf').innerHTML = juntaHtml(
    html`<p class="hint">A IA só pode buscar números nestas fontes. O app confere se cada valor aparece mesmo na resposta da fonte, e o vídeo mostra todas as fontes no final.</p>`,
    formFonte
      ? html`<div class="sec vform"><h3>${ic('mais')} ${formFonte.id ? 'Editar fonte' : 'Adicionar fonte'}</h3>
${campo('ffN', 'Nome', 'Ex.: Prefeitura de São Paulo · dados abertos', formFonte.nome)}
${campo('ffH', 'Domínio (ou um endereço do site)', 'Ex.: dados.prefeitura.sp.gov.br', formFonte.host)}
${campo('ffO', 'O que tem lá', 'Ex.: ônibus, escolas e saúde da cidade, em JSON', formFonte.oque)}
${campo('ffE', 'Exemplo de endereço que devolve dados (https)', 'https://…', formFonte.exemplo)}
<p class="hint">A fonte precisa responder sem chave (pública). Ela entra no catálogo da IA quando o domínio estiver liberado no Cloudflare (veja abaixo).</p>
<div class="vcs"><button class="btn gh" data-vf="salva">Salvar fonte</button><button class="btn gh2" data-vf="cancela">Cancelar</button></div></div>`
      : html`<button class="btn gh2" data-vf="nova">${ic('mais')} Adicionar fonte</button>`,
    faltam.length
      ? html`<div class="warn"><b>Falta liberar no Cloudflare:</b> ${faltam.join(', ')}<br>No Cloudflare: <i>Workers e Pages → o projeto do app → Configurações → Variáveis e segredos → Adicionar</i>, nome <code>DADOS_HOSTS</code>, valor <code>${[
          ...(servidor.dadosHosts || []).filter(x => x),
          ...faltam
        ].join(
          ', '
        )}</code> (tipo Texto). Depois faça um novo deploy (ou rode a aba Actions do app). Até lá, a IA não vê essas fontes.
<div class="vcs"><button class="lk" data-vf="copiaHosts" data-x="${[...(servidor.dadosHosts || []), ...faltam].join(', ')}">${ic('copiar')} Copiar o valor</button></div></div>`
      : '',
    extras.map(
      f => html`<div class="sec"><div class="vdr"><h3>${ic('livro')} ${f.nome}</h3><span><button class="lk" data-vf="edita" data-id="${f.id}" aria-label="Editar a fonte ${f.nome}">${ic('editar')}</button><button class="vdel" data-vf="apaga" data-id="${f.id}" aria-label="Apagar a fonte ${f.nome}">${ic('lixo')}</button></span></div><div>${f.oque}</div>
<div class="hint">${hostLiberado(f.host) ? html`<span class="vs ok">✓ liberada</span>` : html`<span class="vs mal">⚠ falta liberar o domínio</span>`}</div>
<details><summary>Detalhes da fonte</summary><div class="hint">Domínio: <code>${f.host}</code></div>${
        f.exemplos.length ? html`<div class="hint">Exemplo: <code>${f.exemplos[0][1]}</code></div>` : ''
      }</details></div>`
    ),
    FONTES.map(
      f => html`<div class="sec"><h3>${ic('livro')} ${f.nome}</h3><div>${f.oque}</div>
<details><summary>Detalhes da fonte</summary><div class="hint">Domínio: <code>${f.host}</code> · Licença: ${f.licenca}</div>${f.exemplos.map(([o, u]) => html`<div class="hint"><b>${o}</b><br><code>${u}</code></div>`)}${f.dicas ? html`<div class="hint">${f.dicas}</div>` : ''}</details></div>`
    )
  );
  $('#vf').onclick = cliqueFontes;
}

async function cliqueFontes(/** @type {Event} */ e) {
  const b = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-vf]')
  );
  if (!b) return;
  const a = b.dataset.vf;
  const le = (/** @type {string} */ id) => String(($(id) || { value: '' }).value || '').trim();
  if (a === 'nova') formFonte = { nome: '', host: '', oque: '', exemplo: '' };
  else if (a === 'cancela') formFonte = null;
  else if (a === 'edita')
    formFonte = { ...(fontesExtras().find(x => x.id === b.dataset.id) || {}) };
  else if (a === 'apaga') {
    const f = fontesExtras().find(x => x.id === b.dataset.id);
    if (
      !f ||
      !(await pergunta(`Apagar a fonte "${f.nome}" do catálogo?`, { sim: 'Apagar', perigo: 1 }))
    )
      return;
    apagaFonteExtra(f.id);
  } else if (a === 'copiaHosts') {
    try {
      await navigator.clipboard.writeText(String(b.dataset.x || ''));
      toast('Copiado. Cole no valor do DADOS_HOSTS.');
    } catch {
      toast('Não foi possível copiar.');
    }
    return;
  } else if (a === 'salva') {
    const f = {
      id: (formFonte && formFonte.id) || 'f' + Date.now().toString(36),
      nome: le('#ffN'),
      host: dominioDe(le('#ffH')),
      oque: le('#ffO'),
      exemplo: le('#ffE')
    };
    formFonte = { ...f, host: le('#ffH') };
    if (!f.nome) return toast('Dê um nome à fonte.');
    if (!f.host) return toast('O domínio não parece válido (ex.: dados.exemplo.gov.br).');
    if (HOSTS_FIXOS.includes(f.host)) return toast('Esse domínio já é uma fonte liberada.');
    if (f.exemplo && dominioDe(f.exemplo) !== f.host)
      return toast('O exemplo precisa ser um endereço https do mesmo domínio (' + f.host + ').');
    if (f.exemplo && !/^https:\/\//.test(f.exemplo))
      return toast('O exemplo precisa começar com https://');
    salvaFonteExtra(f);
    formFonte = null;
    toast(
      hostLiberado(f.host)
        ? 'Fonte salva: a IA já pode usar.'
        : 'Fonte salva. Falta liberar o domínio no Cloudflare (DADOS_HOSTS).',
      7000
    );
  }
  desenhaFontes();
}

/* ---------- Ajustes do vídeo e da mídia ---------- */
/* AV-062: voz padrão com o mesmo seletor em dois níveis do Criar/Mídia (provedor → vozes) */
let ajustesVozAberto = false;
let ajustesVozProv = /** @type {string|null} */ (null);
async function desenhaAjustesVideo() {
  const r = (await repoVideos().catch(() => '')) || '';
  const vel = prefs.vVel || '+0%';
  $('#vs').innerHTML =
    html`<div class="aj-top"><h2>Ajustes <small class="aj-ver">${versaoTxt()}</small></h2><button class="aj-lk" data-a="reload" aria-label="Atualizar o app (carrega a versão nova)">↻ Atualizar app</button></div>
<div class="sec"><h3>${ic('pasta')} Repositório dos vídeos</h3>
<input type="text" id="vrepo" aria-label="Repositório dos vídeos (dono/nome)" value="${prefs.vRepo || r}" placeholder="dono/meus-videos" autocapitalize="off" autocomplete="off" spellcheck="false">
<div class="vcs"><button class="lk" data-vs="salvaRepo">Salvar</button><button class="lk" data-vs="confere">Conferir</button></div>
<div class="hint" id="vrepoSt">Público: o GitHub Actions é grátis e sem limite. Nenhuma chave fica lá.</div></div>
<div class="sec"><h3>${ic('mic')} Voz padrão</h3>${(() => {
      const atual = prefs.vVoz || VOZ_PADRAO;
      return juntaHtml(
        html`<div class="vcs vesc"><button class="vc on" data-vs="voz" data-x="${atual}" aria-pressed="true">${rotuloVoz(atual)}</button><button class="vc vmais${ajustesVozAberto ? ' on' : ''}" data-vs="vozmais" aria-expanded="${ajustesVozAberto}" aria-label="${(ajustesVozAberto ? 'Fechar as opções de ' : 'Mais opções de ') + 'voz'}">${ajustesVozAberto ? '✕ Fechar opções' : '＋ Mais opções'}</button></div>`,
        !ajustesVozAberto
          ? ''
          : !ajustesVozProv
            ? html`<div class="vopc">${PROVEDORES_VOZ.map(
                pr =>
                  html`<button class="vc vcard" data-vs="vozprov" data-x="${pr.id}" aria-pressed="false"><b>${pr.t}</b><small>${vozesDoProvedor(pr.id).length} vozes${provedorDe(atual) === pr.id ? ' · atual: ' + rotuloVoz(atual) : ''}</small></button>`
              )}</div>`
            : juntaHtml(
                html`<div class="vcs">${vozesDoProvedor(ajustesVozProv).map(
                  x =>
                    html`<button class="vc${atual === x.v ? ' on' : ''}" data-vs="voz" data-x="${x.v}" aria-pressed="${atual === x.v}">${rotuloVoz(x.v)}</button>`
                )}</div>`,
                html`<button class="lk" data-vs="vozprov" data-x="">← Provedores</button>`
              )
      );
    })()}
<label>Velocidade da fala</label><div class="vcs">${['-10%', '+0%', '+10%', '+20%'].map(
      x =>
        html`<button class="vc${vel === x ? ' on' : ''}" data-vs="vel" data-x="${x}" aria-pressed="${vel === x}">${x === '+0%' ? 'Normal' : x}</button>`
    )}</div></div>
<div class="sec"><h3>${ic('claquete')} Meus Cinematic</h3>
<div class="hint">A direção cinematográfica usa a IA escolhida nos Ajustes gerais e renderiza no seu repositório <code>meus-cinematic</code>. O rascunho do roteiro fica guardado neste aparelho até você descartar ou renderizar, na tela de criar do modo.</div></div>
<button class="btn gh2" data-vs="gerais">${ic('ajustes')} Ajustes gerais do app (IAs, senha, GitHub)</button>`;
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
    $('#vrepoSt').textContent = (c.ok ? '✓ ' : '⚠ ') + c.msg;
    repoAviso = c.ok ? '' : c.msg;
    return;
  }
  if (a === 'vozmais') {
    ajustesVozAberto = !ajustesVozAberto;
    ajustesVozProv = null;
    return desenhaAjustesVideo();
  }
  if (a === 'vozprov') {
    ajustesVozProv = String(b.dataset.x || '') || null;
    return desenhaAjustesVideo();
  }
  if (a === 'voz' || a === 'vel') {
    if (a === 'voz') {
      ajustesVozAberto = false;
      ajustesVozProv = null;
    }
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
/* Busca de fotos é uma folha embaixo da tela: arrastar a alça para baixo fecha (a rolagem dos resultados fica dentro dela) */
let arrastoBusca = null;
$('#vv').addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => {
  const alca = /** @type {HTMLElement|null} */ (
    /** @type {HTMLElement} */ (e.target).closest('.vbusca-alca')
  );
  if (!alca) return;
  const folha = /** @type {HTMLElement} */ (alca.closest('.vbusca-foto'));
  arrastoBusca = { id: e.pointerId, y0: e.clientY, folha };
  folha.style.transition = 'none';
  alca.setPointerCapture(e.pointerId);
});
$('#vv').addEventListener('pointermove', (/** @type {PointerEvent} */ e) => {
  if (!arrastoBusca || e.pointerId !== arrastoBusca.id) return;
  const dy = Math.max(0, e.clientY - arrastoBusca.y0);
  arrastoBusca.folha.style.transform = `translateY(${dy}px)`;
});
const soltaBusca = (/** @type {PointerEvent} */ e) => {
  if (!arrastoBusca || e.pointerId !== arrastoBusca.id) return;
  const dy = e.clientY - arrastoBusca.y0,
    folha = arrastoBusca.folha;
  arrastoBusca = null;
  folha.style.transition = '';
  folha.style.transform = '';
  if (dy > 70) {
    V.busca = null;
    desenhaVideo();
  }
};
$('#vv').addEventListener('pointerup', soltaBusca);
$('#vv').addEventListener('pointercancel', soltaBusca);
/* Miniatura que falha ao carregar (site de origem fora do ar etc.) some da grade sem travar a busca nem a escolha */
$('#vv').addEventListener(
  'error',
  (/** @type {Event} */ e) => {
    const img = /** @type {HTMLImageElement} */ (e.target);
    if (img && img.tagName === 'IMG' && img.closest('.vgrade, .vfoto')) img.style.display = 'none';
  },
  true
);
$('#vs').addEventListener('click', cliqueAjustesVideo);
$('#vlr').onclick = desenhaListaVideos;
/* Enter no campo da busca de fotos = buscar */
$('#vv').addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
  const alvo = /** @type {HTMLInputElement} */ (e.target);
  if (e.key === 'Escape' && V.busca) {
    V.busca = null;
    return desenhaVideo();
  }
  if ((alvo.id !== 'vfq' && alvo.id !== 'vsq') || e.key !== 'Enter') return;
  e.preventDefault();
  const b = /** @type {HTMLElement|null} */ (
    $(alvo.id === 'vsq' ? '[data-v="somBusca"]' : '[data-v="fotoBusca"]')
  );
  if (b) b.click();
});
$('#vv').addEventListener('input', (/** @type {Event} */ e) => {
  const alvo = /** @type {HTMLInputElement} */ (e.target);
  if (alvo.id === 'vped') {
    lePedidoTela();
    guarda();
  } else if (alvo.id === 'vsvol') {
    V.o.sonsVolume = Math.max(0, Math.min(100, Math.round(Number(alvo.value) / 5) * 5));
    const t = $('#vsvolT'),
      r = document.querySelector('[data-s="sons"] .vsec-r');
    if (t) t.textContent = V.o.sonsVolume + '%';
    if (r) r.textContent = 'IA escolhe · ' + V.o.sonsVolume + '%';
    if (somTocando) somTocando.a.volume = volumeSom();
    guarda();
  } else if (alvo.id === 'vvol') {
    /* o volume muda sem redesenhar (o dedo continua no controle) */
    V.o.musicaVolume = Math.max(0, Math.min(100, Math.round(Number(alvo.value) / 5) * 5));
    const t = $('#vvolT'),
      r = document.querySelector('[data-s="volume"] .vsec-r');
    if (t) t.textContent = V.o.musicaVolume + '%';
    if (r) r.textContent = V.o.musicaVolume + '%';
    volumeDoTeste();
    guarda();
  }
});
/* se o app foi fechado no meio da geração, a tela oferece "Continuar acompanhando" */
if (V.fase === 'gerando' && !V.run) V.fase = V.pedido ? 'revisao' : 'pedido';

/** para os testes */
const _video = { get: () => V, set: (/** @type {any} */ x) => (V = x), esc };

export {
  excluiRelease,
  barraEspera,
  ligaRelogioEspera,
  desenhaVideo,
  VOZ_PADRAO,
  VOZES_TELA,
  PROVEDORES_VOZ,
  provedorDe,
  seloVoz,
  rotuloVoz,
  vozesDoProvedor,
  vozFishDe,
  vozEdgeFallback,
  escolhaVoz,
  vozAtualDe,
  pedidoComVoz,
  opcoes,
  desenhaAbaVideo,
  desenhaListaVideos,
  desenhaFontes,
  desenhaAjustesVideo,
  NOMES_VOZ,
  linhaDado,
  rotuloDado,
  _video
};
