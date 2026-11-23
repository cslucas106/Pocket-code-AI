/* Aba Chats: vários chats por repositório (rChats, useChat, newChat, chatMenu). */
/* Chats (vários por repositório) */
import{$,Sv,cidx,ck,cr,esc,estado,ik,toast}from'./base.js';
import{chatApagar,chatEsperando,chatGravar,chatLer}from'./armazem-chats.js';
import{tab}from'./cabecalho-abas.js';
import{rChat}from'./chat-render.js';
import{pedeTexto,pergunta}from'./dialogos.js';
import{resumirChat}from'./resumo-chat.js';
import{sheet}from'./sheet.js';
function rChats(){
 const el=$('#cl');$('#cr').textContent=estado.free?'Chat livre':estado.repo?estado.repo.split('/')[1]||estado.repo:'';
 if(!estado.free&&!estado.repo){el.innerHTML='<div class="em">Escolha um repositório no topo para ver os chats.</div>';return}
 estado.CI=cidx(cr());
 el.innerHTML=estado.CI.list.map(c=>{const m=(chatLer(ck(cr(),c.id))||[]).filter(x=>x.role!=='err'&&x.role!=='info'),u=m.filter(x=>x.role==='user'&&!x.auto).pop(),pv=u?String(u.show||u.content).replace(/\s+/g,' ').slice(0,60):'vazio';
  return `<div class="fi"><button class="fn" data-a="openchat" data-id="${esc(c.id)}"><b>${esc(c.name)}</b>${c.id===estado.CI.cur?' <small style="color:var(--g2)">· aberto</small>':''}<br><small>${esc(pv)} · ${m.length} msg</small></button><button class="mn" data-a="chatmenu" data-id="${esc(c.id)}" aria-label="Opções do chat ${esc(c.name)}">⋯</button></div>`}).join('');
}
function useChat(id){
 if(chatEsperando())return;
 if(estado.busy)return toast('Espere a IA terminar antes de trocar de chat.');
 estado.CI=cidx(cr());if(!estado.CI.list.some(c=>c.id===id))return;
 estado.CI.cur=id;Sv(ik(cr()),estado.CI);estado.chatKey=ck(cr(),id);estado.chat=chatLer(estado.chatKey)||[];estado.CS={};estado.live='';rChat();tab('chat');
}
async function newChat(){
 if(chatEsperando())return;
 if(!estado.free&&!estado.repo)return toast('Escolha um repositório antes.');
 if(estado.busy)return toast('Espere a IA terminar antes de criar outro chat.');
 estado.CI=cidx(cr());
 const nm=(await pedeTexto('Nome do novo chat:','Chat '+(estado.CI.list.length+1),{sim:'Criar'})||'').trim();if(!nm)return;
 const id='c'+Date.now().toString(36);
 estado.CI.list.push({id,name:nm});estado.CI.cur=id;Sv(ik(cr()),estado.CI);chatGravar(ck(cr(),id),[]);
 estado.chatKey=ck(cr(),id);estado.chat=[];estado.CS={};estado.live='';rChat();tab('chat');
}
function chatMenu(id){
 if(chatEsperando())return;
 estado.CI=cidx(cr());const c=estado.CI.list.find(x=>x.id===id);if(!c)return;
 sheet(c.name,[{t:'✏️ Renomear',s:'muda o nome deste chat',k:'ren'},{t:'🗑 Apagar este chat',s:'apaga só as mensagens dele',k:'del'},{t:'📝 Resumir no PROJETO.md',s:'a IA propõe a atualização; você revisa por Pull Request',k:'sum'}],async i=>{
  if(i.k==='sum'){if(id!==estado.CI.cur){useChat(id);if(estado.CI.cur!==id)return}resumirChat();return}
  if(i.k==='ren'){const nm=(await pedeTexto('Novo nome do chat:',c.name,{sim:'Renomear'})||'').trim();if(!nm)return;c.name=nm;Sv(ik(cr()),estado.CI);rChats();rChat()}
  else{
   if(estado.CI.list.length<2)return toast('Precisa existir pelo menos um chat. Use Limpar para esvaziar este.',6000);
   if(estado.busy&&id===estado.CI.cur)return toast('Espere a IA terminar antes de apagar este chat.');
   if(!await pergunta('Apagar o chat "'+c.name+'"? As mensagens dele serão perdidas.',{sim:'Apagar chat',perigo:true}))return;
   chatApagar(ck(cr(),id));try{localStorage.removeItem('sum:'+ck(cr(),id));localStorage.removeItem('res:'+ck(cr(),id))}catch{}
   estado.CI.list=estado.CI.list.filter(x=>x.id!==id);
   if(estado.CI.cur===id){estado.CI.cur=estado.CI.list[0].id;estado.chatKey=ck(cr(),estado.CI.cur);estado.chat=chatLer(estado.chatKey)||[];estado.CS={};estado.live=''}
   Sv(ik(cr()),estado.CI);rChats();rChat();
  }
 });
}

export{rChats,useChat,newChat,chatMenu};
