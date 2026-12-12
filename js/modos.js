/* Modos do app, na ordem da folha de modos e do guia: Chat livre, Código (repositório), Vídeo, Mídia,
   Meus Cinematic e Repositórios. A ordem da lista não muda a abertura: sem modo salvo, abre no Código.
   O botão quadrado no começo do cabeçalho troca o modo. Cada modo tem o próprio menu de baixo (nav button[data-m])
   e o body ganha data-modo, que o CSS usa para mostrar só os botões do modo. */
import { $, carregar, estado, ganchos, html, prefs, salvar, servidor, toast } from './base.js';
import { setFree } from './repos-menu.js';
import { abreAba } from './cabecalho-abas.js';
import { sheet } from './sheet.js';
import { desenhaAbaVideo } from './video.js';
import { desenhaGaleria, desenhaMidia } from './midia.js';
import { repoVideos } from './video-github.js';
import { desenhaCinematic } from './cinematic.js';
import { desenhaRepositorios } from './repositorios.js';
import { ic } from './icones.js';

const MODOS = {
  livre: {
    ic: 'chat',
    n: 'Chat livre',
    s: 'Converse sem repositório e crie páginas e jogos na prévia.',
    aba: 'chat'
  },
  codigo: {
    ic: 'console',
    n: 'Código',
    s: 'Trabalhe num repositório do GitHub: peça mudanças, revise, faça commit e PR.',
    aba: 'chat'
  },
  video: {
    ic: 'video',
    n: 'Vídeo',
    s: 'Vídeos curtos com dados conferidos, roteiro, imagens e narração.',
    aba: 'video'
  },
  midia: {
    ic: 'imagem',
    n: 'Mídia',
    s: 'Gere imagens e narrações e veja tudo na Galeria.',
    aba: 'midia'
  },
  cinematic: {
    ic: 'claquete',
    n: 'Meus Cinematic',
    s: 'Direção cinematográfica com IA: cenas e movimento de câmera, sem conferência de dados.',
    aba: 'cinematic'
  },
  repositorios: {
    ic: 'repositorios',
    n: 'Repositórios',
    s: 'Crie um repositório inteiro de um ZIP, abra um no Código ou apague os que não usa mais.',
    aba: 'repositorios'
  }
};
/** @type {'codigo'|'livre'|'video'|'midia'|'cinematic'|'repositorios'} */
let modo = carregar('modo', 'codigo');
if (!(modo in MODOS)) modo = 'codigo';
/* o Chat livre antigo (estado.free) continua valendo: quem estava nele abre no modo livre */
if ((modo === 'codigo' || modo === 'livre') && estado.free !== (modo === 'livre'))
  modo = estado.free ? 'livre' : 'codigo';

const modoAtual = () => modo;
/* modos em que o cabeçalho mostra o modo (e tocar nele abre o seletor de modos, não a lista de branches) */
const ehCriacao = () =>
  modo === 'video' || modo === 'midia' || modo === 'cinematic' || modo === 'repositorios';

function aplica() {
  document.body.dataset.modo = modo;
  const m = MODOS[modo];
  const b = $('#modoBtn');
  b.setAttribute('aria-label', 'Trocar o modo. Agora: ' + m.n);
  cabecalhoModo();
}

/* No Vídeo e na Mídia, o botão grande do cabeçalho mostra o modo e o repositório dos vídeos.
   Quando a configuração do servidor chega (ou muda), redesenha a aba aberta: os botões dependem dela. */
let config = '';
function cabecalhoModo() {
  if (!ehCriacao()) return;
  if (modo === 'repositorios') {
    $('#repoT').textContent = 'Repositórios';
    $('#brT').textContent = estado.repo ? 'ativo: ' + estado.repo.split('/')[1] : 'nenhum ativo';
    $('#repoBtn').title = estado.repo ? 'Repositório ativo: ' + estado.repo : '';
    $('#repoBtn').setAttribute('aria-label', 'Trocar o modo. Agora: Repositórios');
    const c = [servidor.ok, servidor.locked, servidor.github].join();
    if (c !== config) {
      config = c;
      desenhaRepositorios();
    }
    return;
  }
  if (modo === 'cinematic') {
    $('#repoT').textContent = 'Meus Cinematic';
    $('#brT').textContent = 'direção com IA';
    $('#repoBtn').setAttribute('aria-label', 'Trocar o modo. Agora: Meus Cinematic');
    return;
  }
  const c = [
    servidor.ok,
    servidor.locked,
    servidor.github,
    servidor.ai[prefs.prov],
    servidor.image
  ].join();
  if (c !== config) {
    config = c;
    const aberta = document.querySelector('.view.on');
    if (aberta) ganchos.abaAberta(aberta.id.slice(2));
  }
  $('#repoT').textContent = MODOS[modo].n;
  $('#brT').textContent = '…';
  $('#repoBtn').setAttribute('aria-label', 'Trocar o modo. Agora: ' + MODOS[modo].n);
  repoVideos()
    .then(r => {
      if (ehCriacao()) {
        $('#brT').textContent = r ? r.split('/')[1] || r : 'sem repositório';
        $('#repoBtn').title = r || '';
      }
    })
    .catch(() => {});
}

function trocaModo(/** @type {string} */ novo) {
  if (!(novo in MODOS)) return;
  if (estado.busy) return toast('Espere a IA terminar antes de trocar de modo.');
  const antes = modo;
  modo = /** @type {any} */ (novo);
  salvar('modo', modo);
  if (novo === 'codigo' && estado.free) setFree(false);
  else if (novo === 'livre' && !estado.free) setFree(true);
  else if (antes !== novo && (novo === 'codigo' || novo === 'livre')) ganchos.desenhaCabecalho();
  aplica();
  if (novo === 'codigo' || novo === 'livre') ganchos.desenhaCabecalho();
  abreAba(MODOS[modo].aba);
  /* AV-005: trocar de modo não precisa de toast — o cabeçalho e a tela já mostram. */
}

function abreModos() {
  sheet(
    'Modos',
    Object.entries(MODOS).map(([k, m]) => ({
      t: m.n,
      s: m.s,
      ic: ic(m.ic),
      sel: k === modo,
      cor: k,
      k
    })),
    (/** @type {any} */ it) => trocaModo(it.k)
  );
}

/* Desenha o conteúdo das abas novas quando são abertas */
ganchos.abaAberta = (/** @type {string} */ n) => {
  if (n === 'repositorios') desenhaRepositorios();
  else if (
    n === 'cinematic' ||
    n === 'cinematic-videos' ||
    n === 'cinematic-process' ||
    n === 'cinematic-player'
  )
    desenhaCinematic(n);
  else if (n === 'midia') desenhaMidia();
  else if (n === 'mgal') desenhaGaleria();
  else desenhaAbaVideo(n);
};
ganchos.cabecalhoModo = cabecalhoModo;
ganchos.trocaModo = trocaModo;

$('#modoBtn').onclick = abreModos;
/* No Vídeo e na Mídia, tocar no cabeçalho abre os modos (e não a lista de repositórios/branches) */
$('#repoBtn').addEventListener(
  'click',
  (/** @type {Event} */ e) => {
    if (!ehCriacao()) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    abreModos();
  },
  true
);
aplica();
if (ehCriacao()) abreAba(MODOS[modo].aba);

/** atalho para os testes */
const _modos = { html };

export { MODOS, modoAtual, trocaModo, abreModos, _modos };
