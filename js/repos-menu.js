/* Chat livre e menu de repositórios (setFree, openRepos). */
/* Chat livre: o primeiro item do menu de repositórios leva para a conversa sem GitHub */
import{SRV,Sv,estado,exitFree,gh,loadTree,toast}from'./base.js';
import{newRepo,openBranches}from'./branches.js';
import{sheet}from'./sheet.js';
import{swChat}from'./chat-envio.js';
import{hdr,tab}from'./cabecalho-abas.js';
import{rFiles}from'./lista-arquivos.js';
function setFree(on){
 if(estado.busy)return toast('Espere a IA terminar antes de trocar de modo.');
 if(on===estado.free)return;
 estado.free=on;Sv('free',estado.free);swChat();hdr();rFiles();
 if(!estado.free&&SRV.ok&&SRV.github&&estado.repo)loadTree();
 tab('chat');toast(on?'Chat livre: conversa com a IA sem GitHub.':'De volta ao repositório '+estado.repo+'.',4000);
}
const freeIt=()=>({t:estado.free?'💬 Chat livre · ativo':'💬 Chat livre (sem GitHub)',s:'conversar com a IA sem repositório, arquivos nem commits',fr:1});
const backIt=()=>estado.free&&estado.repo?[{t:'↩ Voltar para '+estado.repo,s:'branch '+estado.branch,back:1}]:[];
async function openRepos(){
 const pick=r=>{if(r.fr)return setFree(true);if(r.back)return setFree(false);if(r.nw)return newRepo();if(estado.busy)return toast('Espere a IA terminar antes de trocar de repositório.');estado.repo=r.t;estado.branch=r.d||'main';Sv('repo',estado.repo);Sv('branch',estado.branch);estado.ctx=[];Sv('ctx',estado.ctx);exitFree();swChat();hdr();loadTree();openBranches()};
 sheet('Repositórios',[freeIt(),...backIt(),{t:'Carregando…',nop:1}],pick);
 try{const a=await(await gh('/user/repos?per_page=100&sort=updated')).json();
  sheet('Repositórios (ou digite dono/nome e Enter)',[freeIt(),...backIt(),{t:'+ Criar novo repositório',s:'cria no GitHub já com README',nw:1},...a.map(r=>({t:r.full_name,s:(r.private?'privado · ':'')+r.default_branch,d:r.default_branch}))],pick,'manual')
 }catch(e){sheet('Repositórios',[freeIt(),...backIt(),{t:'Não consegui listar os repositórios',s:e.message,nop:1}],pick)}
}

export{setFree,freeIt,backIt,openRepos};
