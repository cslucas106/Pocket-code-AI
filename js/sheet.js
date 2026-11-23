/* Janela de escolha (sheet). */
/* MÓDULO (sem dependências além do base.js). */
import{publicar,$,esc}from'./base.js';
/* Sheet */
function closeSh(){$('#sh').classList.remove('on')}
function sheet(title,items,pick,filter){
 $('#sh-t').textContent=title;const f=$('#sh-q');f.style.display=filter?'':'none';f.value='';
 const draw=()=>{const q=f.value.toLowerCase();$('#sh-l').innerHTML=items.map((i,n)=>[i,n]).filter(([i])=>i.t.toLowerCase().includes(q)).map(([i,n])=>`<button class="it ${i.nop?'off':''}" data-n="${n}"><b>${esc(i.t)}</b><small>${esc(i.s||'')}</small></button>`).join('')||'<div class="em">Nada encontrado</div>'};
 f.oninput=draw;f.onkeydown=e=>{if(e.key==='Enter'&&(filter==='free'&&f.value.trim()||filter==='manual'&&f.value.includes('/'))){closeSh();pick({t:f.value.trim()})}};
 draw();$('#sh-l').onclick=e=>{const b=e.target.closest('.it');if(b){const it=items[b.dataset.n];if(it.nop)return;closeSh();pick(it)}};
 $('#sh').classList.add('on');
}
$('#sh').onclick=e=>{if(e.target.id==='sh')closeSh()};

export{closeSh,sheet};
publicar({closeSh,sheet});
