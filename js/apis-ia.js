/* Anexos: imagens para a IA e upload para o repositório */
let imgs=[];
function rPrev(){const e=$('#prev');e.classList.toggle('on',imgs.length>0);e.innerHTML=imgs.map((m,i)=>`<div class="th"><img src="${m.url}" alt=""><button data-a="rmimg" data-i="${i}" aria-label="Remover imagem">×</button></div>`).join('')}
function pickFile(accept,multi,cb){const i=document.createElement('input');i.type='file';i.accept=accept;i.multiple=!!multi;i.onchange=()=>cb([...i.files]);i.click()}
function shrink(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();
 im.onload=()=>{const k=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);const d=c.toDataURL('image/jpeg',.85);res({mime:'image/jpeg',data:d.split(',')[1],url:d,name:file.name})};
 im.onerror=()=>{URL.revokeObjectURL(u);rej(Error('Não consegui abrir a imagem '+file.name))};im.src=u})}
async function addImgs(files){
 for(const f of files){if(imgs.length>=4){toast('Máximo de 4 imagens por mensagem.');break}try{imgs.push(await shrink(f))}catch(e){toast(e.message)}}
 rPrev();
}
function uploadFile(){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 pickFile('*/*',false,async([f])=>{
  if(!f)return;
  if(f.size>10*1024*1024)return toast('Arquivo grande demais (máx. 10 MB).');
  const path=(prompt('Caminho no repositório (ex.: todo-list/icone.png):',f.name)||'').trim().replace(/^\/+/,'');
  if(!path)return;
  try{
   toast('Enviando…',60000);
   const buf=new Uint8Array(await f.arrayBuffer());let bin='';for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));
   let sha;try{sha=(await(await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(branch)}`)).json()).sha}catch{}
   if(sha&&!confirm('Já existe um arquivo em '+path+'. Substituir?')){$('#toast').style.display='none';return}
   await gh(`/repos/${repo}/contents/${encodeURI(path)}`,{method:'PUT',body:JSON.stringify({message:'AI: enviar '+path,content:btoa(bin),branch,...(sha?{sha}:{})})});
   if(!tree.some(x=>x.path===path)){tree.push({path,type:'blob'});tree.sort((a,b)=>a.path.localeCompare(b.path));rFiles()}
   toast('Enviado: '+path+' (commit em '+branch+')',6000);
  }catch(e){toast(e.message,8000)}
 });
}
$('#att').onclick=()=>free?pickFile('image/*',true,addImgs):sheet('Anexar',[{t:'🖼 Imagem para a IA ver',s:'print, foto ou desenho (até 4)',k:'img'},{t:'📂 Arquivos do repositório',s:'escolher o que a IA vai ler',k:'ctx'},{t:'⬆️ Enviar arquivo para o repositório',s:'foto, ícone ou outro arquivo do celular',k:'up'}],i=>{
 if(i.k==='img')pickFile('image/*',true,addImgs);else if(i.k==='ctx')tab('files');else uploadFile();
});

/* Gerar imagem (Cloudflare Workers AI): a imagem fica na memória (GI) e uma cópia no IndexedDB do navegador (as 30 mais novas), para não sumir ao recarregar */
const GI={},GIT={};let gdbP,gT;
const gdb=()=>gdbP||(gdbP=new Promise((ok,no)=>{try{const q=indexedDB.open('pocketcode-img',1);q.onupgradeneeded=()=>q.result.createObjectStore('img',{keyPath:'id'});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}catch(e){no(e)}}));
async function gput(id,g){
 try{
  const db=await gdb();
  await new Promise((ok,no)=>{const t=db.transaction('img','readwrite'),st=t.objectStore('img');st.put({id,t:Date.now(),...g});const all=[],c=st.openCursor();
   c.onsuccess=()=>{const k=c.result;if(k){all.push({id:k.value.id,t:k.value.t});k.continue()}else all.sort((a,b)=>b.t-a.t).slice(30).forEach(x=>st.delete(x.id))};
   t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});
 }catch{}
}
async function gload(id){
 try{
  const db=await gdb();
  const r=await new Promise((ok,no)=>{const q=db.transaction('img').objectStore('img').get(id);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
  if(r){GI[id]={p:r.p,mime:r.mime,data:r.data};return true}
 }catch{}
 GIT[id]=2;return false;
}
async function gget(id){return GI[id]||((await gload(id))?GI[id]:null)}
const gname=p=>p.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'imagem';
async function genImage(){
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(SRV.ok===false||SRV.locked)return toast(offMsg(),6000);
 const p=(prompt('Descreva a imagem (em inglês costuma ficar melhor):',$('#ta').value)||'').trim();
 if(!p)return;
 $('#ta').value='';grow();
 chat.push({role:'user',content:'Gerar imagem: '+p});
 busy=true;$('#snd').disabled=true;rChat();
 try{
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),60000);let j;
  try{
   const r=await fetch('/api/image',{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/json',...H()},body:JSON.stringify({prompt:p})});
   j=await r.json().catch(()=>({error:'Resposta inválida do proxy ('+r.status+')'}));
   if(!r.ok)throw Error(j.error||r.status);
  }catch(e){throw e.name==='AbortError'?Error('A imagem demorou mais de 60s e foi cancelada. Tente de novo.'):e}
  finally{clearTimeout(tm)}
  const id='g'+Date.now().toString(36);
  GI[id]={p,mime:j.mime||'image/jpeg',data:j.image};gput(id,GI[id]);
  chat.push({role:'assistant',content:'🖼️ Imagem gerada: '+p,gimg:id});
 }catch(e){chat.push({role:'err',content:e.message})}
 busy=false;$('#snd').disabled=false;saveChat();rChat();
}
function gimgCard(m){
 const g=GI[m.gimg];
 if(!g){
  if(!GIT[m.gimg]){GIT[m.gimg]=1;gload(m.gimg).then(()=>{clearTimeout(gT);gT=setTimeout(rChat,50)})}
  return GIT[m.gimg]===2?'<div class="hint">Essa imagem não está mais guardada neste aparelho (só as 30 mais recentes ficam). Gere de novo se precisar.</div>':'<div class="hint">Carregando imagem…</div>';
 }
 return `<div class="card"><img src="data:${g.mime};base64,${g.data}" alt="${esc(g.p)}" style="width:100%;display:block;border-radius:8px"><div class="st" id="s-${m.gimg}">${CS[m.gimg]||''}</div><button class="btn gh2" data-a="gdl" data-id="${m.gimg}">⬇️ Baixar</button>${free?'':`<button class="btn gh" data-a="gsave" data-id="${m.gimg}">💾 Salvar no repositório</button>`}</div>`;
}
const gext=g=>g.mime==='image/png'?'.png':'.jpg';
async function gdl(id){
 const g=await gget(id);if(!g)return toast('Essa imagem não está mais guardada. Gere de novo.');
 const bin=atob(g.data),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u],{type:g.mime}));a.download=gname(g.p)+'-'+id.slice(-4)+gext(g);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 toast('Imagem baixada. Procure na pasta Downloads.',5000);
}
async function gsave(id,btn){
 const g=await gget(id);if(!g)return toast('Essa imagem não está mais guardada. Gere de novo.');
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 const path=(prompt('Salvar no repositório em (caminho):','imagens/'+gname(g.p)+gext(g))||'').trim().replace(/^\/+/,'');
 if(!path)return;
 if(btn)btn.disabled=true;
 try{
  setSt(id,'Enviando…');
  let sha;try{sha=(await(await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(branch)}`)).json()).sha}catch{}
  if(sha&&!confirm('Já existe um arquivo em '+path+'. Substituir?')){setSt(id,'');return}
  const put=await(await gh(`/repos/${repo}/contents/${encodeURI(path)}`,{method:'PUT',body:JSON.stringify({message:'AI: imagem '+path,content:g.data,branch,...(sha?{sha}:{})})})).json();
  if(!tree.some(x=>x.path===path)){tree.push({path,type:'blob'});tree.sort((a,b)=>a.path.localeCompare(b.path));rFiles()}
  setSt(id,`<span style="color:var(--g2)">Salvo em</span> <code>${esc(path)}</code> (commit em <code>${esc(branch)}</code>)<button class="btn gh2" data-a="undo" data-sha="${put.commit.sha}" data-br="${esc(branch)}">↩ Desfazer este commit</button>`);
 }catch(e){setSt(id,`<span style="color:var(--r)">${esc(e.message)}</span>`)}
 finally{if(btn)btn.disabled=false}
}
$('#gimg').onclick=genImage;
function appReload(){if(busy&&!confirm('A IA ainda está respondendo. Atualizar agora corta a resposta. Continuar?'))return;location.reload()}
document.addEventListener('click',e=>{if(e.target.closest('[data-a="reload"]'))appReload()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-a="gdl"],[data-a="gsave"]');if(!b)return;if(b.dataset.a==='gdl')gdl(b.dataset.id);else gsave(b.dataset.id,b)});

/* Arquivos: renomear e apagar */
async function commitTree(entries,msg){
 const ref=await(await gh(`/repos/${repo}/git/ref/heads/${encodeURI(branch)}`)).json();
 const base=await(await gh(`/repos/${repo}/git/commits/${ref.object.sha}`)).json();
 const tr=await(await gh(`/repos/${repo}/git/trees`,{method:'POST',body:JSON.stringify({base_tree:base.tree.sha,tree:entries})})).json();
 const cm=await(await gh(`/repos/${repo}/git/commits`,{method:'POST',body:JSON.stringify({message:msg,tree:tr.sha,parents:[ref.object.sha]})})).json();
 await gh(`/repos/${repo}/git/refs/heads/${encodeURI(branch)}`,{method:'PATCH',body:JSON.stringify({sha:cm.sha})});
}
function fileMenu(p){
 const dir=p.includes('/')?p.slice(0,p.lastIndexOf('/')):'',inDir=dir?tree.filter(x=>x.path.startsWith(dir+'/')).map(x=>x.path):[];
 sheet(p,[{t:'✏️ Renomear / mover',s:'muda o nome ou a pasta',k:'ren'},{t:'📝 Editar na mão',s:'sem usar a IA, cria um commit na branch '+branch,k:'edit'},{t:'🗑 Apagar este arquivo',s:'cria um commit na branch '+branch,k:'del'},...(dir?[{t:'🗑 Apagar a pasta '+dir+'/',s:inDir.length+' arquivo(s), inclui subpastas',k:'deld'}]:[])],i=>{
  if(i.k==='ren')renameFile(p);else if(i.k==='edit')editFile(p);else if(i.k==='del')removeFiles([p],p);else removeFiles(inDir,'a pasta '+dir+'/');
 });
}
async function renameFile(p){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 const np=(prompt('Novo nome ou caminho (use / para mudar de pasta):',p)||'').trim().replace(/^\/+/,'');
 if(!np||np===p)return;
 if(tree.some(x=>x.path===np))return toast('Já existe um arquivo com esse nome.');
 try{
  toast('Renomeando…',60000);
  const f=tree.find(x=>x.path===p)||{};
  const sha=f.sha||(await(await gh(`/repos/${repo}/contents/${encodeURI(p)}?ref=${encodeURIComponent(branch)}`)).json()).sha;
  const mode=f.mode||'100644';
  await commitTree([{path:np,mode,type:'blob',sha},{path:p,mode,type:'blob',sha:null}],'AI: renomear '+p+' para '+np);
  tree=tree.filter(x=>x.path!==p);tree.push({path:np,type:'blob',sha,mode,size:f.size});tree.sort((a,b)=>a.path.localeCompare(b.path));
  ctx=ctx.map(x=>x===p?np:x);Sv('ctx',ctx);rFiles();toast('Renomeado para '+np);
  if(APPIDX.test(p)||APPIDX.test(np))await genHome(null,true,'Renomeado para '+np+'. ');
 }catch(e){toast(e.message,8000)}
}
async function removeFiles(paths,what){
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 if(!paths.length)return;
 if(!confirm('Apagar '+what+' da branch '+branch+'? Isso cria um commit, e dá para recuperar pelo histórico do GitHub.'))return;
 try{
  toast('Apagando…',60000);
  await commitTree(paths.map(x=>({path:x,mode:'100644',type:'blob',sha:null})),'AI: apagar '+what);
  tree=tree.filter(x=>!paths.includes(x.path));ctx=ctx.filter(x=>!paths.includes(x));Sv('ctx',ctx);rFiles();toast('Apagado: '+what);
  if(paths.some(x=>APPIDX.test(x)))await genHome(null,true,'Apagado: '+what+'. ');
 }catch(e){toast(e.message,8000)}
}

/* APIs */
/* Painel de teste das IAs (Etapa 1): resumo por modelo a partir de TEL (app1). Tudo passa por esc(). */
const telSeg=ms=>ms==null?'–':(ms/1000).toFixed(1).replace('.',',')+' s';
const TELERR={cota:'cota',tempo:'tempo esgotado',vazia:'resposta vazia',chave:'chave/permissão',servidor:'servidor',pedido:'pedido recusado',outro:'outro'};
function telHtml(){
 const real=TEL.filter(x=>x.k!=='teste').length,tst=TEL.length-real,sm=telSum(TEL);
 const cards=sm.map(x=>{
  const er=Object.entries(x.err).map(([t,n])=>esc(TELERR[t]||t)+' '+n).join(', ');
  const ex=[];
  if(x.cut)ex.push('cortadas '+x.cut);
  if(x.paN)ex.push('patch bateu '+x.paOk+'/'+x.paN);
  if(x.vN)ex.push('verificação passou '+x.vOk+'/'+x.vN+' ('+(x.cor/x.vN).toFixed(1).replace('.',',')+' correção/entrega)');
  return `<div class="hint" style="margin-top:10px"><b>${esc(x.p)}</b> · <code>${esc(x.m)}</code><br>${x.n} resposta(s) · sucesso <b>${x.rate}%</b> · 1º texto ${telSeg(x.m1)} · total ${telSeg(x.mt)} <small>(medianas)</small>${er?'<br>erros: '+er:''}${ex.length?'<br>'+ex.join(' · '):''}</div>`;
 }).join('');
 return `<div class="sec"><h3>📊 Teste das IAs</h3><div class="hint">Cada resposta do chat é registrada <b>só neste aparelho</b> (provedor, modelo, tempos, tipo de erro, se foi cortada, se o patch bateu e o resultado da autoverificação; nunca o texto do chat nem as chaves). Ficam os últimos ${TELMAX} registros e nada vai para o backup nem para fora. Sucesso = respondeu sem erro e sem cortar. Respostas paradas por você e testes de modelo não entram nas contas${tst?' ('+tst+' teste(s) guardado(s))':''}.</div>${cards||'<div class="hint" style="margin-top:10px">Ainda não há respostas registradas. Use o chat e volte aqui.</div>'}<button class="btn gh2" data-a="telexp" style="width:100%;margin:10px 0 0"${TEL.length?'':' disabled'}>⬇️ Exportar registros (.json)</button><button class="btn gh2" data-a="telclr" style="width:100%;margin:10px 0 0"${TEL.length?'':' disabled'}>🗑 Limpar registros</button></div>`;
}
function rSet(){
 const ok='<span style="color:var(--g2)">conectado</span>',no='<span style="color:var(--r)">não configurado</span>';
 $('#st').innerHTML=`<div class="sec"><h3>Atualizar o app</h3><div class="hint">Depois de subir arquivos no GitHub, espere cerca de 1 minuto e toque aqui para carregar a versão nova. É o mesmo que recarregar a página (útil no app instalado, que não tem barra de endereço). Os chats continuam salvos.</div><button class="btn ai" data-a="reload" style="width:100%;margin:10px 0 0">🔄 Atualizar agora</button></div><div class="sec"><h3>Cloudflare ${SRV.ok===false||SRV.locked?no:ok}</h3><div class="hint">${SRV.ok===false||SRV.locked?esc(offMsg()):SRV.protected?'Acesso protegido por senha.':'<span style="color:#f0b429">Sem ALLOWED_EMAIL: qualquer pessoa com o link pode usar suas chaves. Ative o Cloudflare Access e defina ALLOWED_EMAIL.</span>'}</div><button class="btn ai" data-a="pw" style="width:100%;margin:10px 0 0">Definir senha do app</button></div>
 <div class="sec"><h3>GitHub ${SRV.github?ok:no}</h3><div class="hint">Variável: <code>GITHUB_TOKEN</code></div>${tokExp()}<button class="btn gh" data-a="testgh" style="width:100%;margin:10px 0 0">Testar conexão</button></div><div class="sec"><h3>Troca automática de provedor ${pf.auto===false?no:ok}</h3><div class="hint">Se a cota acabar ou o modelo estiver sobrecarregado, o chat tenta outro provedor configurado. Disponíveis agora: ${esc(Object.keys(PROV).filter(k=>SRV.ai[k]&&k!==pf.prov).map(k=>PROV[k].n).join(', ')||'nenhum além do ativo')}. Mensagens com imagem não trocam de provedor.</div><button class="btn ${pf.auto===false?'gh2':'gh'}" data-a="auto" style="width:100%;margin:10px 0 0">${pf.auto===false?'Desativada · tocar para ativar':'Ativada · tocar para desativar'}</button></div><div class="sec"><h3>Leitura automática de arquivos ${pf.ler===false?no:ok}</h3><div class="hint">O app envia à IA a lista de arquivos do repositório e a IA pode pedir os que precisa ler, em até 3 rodadas por mensagem (cada rodada gasta uma resposta da cota da IA). Você pode parar a qualquer momento no botão ⏹. Desativada, a IA só vê os arquivos marcados na aba Arquivos.</div><button class="btn ${pf.ler===false?'gh2':'gh'}" data-a="lerauto" style="width:100%;margin:10px 0 0">${pf.ler===false?'Desativada · tocar para ativar':'Ativada · tocar para desativar'}</button></div><div class="sec"><h3>Autoverificação da prévia ${pf.chk===false?no:ok}</h3><div class="hint">Depois que a IA entrega HTML, CSS ou JavaScript, o app roda o app numa prévia escondida (isolada) e, se houver erro de JavaScript, pede a correção à IA, em até 2 correções (cada uma gasta uma resposta da cota). Só pega erros que acontecem ao abrir. Pode ser interrompida no botão ⏹.</div><button class="btn ${pf.chk===false?'gh2':'gh'}" data-a="chkauto" style="width:100%;margin:10px 0 0">${pf.chk===false?'Desativada · tocar para ativar':'Ativada · tocar para desativar'}</button></div>`+
 `<div class="sec"><h3>Verificação por GitHub Actions ${pf.act===false?no:ok}</h3><div class="hint">O app dispara um workflow no repositório (testes, lint, build ou conferência de sintaxe), acompanha e mostra o resultado no chat. O botão <b>▶ Rodar verificação</b> aparece nos Pull Requests. Exige no token as permissões <b>Actions</b> e <b>Workflows</b> (leitura e escrita) e o arquivo <code>.github/workflows/pocketcode.yml</code>. Repositório público não gasta minutos; o privado tem uma cota mensal grátis. Pode ser interrompida no botão ⏹.</div><button class="btn ${pf.act===false?'gh2':'gh'}" data-a="actauto" style="width:100%;margin:10px 0 0">${pf.act===false?'Desativada · tocar para ativar':'Ativada · tocar para desativar'}</button><button class="btn gh2" data-a="wfmake" style="width:100%;margin:10px 0 0">📄 Criar workflow modelo (por Pull Request)</button><div class="hint" style="margin-top:10px">Se a verificação falhar, o botão <b>🔧 Pedir à IA para corrigir</b> manda o erro à IA (até 2 pedidos por branch, cada um gasta uma resposta da cota). Ligando abaixo, o app faz esse pedido sozinho.</div><button class="btn ${pf.actfix===true?'gh':'gh2'}" data-a="actfixauto" style="width:100%;margin:10px 0 0">${pf.actfix===true?'Correção automática pela IA: ativada · tocar para desativar':'Correção automática pela IA: desativada · tocar para ativar'}</button></div>`+
 `<div class="sec"><h3>Teste junto com a alteração ${pf.teste===true?'<span style="color:var(--g2)">ligado</span>':'<span style="color:var(--m)">desligado</span>'}</h3><div class="hint">Ligado, a IA entrega também um teste pequeno (arquivo <code>*.test.js</code>, ao lado do arquivo alterado) quando a alteração mexe na lógica de JavaScript. O teste <b>só roda quando você toca em ▶ Rodar verificação</b> (GitHub Actions) e o resultado volta ao chat. Não testa tela nem cliques. Gasta um pouco mais de texto por resposta. Exige a versão atual do workflow: use <b>📄 Criar workflow modelo</b> acima (e branches criadas depois). Não vale durante o plano em tarefas.</div><button class="btn ${pf.teste===true?'gh':'gh2'}" data-a="testeauto" style="width:100%;margin:10px 0 0">${pf.teste===true?'Ligado · tocar para desligar':'Desligado · tocar para ligar'}</button></div>`+
 `<div class="sec"><h3>Resumo do chat no PROJETO.md ${pf.resumo===false?'<span style="color:var(--m)">oferta desligada</span>':'<span style="color:var(--g2)">oferta ligada</span>'}</h3><div class="hint">A cada 6 mensagens suas num chat de repositório, o app mostra um botão <b>📝 Resumir no PROJETO.md</b>. Nada roda sozinho: ao tocar, a IA lê a conversa recente (as últimas 20 mensagens) e o PROJETO.md atual e propõe a versão nova num card, que você confere em <b>🔍 Ver mudanças</b> e aprova por Pull Request (cada resumo gasta uma resposta da cota). Também dá para pedir a qualquer hora em <b>⋯ do chat → 📝 Resumir no PROJETO.md</b> (aba Chats). Desligar aqui só esconde a oferta automática.</div><button class="btn ${pf.resumo===false?'gh2':'gh'}" data-a="resumoauto" style="width:100%;margin:10px 0 0">${pf.resumo===false?'Oferta desligada · tocar para ligar':'Oferta ligada · tocar para desligar'}</button></div>`+
 Object.entries(PROV).map(([k,p])=>`<div class="sec"><h3>${esc(p.n)} ${SRV.ai[k]?ok:no}${k===pf.prov?' · ativo':''}</h3><label>Modelo</label><input type="text" data-k="${k}" value="${esc(pf.models[k]||p.m)}" style="font-family:var(--mono)"><div class="hint">Variável: <code>${esc(p.e)}</code>${p.c?' · formato '+esc((FMT[p.f]||FMT.openai).n)+' · '+esc((AUTHN[p.a||(FMT[p.f]||FMT.openai).a]||AUTHN.bearer).t):''}${p.c?(SRV.ai[k]?' · <a href="#" data-x="models" data-p="'+k+'">ver modelos</a>':' · falta adicionar esse segredo no Cloudflare')+(SRV.ai[k]&&k!==pf.prov?' · <a href="#" data-x="use" data-p="'+k+'">usar este</a>':'')+' · <a href="#" data-x="delai" data-p="'+k+'">remover</a>':' · <a href="'+p.u+'" target="_blank" rel="noopener">obter chave gratuita</a>'+(SRV.ai[k]?' · <a href="#" data-a="models" data-p="'+k+'">ver modelos</a>':'')+(SRV.ai[k]&&k!==pf.prov?' · <a href="#" data-a="use" data-p="'+k+'">usar este</a>':'')}</div></div>`).join('')+
 `<div class="sec"><h3>Outra IA</h3><div class="hint">Cadastre uma IA que não está na lista. Formatos aceitos: OpenAI (DeepSeek, xAI, Mistral, Together, Ollama, Azure…), Anthropic (Claude), Google Gemini e Cohere. Você escolhe também como a chave é enviada. A chave vai como segredo no Cloudflare, nunca neste app.</div><button class="btn gh" data-x="addai" style="width:100%;margin:10px 0 0">➕ Adicionar outra IA</button></div>`+
 telHtml()+
  `<div class="sec"><h3>Backup dos chats</h3><div class="hint">Salva todos os chats deste aparelho num arquivo .json (vai para a pasta Downloads). Se limpar os dados do navegador, importe o arquivo para recuperar. Não inclui senha nem chaves.</div><button class="btn gh" data-a="bkexp" style="width:100%;margin:10px 0 0">⬇️ Exportar backup</button><button class="btn gh2" data-a="bkimp" style="width:100%;margin:10px 0 0">⬆️ Importar backup</button></div><div class="sec"><h3>Como configurar</h3><div class="hint">Cloudflare → Workers e Pages → seu projeto → Configurações → Variáveis e segredos. Adicione as chaves como <b>Secret</b> e faça um novo deploy. Defina também <code>APP_PASSWORD</code> com uma senha longa: é ela que protege o app.</div></div>`;
 hdr();
}
/* IAs personalizadas: adicionar, remover, ver modelos e usar */
/* Formatos (FMT) = como a IA espera a conversa; autenticações (AUTHN) = como a chave viaja no pedido. Têm de bater com FMTS/AUTHS do proxy. */
const FMT={
 openai:{n:'OpenAI',s:'DeepSeek, xAI, Mistral, Together, Perplexity, Ollama, Azure…',ex:'https://api.deepseek.com/v1',mx:'deepseek-chat',a:'bearer'},
 anthropic:{n:'Anthropic (Claude)',s:'endereço /v1/messages',ex:'https://api.anthropic.com',mx:'claude-sonnet-4-5',a:'x-api-key'},
 gemini:{n:'Google Gemini',s:'Gemini ou serviço que copia o formato do Google',ex:'https://generativelanguage.googleapis.com/v1beta',mx:'gemini-2.5-flash',a:'x-goog-api-key'},
 cohere:{n:'Cohere',s:'API v2 (/v2/chat)',ex:'https://api.cohere.com',mx:'command-a-03-2025',a:'bearer'}
};
const AUTHN={
 'bearer':{t:'Authorization: Bearer',s:'OpenAI, Groq, DeepSeek, xAI, Cohere…'},
 'x-api-key':{t:'x-api-key',s:'Anthropic (Claude)'},
 'x-goog-api-key':{t:'x-goog-api-key',s:'Google Gemini'},
 'api-key':{t:'api-key',s:'Azure OpenAI'}
};
/* completa o endereço do jeito que cada formato precisa */
function fixAddr(f,u){
 u=u.trim().replace(/\/+$/,'');
 if(f==='anthropic')return /\/messages$/.test(u)?u:u.replace(/\/v1$/,'')+'/v1/messages';
 if(f==='cohere')return /\/v2\/chat$/.test(u)?u:u.replace(/\/v2$/,'')+'/v2/chat';
 if(f==='gemini'){u=u.replace(/\/models(\/.*)?$/,'');try{if(new URL(u).pathname==='/')u+='/v1beta'}catch{}return u}
 return /\/chat\/completions$/.test(u)?u:u+'/chat/completions';
}
/* IAs personalizadas: adicionar (nome → formato → endereço e modelo → autenticação), remover, ver modelos e usar */
function addAI(){
 const n=(prompt('Nome da IA (ex.: DeepSeek):')||'').trim();if(!n)return;
 const id=n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,30);
 if(!id)return toast('Use letras ou números no nome.');
 if(PROV['c_'+id])return toast('Já existe uma IA com esse nome.');
 sheet('Formato da API de '+n+' (na dúvida, OpenAI)',Object.entries(FMT).map(([f,x])=>({t:x.n,s:x.s,f})),it=>addAI2(n,id,it.f));
}
function addAI2(n,id,f){
 const x=FMT[f];
 let u=(prompt('Endereço da API (ex.: '+x.ex+'):')||'').trim();if(!u)return;
 try{if(new URL(u).protocol!=='https:')throw 0}catch{return toast('O endereço precisa começar com https://',6000)}
 u=fixAddr(f,u);
 const m=(prompt('Nome do modelo (ex.: '+x.mx+'):')||'').trim();if(!m)return;
 const as=[x.a,...Object.keys(AUTHN).filter(a=>a!==x.a)];
 sheet('Como a chave é enviada',as.map(a=>({t:AUTHN[a].t+(a===x.a?' · recomendado':''),s:AUTHN[a].s,a})),it=>addAI3(n,id,f,u,m,it.a));
}
function addAI3(n,id,f,u,m,a){
 if(PROV['c_'+id])return toast('Já existe uma IA com esse nome.');
 const e='CUSTOM_'+id.toUpperCase()+'_KEY';
 pf.custom=[...(pf.custom||[]),{id,n,m,u,e,f,a}];Sv('pf',pf);syncCustom();rSet();
 alert('IA "'+n+'" cadastrada (formato '+FMT[f].n+', chave enviada em '+AUTHN[a].t+').\n\nPara funcionar, no Cloudflare: Workers e Pages → seu projeto → Configurações → Variáveis e segredos → Adicionar.\nTipo: Secret\nNome: '+e+'\nValor: a chave da API\n\nDepois faça um novo deploy e reabra o app. Para trocar o formato, remova a IA e cadastre de novo.');
}
function delAI(k){
 const p=PROV[k];if(!p||!p.c)return;
 if(!confirm('Remover '+p.n+' do app? O segredo '+p.e+' continua no Cloudflare (apague lá se quiser).'))return;
 pf.custom=(pf.custom||[]).filter(c=>'c_'+c.id!==k);delete pf.models[k];
 if(pf.prov===k)pf.prov='';
 Sv('pf',pf);syncCustom();
 if(!pf.prov||!SRV.ai[pf.prov]){pf.prov=Object.keys(PROV).find(x=>SRV.ai[x])||'gemini';Sv('pf',pf)}
 rSet();toast('Removida: '+p.n);
}
$('#st').addEventListener('click',e=>{
 const a=e.target.closest('[data-x]');if(!a)return;e.preventDefault();
 const x=a.dataset.x,k=a.dataset.p;
 if(x==='addai')addAI();
 else if(x==='delai')delAI(k);
 else if((x==='use'||x==='models')&&PROV[k]){if(pf.prov!==k){pf.prov=k;Sv('pf',pf);hdr();rSet()}if(x==='models')pickModel()}
});
$('#st').onchange=e=>{const k=e.target.dataset.k;if(!k)return;pf.models[k]=e.target.value.trim();Sv('pf',pf);hdr();toast('Modelo salvo')};

/* IA */
/* invólucro que mede cada tentativa (painel de teste das IAs, telAdd no app1). meta: só o chat passa (meta.k = tipo); sem meta = teste de modelo */
async function aiOne(prov,msgs,sys,mdl,onT,meta){
 const t0=Date.now();
 const rec=er=>{try{const id=telAdd({k:(meta&&meta.k)||'teste',p:(PROV[prov]||{}).n||String(prov),m:String(mdl||''),t1:onT&&aiT1?aiT1-t0:null,tt:Date.now()-t0,e:er?telErr(er):'',c:!er&&lastCut?1:0});if(meta)meta.tid=id}catch{}};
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
 try{return await aiOne(pf.prov,msgs,sys,mdl||model(),onT2,meta)}
 catch(e){
  if(got||!meta||pf.auto===false||mdl||msgs.some(m=>m.images&&m.images.length)||!transient(e))throw e;
  for(const k of Object.keys(PROV)){
   if(k===pf.prov||!SRV.ai[k])continue;
   const m2=((pf.ok||{})[k]||[])[0]||pf.models[k]||PROV[k].m;
   toast((PROV[pf.prov]||{n:'O provedor'}).n+' falhou. Tentando '+PROV[k].n+'…',60000);
   try{const t=await aiOne(k,msgs,sys,m2,onT2,meta);meta.via=PROV[k].n+' · '+m2;$('#toast').style.display='none';return t}catch(e2){if(got)throw e2}
   break;
  }
  throw e;
 }
}

