/* Escolha e teste de provedor/modelo de IA, imagem/vídeo (mediaScan), pickModel. */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): SRV, pf (estado do app). */
import{$,H,PROV,Sv,model,pq,publicar,toast}from'./base.js';
import{openBranches}from'./branches.js';
import{ai}from'./chamada-ia.js';
import{openRepos}from'./repos-menu.js';
import{sheet}from'./sheet.js';
import{hdr}from'./cabecalho-abas.js';
import{rSet}from'./painel-apis.js';
$('#repoBtn').onclick=e=>{e.target.closest('em')?openBranches():openRepos()};
$('#pill').onclick=()=>sheet('Provedor e modelo de IA',[...Object.entries(PROV).map(([k,p])=>({t:p.n+' | '+(pf.models[k]||p.m),s:SRV.ai[k]?(k===pf.prov?'ativo':'pronto'):'sem chave no Cloudflare',k,nop:!SRV.ai[k]})),{t:'Alterar modelo do provedor ativo',s:model(),k:'_m'},{t:'🖼️🎬 Quais IAs geram imagem ou vídeo?',s:'olha a lista de cada provedor (não usa cota)',k:'_media'}],i=>{
 if(i.k==='_media')return mediaScan();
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
/* Imagem e vídeo: o proxy marca os modelos (info) sem gastar cota. Esta lista só identifica; a imagem é gerada pelo botão 🖼️ (Workers AI) e vídeo ainda não existe. */
const mediaTag=x=>x?(x.i?'🖼️ imagem ':'')+(x.v?'🎬 vídeo ':'')+(x.c?'· também conversa':'· só gera mídia, não serve para o chat'):'';
async function mediaScan(){
 toast('Procurando modelos de imagem e vídeo…',60000);
 const rows=[],bad=[];
 for(const k of Object.keys(PROV)){
  if(!SRV.ai[k])continue;
  try{const r=await fetch('/api/models?'+pq(k),{headers:H()});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);
   for(const m of j.models||[]){const x=(j.info||{})[m];if(x)rows.push({t:PROV[k].n+' | '+m,s:mediaTag(x)})}
  }catch{bad.push(PROV[k].n)}
 }
 $('#toast').style.display='none';
 const head={t:'Imagem: use o botão 🖼️ do chat. Vídeo: ainda não existe',s:'esta lista só mostra quais IAs de texto têm esse recurso (pelo que o provedor informa e pelo nome do modelo)',nop:1};
 sheet('Imagem e vídeo',[head,...(rows.length?rows:[{t:'Nenhum modelo de imagem ou vídeo encontrado',s:'nos provedores configurados',nop:1}]),...(bad.length?[{t:'Não consegui ler: '+bad.join(', '),s:'tente de novo mais tarde',nop:1}]:[])],()=>{},rows.length>8)
}
async function pickModel(){
 const k=pf.prov;let list=[],inf={};
 sheet('Modelos de '+PROV[k].n,[{t:'Carregando…',nop:1}],()=>{});
 try{const r=await fetch('/api/models?'+pq(k),{headers:H()});const j=await r.json();if(!r.ok)throw Error(j.error||r.status);list=j.models;inf=j.info||{}}catch(e){toast(e.message)}
 const okl=(pf.ok||{})[k]||[];list.sort((a,b)=>okl.includes(b)-okl.includes(a));
 sheet('Modelo de '+PROV[k].n+' (ou digite o nome e Enter)',[{t:'Testar todos os modelos (usa cota)',s:'marca com ✅ os que respondem',k:'_all'},{t:'🖼️🎬 Quais IAs geram imagem ou vídeo?',s:'olha todos os provedores (não usa cota)',k:'_media'},...list.map(m=>({t:m,s:(m===model()?'ativo · ':'')+(okl.includes(m)?'✅ testado · ':'')+mediaTag(inf[m]),nop:!!inf[m]&&!inf[m].c}))],m=>{if(m.k==='_all')return testAll();if(m.k==='_media')return mediaScan();pf.models[k]=m.t;Sv('pf',pf);hdr();rSet();testModel()},'free');
}

export{testModel,testAll,mediaTag,mediaScan,pickModel};
publicar({testModel,testAll,mediaTag,mediaScan,pickModel});
