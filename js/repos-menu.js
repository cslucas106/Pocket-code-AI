/* Chat livre e menu de repositórios (setFree, openRepos). */
/* Chat livre: o primeiro item do menu de repositórios leva para a conversa sem GitHub */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): SRV, branch, busy, ctx, free, repo (estado do app). */
import{Sv,exitFree,gh,loadTree,publicar,toast}from'./base.js';
import{newRepo,openBranches}from'./branches.js';
import{sheet}from'./sheet.js';
import{swChat}from'./chat-envio.js';
import{hdr,tab}from'./cabecalho-abas.js';
import{rFiles}from'./lista-arquivos.js';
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

export{setFree,freeIt,backIt,openRepos};
publicar({setFree,freeIt,backIt,openRepos});
