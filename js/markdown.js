/* Markdown: transforma o texto da IA em HTML, com os cards de arquivo, patch, repo e tarefas. */
/* Markdown */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CB, CH, CS, free (estado do app). */
import{$,esc,publicar}from'./base.js';
import{avisoSens}from'./avisos-sensiveis.js';
import{memCard,repoCard}from'./cards-repo-projeto.js';
import{curA}from'./chat-render.js';
import{contLive}from'./continuar-desfazer.js';
import{HOLD,projCard}from'./entrega-projeto.js';
import{lerCard}from'./leitura-auto.js';
import{parsePatch,patchCard}from'./patch.js';
import{taskCard}from'./plano-tarefas.js';
const inl=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
const txt=s=>s.split('\n').map(l=>{let m;if(m=l.match(/^#{1,6}\s+(.*)/))return'<h4>'+inl(m[1])+'</h4>';if(m=l.match(/^\s*[-*]\s+(.*)/))return'<div>• '+inl(m[1])+'</div>';return l.trim()?'<p>'+inl(l)+'</p>':''}).join('');
function md(t,mi){
 let out='',last=0,n=0,files=[],hold=mi==='live'||(contLive&&mi===curA),grp=!free&&(t.match(/```file:/gi)||[]).length>1,re=/```([^\n]*)\n([\s\S]*?)```/g,m;
 while(m=re.exec(t)){
  out+=txt(t.slice(last,m.index));last=re.lastIndex;
  const info=m[1].trim(),code=m[2].replace(/\n$/,'');
  if(!free&&/^repo:/i.test(info)){out+=repoCard(mi+'_'+(n++),info.slice(5).trim(),code,hold);continue}
  if(!free&&/^ler$/i.test(info)){out+=lerCard(code);continue}
  if(!free&&/^projeto$/i.test(info)){out+=memCard(mi+'_'+(n++),code,hold);continue}
  if(!free&&/^tarefas$/i.test(info)){out+=taskCard(mi+'_'+(n++),code,hold);continue}
  if(!free&&/^patch:/i.test(info)){out+=patchCard(mi+'_'+(n++),info.slice(6).trim().replace(/^\/+/,''),parsePatch(code),code,hold);continue}
  if(!free&&/^file:/i.test(info)){
   const path=info.slice(5).trim().replace(/^\/+/,'');if(grp){files.push({path,code});continue}const key=mi+'_'+(n++);CH[key]={path,code};
   const ls=code.split('\n'),pv=ls.slice(0,14).join('\n')+(ls.length>14?'\n…':'');
   out+=`<div class="card"><div class="cp">${esc(path)}</div><pre>${esc(pv)}</pre>${avisoSens([path])}<div class="st" id="s-${key}">${CS[key]||''}</div>${hold?HOLD:`${/\.(html?|css|m?js)$/i.test(path)?`<button class="btn ai" data-a="prev" data-k="${key}">👁 Ver prévia</button>`:''}<button class="btn gh2" data-a="diff" data-k="${key}">🔍 Ver mudanças</button><button class="btn gh" data-a="commit" data-k="${key}">Fazer Commit na Branch</button><button class="btn gh2" data-a="pr" data-k="${key}">Criar Branch + Abrir PR</button>`}</div>`;
  }else{CB.push(code);const pv=!hold&&(/^(html?|file:.*\.html?)$/i.test(info)||/^\s*(<!doctype html|<html[\s>])/i.test(code));out+=`<div class="cb"><div><span>${esc(info||'código')}</span><button class="cpy" data-a="copy" data-n="${CB.length-1}">Copiar</button></div><pre>${esc(code)}</pre>${pv?`<button class="btn ai" data-a="cprev" data-n="${CB.length-1}">👁 Ver prévia</button>`:''}</div>`}
 }
 return out+txt(t.slice(last))+(files.length?projCard(files,mi,hold):'');
}
function scrollEnd(){const m=$('#msgs');m.scrollTop=m.scrollHeight}

export{inl,txt,md,scrollEnd};
publicar({inl,txt,md,scrollEnd});
