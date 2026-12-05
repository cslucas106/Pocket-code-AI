/* Inicialização do app (carrega a configuração e desenha as telas). Tem de ser o ÚLTIMO script. */
/* Os chats vêm do IndexedDB (armazem-chats.js): a tela aparece na hora e o chat é desenhado quando eles terminam de carregar. */
import { $, loadCfg, prefs, carregar } from './base.js';
import { desenhaComandos } from './comandos.js';
import { carregarChats, chatInicial, chatProteger } from './armazem-chats.js';
import { bkRemind } from './backup.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { desenhaChat } from './chat-render.js';
import { desenhaListaChats } from './chats-lista.js';
import { desenhaArquivos } from './lista-arquivos.js';
import { desenhaAjustes } from './painel-apis.js';
import { mostraGuiaSePreciso } from './guia-inicio.js';
desenhaCabecalho();
desenhaArquivos();
desenhaAjustes();
desenhaChat();
loadCfg();

addEventListener('storage', e => {
  if (e.key !== 'pf') return;
  Object.assign(prefs, carregar('pf', {}));
  desenhaComandos();
});
carregarChats().then(() => {
  chatInicial();
  desenhaChat();
  if ($('#v-chats').classList.contains('on')) desenhaListaChats();
  desenhaAjustes();
  bkRemind();
  chatProteger().then(() => {
    desenhaAjustes();
    /* tela guiada do primeiro acesso: só aparece se ainda não foi vista (a senha, quando pedida, já passou) */
    mostraGuiaSePreciso();
  });
});
