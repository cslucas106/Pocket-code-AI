/* Cabeçalho (hdr), abas (tab), atalhos e botões de plano (rPlan). */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): SRV, branch, ctx, free, pf, repo (estado do app). */
import{$,CHIPS,PROV,esc,model,publicar}from'./base.js';
import{ctxInfo}from'./aviso-contexto.js';
import{openBranches}from'./branches.js';
import{grow}from'./chat-envio.js';
import{rChats}from'./chats-lista.js';
import{scrollEnd}from'./markdown.js';
import{rSet}from'./painel-apis.js';
function hdr(){
 $('#repoT').textContent=free?'💬 Chat livre':repo?repo.split('/')[1]||repo:'Escolher Repo';
 $('#brT').textContent=free?'sem GitHub':'⎇ '+(branch||'sem branch');
 $('#pv').textContent=(PROV[pf.prov]||{n:'IA'}).n.toUpperCase();$('#pm').textContent=model();
 $('#pill').setAttribute('aria-label','Trocar a IA e o modelo. Agora: '+(PROV[pf.prov]||{n:'IA'}).n+', '+model());
 $('#repoBtn').setAttribute('aria-label',free?'Trocar de repositório. Agora: Chat livre, sem GitHub':'Trocar de repositório ou branch. Agora: '+(repo||'nenhum repositório')+', '+(branch?'branch '+branch:'sem branch'));
 $('#pdot').className='dot'+(SRV.ai[pf.prov]?' ok':'');
 const n=ctx.length;$('#cn').textContent=free?'':'• '+n+' arq. no contexto';
 $('#ready').textContent=SRV.ok===false?'Proxy offline':free?(SRV.ai[pf.prov]?'Chat livre pronto':'Configurar APIs'):SRV.ai[pf.prov]&&SRV.github?'Agente pronto':'Configurar APIs';
 /* no Chat livre não há arquivos, atalhos de código nem plano */
 document.querySelectorAll('nav button[data-tab="files"]').forEach(b=>b.style.display=free?'none':'');
 $('#chips').style.display=free?'none':'';
 $('#ta').placeholder=free?'Converse com a IA…':'Peça uma alteração, novo arquivo ou revisão';
 ctxInfo();
}
$('#brT').onclick=e=>{e.stopPropagation();openBranches()};
$('#cn').onclick=()=>tab('files');

/* Abas */
function tab(n){
 document.querySelectorAll('nav button').forEach(x=>{const on=x.dataset.tab===n;x.classList.toggle('on',on);if(on)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+n));
 if(n==='chat')scrollEnd();
 if(n==='chats')rChats();
 if(n==='set')rSet(); /* atualiza o painel de teste das IAs */
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$('#chips').innerHTML='<button id="planb" data-a="plan"></button><button id="taskb" data-a="task"></button>'+CHIPS.map((c,i)=>`<button data-c="${i}">${esc(c.split('|')[0])}</button>`).join('');
$('#chips').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;$('#ta').value=CHIPS[b.dataset.c].split('|')[1];grow();$('#ta').focus()};
function rPlan(){const b=$('#planb');b.classList.toggle('on',!!pf.plan);b.setAttribute('aria-pressed',pf.plan?'true':'false');b.textContent='🧭 Planejar antes: '+(pf.plan?'ligado':'desligado');const t=$('#taskb');t.classList.toggle('on',!!pf.task);t.setAttribute('aria-pressed',pf.task?'true':'false');t.textContent='📋 Plano em tarefas: '+(pf.task?'armado':'desligado')}
rPlan();

export{hdr,tab,rPlan};
publicar({hdr,tab,rPlan});
