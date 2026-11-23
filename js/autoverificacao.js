/* Autoverificação do código entregue (checkLoop) e aviso sobre testes (testHint). */
/* Etapa 3: autoverificação (ciclo automático: roda a prévia escondida; com erro, pede correção à IA, no máximo CHKMAX vezes; ⏹ interrompe).
   O progresso aparece no chat como mensagens de status (role 'info': fora do histórico enviado à IA). */
/* MÓDULO. Usa pelo objeto global (scripts comuns ou estado do app, só em tempo de uso): branch, chat, free, live, pf, repo, stopReq (estado do app). */
import{histOf,publicar,telMark}from'./base.js';
import{ai}from'./chamada-ia.js';
import{aMsg,stopped}from'./leitura-auto.js';
import{testOn}from'./prompts.js';
import{checkSet,hiddenRun,testFiles,webBlocks}from'./previa.js';
import{rChat}from'./chat-render.js';
import{onLive}from'./chat-envio.js';
const CHKMAX=2;
const chkOn=()=>!free&&!!repo&&!!branch&&pf.chk!==false;
const lastAsst=()=>[...chat].reverse().find(m=>m.role==='assistant');
async function checkLoop(sys,planOn){
 if(!chkOn())return;
 let k=0,tid0=null;
 for(;;){
  const la=lastAsst();if(!la||la.cut)return;
  const bl=webBlocks(la.content);if(!bl.length)return;
  if(!k)tid0=la.tid||null; /* painel de teste: o resultado fica no registro da 1ª resposta verificada */
  if(stopReq)throw stopped();
  const st={role:'info',content:'🔎 Autoverificação: rodando o app numa prévia escondida…'+(k?' (depois da correção '+k+' de '+CHKMAX+')':'')};chat.push(st);rChat();
  let set,errs;
  try{set=await checkSet(bl);if(stopReq)throw stopped();if(set.files)errs=await hiddenRun(set.files,set.main)}
  catch(e){if(e.stopped)throw e;telMark(tid0,{ver:'nao',cor:k});st.content='ℹ️ Autoverificação não rodou: '+e.message;rChat();return}
  if(stopReq)throw stopped();
  const nt=set.notes.length?' Não verificado: '+set.notes.join('; ')+'.':'';
  if(!set.files){telMark(tid0,{ver:'nao',cor:k});st.content='ℹ️ Autoverificação não rodou: '+set.notes.join('; ').replace(/\.$/,'')+'.';rChat();return}
  if(!errs.length){telMark(tid0,{ver:'ok',cor:k});st.content='✅ Autoverificação: a prévia de '+set.main+' abriu sem erros de JavaScript'+(k?' (depois de '+k+' correção(ões))':'')+'.'+nt;rChat();return}
  const er=errs.map(x=>'- '+x.m+(x.l?' (linha '+x.l+')':'')).join('\n');
  if(k>=CHKMAX){telMark(tid0,{ver:'erro',cor:k});st.content='⚠️ Autoverificação: ainda há erro depois de '+CHKMAX+' correções:\n'+er+'\nAbra 👁 Ver prévia no card e use "Pedir à IA para corrigir" se quiser tentar de novo.'+nt;rChat();return}
  k++;
  st.content='⚠️ Autoverificação: erro ao abrir '+set.main+':\n'+er+'\n🔧 Pedindo correção à IA (tentativa '+k+' de '+CHKMAX+')…';rChat();
  let cod='',n=0;
  for(const f of set.changed.filter(c=>bl.some(b=>b.path===c.path&&b.pairs))){const c='\n\n### '+f.path+'\n```\n'+f.code+'\n```';if(n+c.length>30000){cod+='\n\n(código de '+f.path+' omitido: limite de tamanho)';continue}cod+=c;n+=c.length}
  const body='A autoverificação rodou o app numa prévia escondida (tentativa '+k+' de '+CHKMAX+') e encontrou erro(s) de JavaScript:\n'+er+'\n\nCorrija e entregue de novo os arquivos COMPLETOS e corrigidos, cada um em um bloco ```file:caminho. Não use ```patch: nem ```ler nesta resposta, porque a versão anterior ainda não foi enviada ao GitHub. Se o erro estiver em outro arquivo do projeto, entregue-o também.'+(cod?'\n\nCódigo atual dos arquivos que você alterou por patch (já com a sua alteração aplicada):'+cod:'');
  const e1=errs[0].m.slice(0,120);
  chat.push({role:'user',content:body,show:'🔧 Autoverificação ('+k+'/'+CHKMAX+'): '+e1,auto:1,pk:'[Autoverificação: a prévia deu erro ('+e1+') e o app pediu a correção.]'});
  live='';rChat();
  const meta={k:'corr'};const t=await ai(histOf(),sys,undefined,meta,onLive);
  chat.push(aMsg(t,meta,planOn));live='';
 }
}
/* Testes: avisa no chat o que fazer com o teste entregue (ou que a IA não entregou um). Só com pf.teste ligado; não mexe no histórico enviado à IA (role 'info') */
function testHint(){
 if(!testOn())return;
 const la=lastAsst();if(!la||la.cut)return;
 const tf=testFiles(la.content);
 if(tf.length)chat.push({role:'info',content:'🧪 Teste entregue: '+tf.join(', ')+'. Ele só roda no GitHub Actions: envie tudo pelo card (Criar Branch + Abrir PR) e toque em ▶ Rodar verificação (Actions) no card do PR.'});
 else if(webBlocks(la.content).some(b=>/\.m?js$/i.test(b.path)))chat.push({role:'info',content:'ℹ️ A IA não entregou teste desta vez. Se quiser, peça: «adicione um teste para essa alteração».'});
}

export{CHKMAX,chkOn,lastAsst,checkLoop,testHint};
publicar({CHKMAX,chkOn,lastAsst,checkLoop,testHint});
