/* Escolha e teste de provedor/modelo de IA (pickModel, testModel, testAll). */
import{$,H,PROV,SRV,Sv,ctxTok,ganchos,milTxt,model,pf,pq,telErr,toast}from'./base.js';
import{openBranches}from'./branches.js';
import{ai}from'./chamada-ia.js';
import{openRepos}from'./repos-menu.js';
import{sheet}from'./sheet.js';
import{hdr}from'./cabecalho-abas.js';
import{TELERR,rSet}from'./painel-apis.js';
$('#repoBtn').onclick=e=>{e.target.closest('em')?openBranches():openRepos()};
$('#pill').onclick=()=>sheet('Provedor e modelo de IA',[...Object.entries(PROV).map(([k,p])=>({t:p.n,s:SRV.ai[k]?(pf.models[k]||p.m):'sem chave no Cloudflare',k,nop:!SRV.ai[k],tg:k===pf.prov?[['em uso','uso']]:[]})),{t:'Trocar o modelo de '+((PROV[pf.prov]||{}).n||'IA'),s:'lista, etiquetas livre/pago e teste',k:'_m'}],i=>{
 if(i.k==='_m'){pickModel()}else{pf.prov=i.k;Sv('pf',pf);ctxSync()}hdr();rSet()});
/* ---- Menu de modelos ----
   Modelos que não servem para conversar (voz, imagem, vídeo, embeddings, moderação…) ficam escondidos atrás de "Mostrar todos".
   Ordem: em uso, testados (✅, pf.ok), livres, os demais, pagos; por último os que falharam no último teste por outro motivo
   (pf.falha: "não respondeu: servidor/tempo esgotado/…") e os que ficaram sem cota (pf.cota).
   Livre/pago: OpenRouter informa o preço (info.g do /api/models: 1 livre, 0 pago; o sufixo :free também vale); Groq é todo livre
   com limite por minuto/dia; Gemini não informa, então "Testar todos" marca em pf.cota os que falharem por cota. */
const INUTIL=/tts|embed|robotic|(^|[\/\-_.:])(image|live|audio|veo|imagen|aqa|whisper|guard|moderation|rerank|transcribe|realtime|search)([\/\-_.:\d]|$)/i;
const naoConversa=(m,inf)=>!!(inf[m]&&inf[m].c===0);
const ehInutil=(m,inf)=>INUTIL.test(m)||naoConversa(m,inf);
/* 'livre' | 'pago' | 'limite' (livre com limite) | '' (não se sabe) */
function custo(k,m,inf){
 const x=inf[m]||{};
 if(x.g===1||/:free$/.test(m))return 'livre';
 if(x.g===0)return 'pago';
 if(k==='groq')return 'limite';
 return '';
}
const semCota=(k,m)=>((pf.cota||{})[k]||[]).includes(m);
/* motivo da falha no último teste que não foi cota (telErr: servidor, tempo, vazia, chave, pedido, outro) ou '' */
const falhou=(k,m)=>((pf.falha||{})[k]||{})[m]||'';
/* separa a lista: vis (aparece) e esc (escondidos), já ordenados */
function separa(k,list,inf,atual){
 const okl=(pf.ok||{})[k]||[];
 const peso=m=>m===atual?0:semCota(k,m)?6:falhou(k,m)?5:okl.includes(m)?1:custo(k,m,inf)==='livre'?2:custo(k,m,inf)==='pago'?4:3;
 const ord=a=>a.map((m,n)=>[m,n]).sort((x,y)=>peso(x[0])-peso(y[0])||x[1]-y[1]).map(x=>x[0]);
 return{vis:ord(list.filter(m=>!ehInutil(m,inf)||m===atual)),esc:ord(list.filter(m=>ehInutil(m,inf)&&m!==atual))};
}
/* etiquetas coloridas de um modelo no menu */
function etiquetas(k,m,inf,atual){
 const tg=[],c=custo(k,m,inf),okl=(pf.ok||{})[k]||[];
 if(m===atual)tg.push(['em uso','uso']);
 if(semCota(k,m))tg.push(['sem cota no último teste','ruim']);
 else if(falhou(k,m))tg.push(['não respondeu: '+(TELERR[falhou(k,m)]||falhou(k,m)),'']);
 else if(okl.includes(m))tg.push(['✅ testado','ok']);
 if(c==='livre')tg.push(['livre','ok']);else if(c==='pago')tg.push(['pago','ruim']);else if(c==='limite')tg.push(['livre com limite','ok']);
 if(naoConversa(m,inf))tg.push(['não conversa','ruim']);
 if(inf[m]&&inf[m].ctx)tg.push(['janela '+milTxt(inf[m].ctx)+' tokens','']);
 return tg;
}
const marca=(k,m,lista)=>{pf[lista]=pf[lista]||{};pf[lista][k]=[...new Set([...(pf[lista][k]||[]),m])]};
const tira=(k,m,lista)=>{if(pf[lista]&&pf[lista][k])pf[lista][k]=pf[lista][k].filter(x=>x!==m)};
/* guarda (ou apaga, com t='') o motivo de falha de um modelo em pf.falha[provedor][modelo] */
const anota=(k,m,t)=>{pf.falha=pf.falha||{};const o=pf.falha[k]=pf.falha[k]||{};if(t)o[m]=t;else delete o[m]};
async function testModel(){
 const k=pf.prov,m=model();
 toast('Testando '+m+'…',60000);
 try{const t=await ai([{role:'user',content:'Responda apenas: ok'}],'Responda de forma curta.');marca(k,m,'ok');tira(k,m,'cota');anota(k,m,'');Sv('pf',pf);toast('✅ '+m+' respondeu: '+String(t).slice(0,30),5000)}
 catch(e){const t=telErr(e);tira(k,m,'ok');if(t==='cota'){marca(k,m,'cota');anota(k,m,'')}else if(t!=='parado'){tira(k,m,'cota');anota(k,m,t)}Sv('pf',pf);toast('❌ '+String(e.message).slice(0,200),9000)}
}
/* lista de modelos do provedor (guardada por alguns minutos, para "Mostrar todos" e o teste não buscarem de novo) */
const MODC={};
async function listaModelos(k){
 const c=MODC[k];if(c&&Date.now()-c.t<5*60e3)return c;
 const r=await fetch('/api/models?'+pq(k),{headers:H()});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);
 guardaCtx(k,j.info||{});
 return MODC[k]={t:Date.now(),list:j.models||[],inf:j.info||{}};
}
/* Janela de contexto de cada modelo (info.ctx do /api/models, em tokens) fica em pf.ctx[provedor], para o ctxLim() de base.js.
   pf.ctxT[provedor] = quando a lista foi buscada (para o ctxSync não buscar de novo a toda hora). */
function guardaCtx(k,inf){
 const o={};for(const m in inf)if(inf[m]&&inf[m].ctx>0)o[m]=inf[m].ctx;
 pf.ctx=pf.ctx||{};pf.ctxT=pf.ctxT||{};pf.ctx[k]=o;pf.ctxT[k]=Date.now();Sv('pf',pf);
}
/* ao abrir o app ou trocar de provedor: se a janela do modelo em uso não é conhecida, busca a lista uma vez por dia (em segundo plano) */
function ctxSync(){
 const k=pf.prov;if(!k||!SRV.ai[k]||ctxTok(k,model()))return;
 if(Date.now()-((pf.ctxT||{})[k]||0)<864e5)return;
 listaModelos(k).then(()=>ganchos.rFiles()).catch(()=>{});
}
ganchos.ctxSync=ctxSync;
/* quais modelos o "Testar todos" testa: os visíveis; onde o provedor diz o preço, só os livres (pago com chave grátis só falharia) */
function paraTestar(k,list,inf){
 const v=separa(k,list,inf,'').vis;
 return v.some(m=>custo(k,m,inf)==='pago')?v.filter(m=>custo(k,m,inf)==='livre'):v;
}
async function testAll(){
 const k=pf.prov;let list,inf;
 try{({list,inf}=await listaModelos(k))}catch(e){return toast(e.message)}
 list=paraTestar(k,list,inf);
 const good=[],cota=[],falha={};
 for(let i=0;i<list.length;i++){
  toast('Testando '+(i+1)+'/'+list.length+': '+list[i],60000);
  try{await ai([{role:'user',content:'Responda apenas: ok'}],'Responda de forma curta.',list[i]);good.push(list[i])}catch(e){const t=telErr(e);if(t==='cota')cota.push(list[i]);else if(t!=='parado')falha[list[i]]=t}
  await new Promise(r=>setTimeout(r,800));
 }
 pf.ok=pf.ok||{};pf.ok[k]=good;pf.cota=pf.cota||{};pf.cota[k]=cota;pf.falha=pf.falha||{};pf.falha[k]=falha;Sv('pf',pf);hdr();rSet();
 toast('✅ '+good.length+' de '+list.length+' modelos responderam'+(cota.length?' · '+cota.length+' sem cota':'')+(Object.keys(falha).length?' · '+Object.keys(falha).length+' com outro erro':'')+'. Os que responderam aparecem primeiro.',8000);
}
async function pickModel(todos){
 const k=pf.prov,atual=model();let list=[],inf={},erro='';
 if(!MODC[k])sheet('Modelos de '+PROV[k].n,[{t:'Carregando…',nop:1}],()=>{});
 try{({list,inf}=await listaModelos(k))}catch(e){erro=e.message}
 const{vis,esc}=separa(k,list,inf,atual),usar=todos?[...vis,...esc]:vis;
 const n=paraTestar(k,list,inf).length;
 const items=[
  ...(erro?[{t:'Não consegui carregar a lista',s:erro+' · ainda dá para digitar o nome e Enter',nop:1}]:[]),
  ...(n?[{t:'✅ Testar todos ('+n+')',s:'usa 1 resposta da cota por modelo e marca os que respondem'+(n<vis.length?' (só os livres)':''),k:'_all'}]:[]),
  ...usar.map(m=>({t:m,tg:etiquetas(k,m,inf,atual),nop:naoConversa(m,inf)})),
  ...(!todos&&esc.length?[{t:'Mostrar todos (+'+esc.length+')',s:'voz, imagem, vídeo, embeddings e outros que não servem para o chat',k:'_todos'}]:[])
 ];
 sheet('Modelos de '+PROV[k].n+' · ou digite o nome e Enter',items,m=>{
  if(m.k==='_all')return testAll();
  if(m.k==='_todos')return pickModel(true);
  pf.models[k]=m.t;Sv('pf',pf);hdr();rSet();testModel();
 },'free');
}

export{INUTIL,naoConversa,ehInutil,custo,semCota,falhou,anota,separa,etiquetas,listaModelos,guardaCtx,ctxSync,paraTestar,MODC,testModel,testAll,pickModel};
