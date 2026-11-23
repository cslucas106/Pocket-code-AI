/* Lista de arquivos da aba Arquivos (rFiles). */
/* Arquivos */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): ctx, free, repo, tree (estado do app). */
import{$,Sv,esc,loadTree,publicar}from'./base.js';
import{hdr}from'./cabecalho-abas.js';
import{siteSheet}from'./pagina-inicial.js';
function rFiles(){
 const q=$('#q').value.toLowerCase(),a=tree.filter(f=>f.path.toLowerCase().includes(q));
 $('#fl').innerHTML=free?'<div class="em">No Chat livre não há arquivos. Escolha um repositório no topo para usar esta aba.</div>':!repo?'<div class="em">Escolha um repositório no topo para listar os arquivos.</div>':!tree.length?'<div class="em">Nenhum arquivo carregado.</div>':
 a.slice(0,400).map(f=>`<label class="fi"><input type="checkbox" data-p="${esc(f.path)}" aria-label="Enviar ${esc(f.path)} à IA" ${ctx.includes(f.path)?'checked':''}><span class="fn">${esc(f.path)}</span><small>${f.size?Math.max(1,Math.round(f.size/1024))+'k':''}</small><button class="mn" data-a="fmenu" data-p="${esc(f.path)}" aria-label="Opções de ${esc(f.path)}">⋯</button></label>`).join('')+(a.length>400?`<div class="em">Mostrando 400 de ${a.length}. Refine a busca.</div>`:'');
 hdr();
}
$('#q').oninput=rFiles;$('#reload').onclick=loadTree;$('#siteBtn').onclick=()=>siteSheet();
$('#clrSel').onclick=()=>{ctx=[];Sv('ctx',ctx);rFiles()};
$('#fl').onchange=e=>{const p=e.target.dataset.p;if(!p)return;ctx=e.target.checked?[...new Set([...ctx,p])]:ctx.filter(x=>x!==p);Sv('ctx',ctx);hdr()};

export{rFiles};
publicar({rFiles});
