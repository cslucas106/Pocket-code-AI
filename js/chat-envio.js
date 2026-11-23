/* Resposta ao vivo, envio de mensagens (send), troca de chat e botão ⏹ (setStop, stopAi). */
import{$,Sv,chatName,cidx,ck,cr,estado,histOf,ik,toast}from'./base.js';
import{sr}from'./acessibilidade.js';
import{rPrev}from'./anexos.js';
import{chatEsperando,chatGravar,chatLer,saveChat}from'./armazem-chats.js';
import{checkLoop}from'./autoverificacao.js';
import{ai,aiAbort,aiR,aiT0,aiTh}from'./chamada-ia.js';
import{rChat}from'./chat-render.js';
import{pergunta}from'./dialogos.js';
import{ATETXT,ateLoop,ateOn}from'./ate-terminar.js';
import{expande}from'./comandos.js';
import{resApagar,resumoAuto}from'./resumo-auto.js';
import{aMsg,lerLoop,packAuto}from'./leitura-auto.js';
import{md,pensou,scrollEnd}from'./markdown.js';
import{hiddenRun}from'./previa.js';
import{buildSys,cutFiles,cutWarn}from'./prompts.js';
estado.live='';let liveT=0;
function paintLive(){
 if(!estado.busy||!estado.live&&!aiTh)return;
 let e=document.getElementById('live');
 if(!e){const ty=document.querySelector('#msgs .typing');if(ty)ty.remove();e=document.createElement('div');e.className='msg';e.id='live';$('#msgs').appendChild(e)}
 const m=$('#msgs'),near=m.scrollHeight-m.scrollTop-m.clientHeight<120;
 e.innerHTML=(aiTh?pensou(aiTh,!estado.live,'live-th',aiT0?Math.max(0,Math.round((Date.now()-aiT0)/1000)):null):'')+md(estado.live,'live');
 e.querySelectorAll('details[open]>pre,details[open]>.pens-t').forEach(p=>{p.scrollTop=p.scrollHeight});if(near)scrollEnd();
}
function onLive(t){estado.live=t;clearTimeout(onLive.t);const n=Date.now();if(n-liveT>=120){liveT=n;paintLive()}else onLive.t=setTimeout(()=>{liveT=Date.now();paintLive()},120)}
/* "pensando…" mostra os segundos da tentativa atual (aiT0, no app4) e avisa quando o proxy diz que a IA está raciocinando (aiR) */
setInterval(()=>{const e=document.querySelector('#msgs .typing');if(!e||!estado.busy||!aiT0)return;e.textContent='pensando… '+Math.max(0,Math.round((Date.now()-aiT0)/1000))+'s'+(Date.now()-aiR<8000?' · a IA está raciocinando':'')},1000);
async function send(v0,show,extra){
 const fromTa=typeof v0!=='string',v1=(fromTa?$('#ta').value:v0).trim();if(!v1||estado.busy||chatEsperando())return;
 /* ⚡ comando seu digitado (/nome): vai o texto do comando; na tela fica o que você digitou */
 const cx=fromTa?expande(v1):null,v=cx||v1;if(cx&&!show)show=v1;
 const im=fromTa?estado.imgs:[];if(fromTa){estado.imgs=[];$('#ta').value=''}rPrev();grow();estado.chat.push({role:'user',content:v,...(show?{show}:{}),...(extra||{}),...(im.length?{img:im.length}:{})});
 if(fromTa&&(estado.free||estado.repo)&&estado.chat.filter(m=>m.role==='user').length===1&&/^Chat \d+$/.test(chatName())){const c=estado.CI.list.find(x=>x.id===estado.CI.cur),t=v.replace(/\s+/g,' ').trim();if(c&&t){c.name=t.length>30?t.slice(0,30).trim()+'…':t;Sv(ik(cr()),estado.CI)}}
 estado.busy=true;estado.stopReq=false;setStop(true);rChat();
 try{
  if(!(extra&&extra.auto))await resumoAuto();
  const ate=ateOn()&&!(extra&&extra.auto),i0=estado.chat.length-1; /* 🔁 Até terminar: só em mensagem escrita pelo usuário */
  const sys=await buildSys(v)+(ate?ATETXT:'');
  if(cutFiles.length){estado.chat.push({role:'err',content:cutWarn()});rChat()}
  const hist=histOf();
  if(im.length)hist[hist.length-1].images=im.map(({mime,data})=>({mime,data}));
  const meta={k:'chat'};const txt=await ai(hist,sys,undefined,meta,onLive);const am=aMsg(txt,meta);if(ate)am.ate=1;estado.chat.push(am);estado.live='';await lerLoop(txt,sys);if(ate)await ateLoop(v,i0);else await checkLoop(sys);
 }catch(e){if(estado.live)estado.chat.push({role:'assistant',content:estado.live,cut:1});estado.chat.push({role:'err',content:e.message});if(im.length){estado.imgs=im;rPrev()}}
 estado.busy=false;estado.live='';clearTimeout(onLive.t);setStop(false);estado.stopReq=false;packAuto();saveChat();rChat();
}
$('#snd').onclick=()=>$('#snd').dataset.stop?stopAi():send();
function grow(){const t=$('#ta');t.style.height='auto';t.style.height=Math.min(t.scrollHeight,140)+'px'}
$('#ta').oninput=grow;
$('#clr').onclick=async()=>{if(chatEsperando())return;if(await pergunta('Limpar o histórico deste chat?',{sim:'Limpar',perigo:true})){estado.chat=[];estado.CS={};resApagar(estado.chatKey);chatGravar(estado.chatKey,estado.chat);rChat()}};
/* ao trocar de repositório, carrega a conversa daquele projeto */
function swChat(){estado.CI=cidx(cr());const k=ck(cr(),estado.CI.cur);if(k===estado.chatKey)return;estado.chatKey=k;estado.chat=chatLer(estado.chatKey)||[];estado.CS={};estado.live='';rChat()}
/* botão de enviar vira ⏹ (parar) enquanto o chat trabalha */
let sndL=null;
function setStop(on){
 sr(on?'A IA está respondendo.':'Resposta concluída.');
 const b=$('#snd');if(sndL===null)sndL=[b.innerHTML,b.getAttribute('aria-label')];
 b.disabled=false;b.innerHTML=on?'⏹':sndL[0];
 if(on){b.setAttribute('aria-label','Parar');b.dataset.stop='1'}else{if(sndL[1]===null)b.removeAttribute('aria-label');else b.setAttribute('aria-label',sndL[1]);delete b.dataset.stop}
}
function stopAi(){if(!estado.busy)return;estado.stopReq=true;if(aiAbort)aiAbort.abort();if(hiddenRun.stop)hiddenRun.stop();toast('Parando…')}

export{liveT,paintLive,onLive,send,grow,swChat,sndL,setStop,stopAi};
