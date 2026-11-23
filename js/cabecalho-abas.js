/* Cabeçalho (hdr), abas (tab), atalhos e botões de plano (rPlan). */
import{$,CHIPS,PROV,SRV,Sv,esc,estado,ganchos,model,pf,toast}from'./base.js';
import{rAte}from'./ate-terminar.js';
import{rCmds}from'./comandos.js';
import{sheet}from'./sheet.js';
import{TAMS,tamAtual}from'./tamanhos.js';
import{ctxInfo}from'./aviso-contexto.js';
import{openBranches}from'./branches.js';
import{grow}from'./chat-envio.js';
import{rChats}from'./chats-lista.js';
import{scrollEnd}from'./markdown.js';
import{rSet}from'./painel-apis.js';
function hdr(){
 $('#repoT').textContent=estado.free?'💬 Chat livre':estado.repo?estado.repo.split('/')[1]||estado.repo:'Escolher Repo';
 $('#brT').textContent=estado.free?'sem GitHub':'⎇ '+(estado.branch||'sem branch');
 $('#pv').textContent=(PROV[pf.prov]||{n:'IA'}).n.toUpperCase();$('#pm').textContent=model();
 $('#pill').setAttribute('aria-label','Trocar a IA e o modelo. Agora: '+(PROV[pf.prov]||{n:'IA'}).n+', '+model());
 $('#repoBtn').setAttribute('aria-label',estado.free?'Trocar de repositório. Agora: Chat livre, sem GitHub':'Trocar de repositório ou branch. Agora: '+(estado.repo||'nenhum repositório')+', '+(estado.branch?'branch '+estado.branch:'sem branch'));
 $('#pdot').className='dot'+(SRV.ai[pf.prov]?' ok':'');
 const n=estado.ctx.length;$('#cn').textContent=estado.free?'':'• '+n+' arq. no contexto';
 $('#ready').textContent=SRV.ok===false?'Proxy offline':estado.free?(SRV.ai[pf.prov]?'Chat livre pronto':'Configure em Ajustes'):SRV.ai[pf.prov]&&SRV.github?'Agente pronto':'Configure em Ajustes';
 /* no Chat livre não há arquivos, atalhos de código nem plano */
 document.querySelectorAll('nav button[data-tab="files"]').forEach(b=>b.style.display=estado.free?'none':'');
 /* no Chat livre os atalhos de código e o 🔁 não valem: ficam o 📐 Tamanho e os ⚡ comandos seus */
 $('#chips').querySelectorAll('button').forEach(x=>{x.style.display=estado.free&&x.id!=='tamb'&&!x.classList.contains('cmd')?'none':''});
 $('#ta').placeholder=estado.free?'Converse com a IA…':'Peça uma alteração, novo arquivo ou revisão';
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
$('#chips').innerHTML='<button id="tamb" data-a="tam"></button><button id="ateb" data-a="ate" aria-pressed="false"></button>'+CHIPS.map((c,i)=>`<button data-c="${i}">${esc(c.split('|')[0])}</button>`).join('');
$('#chips').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;$('#ta').value=CHIPS[b.dataset.c].split('|')[1];grow();$('#ta').focus()};
function rPlan(){const z=$('#tamb');z.textContent='📐 Tamanho: '+TAMS[tamAtual()].n;z.setAttribute('aria-label','Tamanho dos apps: '+TAMS[tamAtual()].n+'. Toque para trocar')}
/* botão 📐: escolhe o tamanho dos apps que a IA cria (tamanhos.js). Vale para os próximos pedidos. */
function escolherTamanho(){
 const at=tamAtual();
 sheet('Tamanho dos apps que a IA cria',Object.entries(TAMS).map(([k,x])=>({t:(k===at?'✓ ':'')+x.n,s:x.s,k})),it=>{pf.tam=it.k;Sv('pf',pf);rPlan();ganchos.rSet();toast('Tamanho dos apps: '+TAMS[it.k].n+'. Vale para os próximos pedidos'+(it.k==='livre'?' (a IA decide).':'.'),6000)});
}
rPlan();rAte();rCmds();

export{hdr,tab,rPlan,escolherTamanho};
/* a base chama hdr por este gancho (ela não pode importar da tela: a tela usa a base ao carregar) */
ganchos.hdr=hdr;
