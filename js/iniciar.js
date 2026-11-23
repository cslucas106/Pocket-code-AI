/* Inicialização do app (carrega a configuração e desenha as telas). Tem de ser o ÚLTIMO script. */
/* Os chats vêm do IndexedDB (armazem-chats.js): a tela aparece na hora e o chat é desenhado quando eles terminam de carregar. */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): nada. */
import{$,loadCfg}from'./base.js';
import{carregarChats,chatInicial,chatProteger}from'./armazem-chats.js';
import{bkRemind}from'./backup.js';
import{hdr}from'./cabecalho-abas.js';
import{rChat}from'./chat-render.js';
import{rChats}from'./chats-lista.js';
import{rFiles}from'./lista-arquivos.js';
import{rSet}from'./painel-apis.js';
hdr();rFiles();rSet();rChat();loadCfg();
carregarChats().then(()=>{chatInicial();rChat();if($('#v-chats').classList.contains('on'))rChats();rSet();bkRemind();chatProteger().then(()=>rSet())});
