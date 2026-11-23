/* Site publicado, card de projeto novo e applyProject. */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CH, CS, branch, busy, repo, tree (estado do app). */
import{esc,gh,publicar,toast}from'./base.js';
import{avisoSens,avisoTxt}from'./avisos-sensiveis.js';
import{setSt}from'./commit-pr.js';
import{pedeTexto,pergunta}from'./dialogos.js';
import{actBtn}from'./github-actions.js';
import{homeBtn,newAppDir,pwaBtn}from'./pagina-inicial.js';
import{rFiles}from'./lista-arquivos.js';
const pagesBase=()=>{const [o,n]=repo.split('/'),u=o.toLowerCase();return n.toLowerCase()===u+'.github.io'?`https://${u}.github.io/`:`https://${u}.github.io/${n}/`};
function siteUrl(paths){const b=pagesBase(),d=[...new Set(paths.map(p=>p.includes('/')?p.split('/')[0]:''))];
 if(d.length===1&&d[0])return b+d[0]+'/';
 const r=paths.find(p=>/(^|\/)index\.html$/.test(p));return r?b+r.replace(/index\.html$/,''):b+paths[0]}
const siteLink=p=>repo?` · <a href="${esc(siteUrl(p))}" target="_blank" rel="noopener">Abrir site</a>`:'';
/* aviso no lugar dos botões enquanto a IA ainda está escrevendo (usado também no app5) */
const HOLD='<div class="hint">⏳ Recebendo… os botões aparecem quando a IA terminar.</div>';
function projCard(files,mi,h){
 const key=mi+'_p';CH[key]={files};
 return `<div class="card"><div class="cp">📦 Projeto · ${files.length} arquivos</div>`+files.map(f=>{const ls=f.code.split('\n');return `<details><summary class="dt">${esc(f.path)}</summary><pre>${esc(ls.slice(0,14).join('\n')+(ls.length>14?'\n…':''))}</pre></details>`}).join('')+avisoSens(files.map(f=>f.path))+`<div class="st" id="s-${key}">${CS[key]||''}</div>${h?HOLD:`${files.some(f=>/\.(html?|css|m?js)$/i.test(f.path))?`<button class="btn ai" data-a="prev" data-k="${key}">👁 Ver prévia</button>`:''}<button class="btn gh2" data-a="diff" data-k="${key}">🔍 Ver mudanças</button><button class="btn gh" data-a="pcommit" data-k="${key}">Enviar tudo num commit</button><button class="btn gh2" data-a="ppr" data-k="${key}">Criar Branch + Abrir PR</button>`}</div>`;
}
let lastPR=null; /* {n,head} do último PR aberto por apply/applyProject (o plano em tarefas, app5, lê daqui) */
async function applyProject(k,mode,auto){
 const c=CH[k];if(!c)return;
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 if(mode!=='pr'&&!auto){const av=avisoTxt(c.files.map(f=>f.path));if(av&&!await pergunta(av+'\n\nFazer o commit direto na branch mesmo assim?',{sim:'Fazer o commit',perigo:true}))return}
 const msg=auto||await pedeTexto('Mensagem do commit:','AI: '+c.files.length+' arquivos',{sim:mode==='pr'?'Criar PR':'Fazer commit'});if(msg===null)return;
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

export{pagesBase,siteUrl,siteLink,HOLD,projCard,lastPR,applyProject};
publicar({pagesBase,siteUrl,siteLink,HOLD,projCard,applyProject,get lastPR(){return lastPR},set lastPR(v){lastPR=v}});
