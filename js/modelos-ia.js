/* Escolha e teste de provedor/modelo de IA (pickModel, testModel, testAll). */
import{$,H,PROV,SRV,Sv,model,pf,pq,toast}from'./base.js';
import{openBranches}from'./branches.js';
import{ai}from'./chamada-ia.js';
import{openRepos}from'./repos-menu.js';
import{sheet}from'./sheet.js';
import{hdr}from'./cabecalho-abas.js';
import{rSet}from'./painel-apis.js';
$('#repoBtn').onclick=e=>{e.target.closest('em')?openBranches():openRepos()};
$('#pill').onclick=()=>sheet('Provedor e modelo de IA',[...Object.entries(PROV).map(([k,p])=>({t:p.n+' | '+(pf.models[k]||p.m),s:SRV.ai[k]?(k===pf.prov?'ativo':'pronto'):'sem chave no Cloudflare',k,nop:!SRV.ai[k]})),{t:'Alterar modelo do provedor ativo',s:model(),k:'_m'},{t:'🖼️🎬 Quais IAs geram imagem ou vídeo?',s:'olha a lista de cada provedor (não usa cota)',k:'_media'}],i=>{
 if(i.k==='_m'){pickModel()}else{pf.prov=i.k;Sv('pf',pf)}hdr();rSet()});
async function testModel(){
 toast('Testando '+model()+'…',60000);
 try{const t=await ai([{role:'user',content:'Responda apenas: ok'}],'Responda de forma curta.');pf.ok=pf.ok||{};pf.ok[pf.prov]=[...new Set([...(pf.ok[pf.prov]||[]),model()])];Sv('pf',pf);toast('✅ '+model()+' respondeu: '+String(t).slice(0,30),5000)}
 catch(e){pf.ok=pf.ok||{};pf.ok[pf.prov]=(pf.ok[pf.prov]||[]).filter(x=>x!==model());Sv('pf',pf);toast('❌ '+String(e.message).slice(0,200),9000)}
}
async function testAll(){
 const k=pf.prov;let list=[],inf={};
 try{const r=await fetch('/api/models?'+pq(k),{headers:H()});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);list=j.models;inf=j.info||{}}catch(e){return toast(e.message)}
 list=list.filter(m=>!/tts|image|embed|robotic|live|audio|veo|imagen|aqa/i.test(m)&&(inf[m]||{c:1}).c!==0);
 const good=[];
 for(let i=0;i<list.length;i++){
  toast('Testando '+(i+1)+'/'+list.length+': '+list[i],60000);
  try{await ai([{role:'user',content:'Responda apenas: ok'}],'Responda de forma curta.',list[i]);good.push(list[i])}catch{}
  await new Promise(r=>setTimeout(r,800));
 }
 pf.ok=pf.ok||{};pf.ok[k]=good;Sv('pf',pf);hdr();toast('✅ '+good.length+' de '+list.length+' modelos funcionam. Eles aparecem primeiro na lista.',8000);
}
async function pickModel(){
 const k=pf.prov;let list=[],inf={};
 sheet('Modelos de '+PROV[k].n,[{t:'Carregando…',nop:1}],()=>{});
 try{const r=await fetch('/api/models?'+pq(k),{headers:H()});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);list=j.models;inf=j.info||{}}catch(e){toast(e.message)}
 const okl=(pf.ok||{})[k]||[];list.sort((a,b)=>okl.includes(b)-okl.includes(a));
 sheet('Modelo de '+PROV[k].n+' (ou digite o nome e Enter)',[{t:'Testar todos os modelos (usa cota)',s:'marca com ✅ os que respondem',k:'_all'},...list.map(m=>({t:m,s:(m===model()?'ativo · ':'')+(okl.includes(m)?'✅ testado · ':''),nop:!!inf[m]&&!inf[m].c}))],m=>{if(m.k==='_all')return testAll();pf.models[k]=m.t;Sv('pf',pf);hdr();rSet();testModel()},'free');
}

export{testModel,testAll,pickModel};
