/* Inicialização do app (carrega a configuração e desenha as telas). Tem de ser o ÚLTIMO script. */
/* Os chats vêm do IndexedDB (armazem-chats.js): a tela aparece na hora e o chat é desenhado quando eles terminam de carregar. */
hdr();rFiles();rSet();rChat();loadCfg();
carregarChats().then(()=>{chatInicial();rChat();if($('#v-chats').classList.contains('on'))rChats();rSet();bkRemind();chatProteger().then(()=>rSet())});
