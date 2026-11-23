/* Novo repositório e branches (newRepo, openBranches, delBranches). */
import{Sv,estado,exitFree,gh,loadTree,toast}from'./base.js';
import{escolhe,pedeTexto,pergunta}from'./dialogos.js';
import{enablePages}from'./pagina-inicial.js';
import{openPRs}from'./pull-requests.js';
import{openRepos}from'./repos-menu.js';
import{closeSh,sheet}from'./sheet.js';
import{undoLast}from'./continuar-desfazer.js';
import{swChat}from'./chat-envio.js';
import{hdr}from'./cabecalho-abas.js';
async function newRepo(){
 if(estado.busy)return toast('Espere a IA terminar antes de criar outro repositório.');
 const n=await pedeTexto('Nome do novo repositório:','meus-apps',{sim:'Continuar'});if(!n||!n.trim())return;
 const vis=await escolhe('O repositório '+n.trim()+' vai ser público ou privado?',['🔒 Privado','🌐 Público (permite GitHub Pages grátis)']);if(vis===null)return;
 const priv=vis===0;
 try{const r=await(await gh('/user/repos',{method:'POST',body:JSON.stringify({name:n.trim().replace(/\s+/g,'-'),private:priv,auto_init:true})})).json();
  estado.repo=r.full_name;estado.branch=r.default_branch;Sv('repo',estado.repo);Sv('branch',estado.branch);estado.ctx=[];Sv('ctx',estado.ctx);exitFree();swChat();hdr();loadTree();toast('Repositório criado: '+estado.repo);if(!priv&&await pergunta('Ativar o GitHub Pages agora?',{sim:'Ativar',nao:'Agora não'}))enablePages()}catch(e){toast(e.message)}
}
async function openBranches(){
 if(estado.free||!estado.repo)return openRepos();
 sheet('Branches',[{t:'Carregando…',nop:1}],()=>{});
 try{const a=await(await gh(`/repos/${estado.repo}/branches?per_page=100`)).json();
  sheet('Branches de '+estado.repo,[{t:'🔀 Pull requests abertos',s:'ver prévia, aceitar ou fechar',pr:1},{t:'↩ Desfazer último commit',s:'da branch ativa, sem apagar o histórico',un:1},{t:'🗑 Apagar uma branch…',s:'remove branches que você não usa mais',del:1},...a.map(b=>({t:b.name,s:b.name===estado.branch?'ativa':''}))],b=>{if(b.un)return undoLast();if(b.pr)return openPRs();if(b.del)return delBranches();estado.branch=b.t;Sv('branch',estado.branch);estado.ctx=[];Sv('ctx',estado.ctx);hdr();loadTree()},true)
 }catch(e){closeSh();toast(e.message)}
}
async function delBranches(){
 sheet('Apagar branch',[{t:'Carregando…',nop:1}],()=>{});
 try{
  const d=(await(await gh(`/repos/${estado.repo}`)).json()).default_branch;
  const a=(await(await gh(`/repos/${estado.repo}/branches?per_page=100`)).json()).filter(b=>b.name!==d&&b.name!==estado.branch);
  if(!a.length){closeSh();return toast('Nenhuma branch para apagar.')}
  sheet('Apagar qual branch?',a.map(b=>({t:b.name,s:'toque para apagar'})),async b=>{
   if(!await pergunta('Apagar a branch '+b.t+'? Se ela tiver um PR aberto, o PR será fechado. A '+d+' não é afetada.',{sim:'Apagar branch',perigo:true}))return;
   try{await gh(`/repos/${estado.repo}/git/refs/heads/${encodeURI(b.t)}`,{method:'DELETE'});toast('Branch apagada: '+b.t)}catch(e){toast(e.message)}
  },true)
 }catch(e){closeSh();toast(e.message)}
}

export{newRepo,openBranches,delBranches};
