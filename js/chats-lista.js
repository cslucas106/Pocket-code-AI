/* Aba Chats: vários chats por repositório (rChats, useChat, newChat, chatMenu). */
/* Chats (vários por repositório) */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CI, CS, busy, chat, chatKey, free, live, repo (estado do app). */
import{$,Sv,cidx,ck,cr,esc,ik,publicar,toast}from'./base.js';
import{chatApagar,chatEsperando,chatGravar,chatLer}from'./armazem-chats.js';
import{tab}from'./cabecalho-abas.js';
import{rChat}from'./chat-render.js';
import{pedeTexto,pergunta}from'./dialogos.js';
import{resumirChat}from'./resumo-chat.js';
import{sheet}from'./sheet.js';
function rChats(){
 const el=$('#cl');$('#cr').textContent=free?'Chat livre':repo?repo.split('/')[1]||repo:'';
 if(!free&&!repo){el.innerHTML='<div class="em">Escolha um repositório no topo para ver os chats.</div>';return}
 CI=cidx(cr());
 el.innerHTML=CI.list.map(c=>{const m=(chatLer(ck(cr(),c.id))||[]).filter(x=>x.role!=='err'&&x.role!=='info'),u=m.filter(x=>x.role==='user'&&!x.auto).pop(),pv=u?String(u.show||u.content).replace(/\s+/g,' ').slice(0,60):'vazio';
  return `<div class="fi"><button class="fn" data-a="openchat" data-id="${esc(c.id)}"><b>${esc(c.name)}</b>${c.id===CI.cur?' <small style="color:var(--g2)">· aberto</small>':''}<br><small>${esc(pv)} · ${m.length} msg</small></button><button class="mn" data-a="chatmenu" data-id="${esc(c.id)}" aria-label="Opções do chat ${esc(c.name)}">⋯</button></div>`}).join('');
}
function useChat(id){
 if(chatEsperando())return;
 if(busy)return toast('Espere a IA terminar antes de trocar de chat.');
 CI=cidx(cr());if(!CI.list.some(c=>c.id===id))return;
 CI.cur=id;Sv(ik(cr()),CI);chatKey=ck(cr(),id);chat=chatLer(chatKey)||[];CS={};live='';rChat();tab('chat');
}
async function newChat(){
 if(chatEsperando())return;
 if(!free&&!repo)return toast('Escolha um repositório antes.');
 if(busy)return toast('Espere a IA terminar antes de criar outro chat.');
 CI=cidx(cr());
 const nm=(await pedeTexto('Nome do novo chat:','Chat '+(CI.list.length+1),{sim:'Criar'})||'').trim();if(!nm)return;
 const id='c'+Date.now().toString(36);
 CI.list.push({id,name:nm});CI.cur=id;Sv(ik(cr()),CI);chatGravar(ck(cr(),id),[]);
 chatKey=ck(cr(),id);chat=[];CS={};live='';rChat();tab('chat');
}
function chatMenu(id){
 if(chatEsperando())return;
 CI=cidx(cr());const c=CI.list.find(x=>x.id===id);if(!c)return;
 sheet(c.name,[{t:'✏️ Renomear',s:'muda o nome deste chat',k:'ren'},{t:'🗑 Apagar este chat',s:'apaga só as mensagens dele',k:'del'},{t:'📝 Resumir no PROJETO.md',s:'a IA propõe a atualização; você revisa por Pull Request',k:'sum'}],async i=>{
  if(i.k==='sum'){if(id!==CI.cur){useChat(id);if(CI.cur!==id)return}resumirChat();return}
  if(i.k==='ren'){const nm=(await pedeTexto('Novo nome do chat:',c.name,{sim:'Renomear'})||'').trim();if(!nm)return;c.name=nm;Sv(ik(cr()),CI);rChats();rChat()}
  else{
   if(CI.list.length<2)return toast('Precisa existir pelo menos um chat. Use Limpar para esvaziar este.',6000);
   if(busy&&id===CI.cur)return toast('Espere a IA terminar antes de apagar este chat.');
   if(!await pergunta('Apagar o chat "'+c.name+'"? As mensagens dele serão perdidas.',{sim:'Apagar chat',perigo:true}))return;
   chatApagar(ck(cr(),id));try{localStorage.removeItem('sum:'+ck(cr(),id))}catch{}
   CI.list=CI.list.filter(x=>x.id!==id);
   if(CI.cur===id){CI.cur=CI.list[0].id;chatKey=ck(cr(),CI.cur);chat=chatLer(chatKey)||[];CS={};live=''}
   Sv(ik(cr()),CI);rChats();rChat();
  }
 });
}

export{rChats,useChat,newChat,chatMenu};
publicar({rChats,useChat,newChat,chatMenu});
