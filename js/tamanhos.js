/* Tamanho dos apps que a IA cria (prefs.tam; botão 📐 na fila de atalhos acima do campo de mensagem, escolherTamanho no cabecalho-abas.js).
   A regra escolhida vai junto em todo pedido (repositório e Chat livre, buildSys no prompts.js), mas a IA só a usa quando cria ou altera
   uma página, jogo ou app visual. Se a mensagem pedir outro tamanho, vale a mensagem. 'livre' não manda regra nenhuma. */
import { prefs } from './base.js';
const TAMS = {
  cel: {
    n: 'Celular',
    s: 'cabe na largura da tela, sem rolar para o lado (padrão)',
    t: [
      'faça caber na largura da tela do celular, sem rolagem para o lado: ',
      '*{box-sizing:border-box}, <meta name="viewport" content="width=device-width,initial-scale=1">' +
        ', max-width:100% em imagens, canvas e caixas; ',
      'o tamanho do canvas deve vir da largura do elemento que o contém (nunca uma largura fixa em pixels) e ser recalculado quando a tela muda de tamanho ou gira, usando devicePixelRatio para ficar nítido.'
    ].join('')
  },
  cheia: {
    n: 'Tela cheia',
    s: 'ocupa a tela toda, sem rolar (bom para jogos)',
    t: [
      'ocupe a tela inteira do celular, sem rolagem: html e body com margin:0, height:100dvh e overflow:hidden; ',
      'o canvas (ou a área principal) do tamanho da janela (innerWidth × innerHeight), recalculado quando a tela muda de tamanho ou gira, usando devicePixelRatio; ',
      'botões e textos por cima, dentro da área visível (respeite env(safe-area-inset-*)).'
    ].join('')
  },
  retrato: {
    n: 'Retrato 9:16',
    s: 'área em pé, a maior que couber, centralizada',
    t: [
      'use uma área principal em pé, na proporção 9:16 (aspect-ratio:9/16), a maior possível sem passar da largura nem da altura visível da tela, centralizada e sem rolagem; ',
      'dimensione o canvas por essa área (recalcule quando a tela mudar de tamanho ou girar, usando devicePixelRatio) e use *{box-sizing:border-box}.'
    ].join('')
  },
  paisagem: {
    n: 'Paisagem 16:9',
    s: 'área deitada, a maior que couber (no celular em pé fica mais baixa)',
    t: [
      'use uma área principal deitada, na proporção 16:9 (aspect-ratio:16/9), a maior possível sem passar da largura nem da altura visível da tela, centralizada e sem rolagem (no celular em pé ela fica mais baixa, sem cortar nada); ',
      'dimensione o canvas por essa área (recalcule quando a tela mudar de tamanho ou girar, usando devicePixelRatio) e use *{box-sizing:border-box}.'
    ].join('')
  },
  livre: { n: 'Livre', s: 'a IA decide (nenhuma regra de tamanho)', t: '' }
};
/* opção atual (sem escolha ou valor desconhecido = Celular) */
const tamAtual = () => (TAMS[prefs.tam] ? prefs.tam : 'cel');
/* texto que vai no fim das instruções à IA ('' no Livre) */
function tamTxt() {
  const k = tamAtual(),
    x = TAMS[k];
  return x.t
    ? '\n\nTAMANHO DOS APPS (escolhido pelo usuário: ' +
        x.n +
        '). Quando criar ou alterar uma página, jogo ou app visual, ' +
        x.t +
        ' Se a mensagem do usuário pedir outro tamanho, siga a mensagem.'
    : '';
}

export { TAMS, tamAtual, tamTxt };
