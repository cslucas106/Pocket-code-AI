/* Novo repositório e branches (newRepo, openBranches, delBranches). */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): branch, busy, ctx, free, repo (estado do app). */
import{Sv,exitFree,gh,loadTree,publicar,toast}from'./base.js';
import{escolhe,pedeTexto,pergunta}from'./dialogos.js';
import{enablePages}from'./pagina-inicial.js';
import{openPRs}from'./pull-requests.js';
import{openRepos}from'./repos-menu.js';
import{closeSh,sheet}from'./sheet.js';
import{undoLast}from'./continuar-desfazer.js';
import{swChat}from'./chat-envio.js';
import{hdr}from'./cabecalho-abas.js';
async function newRepo(){
 if(busy)return toast('Espere a IA terminar antes de criar outro repositório.');
 const n=await pedeTexto('Nome do novo repositório:','meus-apps',{sim:'Continuar'});if(!n||!n.trim())return;
 const vis=await escolhe('O repositório '+n.trim()+' vai ser público ou privado?',['🔒 Privado','🌐 Público (permite GitHub Pages grátis)']);if(vis===null)return;
 const priv=vis===0;
 try{const r=await(await gh('/user/repos',{method:'POST',body:JSON.stringify({name:n.trim().replace(/\s+/g,'-'),private:priv,auto_init:true})})).json();
  repo=r.full_name;branch=r.default_branch;Sv('repo',repo);Sv('branch',branch);ctx=[];Sv('ctx',ctx);exitFree();swChat();hdr();loadTree();toast('Repositório criado: '+repo);if(!priv&&await pergunta('Ativar o GitHub Pages agora?',{sim:'Ativar',nao:'Agora não'}))enablePages()}catch(e){toast(e.message)}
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
   if(!await pergunta('Apagar a branch '+b.t+'? Se ela tiver um PR aberto, o PR será fechado. A '+d+' não é afetada.',{sim:'Apagar branch',perigo:true}))return;
   try{await gh(`/repos/${repo}/git/refs/heads/${encodeURI(b.t)}`,{method:'DELETE'});toast('Branch apagada: '+b.t)}catch(e){toast(e.message)}
  },true)
 }catch(e){closeSh();toast(e.message)}
}

export{newRepo,openBranches,delBranches};
publicar({newRepo,openBranches,delBranches});
