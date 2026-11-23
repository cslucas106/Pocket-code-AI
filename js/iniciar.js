/* Inicialização do app (carrega a configuração e desenha as telas). Tem de ser o ÚLTIMO script. */
/* Os chats vêm do IndexedDB (armazem-chats.js): a tela aparece na hora e o chat é desenhado quando eles terminam de carregar. */
import { $, loadCfg } from './base.js';
import { carregarChats, chatInicial, chatProteger } from './armazem-chats.js';
import { bkRemind } from './backup.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
import { desenhaChat } from './chat-render.js';
import { desenhaListaChats } from './chats-lista.js';
import { desenhaArquivos } from './lista-arquivos.js';
import { desenhaAjustes } from './painel-apis.js';
desenhaCabecalho();
desenhaArquivos();
desenhaAjustes();
desenhaChat();
loadCfg();
carregarChats().then(() => {
  chatInicial();
  desenhaChat();
  if ($('#v-chats').classList.contains('on')) desenhaListaChats();
  desenhaAjustes();
  bkRemind();
  chatProteger().then(() => desenhaAjustes());
});
