/* Botões e eventos da prévia: preview, cprev, fechar, mensagens do iframe e "Pedir à IA para corrigir". */
/* junta os .css/.js que a página usa e não vieram nesta resposta (previaCompleta, previa.js) e avisa de onde vieram */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CB, CH, busy, pvErrs, pvFiles, pvPR (estado do app). */
import{$,logErr,publicar,toast}from'./base.js';
import{tab}from'./cabecalho-abas.js';
import{send}from'./chat-envio.js';
import{previaCompleta,showPreview}from'./previa.js';
async function preview(k){
 const c=CH[k];if(!c)return;
 let r={files:c.files||[{path:c.path,code:c.code}],notas:[]};
 try{r=await previaCompleta(r.files)}catch(e){logErr('prévia: juntar arquivos',e)}
 if(!r.files.some(x=>/\.html?$/i.test(x.path)))return toast('Não achei o index.html que usa esses arquivos (nem no chat nem na branch).',7000);
 showPreview(r.files);
 if(r.notas.length)toast('Prévia: juntei '+r.notas.join(', ')+'.',8000);
}
/* Prévia de bloco de código HTML comum (botão dentro do bloco, em qualquer chat) */
document.addEventListener('click',e=>{const b=e.target.closest('[data-a="cprev"]');if(!b)return;const code=CB[+b.dataset.n];if(code)showPreview([{path:'index.html',code}])});
$('#pvx').onclick=()=>{$('#pvw').classList.remove('on');$('#pvf').onload=null;$('#pvf').removeAttribute('srcdoc');$('#pvf').src='about:blank';pvErrs=[];$('#pve').classList.remove('on')};
window.addEventListener('message',e=>{
 const d=e.data;if(!d||!d.pc||e.source!==$('#pvf').contentWindow||pvErrs.length>=3)return;
 const m=String(d.m).slice(0,300);if(pvErrs.some(x=>x.m===m))return;
 pvErrs.push({m,l:d.l|0});$('#pvet').textContent='⚠️ O app deu erro:\n'+pvErrs.map(x=>x.m+(x.l?' (linha '+x.l+')':'')).join('\n');$('#pve').classList.add('on');
});
$('#pvfix').onclick=()=>{
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(!pvErrs.length)return;
 const er=pvErrs.map(x=>'- '+x.m+(x.l?' (linha '+x.l+')':'')).join('\n'),msg='A prévia do app deu erro de JavaScript:\n'+er+'\n\nCorrija o problema e entregue de novo os arquivos completos e corrigidos.';
 let full=msg,show=null;
 if(pvPR){let cod='',n=0;for(const f of pvFiles){const c='\n\n### '+f.path+'\n```\n'+f.code+'\n```';if(n+c.length>30000)break;cod+=c;n+=c.length}full=msg+'\n\nCódigo atual do PR #'+pvPR.number+':'+cod;show=msg+'\n(código do PR #'+pvPR.number+' enviado junto)'}
 $('#pvx').click();tab('chat');send(full,show);
};

export{preview};
publicar({preview});
