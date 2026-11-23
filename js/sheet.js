/* Janela de escolha (sheet). */
/* MÓDULO (sem dependências além do base.js). */
import{$,esc}from'./base.js';
/* Sheet. Cada item: t (título), s (linha de baixo), tg (etiquetas [texto, classe]: ok, ruim, uso), nop (não dá para escolher), k (código). */
/* um item da lista (botão) */
const itemHtml=(i,n)=>`<button class="it ${i.nop?'off':''}" data-n="${n}"${i.nop?' aria-disabled="true"':''}><b>${esc(i.t)}</b>${i.s?'<small>'+esc(i.s)+'</small>':''}${i.tg&&i.tg.length?'<span class="tgs">'+i.tg.map(([t,c])=>'<span class="tg '+esc(c||'')+'">'+esc(t)+'</span>').join('')+'</span>':''}</button>`;
function closeSh(){$('#sh').classList.remove('on')}
function sheet(title,items,pick,filter){
 $('#sh-t').textContent=title;const f=$('#sh-q');f.style.display=filter?'':'none';f.value='';
 const draw=()=>{const q=f.value.toLowerCase();$('#sh-l').innerHTML=items.map((i,n)=>[i,n]).filter(([i])=>i.t.toLowerCase().includes(q)).map(([i,n])=>itemHtml(i,n)).join('')||'<div class="em">Nada encontrado</div>'};
 f.oninput=draw;f.onkeydown=e=>{if(e.key==='Enter'&&(filter==='free'&&f.value.trim()||filter==='manual'&&f.value.includes('/'))){closeSh();pick({t:f.value.trim()})}};
 draw();$('#sh-l').onclick=e=>{const b=e.target.closest('.it');if(b){const it=items[b.dataset.n];if(it.nop)return;closeSh();pick(it)}};
 $('#sh').classList.add('on');
}
$('#sh').onclick=e=>{if(e.target.id==='sh')closeSh()};

export{closeSh,sheet,itemHtml};
