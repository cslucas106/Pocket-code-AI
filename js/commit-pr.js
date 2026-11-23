/* Commit e Pull Request dos arquivos entregues pela IA: setSt, apply. */
/* Commit / PR */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CH, CS, branch, busy, lastPR, repo, tree (estado do app). */
import{b64,esc,gh,ghSha,publicar,toast}from'./base.js';
import{avisoTxt}from'./avisos-sensiveis.js';
import{pedeTexto,pergunta}from'./dialogos.js';
import{siteLink}from'./entrega-projeto.js';
import{actBtn}from'./github-actions.js';
import{homeBtn,newAppDir,pwaBtn}from'./pagina-inicial.js';
import{rFiles}from'./lista-arquivos.js';
function setSt(k,h){CS[k]=h;const e=document.getElementById('s-'+k);if(e)e.innerHTML=h}
async function apply(k,mode,auto){
 const c=CH[k];if(!c)return;
 if(busy&&k!=='ed')return toast('Espere a IA terminar a resposta atual.');
 if(!repo||!branch)return toast('Escolha repositório e branch.');
 if(mode!=='pr'&&!auto&&k!=='ed'){const av=avisoTxt([c.path]);if(av&&!await pergunta(av+'\n\nFazer o commit direto na branch mesmo assim?',{sim:'Fazer o commit',perigo:true}))return}
 const msg=auto||await pedeTexto('Mensagem do commit:',c.msg||'AI: atualizar '+c.path,{sim:mode==='pr'?'Criar PR':'Fazer commit'});if(msg===null)return;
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
  const sha=await ghSha(c.path,target);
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

export{setSt,apply};
publicar({setSt,apply});
