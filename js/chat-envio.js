/* Resposta ao vivo, envio de mensagens (send), troca de chat e botão ⏹ (setStop, stopAi). */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CI, CS, busy, chat, chatKey, free, imgs, pf, repo, stopReq (estado do app). */
import{$,Sv,chatName,cidx,ck,cr,histOf,ik,publicar,toast}from'./base.js';
import{sr}from'./acessibilidade.js';
import{rPrev}from'./anexos.js';
import{chatEsperando,chatGravar,chatLer,saveChat}from'./armazem-chats.js';
import{checkLoop,testHint}from'./autoverificacao.js';
import{rPlan}from'./cabecalho-abas.js';
import{ai,aiAbort,aiR,aiT0}from'./chamada-ia.js';
import{rChat}from'./chat-render.js';
import{openFence}from'./continuar-desfazer.js';
import{pergunta}from'./dialogos.js';
import{aMsg,lerLoop,packAuto}from'./leitura-auto.js';
import{md,scrollEnd}from'./markdown.js';
import{PLAN}from'./plano-tarefas.js';
import{hiddenRun}from'./previa.js';
import{buildSys,cutFiles,cutWarn}from'./prompts.js';
import{sumOffer}from'./resumo-chat.js';
let live='',liveT=0;
function paintLive(){
 if(!busy||!live)return;
 let e=document.getElementById('live');
 if(!e){const ty=document.querySelector('#msgs .typing');if(ty)ty.remove();e=document.createElement('div');e.className='msg';e.id='live';$('#msgs').appendChild(e)}
 const m=$('#msgs'),near=m.scrollHeight-m.scrollTop-m.clientHeight<120;
 e.innerHTML=md(live+(openFence(live)?'\n```':''),'live');if(near)scrollEnd();
}
function onLive(t){live=t;clearTimeout(onLive.t);const n=Date.now();if(n-liveT>=120){liveT=n;paintLive()}else onLive.t=setTimeout(()=>{liveT=Date.now();paintLive()},120)}
/* "pensando…" mostra os segundos da tentativa atual (aiT0, no app4) e avisa quando o proxy diz que a IA está raciocinando (aiR) */
setInterval(()=>{const e=document.querySelector('#msgs .typing');if(!e||!busy||!aiT0)return;e.textContent='pensando… '+Math.max(0,Math.round((Date.now()-aiT0)/1000))+'s'+(Date.now()-aiR<8000?' · a IA está raciocinando':'')},1000);
async function send(v0,show,extra){
 const fromTa=typeof v0!=='string',v=(fromTa?$('#ta').value:v0).trim();if(!v||busy||chatEsperando())return;
 const pm=chat[chat.length-1],taskOn=!!pf.task&&fromTa&&!free&&!!repo,planOn=!taskOn&&!!pf.plan&&fromTa&&!free&&!(pm&&pm.plan&&v.length<40&&/^(ok|okay|sim|pode|manda|vai|bora|blz|beleza)\b/i.test(v));
 const im=fromTa?imgs:[];if(fromTa){imgs=[];$('#ta').value=''}rPrev();grow();chat.push({role:'user',content:v,...(show?{show}:{}),...(extra||{}),...(im.length?{img:im.length}:{})});
 if(fromTa&&(free||repo)&&chat.filter(m=>m.role==='user').length===1&&/^Chat \d+$/.test(chatName())){const c=CI.list.find(x=>x.id===CI.cur),t=v.replace(/\s+/g,' ').trim();if(c&&t){c.name=t.length>30?t.slice(0,30).trim()+'…':t;Sv(ik(cr()),CI)}}
 if(taskOn){pf.task=false;Sv('pf',pf);rPlan()} /* 📋 vale só para esta mensagem */
 busy=true;stopReq=false;setStop(true);rChat();
 try{
  const sys=await buildSys(planOn,v,taskOn);
  if(cutFiles.length){chat.push({role:'err',content:cutWarn()});rChat()}
  const hist=histOf();
  if(im.length)hist[hist.length-1].images=im.map(({mime,data})=>({mime,data}));
  const meta={k:'chat'};const txt=await ai(hist,sys,undefined,meta,onLive);chat.push(aMsg(txt,meta,planOn));live='';await lerLoop(txt,sys,planOn);await checkLoop(sys,planOn);testHint();sumOffer();
 }catch(e){if(live)chat.push({role:'assistant',content:live,cut:1});chat.push({role:'err',content:e.message});if(im.length){imgs=im;rPrev()}}
 busy=false;live='';clearTimeout(onLive.t);setStop(false);stopReq=false;packAuto();saveChat();rChat();
}
$('#snd').onclick=()=>$('#snd').dataset.stop?stopAi():send();
function grow(){const t=$('#ta');t.style.height='auto';t.style.height=Math.min(t.scrollHeight,140)+'px'}
$('#ta').oninput=grow;
$('#clr').onclick=async()=>{if(chatEsperando())return;if(await pergunta('Limpar o histórico deste chat?',{sim:'Limpar',perigo:true})){chat=[];CS={};chatGravar(chatKey,chat);rChat()}};
/* ao trocar de repositório, carrega a conversa daquele projeto */
function swChat(){CI=cidx(cr());const k=ck(cr(),CI.cur);if(k===chatKey)return;chatKey=k;chat=chatLer(chatKey)||[];CS={};live='';rChat()}
/* botão de enviar vira ⏹ (parar) enquanto o chat trabalha */
let sndL=null;
function setStop(on){
 sr(on?'A IA está respondendo.':'Resposta concluída.');
 const b=$('#snd');if(sndL===null)sndL=[b.innerHTML,b.getAttribute('aria-label')];
 b.disabled=false;b.innerHTML=on?'⏹':sndL[0];
 if(on){b.setAttribute('aria-label','Parar');b.dataset.stop='1'}else{if(sndL[1]===null)b.removeAttribute('aria-label');else b.setAttribute('aria-label',sndL[1]);delete b.dataset.stop}
}
function stopAi(){if(!busy)return;if(PLAN&&PLAN.st==='run')PLAN.stop=1;stopReq=true;if(aiAbort)aiAbort.abort();if(hiddenRun.stop)hiddenRun.stop();toast('Parando…')}

export{live,liveT,paintLive,onLive,send,grow,swChat,sndL,setStop,stopAi};
publicar({paintLive,onLive,send,grow,swChat,setStop,stopAi,get live(){return live},set live(v){live=v}, get liveT(){return liveT},set liveT(v){liveT=v}, get sndL(){return sndL},set sndL(v){sndL=v}});
