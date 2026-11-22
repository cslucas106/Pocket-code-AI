/* Backup dos chats */
function dl(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function exportBackup(){
 const data={};
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^chats?:/.test(k))data[k]=L(k,null)}}catch{}
 const n=Object.keys(data).filter(k=>k.startsWith('chat:')).length;
 if(!n)return toast('Ainda não há chats para exportar.');
 dl('pocketcode-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify({app:'pocketcode-chats',v:1,date:new Date().toISOString(),data}));
 Sv('bkdate',Date.now());
 toast('Backup com '+n+' chat(s) gerado. Procure na pasta Downloads.',7000);
}
/* Lembrete: ao abrir o app, se há chats e o último backup passou de 7 dias (ou nunca houve), pergunta se quer exportar. Se disser que não, só volta a perguntar no dia seguinte. */
const BKDAYS=7;
function bkChats(){let n=0;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^chat:/.test(k)){const a=L(k,null);if(Array.isArray(a)&&a.some(x=>x&&x.role==='user'))n++}}}catch{}return n}
function bkRemind(){
 try{
  if(!bkChats())return;
  const now=Date.now(),day=864e5,last=+L('bkdate',0)||0,snz=+L('bksnooze',0)||0;
  if(last&&now-last<BKDAYS*day)return;
  if(snz&&now-snz<day)return;
  setTimeout(()=>{
   if(busy||SRV.locked||SRV.ok===false)return;
   const d=Math.floor((now-last)/day);
   if(confirm((last?'Faz '+d+' dia(s) que você não faz backup dos chats.':'Você ainda não fez backup dos seus chats.')+'\n\nSe você limpar os dados do navegador, eles somem. Exportar o backup agora? (vai para a pasta Downloads)'))exportBackup();
   else Sv('bksnooze',Date.now());
  },4000);
 }catch{}
}
/* Painel de teste das IAs: exportar e limpar (os registros ficam em TEL, app1; não entram no backup dos chats) */
function telExport(){
 if(!TEL.length)return toast('Ainda não há registros.');
 dl('pocketcode-teste-ias-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify({app:'pocketcode-tel',v:1,date:new Date().toISOString(),registros:TEL}));
 toast(TEL.length+' registro(s) exportado(s). Procure na pasta Downloads.',6000);
}
function telClear(){if(!TEL.length)return;if(!confirm('Apagar os '+TEL.length+' registros do painel de teste das IAs? Os chats não são afetados.'))return;TEL=[];telSave();rSet();toast('Registros apagados.')}
const cleanMsgs=a=>(Array.isArray(a)?a:[]).filter(x=>x&&['user','assistant','err','info'].includes(x.role)&&typeof x.content==='string').slice(-60).map(x=>({role:x.role,content:x.content,...(typeof x.show==='string'?{show:x.show}:{}),...(typeof x.via==='string'?{via:x.via}:{}),...(+x.img>0?{img:Math.min(4,+x.img|0)}:{}),...(x.cut?{cut:1}:{}),...(x.plan?{plan:1}:{}),...(x.auto?{auto:1}:{}),...(x.role==='info'&&x.act&&typeof x.act==='object'?{act:cleanAct(x.act)}:{})}));
function importBackup(){
 if(busy)return toast('Espere a IA terminar antes de importar.');
 pickFile('.json,application/json',false,async([f])=>{
  if(!f)return;
  try{
   const j=JSON.parse(await f.text()),d=j&&j.app==='pocketcode-chats'&&j.data;
   if(!d||typeof d!=='object')throw Error('Esse arquivo não é um backup do PocketCode.');
   const ks=Object.keys(d).filter(k=>/^chats?:/.test(k)),n=ks.filter(k=>k.startsWith('chat:')).length;
   if(!n)throw Error('O backup não tem nenhum chat.');
   if(!confirm('Importar '+n+' chat(s) deste backup? Chats com o mesmo código serão substituídos pelos do backup; os outros continuam como estão.'))return;
   for(const k of ks){
    if(k.startsWith('chat:'))Sv(k,cleanMsgs(d[k]));
    else{
     const o=d[k],ol=o&&Array.isArray(o.list)?o.list.filter(x=>x&&/^c[a-z0-9]*$/.test(x.id)&&typeof x.name==='string').map(x=>({id:x.id,name:x.name.slice(0,60)})):[];
     if(!ol.length)continue;
     const c=L(k,null);
     if(c&&Array.isArray(c.list)){ol.forEach(x=>{if(!c.list.some(y=>y.id===x.id))c.list.push(x)});Sv(k,c)}
     else Sv(k,{list:ol,cur:ol.some(x=>x.id===o.cur)?o.cur:ol[0].id});
    }
   }
   CI=cidx(cr());chatKey=ck(cr(),CI.cur);chat=L(chatKey,[]);CS={};live='';rChat();rChats();
   toast(n+' chat(s) importado(s).',6000);
  }catch(e){toast(e instanceof SyntaxError?'Esse arquivo não é um backup válido.':e.message,8000)}
 });
}

/* Editar arquivo na mão (sem IA) */
let edP='',edO='';
async function editFile(p){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 const f=tree.find(x=>x.path===p)||{};
 if(f.size>200000)return toast('Arquivo grande demais para editar aqui (máx. 200 KB).',6000);
 try{
  toast('Abrindo '+p+'…',60000);
  const c=await readFile(p);
  $('#toast').style.display='none';
  if(c.includes('\u0000'))return toast('Esse arquivo não é de texto e não dá para editar aqui.',6000);
  edP=p;edO=c;CS.ed='';$('#s-ed').innerHTML='';$('#edt').textContent='Editar · '+p;$('#edta').value=c;$('#edw').classList.add('on');
 }catch(e){toast(e.message,8000)}
}
const edGet=()=>{CH.ed={path:edP,code:$('#edta').value,msg:'Editar '+edP};return 'ed'};
async function edSave(mode){
 const code=$('#edta').value;
 if(code===edO)return toast('Nenhuma mudança para salvar.');
 await apply(edGet(),mode);
 if(/Commit feito|PR criado/.test(CS.ed||''))edO=code;
}
$('#eddf').onclick=()=>showDiff(edGet());
$('#edsv').onclick=()=>edSave('commit');
$('#edpr').onclick=()=>edSave('pr');
$('#edx').onclick=()=>{if($('#edta').value!==edO&&!confirm('Fechar sem salvar? As mudanças serão perdidas.'))return;$('#edw').classList.remove('on');$('#edta').value=''};

/* Tornar um app instalável no celular (PWA) */
function pwaPick(){
 const d=[...new Set(tree.filter(x=>APPIDX.test(x.path)).map(x=>x.path.split('/')[0]))].sort();
 if(!d.length)return toast('Nenhum app encontrado (uma pasta com index.html).',6000);
 sheet('Qual app tornar instalável?',d.map(x=>({t:x+'/',s:'cria ícone, manifest e tela cheia',d:x})),i=>pwaAsk(i.d));
}
function pwaIcon(sz,ch){
 const c=document.createElement('canvas');c.width=c.height=sz;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,sz,sz);
 g.addColorStop(0,'#10b981');g.addColorStop(1,'#6366f1');x.fillStyle=g;x.fillRect(0,0,sz,sz);
 x.fillStyle='#fff';x.font='700 '+Math.round(sz*.5)+'px system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(ch,sz/2,sz*.53);
 return c.toDataURL('image/png').split(',')[1];
}
/* sw.js dos apps instalados: tenta a internet primeiro (o app sempre atualiza) e, sem internet, abre a cópia guardada */
const PWA_SW_OLD='self.addEventListener("install",()=>self.skipWaiting());\nself.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));\nself.addEventListener("fetch",()=>{});\n';
const PWA_SW=[
'const C="pc-"+self.registration.scope;',
'self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["./","./index.html"])).catch(()=>{}).then(()=>self.skipWaiting()))});',
'self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));',
'self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||!/^https?:/.test(r.url))return;',
' e.respondWith(fetch(r).then(x=>{if(x&&(x.ok||x.type==="opaque")&&x.status!==206){const k=x.clone();caches.open(C).then(c=>c.put(r,k)).catch(()=>{})}return x}).catch(()=>caches.open(C).then(c=>c.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==="navigate"?c.match("./index.html"):undefined)))))});'
].join('\n')+'\n';
function pwaSwKind(old){
 if(old==null)return 'none';
 const n=t=>String(t).replace(/\s+/g,'');
 return n(old)===n(PWA_SW_OLD)?'old':n(old)===n(PWA_SW)?'new':'other';
}
/* Escolher o ícone: automático (inicial do título) ou uma imagem do celular. O seletor de arquivo abre direto do toque na lista, como o clipe de anexo */
function pwaAsk(d,btn){
 sheet('Ícone de "'+d+'/"',[{t:'🎨 Ícone automático',s:'a inicial do título sobre um fundo colorido',k:'a'},{t:'🖼 Escolher uma imagem',s:'foto ou logo do celular (vira quadrado, cortando o centro)',k:'i'}],i=>{
  if(i.k==='i')pickFile('image/*',false,f=>{if(f[0])pwaApp(d,btn,f[0])});else pwaApp(d,btn);
 });
}
function pwaLoad(file){
 return new Promise((ok,no)=>{const u=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{URL.revokeObjectURL(u);ok(im)};
  im.onerror=()=>{URL.revokeObjectURL(u);no(Error('Não consegui abrir essa imagem. Tente outra (JPG, PNG ou WebP).'))};
  im.src=u});
}
function pwaImg(im,sz){
 const c=document.createElement('canvas');c.width=c.height=sz;const x=c.getContext('2d'),w=im.naturalWidth||im.width,h=im.naturalHeight||im.height,m=Math.min(w,h);
 x.fillStyle='#0d1117';x.fillRect(0,0,sz,sz);x.drawImage(im,(w-m)/2,(h-m)/2,m,m,0,0,sz,sz);
 return c.toDataURL('image/png').split(',')[1];
}
async function pwaApp(d,btn,imgFile){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 if(btn)btn.disabled=true;
 try{
  toast('Lendo '+d+'/index.html…',60000);
  const h=await readFile(d+'/index.html');
  $('#toast').style.display='none';
  if(/rel=["']manifest["']/i.test(h)){
   let old=null;try{old=await readFile(d+'/sw.js')}catch{}
   const k=pwaSwKind(old);
   if(k==='old'){
    if(!confirm('Este app já é instalável, mas o sw.js dele é a versão antiga (não abre sem internet). Atualizar só o sw.js para abrir também offline? É um commit na branch '+branch+'.'))return;
    toast('Atualizando o sw.js…',60000);
    await commitTree([{path:d+'/sw.js',mode:'100644',type:'blob',content:PWA_SW}],'AI: sw.js offline em '+d);
    return toast('Pronto! Abra o app com internet uma vez (para guardar a cópia); depois ele abre também sem internet.',12000);
   }
   return toast(k==='new'?'Esse app já abre sem internet. Nada foi alterado.':'Esse app já tem um manifest. Nada foi alterado.',6000);
  }
  if(!/<head[^>]*>/i.test(h))return toast('Esse index.html não tem <head>. Peça à IA para corrigir antes.',7000);
  if(!confirm('Tornar "'+d+'/" instalável? Cria manifest.webmanifest, icon-192.png, icon-512.png e sw.js na pasta e acrescenta linhas no <head> do index.html. É um commit na branch '+branch+'.'))return;
  const m=h.match(/<title[^>]*>([\s\S]*?)<\/title>/i),ti=(m&&m[1].trim().replace(/\s+/g,' '))||d,ch=[...ti][0].toUpperCase();
  toast('Criando ícone e arquivos…',60000);
  const bl=async data=>(await(await gh(`/repos/${repo}/git/blobs`,{method:'POST',body:JSON.stringify({content:data,encoding:'base64'})})).json()).sha;
  let i192,i512;
  if(imgFile){const im=await pwaLoad(imgFile);i192=pwaImg(im,192);i512=pwaImg(im,512)}else{i192=pwaIcon(192,ch);i512=pwaIcon(512,ch)}
  const s1=await bl(i192),s2=await bl(i512);
  const mf={name:ti,short_name:ti.slice(0,12),display:'standalone',orientation:'portrait',start_url:'./',scope:'./',background_color:'#0d1117',theme_color:'#0d1117',icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any maskable'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]};
  const sw=PWA_SW;
  const tags='\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n'+(/name=["']theme-color["']/i.test(h)?'':'<meta name="theme-color" content="#0d1117">\n')+'<meta name="mobile-web-app-capable" content="yes">\n<script>if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{})<\/script>\n';
  const nh=h.replace(/<head[^>]*>/i,x=>x+tags);
  await commitTree([{path:d+'/manifest.webmanifest',mode:'100644',type:'blob',content:JSON.stringify(mf,null,2)+'\n'},{path:d+'/icon-192.png',mode:'100644',type:'blob',sha:s1},{path:d+'/icon-512.png',mode:'100644',type:'blob',sha:s2},{path:d+'/sw.js',mode:'100644',type:'blob',content:sw},{path:d+'/index.html',mode:'100644',type:'blob',content:nh}],'AI: tornar '+d+' instalável');
  ['manifest.webmanifest','icon-192.png','icon-512.png','sw.js'].forEach(n=>{if(!tree.some(x=>x.path===d+'/'+n))tree.push({path:d+'/'+n,type:'blob'})});rFiles();
  toast('Pronto! Em cerca de 1 minuto abra o app no navegador e use ⋮ → Instalar app (ou Adicionar à tela inicial).',12000);
 }catch(e){toast(e.message,8000)}
 finally{if(btn)btn.disabled=false}
}

/* Aviso de tamanho do contexto (aba Arquivos) */
function ctxInfo(){
 const e=$('#cx');if(!e)return;
 if(!ctx.length){e.style.display='none';return}
 const g=gemCtx(),lim=g?120000:40000;let tot=0,cut=0,unk=0;
 for(const p of ctx){const f=tree.find(x=>x.path===p);if(!f||f.size==null){unk++;continue}tot+=Math.min(f.size,lim);if(f.size>lim)cut++}
 const tk=Math.round(tot/4),y=g?[30000,100000]:[6000,12000],k=n=>n>=1000?(Math.round(n/100)/10)+' mil':String(n);
 e.style.display='block';e.style.color=tk>y[1]?'var(--r)':tk>y[0]?'#f0b429':'var(--g2)';
 e.innerHTML='📏 '+ctx.length+' arquivo(s) marcado(s): cerca de '+k(tot)+' caracteres (~'+k(tk)+' tokens)'+(tk>y[1]?'. Muito pesado: pode estourar a cota.':tk>y[0]?'. Já está pesado: desmarque o que não precisa.':'')+(cut?'<br>'+cut+' arquivo(s) passam de '+(lim/1000)+' mil caracteres e serão cortados.':'')+(unk?'<br>'+unk+' arquivo(s) sem tamanho conhecido (toque em ↻).':'')+'<br><span style="color:var(--m)">Os marcados são enviados de novo a cada mensagem.</span>';
}

/* Commit / PR */
function setSt(k,h){CS[k]=h;const e=document.getElementById('s-'+k);if(e)e.innerHTML=h}
async function apply(k,mode,auto){
 const c=CH[k];if(!c)return;
 if(busy&&k!=='ed')return toast('Espere a IA terminar a resposta atual.');
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 const msg=auto||prompt('Mensagem do commit:',c.msg||'AI: atualizar '+c.path);if(msg===null)return;
 const btns=document.querySelectorAll(`[data-k="${k}"]`);btns.forEach(b=>b.disabled=true);
 try{
  let target=branch;
  if(mode==='pr'){
   setSt(k,'Criando branch…');
   const ref=await(await gh(`/repos/${repo}/git/ref/heads/${encodeURI(branch)}`)).json();
   target='ai/'+c.path.split('/').pop().replace(/[^\w.-]/g,'-')+'-'+Date.now().toString(36);
   await gh(`/repos/${repo}/git/refs`,{method:'POST',body:JSON.stringify({ref:'refs/heads/'+target,sha:ref.object.sha})});
  }
  setSt(k,'Enviando commit…');
  let sha;try{sha=(await(await gh(`/repos/${repo}/contents/${encodeURI(c.path)}?ref=${encodeURIComponent(target)}`)).json()).sha}catch{}
  const put=await(await gh(`/repos/${repo}/contents/${encodeURI(c.path)}`,{method:'PUT',body:JSON.stringify({message:msg,content:b64(c.code),branch:target,...(sha?{sha}:{})})})).json();
   const nd=newAppDir([c.path]);
   if(!tree.some(f=>f.path===c.path)){tree.push({path:c.path,type:'blob'});rFiles()}
  if(mode==='pr'){
   const pr=await(await gh(`/repos/${repo}/pulls`,{method:'POST',body:JSON.stringify({title:msg,head:target,base:branch,body:'Gerado pelo PocketCode AI.'})})).json();
   lastPR={n:pr.number,head:target};
   setSt(k,`<span style="color:var(--g2)">PR criado:</span> <a href="${esc(pr.html_url)}" target="_blank" rel="noopener">#${pr.number} ${esc(pr.title)}</a><button class="btn gh" data-a="mergepr" data-n="${pr.number}">Aceitar (merge) e apagar branch</button><button class="btn gh2" data-a="closepr" data-n="${pr.number}">✖ Fechar sem aceitar</button>${actBtn(target,[c.path])}`);
  }else setSt(k,`<span style="color:var(--g2)">Commit feito em</span> <code>${esc(branch)}</code>${siteLink([c.path])}<button class="btn gh2" data-a="undo" data-sha="${put.commit.sha}" data-br="${esc(branch)}">↩ Desfazer este commit</button>${homeBtn(nd)}${pwaBtn(nd)}`);
 }catch(e){setSt(k,`<span style="color:var(--r)">${esc(e.message)}</span>`)}
 btns.forEach(b=>b.disabled=false);
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
 if(a==='commit'||a==='pr')apply(b.dataset.k,a);
 else if(a==='pcommit'||a==='ppr')applyProject(b.dataset.k,a==='ppr'?'pr':'commit');
 else if(a==='cont')cont()
 else if(a==='home')genHome(b)
 else if(a==='undo')undoCommit(b.dataset.sha,b.dataset.br,()=>{const st=b.closest('.st');if(st){const h='<span style="color:var(--g2)">Commit desfeito.</span>';st.innerHTML=h;CS[st.id.slice(2)]=h}},b)
 else if(a==='auto'){pf.auto=pf.auto===false;Sv('pf',pf);rSet()}
 else if(a==='filaauto'){pf.fila=pf.fila!==true;Sv('pf',pf);rSet()}
 else if(a==='perfpick')perfPick(b.dataset.id)
 else if(a==='lerauto'){pf.ler=pf.ler===false;Sv('pf',pf);rSet()}
 else if(a==='chkauto'){pf.chk=pf.chk===false;Sv('pf',pf);rSet()}
 else if(a==='actauto'){pf.act=pf.act===false;Sv('pf',pf);rSet()}
 else if(a==='actfixauto'){pf.actfix=pf.actfix!==true;Sv('pf',pf);rSet()}
 else if(a==='testeauto'){pf.teste=pf.teste!==true;Sv('pf',pf);rSet()}
 else if(a==='resumoauto'){pf.resumo=pf.resumo===false;Sv('pf',pf);rSet()}
 else if(a==='resumir')resumirChat()
 else if(a==='actrun')actRun(b.dataset.br,b.dataset.dir)
 else if(a==='actfix')actFix(+b.dataset.run,b.dataset.br,b.dataset.dir)
 else if(a==='wfmake')wfMake()
 else if(a==='prev')preview(b.dataset.k)
 else if(a==='mergepr')mergePR(+b.dataset.n,()=>{const st=b.closest('.st');if(st){const h='<span style="color:var(--g2)">PR #'+b.dataset.n+' aceito e branch apagada.</span><div class="hint">O site atualiza em cerca de 1 minuto.</div>';st.innerHTML=h;CS[st.id.slice(2)]=h}planMerged(+b.dataset.n)},b)
 else if(a==='closepr'){if(await closePR({number:+b.dataset.n})){const st=b.closest('.st');if(st){const h='<span style="color:var(--g2)">PR #'+b.dataset.n+' fechado sem aceitar.</span><div class="hint">A branch continua existindo; para apagá-la use 🗑 Apagar branch no seletor do topo.</div>';st.innerHTML=h;CS[st.id.slice(2)]=h}}}
 else if(a==='rmimg'){imgs.splice(+b.dataset.i,1);rPrev()}
 else if(a==='fmenu'){e.preventDefault();fileMenu(b.dataset.p)}
 else if(a==='newchat')newChat()
 else if(a==='bkexp')exportBackup()
 else if(a==='telexp')telExport()
 else if(a==='telclr')telClear()
 else if(a==='patch')preparePatch(b.dataset.k,b)
 else if(a==='mkrepo')mkRepo(b.dataset.k,b.dataset.v==='priv')
 else if(a==='openrepo')openRepo(b.dataset.r,b.dataset.b)
 else if(a==='bkimp')importBackup()
 else if(a==='pwa')pwaAsk(b.dataset.d,b)
 else if(a==='plan'){pf.plan=!pf.plan;Sv('pf',pf);rPlan();toast(pf.plan?'Planejar antes: ligado. A IA descreve o plano e espera seu OK.':'Planejar antes: desligado.',5000)}
 else if(a==='planok'){if(!busy)send('OK, pode gerar o código agora, seguindo o plano.')}
 else if(a==='planedit'){$('#ta').focus();toast('Escreva o que quer mudar no plano e envie.',5000)}
 else if(a==='task'){pf.task=!pf.task;Sv('pf',pf);rPlan();toast(pf.task?'Plano em tarefas: armado para a próxima mensagem. A IA propõe uma lista de passos e você aprova.':'Plano em tarefas: desligado.',6000)}
 else if(a==='taskgo')taskGo(b.dataset.k)
 else if(a==='taskedit'){$('#ta').focus();toast('Escreva o que quer mudar no plano e envie (arme 📋 de novo se quiser outra lista).',6000)}
 else if(a==='taskmerge')taskMerge(b)
 else if(a==='tasknext')taskNext()
 else if(a==='taskredo')taskRedo()
 else if(a==='taskstop')taskStop()
 else if(a==='openchat')useChat(b.dataset.id)
 else if(a==='chatmenu'){e.preventDefault();chatMenu(b.dataset.id)}
 else if(a==='diff')showDiff(b.dataset.k)
 else if(a==='copy'){try{await navigator.clipboard.writeText(CB[b.dataset.n]);b.textContent='Copiado';setTimeout(()=>b.textContent='Copiar',1200)}catch{toast('Não foi possível copiar')}}
 else if(a==='use'){e.preventDefault();pf.prov=b.dataset.p;Sv('pf',pf);hdr();rSet()}
 else if(a==='models'){e.preventDefault();pf.prov=b.dataset.p;Sv('pf',pf);hdr();pickModel()}
 else if(a==='pw'){const v=prompt('Senha do app (a mesma de APP_PASSWORD):');if(v!==null){pw=v.trim();Sv('pw',pw);askedPw=1;loadCfg()}}
 else if(a==='testgh'){try{const u=await(await gh('/user')).json();toast('Conectado como '+u.login)}catch(x){toast(x.message)}}
});

hdr();rFiles();rSet();rChat();loadCfg();bkRemind();
