/* Editar arquivo na mão (sem IA). */
/* Editar arquivo na mão (sem IA) */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CH, CS, branch, repo, tree (estado do app). */
import{$,publicar,readFile,toast}from'./base.js';
import{apply}from'./commit-pr.js';
import{pergunta}from'./dialogos.js';
import{showDiff}from'./diff.js';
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
$('#edx').onclick=async()=>{if($('#edta').value!==edO&&!await pergunta('Fechar sem salvar? As mudanças serão perdidas.',{sim:'Fechar sem salvar',nao:'Continuar editando',perigo:true}))return;$('#edw').classList.remove('on');$('#edta').value=''};

export{edP,edO,editFile,edGet,edSave};
publicar({editFile,edGet,edSave,get edP(){return edP},set edP(v){edP=v}, get edO(){return edO},set edO(v){edO=v}});
