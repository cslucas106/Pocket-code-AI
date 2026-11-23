/* Resumo do chat para o PROJETO.md. */
/* Etapa 2: resumo do chat para o PROJETO.md. Nada roda sozinho: a cada SUMN mensagens suas (pf.resumo, padrão ligado) o app só OFERECE um botão; ao tocar (ou pelo ⋯ do chat),
   a IA recebe o PROJETO.md atual (já no prompt do sistema) e a conversa recente e responde com um bloco ```projeto, que vira o memCard (ver mudanças e Pull Request, nunca commit direto). */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): branch, busy, chat, chatKey, free, pf, repo (estado do app). */
import{L,Sv,loadProjeto,logErr,publicar,toast}from'./base.js';
import{PLAN}from'./plano-tarefas.js';
import{PJMAX}from'./prompts.js';
import{tab}from'./cabecalho-abas.js';
import{send}from'./chat-envio.js';
const SUMN=6;
const userMsgs=()=>chat.filter(m=>m.role==='user'&&!m.auto&&!/^Gerar imagem: /.test(m.content)).length;
const sumOn=()=>!free&&!!repo&&!!branch&&pf.resumo!==false&&!PLAN;
function sumOffer(){
 if(!sumOn())return;
 const n=userMsgs(),k='sum:'+chatKey,last=Math.min(+L(k,0)||0,n); /* chat limpo: contagem recomeça */
 if(n-last<SUMN)return;
 Sv(k,n,1);
 chat.push({role:'info',sum:1,content:'📝 Já são '+(n-last)+' mensagens suas neste chat desde o último resumo. Quer que a IA proponha a atualização do PROJETO.md? Ela só propõe: você vê as mudanças e aprova por Pull Request.'});
}
function sumBtns(m,i){
 if(!m.sum||i!==chat.map(x=>x.sum?1:0).lastIndexOf(1))return '';
 return '<button class="btn gh" data-a="resumir"'+(busy?' disabled':'')+'>📝 Resumir no PROJETO.md</button>';
}
async function resumirChat(){
 if(busy)return toast('Espere a IA terminar a resposta atual.');
 if(free||!repo||!branch)return toast('Escolha repositório e branch (não vale no Chat livre).');
 if(PLAN)return toast('Há um plano em andamento. Termine ou pare o plano antes.',6000);
 if(!userMsgs())return toast('Este chat ainda não tem conversa para resumir.');
 let pj=null;try{pj=await loadProjeto()}catch(e){logErr('ler PROJETO.md',e)}
 if(pj&&pj.length>PJMAX)return toast('O PROJETO.md tem '+pj.length+' caracteres e só os primeiros '+PJMAX+' vão à IA: encurte-o à mão antes (Arquivos → ⋯ → Editar na mão).',9000);
 if(busy)return;
 Sv('sum:'+chatKey,userMsgs(),1);
 tab('chat');
 const body='O usuário pediu para registrar no PROJETO.md o que foi feito e decidido neste chat. Use SÓ o que está nesta conversa e no conteúdo atual do PROJETO.md (já está no prompt do sistema): não invente nada. Entregue o arquivo COMPLETO atualizado em UM bloco cuja linha de abertura seja exatamente ```projeto, em Markdown curto (até ~60 linhas). Se o PROJETO.md atual já tem seções próprias, mantenha as dele; se não existe, use: Objetivo, Estrutura (pastas e arquivos principais), Decisões, Feito, Pendências. Mantenha o que continua valendo, atualize o que mudou, mova para Feito o que foi concluído e tire as pendências resolvidas; não copie código, só descreva. Antes do bloco escreva no máximo 3 linhas dizendo o que mudou. Se não houver nada novo para registrar, diga isso em uma frase e NÃO envie o bloco. Não entregue outros arquivos nesta resposta.';
 return send(body,'📝 Resumir este chat no PROJETO.md',{auto:1,pk:'[O app pediu à IA o resumo deste chat para o PROJETO.md.]'});
}

export{SUMN,userMsgs,sumOn,sumOffer,sumBtns,resumirChat};
publicar({SUMN,userMsgs,sumOn,sumOffer,sumBtns,resumirChat});
