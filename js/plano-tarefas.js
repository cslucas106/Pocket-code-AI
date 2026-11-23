/* Plano em tarefas: a IA propõe passos e o app abre um Pull Request por passo. */
/* Etapa 1 do agente: plano em tarefas. A IA propõe uma lista (bloco ```tarefas), o usuário aprova e o app executa um passo por vez,
   cada um como um Pull Request pequeno (nunca commit direto). Depois de cada PR o plano espera o merge. O estado fica só em memória (PLAN). */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): CH, CS, branch, busy, chat, free, lastPR, repo (estado do app). */
import{esc,gh,loadTree,logErr,publicar,toast}from'./base.js';
import{saveChat}from'./armazem-chats.js';
import{apply}from'./commit-pr.js';
import{HOLD,applyProject}from'./entrega-projeto.js';
import{preparePatch}from'./patch-diagnostico.js';
import{mergePR}from'./pull-requests.js';
import{rChat}from'./chat-render.js';
import{send}from'./chat-envio.js';
const PLANMAX=5;
let PLAN=null; /* {id,steps,i,st:'run'|'pr'|'manual',n:nº do PR,repo,base,stop} */
const TASKTXT='\n\nMODO PLANO EM TAREFAS (ativo agora): NÃO escreva código e NÃO use blocos ```file:, ```patch:, ```repo: nem ```projeto nesta resposta. Responda com uma frase curta e UM bloco cercado cuja linha de abertura seja exatamente ```tarefas, com um passo por linha (no máximo '+PLANMAX+'), cada passo curto, pequeno e possível de entregar sozinho num Pull Request, na ordem certa (cada passo pode depender dos anteriores). Se o pedido for pequeno, use só 1 ou 2 passos. Se precisar ver arquivos antes de planejar, peça com um bloco ler em vez de adivinhar. Se faltar algo essencial, faça no máximo uma pergunta e não envie o bloco. O usuário aprova a lista antes de qualquer execução.';
function parseTasks(code){
 const a=String(code).split('\n').map(l=>l.replace(/^\s*(?:[-*]|\d+[.)])\s*(?:\[[ xX]?\]\s*)?/,'').trim()).filter(Boolean);
 return {steps:a.slice(0,PLANMAX).map(s=>s.slice(0,200)),cut:a.length>PLANMAX};
}
function taskCard(key,code,h){
 if(h)return `<div class="card"><div class="cp">📋 Plano em tarefas</div>${HOLD}</div>`;
 const r=parseTasks(code);
 if(!r.steps.length)return `<div class="card"><div class="cp">📋 Plano em tarefas</div><div class="st">Bloco vazio: nenhuma tarefa encontrada.</div></div>`;
 CH[key]={steps:r.steps};
 return `<div class="card"><div class="cp">📋 Plano em tarefas · ${r.steps.length} passo(s)</div>${r.steps.map((s,i)=>`<div>${i+1}. ${esc(s)}</div>`).join('')}${r.cut?`<div class="hint">A IA mandou mais de ${PLANMAX} passos; só os ${PLANMAX} primeiros ficam no plano.</div>`:''}<div class="hint">Cada passo vira um Pull Request pequeno; o plano espera você aceitar o merge antes de seguir.</div><div class="st" id="s-${key}">${CS[key]||''}</div><button class="btn gh" data-a="taskgo" data-k="${key}">✅ Aprovar e executar</button><button class="btn gh2" data-a="taskedit">✏️ Ajustar o plano</button></div>`;
}
/* botões da mensagem de pausa (só na última mensagem de status do plano em andamento) */
function planBtns(m,i){
 if(!m.pl||!PLAN||PLAN.id!==m.pl||i!==chat.map(x=>x.pl?1:0).lastIndexOf(1))return '';
 const d=busy?' disabled':'';
 if(PLAN.st==='pr')return `<button class="btn gh" data-a="taskmerge"${d}>✅ Aceitar (merge) e continuar</button><button class="btn gh2" data-a="taskstop"${d}>⏹ Parar plano</button>`;
 if(PLAN.st==='manual')return `<button class="btn gh" data-a="tasknext"${d}>▶ Próximo passo</button><button class="btn gh2" data-a="taskredo"${d}>🔁 Refazer passo</button><button class="btn gh2" data-a="taskstop"${d}>⏹ Parar plano</button>`;
 return '';
}
function taskGo(k){
 const c=CH[k];if(!c||!c.steps)return;
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(free||!repo||!branch)return toast('Escolha repositório e branch.');
 if(PLAN)return toast('Já há um plano em andamento. Use ⏹ Parar plano para cancelá-lo.',6000);
 PLAN={id:Date.now().toString(36),steps:c.steps.slice(0,PLANMAX),i:0,st:'run',n:0,repo,base:branch,stop:0};
 planStep();
}
async function planStep(){
 const P=PLAN;if(!P)return;
 const n=P.steps.length,i=P.i,say=(t,pl)=>{chat.push({role:'info',content:t,...(pl?{pl:P.id}:{})});saveChat();rChat()};
 if(i>=n){PLAN=null;say('🏁 Plano concluído: '+n+' passo(s), cada um em um Pull Request aceito.');return}
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(repo!==P.repo||branch!==P.base){PLAN=null;say('⚠️ Plano cancelado: o repositório ou a branch ativa mudou.');return}
 P.st='run';P.stop=0;
 const len0=chat.length,tx=P.steps[i],hold=t=>{P.st='manual';say('⚠️ Passo '+(i+1)+'/'+n+' pausado: '+t,1)};
 const body='PLANO APROVADO PELO USUÁRIO:\n'+P.steps.map((s,x)=>(x+1)+'. '+s).join('\n')+'\n\nExecute AGORA somente o passo '+(i+1)+' de '+n+': '+tx+'\nEntregue só os arquivos deste passo (blocos file: ou patch:), sem fazer os outros passos e sem pedir confirmação. Cada passo vira um Pull Request pequeno e os passos anteriores já foram aceitos na branch. Se precisar ver um arquivo que não está em contexto, peça com um bloco ler.';
 try{
  await send(body,'📋 Passo '+(i+1)+'/'+n+': '+tx,{auto:1,pk:'[Passo '+(i+1)+'/'+n+' do plano aprovado: '+tx+']'});
  if(PLAN!==P)return;
  if(P.stop){PLAN=null;say('⏹ Plano parado no passo '+(i+1)+'/'+n+'. Nada foi enviado ao GitHub neste passo.');return}
  const nw=chat.slice(len0),ix=nw.map(m=>m.role).lastIndexOf('assistant');
  if(nw.some(m=>m.role==='err'))return hold('houve erro ao falar com a IA (veja acima).');
  if(ix<0)return hold('a IA não respondeu.');
  const ai=len0+ix;
  if(chat[ai].cut)return hold('a resposta foi cortada. Toque em ▶ Continuar resposta e depois em ▶ Próximo passo (ou 🔁 Refazer passo).');
  if(nw.some(m=>m.role==='info'&&/^⚠️ Autoverificação: ainda há erro/.test(m.content)))return hold('a autoverificação ainda achou erro depois das correções. Veja o card e abra o PR por ele se quiser seguir.');
  const ks=Object.keys(CH).filter(k=>k.indexOf(ai+'_')===0&&CH[k]&&!CH[k].rn&&(CH[k].files||(CH[k].path&&(CH[k].code||CH[k].pairs))));
  if(!ks.length)return hold('a IA não entregou arquivos neste passo.');
  if(ks.length>1)return hold('a IA entregou '+ks.length+' cards de uma vez. Abra o PR de cada um pelo card (Criar Branch + Abrir PR).');
  const k=ks[0];
  if(CH[k].pairs&&!CH[k].code){await preparePatch(k);if(!CH[k]||!CH[k].code)return hold('o patch não pôde ser preparado (veja o card).')}
  const msg=('Passo '+(i+1)+'/'+n+': '+tx).slice(0,100);
  lastPR=null;
  if(CH[k].files)await applyProject(k,'pr',msg);else await apply(k,'pr',msg);
  if(PLAN!==P)return;
  if(!lastPR)return hold('não consegui abrir o PR (veja o erro no card).');
  P.n=lastPR.n;P.st='pr';
  say('✅ Passo '+(i+1)+'/'+n+' pronto: Pull Request #'+P.n+' aberto. Confira (👁 Ver prévia e 🔍 Ver mudanças no card) e aceite para '+(i+1<n?'seguir para o passo '+(i+2):'concluir o plano')+'.',1);
 }catch(e){if(PLAN===P){P.st='manual';say('⚠️ Passo '+(i+1)+'/'+n+' pausado: '+e.message,1)}}
}
async function planMerged(n){
 const P=PLAN;if(!P||P.st!=='pr'||P.n!==n)return;
 P.i++;P.n=0;
 try{await loadTree()}catch(e){logErr('lista de arquivos (plano)',e)}
 planStep();
}
async function taskMerge(b){
 const P=PLAN;if(!P||P.st!=='pr'||busy)return;const n=P.n;
 try{const pr=await(await gh(`/repos/${repo}/pulls/${n}`)).json();if(pr.merged){planMerged(n);return}}catch(e){logErr('conferir PR #'+n,e)}
 mergePR(n,()=>planMerged(n),b);
}
function taskNext(){const P=PLAN;if(!P||P.st!=='manual'||busy)return;P.i++;planStep()}
function taskRedo(){const P=PLAN;if(!P||P.st!=='manual'||busy)return;planStep()}
function taskStop(){
 const P=PLAN;if(!P||busy)return;PLAN=null;
 chat.push({role:'info',content:'⏹ Plano parado no passo '+(P.i+1)+'/'+P.steps.length+'.'+(P.st==='pr'&&P.n?' O PR #'+P.n+' continua aberto: aceite ou feche pelo card.':'')});saveChat();rChat();
}

export{PLANMAX,PLAN,TASKTXT,parseTasks,taskCard,planBtns,taskGo,planStep,planMerged,taskMerge,taskNext,taskRedo,taskStop};
publicar({PLANMAX,TASKTXT,parseTasks,taskCard,planBtns,taskGo,planStep,planMerged,taskMerge,taskNext,taskRedo,taskStop,get PLAN(){return PLAN},set PLAN(v){PLAN=v}});
