/* Aviso de tamanho do contexto (aba Arquivos): ctxInfo. */
/* Aviso de tamanho do contexto (aba Arquivos) */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): ctx, tree (estado do app). */
import{$,gemCtx,publicar}from'./base.js';
function ctxInfo(){
 const e=$('#cx');if(!e)return;
 if(!ctx.length){e.style.display='none';return}
 const g=gemCtx(),lim=g?120000:40000;let tot=0,cut=0,unk=0;
 for(const p of ctx){const f=tree.find(x=>x.path===p);if(!f||f.size==null){unk++;continue}tot+=Math.min(f.size,lim);if(f.size>lim)cut++}
 const tk=Math.round(tot/4),y=g?[30000,100000]:[6000,12000],k=n=>n>=1000?(Math.round(n/100)/10)+' mil':String(n);
 e.style.display='block';e.style.color=tk>y[1]?'var(--r)':tk>y[0]?'#f0b429':'var(--g2)';
 e.innerHTML='📏 '+ctx.length+' arquivo(s) marcado(s): cerca de '+k(tot)+' caracteres (~'+k(tk)+' tokens)'+(tk>y[1]?'. Muito pesado: pode estourar a cota.':tk>y[0]?'. Já está pesado: desmarque o que não precisa.':'')+(cut?'<br>'+cut+' arquivo(s) passam de '+(lim/1000)+' mil caracteres e serão cortados.':'')+(unk?'<br>'+unk+' arquivo(s) sem tamanho conhecido (toque em ↻).':'')+'<br><span style="color:var(--m)">Os marcados são enviados de novo a cada mensagem.</span>';
}

export{ctxInfo};
publicar({ctxInfo});
