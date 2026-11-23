/* Anexos: imagens para a IA e upload de arquivos para o repositório. */
/* Anexos: imagens para a IA e upload para o repositório */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): branch, free, repo, tree (estado do app). */
import{$,gh,ghSha,publicar,toast}from'./base.js';
import{pedeTexto,pergunta}from'./dialogos.js';
import{sheet}from'./sheet.js';
import{rFiles}from'./lista-arquivos.js';
import{tab}from'./cabecalho-abas.js';
let imgs=[];
function rPrev(){const e=$('#prev');e.classList.toggle('on',imgs.length>0);e.innerHTML=imgs.map((m,i)=>`<div class="th"><img src="${m.url}" alt=""><button data-a="rmimg" data-i="${i}" aria-label="Remover imagem ${i+1}">×</button></div>`).join('')}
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
  const path=(await pedeTexto('Caminho no repositório (ex.: todo-list/icone.png):',f.name,{sim:'Enviar'})||'').trim().replace(/^\/+/,'');
  if(!path)return;
  try{
   toast('Enviando…',60000);
   const buf=new Uint8Array(await f.arrayBuffer());let bin='';for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));
   const sha=await ghSha(path,branch);
   if(sha&&!await pergunta('Já existe um arquivo em '+path+'. Substituir?',{sim:'Substituir',perigo:true})){$('#toast').style.display='none';return}
   await gh(`/repos/${repo}/contents/${encodeURI(path)}`,{method:'PUT',body:JSON.stringify({message:'AI: enviar '+path,content:btoa(bin),branch,...(sha?{sha}:{})})});
   if(!tree.some(x=>x.path===path)){tree.push({path,type:'blob'});tree.sort((a,b)=>a.path.localeCompare(b.path));rFiles()}
   toast('Enviado: '+path+' (commit em '+branch+')',6000);
  }catch(e){toast(e.message,8000)}
 });
}
$('#att').onclick=()=>free?pickFile('image/*',true,addImgs):sheet('Anexar',[{t:'🖼 Imagem para a IA ver',s:'print, foto ou desenho (até 4)',k:'img'},{t:'📂 Arquivos do repositório',s:'escolher o que a IA vai ler',k:'ctx'},{t:'⬆️ Enviar arquivo para o repositório',s:'foto, ícone ou outro arquivo do celular',k:'up'}],i=>{
 if(i.k==='img')pickFile('image/*',true,addImgs);else if(i.k==='ctx')tab('files');else uploadFile();
});

export{imgs,rPrev,pickFile,shrink,addImgs,uploadFile};
publicar({rPrev,pickFile,shrink,addImgs,uploadFile,get imgs(){return imgs},set imgs(v){imgs=v}});
