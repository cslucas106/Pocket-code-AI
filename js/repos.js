/* Sheet */
function closeSh(){$('#sh').classList.remove('on')}
function sheet(title,items,pick,filter){
 $('#sh-t').textContent=title;const f=$('#sh-q');f.style.display=filter?'':'none';f.value='';
 const draw=()=>{const q=f.value.toLowerCase();$('#sh-l').innerHTML=items.map((i,n)=>[i,n]).filter(([i])=>i.t.toLowerCase().includes(q)).map(([i,n])=>`<button class="it ${i.nop?'off':''}" data-n="${n}"><b>${esc(i.t)}</b><small>${esc(i.s||'')}</small></button>`).join('')||'<div class="em">Nada encontrado</div>'};
 f.oninput=draw;f.onkeydown=e=>{if(e.key==='Enter'&&(filter==='free'&&f.value.trim()||filter==='manual'&&f.value.includes('/'))){closeSh();pick({t:f.value.trim()})}};
 draw();$('#sh-l').onclick=e=>{const b=e.target.closest('.it');if(b){const it=items[b.dataset.n];if(it.nop)return;closeSh();pick(it)}};
 $('#sh').classList.add('on');
}
$('#sh').onclick=e=>{if(e.target.id==='sh')closeSh()};
/* Chat livre: o primeiro item do menu de repositórios leva para a conversa sem GitHub */
function setFree(on){
 if(busy)return toast('Espere a IA terminar antes de trocar de modo.');
 if(on===free)return;
 free=on;Sv('free',free);swChat();hdr();rFiles();
 if(!free&&SRV.ok&&SRV.github&&repo)loadTree();
 tab('chat');toast(on?'Chat livre: conversa com a IA sem GitHub.':'De volta ao repositório '+repo+'.',4000);
}
const freeIt=()=>({t:free?'💬 Chat livre · ativo':'💬 Chat livre (sem GitHub)',s:'conversar com a IA sem repositório, arquivos nem commits',fr:1});
const backIt=()=>free&&repo?[{t:'↩ Voltar para '+repo,s:'branch '+branch,back:1}]:[];
async function openRepos(){
 const pick=r=>{if(r.fr)return setFree(true);if(r.back)return setFree(false);if(r.nw)return newRepo();if(busy)return toast('Espere a IA terminar antes de trocar de repositório.');repo=r.t;branch=r.d||'main';Sv('repo',repo);Sv('branch',branch);ctx=[];Sv('ctx',ctx);exitFree();swChat();hdr();loadTree();openBranches()};
 sheet('Repositórios',[freeIt(),...backIt(),{t:'Carregando…',nop:1}],pick);
 try{const a=await(await gh('/user/repos?per_page=100&sort=updated')).json();
  sheet('Repositórios (ou digite dono/nome e Enter)',[freeIt(),...backIt(),{t:'+ Criar novo repositório',s:'cria no GitHub já com README',nw:1},...a.map(r=>({t:r.full_name,s:(r.private?'privado · ':'')+r.default_branch,d:r.default_branch}))],pick,'manual')
 }catch(e){sheet('Repositórios',[freeIt(),...backIt(),{t:'Não consegui listar os repositórios',s:e.message,nop:1}],pick)}
}
const pagesBase=()=>{const [o,n]=repo.split('/'),u=o.toLowerCase();return n.toLowerCase()===u+'.github.io'?`https://${u}.github.io/`:`https://${u}.github.io/${n}/`};
function siteUrl(paths){const b=pagesBase(),d=[...new Set(paths.map(p=>p.includes('/')?p.split('/')[0]:''))];
 if(d.length===1&&d[0])return b+d[0]+'/';
 const r=paths.find(p=>/(^|\/)index\.html$/.test(p));return r?b+r.replace(/index\.html$/,''):b+paths[0]}
const siteLink=p=>repo?` · <a href="${esc(siteUrl(p))}" target="_blank" rel="noopener">Abrir site</a>`:'';
/* aviso no lugar dos botões enquanto a IA ainda está escrevendo (usado também no app5) */
const HOLD='<div class="hint">⏳ Recebendo… os botões aparecem quando a IA terminar.</div>';
function projCard(files,mi,h){
 const key=mi+'_p';CH[key]={files};
 return `<div class="card"><div class="cp">📦 Projeto · ${files.length} arquivos</div>`+files.map(f=>{const ls=f.code.split('\n');return `<details><summary class="dt">${esc(f.path)}</summary><pre>${esc(ls.slice(0,14).join('\n')+(ls.length>14?'\n…':''))}</pre></details>`}).join('')+`<div class="st" id="s-${key}">${CS[key]||''}</div>${h?HOLD:`${files.some(f=>/\.html?$/i.test(f.path))?`<button class="btn ai" data-a="prev" data-k="${key}">👁 Ver prévia</button>`:''}<button class="btn gh2" data-a="diff" data-k="${key}">🔍 Ver mudanças</button><button class="btn gh" data-a="pcommit" data-k="${key}">Enviar tudo num commit</button><button class="btn gh2" data-a="ppr" data-k="${key}">Criar Branch + Abrir PR</button>`}</div>`;
}
let lastPR=null; /* {n,head} do último PR aberto por apply/applyProject (o plano em tarefas, app5, lê daqui) */
async function applyProject(k,mode,auto){
 const c=CH[k];if(!c)return;
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 const msg=auto||prompt('Mensagem do commit:','AI: '+c.files.length+' arquivos');if(msg===null)return;
 const btns=document.querySelectorAll(`[data-k="${k}"]`);btns.forEach(b=>b.disabled=true);
 try{
  setSt(k,'Lendo branch…');
  const ref=await(await gh(`/repos/${repo}/git/ref/heads/${encodeURI(branch)}`)).json();
  const base=await(await gh(`/repos/${repo}/git/commits/${ref.object.sha}`)).json();
  setSt(k,'Montando commit…');
  const tr=await(await gh(`/repos/${repo}/git/trees`,{method:'POST',body:JSON.stringify({base_tree:base.tree.sha,tree:c.files.map(f=>({path:f.path,mode:'100644',type:'blob',content:f.code}))})})).json();
  const cm=await(await gh(`/repos/${repo}/git/commits`,{method:'POST',body:JSON.stringify({message:msg,tree:tr.sha,parents:[ref.object.sha]})})).json();
  const paths=c.files.map(f=>f.path),nd=newAppDir(paths);
  if(mode==='pr'){
   const target='ai/'+paths[0].split('/')[0].replace(/[^\w.-]/g,'-')+'-'+Date.now().toString(36);
   await gh(`/repos/${repo}/git/refs`,{method:'POST',body:JSON.stringify({ref:'refs/heads/'+target,sha:cm.sha})});
   const pr=await(await gh(`/repos/${repo}/pulls`,{method:'POST',body:JSON.stringify({title:msg,head:target,base:branch,body:'Gerado pelo PocketCode AI.'})})).json();
   lastPR={n:pr.number,head:target};
   setSt(k,`<span style="color:var(--g2)">PR criado:</span> <a href="${esc(pr.html_url)}" target="_blank" rel="noopener">#${pr.number} ${esc(pr.title)}</a><button class="btn gh" data-a="mergepr" data-n="${pr.number}">Aceitar (merge) e apagar branch</button><button class="btn gh2" data-a="closepr" data-n="${pr.number}">✖ Fechar sem aceitar</button>${actBtn(target,paths)}`);
  }else{
   await gh(`/repos/${repo}/git/refs/heads/${encodeURI(branch)}`,{method:'PATCH',body:JSON.stringify({sha:cm.sha})});
   setSt(k,`<span style="color:var(--g2)">${paths.length} arquivos enviados em</span> <code>${esc(branch)}</code>${siteLink(paths)}<div class="hint">O site atualiza em cerca de 1 minuto.</div><button class="btn gh2" data-a="undo" data-sha="${cm.sha}" data-br="${esc(branch)}">↩ Desfazer este commit</button>${homeBtn(nd)}${pwaBtn(nd)}`);
  }
  paths.forEach(p=>{if(!tree.some(t=>t.path===p))tree.push({path:p,type:'blob'})});rFiles();
 }catch(e){setSt(k,`<span style="color:var(--r)">${esc(e.message)}</span>`)}
 btns.forEach(b=>b.disabled=false);
}
/* Página inicial (lista de apps) */
const HOMEMARK='pocketcode-home',APPIDX=/^[^/.][^/]*\/index\.html$/i;
const newAppDir=paths=>paths.filter(p=>APPIDX.test(p)).map(p=>p.split('/')[0]).find(d=>!tree.some(f=>f.path.startsWith(d+'/')))||'';
const pwaBtn=d=>d?'<button class="btn gh2" data-a="pwa" data-d="'+esc(d)+'">📲 Tornar instalável no celular</button>':'';
const homeBtn=d=>d?'<button class="btn gh2" data-a="home">📋 Adicionar à página inicial</button>':'';
async function genHome(btn,auto,pre){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 if(btn)btn.disabled=true;
 try{
  if(!auto)toast('Lendo os apps…',60000);
  const t=(await(await gh(`/repos/${repo}/git/trees/${encodeURI(branch)}?recursive=1`)).json()).tree.filter(x=>x.type==='blob');
  const dirs=[...new Set(t.filter(x=>APPIDX.test(x.path)).map(x=>x.path.split('/')[0]))].sort();
  if(!dirs.length&&!auto){$('#toast').style.display='none';return toast('Nenhum app encontrado (uma pasta com index.html).',6000)}
  const old=t.find(x=>x.path==='index.html');
  const cur=old?await readFile('index.html'):'';
  if(auto&&(!old||!cur.includes(HOMEMARK)))return;
  if(!auto&&old&&!cur.includes(HOMEMARK)&&!confirm('Já existe um index.html na raiz que não foi criado pelo PocketCode. Substituir?')){$('#toast').style.display='none';return}
  const items=[];
  for(const d of dirs){let ti=d;try{const m=(await readFile(d+'/index.html')).match(/<title[^>]*>([\s\S]*?)<\/title>/i);if(m&&m[1].trim())ti=m[1].trim().replace(/\s+/g,' ')}catch{}items.push({d,ti})}
  const html='<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="generator" content="'+HOMEMARK+'">\n<title>Meus apps</title>\n<style>body{margin:0;padding:24px 16px;background:#0d1117;color:#e6edf3;font:16px/1.5 system-ui,sans-serif}main{max-width:560px;margin:0 auto}h1{font-size:22px}a{display:block;margin:10px 0;padding:14px 16px;border:1px solid #30363d;border-radius:12px;background:#161b22;color:#58a6ff;text-decoration:none}small{display:block;color:#8b949e;font-size:12px}</style>\n</head>\n<body>\n<main>\n<h1>Meus apps</h1>\n'+(items.length?items.map(i=>'<a href="'+encodeURI(i.d)+'/">'+esc(i.ti)+'<small>'+esc(i.d)+'/</small></a>').join('\n'):'<p>Nenhum app ainda.</p>')+'\n</main>\n</body>\n</html>\n';
  if(auto&&cur===html)return;
  if(!auto)toast('Enviando a página inicial…',60000);
  await gh(`/repos/${repo}/contents/index.html`,{method:'PUT',body:JSON.stringify({message:'AI: página inicial com '+items.length+' app(s)',content:b64(html),branch,...(old?{sha:old.sha}:{})})});
  if(!tree.some(x=>x.path==='index.html')){tree.push({path:'index.html',type:'blob'});rFiles()}
  toast((pre||'')+'Página inicial '+(auto?'atualizada':'pronta')+' com '+items.length+' app(s). O site atualiza em cerca de 1 minuto.',8000);
 }catch(e){toast(auto?'Não consegui atualizar a página inicial: '+e.message:e.message,8000)}
 finally{if(btn)btn.disabled=false}
}
async function enablePages(){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 try{
  await gh(`/repos/${repo}/pages`,{method:'POST',body:JSON.stringify({source:{branch,path:'/'}})});
  toast('GitHub Pages ativado. O site entra no ar em cerca de 1 minuto.',7000);
 }catch(e){toast(/already|enabled/i.test(e.message)?'O Pages já está ativo neste repositório.':e.message,8000)}
}
async function statusPages(){
 try{const j=await(await gh(`/repos/${repo}/pages`)).json();toast('Pages ativo ('+(j.status||'?')+'): '+j.html_url,8000)}
 catch(e){toast(/not found/i.test(e.message)?'Pages desativado neste repositório.':e.message,8000)}
}
function siteSheet(){
 if(!repo)return toast('Escolha um repositório.');
 const b=pagesBase(),dirs=[...new Set(tree.filter(f=>f.path.includes('/')).map(f=>f.path.split('/')[0]))];
 sheet('Site do repositório',[{t:'Abrir site (raiz)',s:b,u:b},...dirs.map(d=>({t:'Abrir '+d+'/',s:b+d+'/',u:b+d+'/'})),{t:'📋 Gerar página inicial',s:'index.html na raiz com links dos apps',k:'_home'},{t:'📲 Tornar um app instalável…',s:'ícone e tela cheia no celular',k:'_pwa'},{t:'Ativar GitHub Pages',s:'publica a branch '+branch,k:'_on'},{t:'Ver status do Pages',s:'',k:'_st'}],i=>{if(i.u)window.open(i.u,'_blank');else if(i.k==='_home')genHome();else if(i.k==='_pwa')pwaPick();else if(i.k==='_on')enablePages();else statusPages()});
}
async function newRepo(){
 if(busy)return toast('Espere a IA terminar antes de criar outro repositório.');
 const n=prompt('Nome do novo repositório:','meus-apps');if(!n)return;
 const priv=confirm('Repositório PRIVADO? OK = privado. Cancelar = público (necessário para GitHub Pages grátis).');
 try{const r=await(await gh('/user/repos',{method:'POST',body:JSON.stringify({name:n.trim().replace(/\s+/g,'-'),private:priv,auto_init:true})})).json();
  repo=r.full_name;branch=r.default_branch;Sv('repo',repo);Sv('branch',branch);ctx=[];Sv('ctx',ctx);exitFree();swChat();hdr();loadTree();toast('Repositório criado: '+repo);if(!priv&&confirm('Ativar o GitHub Pages agora?'))enablePages()}catch(e){toast(e.message)}
}
async function openBranches(){
 if(free||!repo)return openRepos();
 sheet('Branches',[{t:'Carregando…',nop:1}],()=>{});
 try{const a=await(await gh(`/repos/${repo}/branches?per_page=100`)).json();
  sheet('Branches de '+repo,[{t:'🔀 Pull requests abertos',s:'ver prévia, aceitar ou fechar',pr:1},{t:'↩ Desfazer último commit',s:'da branch ativa, sem apagar o histórico',un:1},{t:'🗑 Apagar uma branch…',s:'remove branches que você não usa mais',del:1},...a.map(b=>({t:b.name,s:b.name===branch?'ativa':''}))],b=>{if(b.un)return undoLast();if(b.pr)return openPRs();if(b.del)return delBranches();branch=b.t;Sv('branch',branch);ctx=[];Sv('ctx',ctx);hdr();loadTree()},true)
 }catch(e){closeSh();toast(e.message)}
}
async function delBranches(){
 sheet('Apagar branch',[{t:'Carregando…',nop:1}],()=>{});
 try{
  const d=(await(await gh(`/repos/${repo}`)).json()).default_branch;
  const a=(await(await gh(`/repos/${repo}/branches?per_page=100`)).json()).filter(b=>b.name!==d&&b.name!==branch);
  if(!a.length){closeSh();return toast('Nenhuma branch para apagar.')}
  sheet('Apagar qual branch?',a.map(b=>({t:b.name,s:'toque para apagar'})),async b=>{
   if(!confirm('Apagar a branch '+b.t+'? Se ela tiver um PR aberto, o PR será fechado. A '+d+' não é afetada.'))return;
   try{await gh(`/repos/${repo}/git/refs/heads/${encodeURI(b.t)}`,{method:'DELETE'});toast('Branch apagada: '+b.t)}catch(e){toast(e.message)}
  },true)
 }catch(e){closeSh();toast(e.message)}
}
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
function hdr(){
 $('#repoT').textContent=free?'💬 Chat livre':repo?repo.split('/')[1]||repo:'Escolher Repo';
 $('#brT').textContent=free?'sem GitHub':'⎇ '+(branch||'sem branch');
 $('#pv').textContent=(PROV[pf.prov]||{n:'IA'}).n.toUpperCase();$('#pm').textContent=model();
 $('#pdot').className='dot'+(SRV.ai[pf.prov]?' ok':'');
 const n=ctx.length;$('#cn').textContent=free?'':'• '+n+' arq. no contexto';
 $('#ready').textContent=SRV.ok===false?'Proxy offline':free?(SRV.ai[pf.prov]?'Chat livre pronto':'Configurar APIs'):SRV.ai[pf.prov]&&SRV.github?'Agente pronto':'Configurar APIs';
 /* no Chat livre não há arquivos, atalhos de código nem plano */
 document.querySelectorAll('nav button[data-tab="files"]').forEach(b=>b.style.display=free?'none':'');
 $('#chips').style.display=free?'none':'';
 $('#ta').placeholder=free?'Converse com a IA…':'Peça uma alteração, novo arquivo ou revisão';
 ctxInfo();
}
$('#brT').onclick=e=>{e.stopPropagation();openBranches()};
$('#cn').onclick=()=>tab('files');

/* Abas */
function tab(n){
 document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x.dataset.tab===n));
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+n));
 if(n==='chat')scrollEnd();
 if(n==='chats')rChats();
 if(n==='set')rSet(); /* atualiza o painel de teste das IAs */
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$('#chips').innerHTML='<button id="planb" data-a="plan"></button><button id="taskb" data-a="task"></button>'+CHIPS.map((c,i)=>`<button data-c="${i}">${esc(c.split('|')[0])}</button>`).join('');
$('#chips').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;$('#ta').value=CHIPS[b.dataset.c].split('|')[1];grow();$('#ta').focus()};
function rPlan(){const b=$('#planb');b.classList.toggle('on',!!pf.plan);b.textContent='🧭 Planejar antes: '+(pf.plan?'ligado':'desligado');const t=$('#taskb');t.classList.toggle('on',!!pf.task);t.textContent='📋 Plano em tarefas: '+(pf.task?'armado':'desligado')}
rPlan();

/* Arquivos */
function rFiles(){
 const q=$('#q').value.toLowerCase(),a=tree.filter(f=>f.path.toLowerCase().includes(q));
 $('#fl').innerHTML=free?'<div class="em">No Chat livre não há arquivos. Escolha um repositório no topo para usar esta aba.</div>':!repo?'<div class="em">Escolha um repositório no topo para listar os arquivos.</div>':!tree.length?'<div class="em">Nenhum arquivo carregado.</div>':
 a.slice(0,400).map(f=>`<label class="fi"><input type="checkbox" data-p="${esc(f.path)}" ${ctx.includes(f.path)?'checked':''}><span class="fn">${esc(f.path)}</span><small>${f.size?Math.max(1,Math.round(f.size/1024))+'k':''}</small><button class="mn" data-a="fmenu" data-p="${esc(f.path)}" aria-label="Opções do arquivo">⋯</button></label>`).join('')+(a.length>400?`<div class="em">Mostrando 400 de ${a.length}. Refine a busca.</div>`:'');
 hdr();
}
$('#q').oninput=rFiles;$('#reload').onclick=loadTree;$('#siteBtn').onclick=()=>siteSheet();
$('#clrSel').onclick=()=>{ctx=[];Sv('ctx',ctx);rFiles()};
$('#fl').onchange=e=>{const p=e.target.dataset.p;if(!p)return;ctx=e.target.checked?[...new Set([...ctx,p])]:ctx.filter(x=>x!==p);Sv('ctx',ctx);hdr()};

