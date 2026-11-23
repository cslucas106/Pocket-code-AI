/* Chamada à IA: medição (aiOne), rede (aiOne0) e troca automática de provedor (ai). */
/* IA */
/* invólucro que mede cada tentativa (painel de teste das IAs, telAdd no app1). meta: só o chat passa (meta.k = tipo); sem meta = teste de modelo */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): SRV, pf (estado do app). */
import{$,H,PROV,logErr,model,offMsg,pbody,perfil,publicar,telAdd,telErr,toast}from'./base.js';
async function aiOne(prov,msgs,sys,mdl,onT,meta){
 const t0=Date.now();
 const rec=er=>{try{const id=telAdd({k:(meta&&meta.k)||'teste',p:(PROV[prov]||{}).n||String(prov),m:String(mdl||''),t1:onT&&aiT1?aiT1-t0:null,tt:Date.now()-t0,e:er?telErr(er):'',c:!er&&lastCut?1:0});if(meta)meta.tid=id}catch(e){logErr('painel de teste das IAs',e)}};
 try{const t=await aiOne0(prov,msgs,sys,mdl,onT);rec(null);return t}
 catch(e){rec(e);throw e}
}
async function aiOne0(prov,msgs,sys,mdl,onT){
 aiT1=0;const ac=new AbortController();let tm,acc='';aiAbort=ac;if(stopReq)ac.abort();
 /* streaming: espera até 120 s pelo 1º texto (modelos que "pensam" demoram) e 45 s entre pedaços depois disso; sem streaming: 60 s */
 const arm=()=>{clearTimeout(tm);tm=setTimeout(()=>ac.abort(),onT?(acc?45000:120000):60000)};arm();
 if(onT){aiT0=Date.now();aiR=0}
 try{
  const r=await fetch('/api/chat',{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/json',...H()},body:JSON.stringify({...pbody(prov),model:mdl,system:sys,messages:msgs,...(onT?{stream:true}:{})})});
  if(onT&&r.ok&&r.body){
   const rd=r.body.getReader(),dc=new TextDecoder();let buf='',fin=false;
   const ev=l=>{if(!l.startsWith('data:'))return;let j;try{j=JSON.parse(l.slice(5))}catch{return}if(j.error)throw Error(j.error);if(j.r)aiR=Date.now();if(j.t){if(!aiT1)aiT1=Date.now();acc+=j.t;onT(acc)}if(j.done){fin=true;lastCut=!!j.cut}};
   for(;;){const{done,value}=await rd.read();if(done)break;const n0=acc.length;buf+=dc.decode(value,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){ev(buf.slice(0,i).replace(/\r$/,''));buf=buf.slice(i+1)}if(acc.length>n0)arm()}
   ev(buf);
   /* resposta vazia: vira erro (e tenta uma IA reserva) em vez de aparecer "(sem resposta)" no chat */
   if(!acc){const er=Error('A IA terminou sem escrever nada (provavelmente gastou o limite só raciocinando). Tente outro modelo.');er.status=502;throw er}
   if(!fin)lastCut=true;return acc;
  }
  const j=await r.json().catch(()=>({error:'Resposta inválida do proxy ('+r.status+')'}));
  if(!r.ok){const er=Error(j.error||r.status);er.status=r.status;throw er}lastCut=!!j.cut;return j.text;
 }catch(e){ac.abort();if(e.name==='AbortError'&&stopReq)throw Object.assign(Error('Parado por você.'),{stopped:1});if(e.name==='AbortError')throw Error(acc?'A resposta parou de chegar (45s sem texto novo).':onT?'O modelo demorou mais de 2 minutos para começar a responder e foi cancelado. Tente outro modelo.':'O modelo demorou mais de 60s e foi cancelado. Tente outro modelo.');throw e}
 finally{clearTimeout(tm)}
}
let lastCut=false,aiT0=0,aiT1=0,aiR=0,aiAbort=null,stopReq=false; /* aiAbort: pedido em andamento; stopReq: o usuário tocou em ⏹ (app5) */ /* aiT0: início da tentativa atual; aiR: último sinal de "raciocinando" do proxy (o app5 mostra os segundos) */
const transient=e=>e.status>=500||e.status===429||/quota|rate|overload|exhaust|unavailable|demorou|high demand|limit/i.test(e.message||'');
/* meta: só o chat passa; com ele, erros temporários tentam UM outro provedor, e só se nenhum texto chegou ainda.
   Se já chegou texto, o erro sobe e o app guarda o que veio (botão ▶ Continuar resposta), em vez de recomeçar em outra IA. */
async function ai(msgs,sys,mdl,meta,onT){
 if(SRV.ok===false||SRV.locked)throw Error(offMsg());
 let got=false;const onT2=onT&&(a=>{got=true;onT(a)});
 const img=msgs.some(m=>m.images&&m.images.length),fp=mdl||img?null:filaPick(meta);
 const prov=fp?fp.k:pf.prov,m0=fp?fp.m:(mdl||model());
 try{return await aiOne(prov,msgs,sys,m0,onT2,meta)}
 catch(e){
  if(got||!meta||pf.auto===false||mdl||img||!transient(e))throw e;
  /* fila ligada com perfil Reserva válido (e diferente do que acabou de falhar): tenta só ele */
  const rs=pf.fila?perfil('reserva'):null;
  if(rs&&(rs.k!==prov||rs.m!==m0)){
   toast((PROV[prov]||{n:'O provedor'}).n+' falhou. Tentando a reserva ('+PROV[rs.k].n+')…',60000);
   try{const t=await aiOne(rs.k,msgs,sys,rs.m,onT2,meta);meta.via=PROV[rs.k].n+' · '+rs.m;$('#toast').style.display='none';return t}catch(e2){if(got)throw e2}
   throw e;
  }
  for(const k of Object.keys(PROV)){
   if(k===prov||!SRV.ai[k])continue;
   const m2=((pf.ok||{})[k]||[])[0]||pf.models[k]||PROV[k].m;
   toast((PROV[prov]||{n:'O provedor'}).n+' falhou. Tentando '+PROV[k].n+'…',60000);
   try{const t=await aiOne(k,msgs,sys,m2,onT2,meta);meta.via=PROV[k].n+' · '+m2;$('#toast').style.display='none';return t}catch(e2){if(got)throw e2}
   break;
  }
  throw e;
 }
}
/* Fila de modelos por tarefa: tabela tarefa (meta.k) -> perfil. Tarefa nova que chame ai() com meta.k novo: acrescente aqui. */
const FILA_TASK={ler:'rapido',chat:'forte',cont:'forte',corr:'forte'};
/* devolve {k,m} do perfil da tarefa, ou null (usa o modelo ativo): fila desligada, sem meta, tarefa fora da tabela ou perfil vazio/sem chave */
function filaPick(meta){
 if(!pf.fila||!meta)return null;
 const id=FILA_TASK[meta.k];
 return id?perfil(id):null;
}

export{aiOne,aiOne0,lastCut,aiT0,aiT1,aiR,aiAbort,stopReq,transient,ai,FILA_TASK,filaPick};
publicar({aiOne,aiOne0,transient,ai,FILA_TASK,filaPick,get lastCut(){return lastCut},set lastCut(v){lastCut=v}, get aiT0(){return aiT0},set aiT0(v){aiT0=v}, get aiT1(){return aiT1},set aiT1(v){aiT1=v}, get aiR(){return aiR},set aiR(v){aiR=v}, get aiAbort(){return aiAbort},set aiAbort(v){aiAbort=v}, get stopReq(){return stopReq},set stopReq(v){stopReq=v}});
